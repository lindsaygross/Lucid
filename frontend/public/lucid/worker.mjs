// Web Worker that owns the LUCID model. Downloads the quantized DistilBERT
// once (kept in Cache Storage afterwards), then answers predict / explain
// requests off the main thread so the page stays responsive.
import * as ort from "./ort/ort.wasm.min.mjs";
import { LucidEngine } from "./engine-core.mjs";

const MODEL_URL = new URL("../model/lucid-distilbert.int8.onnx", import.meta.url).href;
const VOCAB_URL = new URL("../model/vocab.txt", import.meta.url).href;
const CACHE_NAME = "lucid-model-v1";

ort.env.wasm.wasmPaths = new URL("./ort/", import.meta.url).href;
// GitHub Pages can't send the cross-origin-isolation headers threads need.
ort.env.wasm.numThreads = 1;

let enginePromise = null;

async function openCache() {
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null; // private browsing, or Cache Storage unavailable
  }
}

async function fetchModel() {
  const cache = await openCache();
  const hit = cache ? await cache.match(MODEL_URL) : undefined;
  if (hit) {
    self.postMessage({ type: "status", status: "starting", cached: true });
    return new Uint8Array(await hit.arrayBuffer());
  }

  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error(`model download failed (${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  let lastPost = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    const now = performance.now();
    if (now - lastPost > 80) {
      lastPost = now;
      self.postMessage({ type: "status", status: "downloading", loaded, total });
    }
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  self.postMessage({ type: "status", status: "starting", loaded, total });
  if (cache) {
    cache
      .put(MODEL_URL, new Response(bytes.slice(), { headers: { "content-type": "application/octet-stream" } }))
      .catch(() => {});
  }
  return bytes;
}

function getEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const [bytes, vocab] = await Promise.all([fetchModel(), fetch(VOCAB_URL).then((r) => r.text())]);
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
      const engine = new LucidEngine(ort, session, vocab);
      self.postMessage({ type: "status", status: "ready" });
      return engine;
    })().catch((err) => {
      enginePromise = null;
      self.postMessage({ type: "status", status: "error", message: String(err?.message ?? err) });
      throw err;
    });
  }
  return enginePromise;
}

// One request at a time: the wasm session is not re-entrant.
let queue = Promise.resolve();

self.onmessage = (event) => {
  const { id, type, text, topK } = event.data;
  queue = queue.then(async () => {
    try {
      const engine = await getEngine();
      let result = null;
      if (type === "predict") {
        result = await engine.predict(text);
      } else if (type === "explain") {
        result = await engine.explain(text, topK ?? 10, (fraction) =>
          self.postMessage({ type: "progress", id, fraction }),
        );
      }
      self.postMessage({ type: "result", id, result });
    } catch (err) {
      self.postMessage({ type: "result", id, error: String(err?.message ?? err) });
    }
  });
};
