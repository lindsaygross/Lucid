export type DimensionKey =
  | "outrage_bait"
  | "fomo_trigger"
  | "engagement_bait"
  | "emotional_manipulation"
  | "curiosity_gap"
  | "dopamine_design";

// Shared result types. There is no HTTP API any more: the model runs in the
// browser (see lib/engine.ts). The shapes match what the original FastAPI
// backend returned, so results cached from the full video pipeline and
// results computed in the browser render through the same components.

export type AnalysisResult = {
  source_url: string;
  platform: string;
  uploader: string;
  duration_seconds: number;
  caption: string;
  transcript: string;
  overlay_text: string;
  fused_text: string;
  scroll_trap_score: number;
  dimension_scores: Record<DimensionKey, number>;
  dimension_present: Record<DimensionKey, boolean>;
  rewrite: string;
  engagement: {
    likes: number | null;
    views: number | null;
    comments: number | null;
  };
};

export type ModelName = "naive" | "classical" | "deep";

export type SingleModelPrediction = {
  scroll_trap_score: number;
  dimension_scores: Record<DimensionKey, number>;
  dimension_present: Record<DimensionKey, boolean>;
};

export type TokenAttribution = {
  token: string;
  position: number;
  attribution: number;
  count?: number;
};

export type ExplainResult = SingleModelPrediction & {
  text: string;
  dimension_tokens: Record<DimensionKey, TokenAttribution[]>;
  /** Words that got an individual attribution vs. words in the text. */
  words_scored: number;
  words_total: number;
};

export const DIMENSIONS: {
  key: DimensionKey;
  label: string;
  color: string;
  blurb: string;
}[] = [
  {
    key: "outrage_bait",
    label: "Outrage Bait",
    color: "#EF4444",
    blurb:
      "Moralized / tribal framing designed to provoke anger — piggybacks on outrage-sharing research (Crockett 2017; Brady et al. 2017).",
  },
  {
    key: "fomo_trigger",
    label: "FOMO Trigger",
    color: "#F59E0B",
    blurb:
      "Scarcity, urgency, and social-comparison cues weaponized to hijack loss aversion (Przybylski et al. 2013; Cialdini).",
  },
  {
    key: "engagement_bait",
    label: "Engagement Bait",
    color: "#14B8A6",
    blurb:
      "Explicit prompts to tag / comment / share that game the algorithm rather than fuel real discussion (Meta 2017; Munger 2020).",
  },
  {
    key: "emotional_manipulation",
    label: "Emotional Manipulation",
    color: "#EC4899",
    blurb:
      "Guilt, pity, and shame used to pressure compliance instead of argument (Cialdini 1987; Small et al. 2007; Kramer 2014).",
  },
  {
    key: "curiosity_gap",
    label: "Curiosity Gap",
    color: "#A855F7",
    blurb:
      "Deliberately withheld referents that force watch-through to resolve the tension (Loewenstein 1994; Blom & Hansen 2015).",
  },
  {
    key: "dopamine_design",
    label: "Dopamine Design",
    color: "#06B6D4",
    blurb:
      "Surface-level attention hooks — all caps, jump cuts, variable reward pacing (Skinner 1953; Alter 2017; Montag 2019).",
  },
];
