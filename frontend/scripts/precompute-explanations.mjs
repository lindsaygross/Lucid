// Word attributions for the three demo TikToks, computed ahead of time.
// Their fused texts fill the model's whole 256-token window, where scoring
// every word in the browser would take about a minute, so the exhaustive
// result ships as JSON. Uses the same engine and method as the live site.
// Re-run after changing the model or the cached demo analyses:
//   node scripts/precompute-explanations.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-web";
import { LucidEngine } from "../public/lucid/engine-core.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const cachedDir = root + "components/live-demo/cached/";
const outPath = cachedDir + "explanations.json";

ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(
  readFileSync(root + "public/model/lucid-distilbert.int8.onnx"),
  { executionProviders: ["wasm"] },
);
const engine = new LucidEngine(ort, session, readFileSync(root + "public/model/vocab.txt", "utf8"));

const out = {};
for (const file of readdirSync(cachedDir).sort()) {
  if (!file.endsWith(".json") || file === "explanations.json") continue;
  const analysis = JSON.parse(readFileSync(cachedDir + file, "utf8"));
  const t0 = performance.now();
  const { dimension_tokens, words_scored, words_total } = await engine.explain(
    analysis.fused_text,
    10,
    undefined,
    true,
  );
  for (const tokens of Object.values(dimension_tokens)) {
    for (const t of tokens) t.attribution = Number(t.attribution.toFixed(4));
  }
  out[analysis.source_url] = { dimension_tokens, words_scored, words_total };
  console.log(`${file}: ${words_scored} words in ${Math.round((performance.now() - t0) / 1000)}s`);
}
writeFileSync(outPath, JSON.stringify(out, null, 1) + "\n");
console.log("wrote " + outPath.replace(root, ""));
