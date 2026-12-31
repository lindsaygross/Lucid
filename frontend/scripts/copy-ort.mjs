// Copies the onnxruntime-web runtime files the in-browser model worker loads
// into public/lucid/ort/ so they are served from this site (no CDN). Runs
// automatically before `npm run dev` and `npm run build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const from = root + "node_modules/onnxruntime-web/dist/";
const to = root + "public/lucid/ort/";
const files = ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"];

mkdirSync(to, { recursive: true });
for (const f of files) copyFileSync(from + f, to + f);
console.log(`copied ${files.length} onnxruntime-web files to public/lucid/ort/`);
