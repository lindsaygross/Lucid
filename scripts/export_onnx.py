"""Export the fine-tuned LUCID DistilBERT to a quantized ONNX file for the browser.

The static site (frontend/) runs the model client-side with onnxruntime-web, so
there is no inference server. This script produces the two files it loads:

  frontend/public/model/lucid-distilbert.int8.onnx   dynamic-int8 quantized graph
  frontend/public/model/vocab.txt                    WordPiece vocabulary

and the fixture frontend/scripts/parity-fixture.json that `npm run test:parity`
replays against the JavaScript tokenizer and runtime.

Quantization is per-channel int8 everywhere except one feed-forward projection
(layer 1, lin2), which stays float32. That single layer accounts for most of
the quantization error; keeping it costs 7 MB and holds the Scroll Trap Score
within 2 points of the PyTorch model on every probe text.

Only the 6-way dimension head is exported: the Scroll Trap Score is the mean of
the six dimension probabilities (see backend/inference/deep.py), so the
composite regression head is not needed at inference time.

Usage:
  pip install torch transformers huggingface_hub onnx onnxruntime onnxscript
  python scripts/export_onnx.py                # pulls weights from the HF Hub
  python scripts/export_onnx.py --weights-dir models/distilbert

The script finishes by checking the quantized graph against the PyTorch model
on a set of probe texts and fails if any dimension probability drifts by more
than --tolerance or any score by more than 2 points.
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
import torch
from torch import nn

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from backend.inference.deep import BASE_MODEL_NAME, LucidDistilBERT  # noqa: E402
from backend.inference.schemas import DIMENSIONS  # noqa: E402

OUT_DIR = REPO_ROOT / "frontend" / "public" / "model"
FIXTURE_PATH = REPO_ROOT / "frontend" / "scripts" / "parity-fixture.json"
# Most sensitive layer to int8 weights; kept in float32 (see module docstring).
FLOAT32_NODES = ["/model/encoder/transformer/layer.1/ffn/lin2/MatMul"]
CACHED_DIR = REPO_ROOT / "frontend" / "components" / "live-demo" / "cached"
MAX_LENGTH = 256

PROBES = [
    "WAIT until the end!! You will NOT believe what she did. Tag a friend who needs this",
    "The city council voted 5-2 on Tuesday to approve the new transit budget.",
    "only 3 spots left. everyone is switching and most people don't know why. last chance",
    "if you scroll past this you don't have a heart. 99% of people won't share",
    "They don't want you to know this. Disgusting. How dare they. Wake up.",
    "here's how I make sourdough on a weeknight, recipe in the description",
    "",
    "POV: you finally found the hack nobody tells you about 😱😱😱 follow for part 2",
    "STOP SCROLLING!!! this is the one thing your doctor won't tell you...",
    "comment YES if you want the recipe, save this for later",
    # Tokenizer edge cases: accents, CJK, curly quotes, odd spacing, long words.
    "Café déjà-vu — “naïve” résumé… it’s 100% FREE!!!   wait\tfor\nit",
    "東京で食べるべき5つのもの you won't believe #3",
    "sooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo good @user_name #fyp $20.99 a/b",
]


class DimensionLogits(nn.Module):
    """Wrapper exposing only the per-dimension logits as a single tensor."""

    def __init__(self, model: LucidDistilBERT) -> None:
        super().__init__()
        self.model = model

    def forward(self, input_ids: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
        return self.model(input_ids, attention_mask)["dimension_logits"]


def resolve_weights(weights_dir: str | None, hf_repo: str) -> Path:
    if weights_dir and (Path(weights_dir) / "pytorch_model.bin").exists():
        return Path(weights_dir)
    from huggingface_hub import snapshot_download

    return Path(snapshot_download(repo_id=hf_repo))


def probe_texts() -> list[str]:
    texts = list(PROBES)
    for path in sorted(CACHED_DIR.glob("*.json")):
        texts.append(json.loads(path.read_text(encoding="utf-8"))["fused_text"])
    return texts


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--weights-dir", default=None)
    parser.add_argument("--hf-repo", default="lindsaygross32/lucid-distilbert")
    parser.add_argument("--tolerance", type=float, default=0.1)
    args = parser.parse_args()

    from onnxruntime import InferenceSession
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import AutoTokenizer

    weights = resolve_weights(args.weights_dir, args.hf_repo)
    tokenizer = AutoTokenizer.from_pretrained(weights)
    model = LucidDistilBERT(BASE_MODEL_NAME, num_dimensions=len(DIMENSIONS))
    model.load_state_dict(torch.load(weights / "pytorch_model.bin", map_location="cpu"))
    model.eval()
    wrapped = DimensionLogits(model).eval()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "lucid-distilbert.int8.onnx"

    sample = tokenizer(["export probe", "a second, longer probe sentence"], return_tensors="pt", padding=True)
    with tempfile.TemporaryDirectory() as tmp:
        fp32_path = Path(tmp) / "lucid-distilbert.onnx"
        torch.onnx.export(
            wrapped,
            (sample["input_ids"], sample["attention_mask"]),
            str(fp32_path),
            input_names=["input_ids", "attention_mask"],
            output_names=["dimension_logits"],
            dynamic_axes={
                "input_ids": {0: "batch", 1: "sequence"},
                "attention_mask": {0: "batch", 1: "sequence"},
                "dimension_logits": {0: "batch"},
            },
            opset_version=17,
            dynamo=False,
        )
        quantize_dynamic(
            str(fp32_path),
            str(out_path),
            weight_type=QuantType.QInt8,
            per_channel=True,
            nodes_to_exclude=FLOAT32_NODES,
        )

    vocab = sorted(tokenizer.get_vocab().items(), key=lambda kv: kv[1])
    (OUT_DIR / "vocab.txt").write_text("\n".join(tok for tok, _ in vocab) + "\n", encoding="utf-8")

    # Parity check: quantized ONNX vs. PyTorch on real inputs.
    session = InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
    worst = 0.0
    worst_score = 0
    parity: list[dict] = []
    for text in probe_texts():
        enc = tokenizer(text, truncation=True, max_length=MAX_LENGTH, return_tensors="pt")
        with torch.inference_mode():
            ref = torch.sigmoid(wrapped(enc["input_ids"], enc["attention_mask"]))[0].numpy()
        logits = session.run(
            None,
            {
                "input_ids": enc["input_ids"].numpy().astype(np.int64),
                "attention_mask": enc["attention_mask"].numpy().astype(np.int64),
            },
        )[0][0]
        got = 1.0 / (1.0 + np.exp(-logits))
        drift = float(np.abs(ref - got).max())
        worst = max(worst, drift)
        worst_score = max(worst_score, abs(int(round(100 * float(ref.mean()))) - int(round(100 * float(got.mean())))))
        parity.append(
            {
                "text": text,
                "input_ids": enc["input_ids"][0].tolist(),
                "torch_score": int(round(100 * float(ref.mean()))),
                "onnx_score": int(round(100 * float(got.mean()))),
                "onnx_probs": [round(float(p), 6) for p in got],
                "max_drift": round(drift, 4),
            }
        )
        print(f"torch {parity[-1]['torch_score']:3d}  onnx {parity[-1]['onnx_score']:3d}  drift {drift:.4f}  {text[:60]!r}")

    # Fixture the frontend's parity test replays against the JS tokenizer + runtime.
    FIXTURE_PATH.write_text(json.dumps(parity, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    size_mb = out_path.stat().st_size / 1e6
    print(f"\nwrote {out_path.relative_to(REPO_ROOT)} ({size_mb:.1f} MB), worst drift {worst:.4f}, worst score gap {worst_score}")
    if worst > args.tolerance or worst_score > 2:
        raise SystemExit(f"quantized model drifts too far: prob {worst:.4f}, score {worst_score}")


if __name__ == "__main__":
    main()
