// Naive baseline: keyword rules, no learning. A line-for-line port of
// backend/inference/naive.py so the browser shows the same baseline the
// evaluation in the report used.

import type { DimensionKey, SingleModelPrediction } from "@/lib/api";

const DIMENSION_KEYS: DimensionKey[] = [
  "outrage_bait",
  "fomo_trigger",
  "engagement_bait",
  "emotional_manipulation",
  "curiosity_gap",
  "dopamine_design",
];

const TRIGGER_PATTERNS: Record<DimensionKey, RegExp[]> = {
  outrage_bait: [
    /\bdisgusting\b/i, /\bevil\b/i, /\bshameful\b/i, /\bbetrayal\b/i,
    /\boutrageous\b/i, /\bunbelievable\b/i, /\bcan'?t believe\b/i,
    /\binfuriating\b/i, /\bhow dare\b/i, /\byou won'?t believe what\b/i,
  ],
  fomo_trigger: [
    /\bonly \d+ (left|spots|remaining)\b/i, /\blast chance\b/i,
    /\beveryone is (doing|switching|using)\b/i, /\bmost people don'?t know\b/i,
    /\bhurry\b/i, /\bdon'?t be (left|the last)\b/i, /\bmissing out\b/i,
    /\bwhile supplies last\b/i, /\bbefore it'?s too late\b/i,
  ],
  engagement_bait: [
    /\btag (a|someone|your) (friend|person)\b/i, /\bcomment (yes|below|if)\b/i,
    /\bshare (if|this|to)\b/i, /\bfollow for (part|more)\b/i,
    /\bdouble tap if\b/i, /\blike if\b/i, /\bsave this\b/i,
    /\bduet this\b/i, /\bstitch this\b/i,
  ],
  emotional_manipulation: [
    /\bif you scroll past\b/i, /\b99% (of people|will)\b/i,
    /\byou don'?t (care|have a heart)\b/i, /\bwhat kind of person\b/i,
    /\bprove you\b/i, /\bonly real ones\b/i, /\bprove me wrong\b/i,
    /\bshare to (your story|honor)\b/i,
  ],
  curiosity_gap: [
    /\bwait (for it|till the end|until)\b/i, /\byou won'?t believe\b/i,
    /\bthe reason (why|is|will)\b/i, /\bthis is why\b/i,
    /\bshook\b/i, /\bshocking\b/i, /\bthe one thing\b/i,
    /\bnumber \d+ (will|is)\b/i, /\b\.\.\.and then\b/i,
    /\bwhat happens next\b/i,
  ],
  dopamine_design: [/!{2,}/, /\?{2,}/, /\.{3,}/],
};

const MAX_TRIGGERS_FOR_FULL_SCORE: Record<DimensionKey, number> = {
  outrage_bait: 2,
  fomo_trigger: 2,
  engagement_bait: 2,
  emotional_manipulation: 2,
  curiosity_gap: 2,
  dopamine_design: 3,
};

function dopamineSurfaceScore(text: string): number {
  let bonus = 0;
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length) {
    const caps = letters.filter((c) => /\p{Lu}/u.test(c)).length / letters.length;
    if (caps > 0.3) bonus += 1;
    if (caps > 0.6) bonus += 1;
  }
  let emoji = 0;
  for (const ch of text) if ((ch.codePointAt(0) ?? 0) > 0x1f000) emoji += 1;
  if (emoji >= 3) bonus += 1;
  if (emoji >= 6) bonus += 1;
  return bonus;
}

export function naivePredict(text: string): SingleModelPrediction {
  const dimension_scores = {} as Record<DimensionKey, number>;
  const dimension_present = {} as Record<DimensionKey, boolean>;
  let sum = 0;
  for (const dim of DIMENSION_KEYS) {
    let hits = TRIGGER_PATTERNS[dim].filter((p) => p.test(text)).length;
    if (dim === "dopamine_design") hits += dopamineSurfaceScore(text);
    const score = Math.min(1, hits / MAX_TRIGGERS_FOR_FULL_SCORE[dim]);
    dimension_scores[dim] = score;
    dimension_present[dim] = score >= 0.5;
    sum += score;
  }
  return {
    scroll_trap_score: Math.round((100 * sum) / DIMENSION_KEYS.length),
    dimension_scores,
    dimension_present,
  };
}
