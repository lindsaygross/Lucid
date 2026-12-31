// Replays the fixture written by ../scripts/export_onnx.py against the
// JavaScript tokenizer and the quantized ONNX model, so the browser path is
// checked against the Python reference: token ids must match exactly, and
// scores must agree with Python onnxruntime (to within the small numeric gap
// between the wasm and native int8 kernels) and sit within 2 points of the
// full-precision PyTorch model.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { LucidEngine } from "../public/lucid/engine-core.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const fixture = JSON.parse(readFileSync(root + "scripts/parity-fixture.json", "utf8"));
const vocab = readFileSync(root + "public/model/vocab.txt", "utf8");
const model = readFileSync(root + "public/model/lucid-distilbert.int8.onnx");

ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
const engine = new LucidEngine(ort, session, vocab);

let failures = 0;
for (const row of fixture) {
  const { ids } = engine.tokenizer.encode(row.text, 256);
  const idsMatch = ids.length === row.input_ids.length && ids.every((v, i) => v === row.input_ids[i]);
  const pred = await engine.predict(row.text);
  const probs = Object.values(pred.dimension_scores);
  const drift = Math.max(...probs.map((p, i) => Math.abs(p - row.onnx_probs[i])));
  const ok =
    idsMatch &&
    drift < 0.05 &&
    Math.abs(pred.scroll_trap_score - row.onnx_score) <= 1 &&
    Math.abs(pred.scroll_trap_score - row.torch_score) <= 2;
  if (!ok) failures += 1;
  console.log(
    `${ok ? "ok  " : "FAIL"} ids ${idsMatch ? "match" : "DIFFER"}  score ${pred.scroll_trap_score}/${row.onnx_score}` +
      ` (pytorch ${row.torch_score})  drift ${drift.toFixed(4)}  ${JSON.stringify(row.text.slice(0, 48))}`,
  );
}

const t0 = performance.now();
const explained = await engine.explain(fixture[0].text, 5);
console.log(
  `explain: ${explained.words_scored} words in ${Math.round(performance.now() - t0)} ms; top engagement_bait:`,
  explained.dimension_tokens.engagement_bait.map((t) => `${t.token} ${t.attribution.toFixed(2)}`).join(", "),
);

if (failures) {
  console.error(`${failures} of ${fixture.length} parity checks failed`);
  process.exit(1);
}
console.log(`all ${fixture.length} parity checks passed`);
