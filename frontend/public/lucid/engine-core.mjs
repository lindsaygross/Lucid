// LUCID inference core: runs the fine-tuned multi-head DistilBERT with
// onnxruntime-web. Shared by the browser worker and the Node parity test,
// so `ort` is injected rather than imported here.

import { WordPieceTokenizer } from "./tokenizer.mjs";

export const DIMENSIONS = [
  "outrage_bait",
  "fomo_trigger",
  "engagement_bait",
  "emotional_manipulation",
  "curiosity_gap",
  "dopamine_design",
];

const MAX_LENGTH = 256;
const BATCH = 8;
// Above this many words, attribution runs coarse-to-fine instead of one
// forward pass per word.
const DIRECT_WORD_LIMIT = 48;
const COARSE_CHUNKS = 20;
const REFINE_WORD_BUDGET = 28;
const STRUCTURAL = new Set(["caption", "transcript", "overlay"]);

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** Same derivation as backend/inference/schemas.py::Prediction. */
export function toPrediction(probs) {
  const dimension_scores = {};
  const dimension_present = {};
  let sum = 0;
  DIMENSIONS.forEach((dim, i) => {
    const p = Math.max(0, Math.min(1, probs[i]));
    dimension_scores[dim] = p;
    dimension_present[dim] = p >= 0.5;
    sum += p;
  });
  return {
    scroll_trap_score: Math.round((100 * sum) / DIMENSIONS.length),
    dimension_scores,
    dimension_present,
  };
}

export class LucidEngine {
  constructor(ort, session, vocabText) {
    this.ort = ort;
    this.session = session;
    this.tokenizer = new WordPieceTokenizer(vocabText);
  }

