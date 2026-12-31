# LUCID frontend

A static Next.js site (App Router, Tailwind, Framer Motion). `npm run build`
writes plain files to `out/`; there is no server and no API. The fine-tuned
DistilBERT runs in the visitor's browser.

```bash
npm install
npm run dev            # http://localhost:3000
npm run build          # static export in out/
npm run lint
npm run test:parity    # JS tokenizer + ONNX runtime vs. the Python reference
```

## How the in-browser model works

| Piece | File |
|---|---|
| Quantized model + vocabulary (74 MB, written by `../scripts/export_onnx.py`) | `public/model/` |
| WordPiece tokenizer, matches the Python `BertTokenizer` id for id | `public/lucid/tokenizer.mjs` |
| Inference + occlusion word attributions | `public/lucid/engine-core.mjs` |
| Web Worker: downloads the model once, keeps it in Cache Storage, answers requests | `public/lucid/worker.mjs` |
| Main-thread client and `useModelStatus()` hook | `lib/engine.ts` |
| Keyword baseline, ported from `backend/inference/naive.py` | `lib/naive.ts` |

`onnxruntime-web`'s runtime files are copied from `node_modules` into
`public/lucid/ort/` before `dev` and `build` (`scripts/copy-ort.mjs`), so
nothing loads from a CDN.

The model download starts when the visitor focuses the text box or submits.
Inference is single-threaded WebAssembly: a caption scores in well under a
second, and word attributions take one forward pass per word. Texts that fill
the 256-token window are attributed coarse-to-fine (passages, then words inside
the passages that matter most).

## The demo TikToks

`components/live-demo/cached/*.json` are real outputs of the full video
pipeline in `../backend/` (yt-dlp, Whisper, Claude Vision, DistilBERT, Claude
rewrite). `explanations.json` in the same folder holds their word attributions,
computed ahead of time by `scripts/precompute-explanations.mjs`.

## Environment

All optional.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_BASE_PATH` | Sub-path the site is served under, e.g. `/Lucid` on GitHub Pages. |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for Open Graph tags. |
| `NEXT_PUBLIC_CINEMATIC_INTRO` | Set to `false` to render the homepage without the scroll-pinned intro. |

## Dimension colors

| Dimension | Hex |
|---|---|
| outrage_bait | `#EF4444` |
| fomo_trigger | `#F59E0B` |
| engagement_bait | `#14B8A6` |
| emotional_manipulation | `#EC4899` |
| curiosity_gap | `#A855F7` |
| dopamine_design | `#06B6D4` |