  /**
   * Run a batch of equal-length id rows; returns one Float32Array(6) of logits
   * per row. `hidden[r]` is an optional [from, to) token range the model must
   * not attend to in row r.
   */
  async logits(rows, hidden) {
    const n = rows.length;
    const len = rows[0].length;
    const ids = new BigInt64Array(n * len);
    const mask = new BigInt64Array(n * len).fill(1n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < len; c++) ids[r * len + c] = BigInt(rows[r][c]);
      if (hidden?.[r]) for (let c = hidden[r][0]; c < hidden[r][1]; c++) mask[r * len + c] = 0n;
    }
    const out = await this.session.run({
      input_ids: new this.ort.Tensor("int64", ids, [n, len]),
      attention_mask: new this.ort.Tensor("int64", mask, [n, len]),
    });
    const data = out.dimension_logits.data;
    const result = [];
    for (let r = 0; r < n; r++) result.push(data.slice(r * 6, r * 6 + 6));
    return result;
  }

  async predict(text) {
    const { ids } = this.tokenizer.encode(text, MAX_LENGTH);
    const [logits] = await this.logits([ids]);
    return toPrediction(Array.from(logits, sigmoid));
  }

  /** Logit change per dimension when each span of token positions is hidden from the model. */
  async occlude(ids, base, spans, onStep) {
    const deltas = [];
    for (let i = 0; i < spans.length; i += BATCH) {
      const group = spans.slice(i, i + BATCH);
      const outs = await this.logits(
        group.map(() => ids),
        group,
      );
      for (const logits of outs) deltas.push(Array.from(logits, (v, d) => base[d] - v));
      onStep?.(group.length);
    }
    return deltas;
  }

  /**
   * Occlusion attribution: for each word, how much each dimension's logit
   * drops when that word is hidden from the model. Positive = the word pushes
   * the dimension toward firing. Long texts are scored in passages first, then
   * word-by-word inside the passages that moved the model most; pass
   * `exhaustive` to score every word (slow, used for the precomputed demos).
   */
  async explain(text, topK = 10, onProgress, exhaustive = false) {
    const encoded = this.tokenizer.encode(text, MAX_LENGTH);
    const ids = encoded.ids;
    const words = mergeWords(text, encoded.words);
    const [baseLogits] = await this.logits([ids]);
    const base = Array.from(baseLogits);
    const prediction = toPrediction(base.map(sigmoid));

    const candidates = words
      .map((w, index) => ({ ...w, index }))
      .filter((w) => /[\p{L}\p{N}]/u.test(w.text) || /[!?]/.test(w.text) || /\p{Extended_Pictographic}/u.test(w.text))
      .filter((w) => !isLabel(words, w.index));

    let selected = candidates;
    let total = candidates.length;
    let done = 0;
    const step = (n) => {
      done += n;
      onProgress?.(Math.min(1, done / Math.max(1, total)));
    };

    if (!exhaustive && candidates.length > DIRECT_WORD_LIMIT) {
      const size = Math.ceil(candidates.length / COARSE_CHUNKS);
      const chunks = [];
      for (let i = 0; i < candidates.length; i += size) chunks.push(candidates.slice(i, i + size));
      total = chunks.length + REFINE_WORD_BUDGET;
      const chunkDeltas = await this.occlude(
        ids,
        base,
        chunks.map((c) => [c[0].tokenStart, c[c.length - 1].tokenEnd]),
        step,
      );
      const ranked = chunks
        .map((chunk, i) => ({ chunk, impact: Math.max(...chunkDeltas[i].map(Math.abs)) }))
        .sort((a, b) => b.impact - a.impact);
      selected = [];
      for (const { chunk } of ranked) {
        if (selected.length + chunk.length > REFINE_WORD_BUDGET && selected.length > 0) break;
        selected.push(...chunk);
      }
      total = chunks.length + selected.length;
    }

    const deltas = await this.occlude(
      ids,
      base,
      selected.map((w) => [w.tokenStart, w.tokenEnd]),
      step,
    );

    const dimension_tokens = {};
    DIMENSIONS.forEach((dim, d) => {
      const groups = new Map();
      selected.forEach((w, i) => {
        const attribution = deltas[i][d];
        const key = w.text.toLowerCase();
        const entry = groups.get(key);
        if (!entry) {
          groups.set(key, { token: w.text, position: w.index, attribution, count: 1, peak: Math.abs(attribution) });
        } else {
          // A repeated word is reported once, at its strongest occurrence.
          // (Summing occurrences lets "the" and "of" swamp the list.)
          entry.count += 1;
          if (Math.abs(attribution) > entry.peak) {
            entry.peak = Math.abs(attribution);
            entry.attribution = attribution;
            entry.position = w.index;
            entry.token = w.text;
          }
        }
      });
      // Drivers first (strongest positive), then the words holding it down.
      const all = [...groups.values()].map(({ token, position, attribution, count }) => ({
        token,
        position,
        attribution,
        count,
      }));
      const drivers = all.filter((t) => t.attribution > 0).sort((a, b) => b.attribution - a.attribution);
      const brakes = all.filter((t) => t.attribution < 0).sort((a, b) => a.attribution - b.attribution);
      const nBrakes = Math.min(brakes.length, 3);
      dimension_tokens[dim] = [...drivers.slice(0, topK - nBrakes), ...brakes.slice(0, nBrakes)];
    });

    return { text, ...prediction, dimension_tokens, words_scored: selected.length, words_total: candidates.length };
  }
}

const JOINERS = new Set(["'", "\u2019", "-"]);

/**
 * Regroup tokenizer pieces into the words a reader sees: "don't" stays one
 * word (the tokenizer splits it into don / ' / t), and runs like "!!" or "..."
 * become one unit.
 */
function mergeWords(text, words) {
  const out = [];
  for (const w of words) {
    const prev = out[out.length - 1];
    const touching = prev && prev.end === w.start;
    const prevLast = prev ? text.slice(prev.end - 1, prev.end) : "";
    const joins =
      touching &&
      ((JOINERS.has(w.text) && /[\p{L}\p{N}]$/u.test(prev.text)) ||
        (JOINERS.has(prevLast) && /^[\p{L}\p{N}]/u.test(w.text) && prev.text.length > 1) ||
        (!/[\p{L}\p{N}]/u.test(w.text) && w.text === prevLast));
    if (joins) {
      prev.end = w.end;
      prev.tokenEnd = w.tokenEnd;
      prev.text = text.slice(prev.start, prev.end);
    } else {
      out.push({ ...w });
    }
  }
  return out;
}

/** True when words[i] is the inside of a "[CAPTION]"-style section label. */
function isLabel(words, i) {
  return (
    STRUCTURAL.has(words[i].text.toLowerCase()) &&
    words[i - 1]?.text === "[" &&
    words[i + 1]?.text === "]"
  );
}
