"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { AnalysisResult, ExplainResult } from "@/lib/api";
import { ScoreCounter } from "@/components/score-counter";
import { DimensionBars } from "@/components/dimension-bars";
import { TranscriptHighlight } from "@/components/transcript-highlight";
import { CompareView } from "@/components/compare-view";
import { AttentionView } from "@/components/attention-view";
import { TikTokEmbed } from "@/components/live-demo/tiktok-embed";
import { cn } from "@/lib/utils";
import explanations from "@/components/live-demo/cached/explanations.json";

type Precomputed = Pick<ExplainResult, "dimension_tokens" | "words_scored" | "words_total">;
const EXPLANATIONS = explanations as Record<string, Precomputed>;

type ResultsViewProps = {
  result: AnalysisResult;
  onReset: () => void;
};

type ViewMode = "default" | "compare" | "explain";

function formatMeta(result: AnalysisResult) {
  const bits: string[] = [];
  if (result.uploader) bits.push(`@${result.uploader}`);
  if (result.platform && result.platform !== "text") bits.push(result.platform);
  if (result.duration_seconds) bits.push(`${Math.round(result.duration_seconds)}s`);
  if (result.platform === "text") return "";
  const { likes, views } = result.engagement ?? {};
  if (views) bits.push(`${views.toLocaleString()} views`);
  else if (likes) bits.push(`${likes.toLocaleString()} likes`);
  return bits.join(" · ");
}

export function ResultsView({ result, onReset }: ResultsViewProps) {
  const meta = formatMeta(result);
  const [mode, setMode] = useState<ViewMode>("default");
  const analysisText = result.fused_text || result.caption || "";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
      className="flex w-full flex-col gap-8"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <ScoreCounter value={Math.round(result.scroll_trap_score ?? 0)} />
        {meta && <p className="font-mono text-xs text-zinc-500">{meta}</p>}
        <p className="max-w-[52ch] text-[13px] leading-relaxed text-zinc-500">
          {result.source_url
            ? "Analyzed ahead of time with the full pipeline: video download, Whisper transcript, and on-screen text read from keyframes."
            : "Scored on your device by the fine-tuned DistilBERT. Nothing you pasted left this page."}
        </p>
        <button
          type="button"
          onClick={onReset}
          className="mt-3 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/25 hover:text-white"
        >
          analyze another
        </button>
      </div>

      <ViewSwitcher mode={mode} onChange={setMode} />

      {mode === "default" && !result.source_url && (
        <div className="grid gap-8 lg:grid-cols-[1fr_1.25fr]">
          <DimensionBars result={result} />
          <TranscriptHighlight result={result} />
        </div>
      )}

      {mode === "default" && result.source_url && (
        <div className="flex flex-col gap-8">
          <div className="grid gap-8 md:grid-cols-[minmax(0,320px)_1fr] md:items-start">
            <figure className="flex flex-col gap-3">
              <TikTokEmbed
                sourceUrl={result.source_url}
                uploader={result.uploader}
                label="the analyzed video"
              />
              <a
                href={result.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center self-center rounded-full border border-white/15 px-4 py-2 text-[12px] font-medium text-zinc-200 hover:border-white/30 hover:text-white md:self-start"
              >
                Watch on TikTok
              </a>
            </figure>
            <DimensionBars result={result} />
          </div>
          <TranscriptHighlight result={result} />
        </div>
      )}

      {mode === "compare" && analysisText && <CompareView text={analysisText} deep={result} />}

      {mode === "explain" && analysisText && (
        <AttentionView
          text={analysisText}
          prediction={result}
          precomputed={result.source_url ? EXPLANATIONS[result.source_url] : undefined}
        />
      )}
    </motion.div>
  );
}

type ViewSwitcherProps = {
  mode: ViewMode;
  onChange: (m: ViewMode) => void;
};

const MODES: { key: ViewMode; label: string; hint: string }[] = [
  { key: "default", label: "Breakdown", hint: "per-dimension scores + text" },
  { key: "compare", label: "Compare models", hint: "keyword baseline vs. fine-tuned model" },
  { key: "explain", label: "Why · word attributions", hint: "which words drive each score" },
];

function ViewSwitcher({ mode, onChange }: ViewSwitcherProps) {
  return (
    <div className="flex w-full justify-center">
      <div className="inline-flex flex-wrap justify-center gap-1 rounded-3xl border border-white/10 bg-white/[0.03] p-1">
        {MODES.map((m) => {
          const active = m.key === mode;
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(m.key)}
              className={cn(
                "min-h-[36px] rounded-full px-4 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60",
                active
                  ? "bg-white text-black"
                  : "text-zinc-300 hover:bg-white/5 hover:text-white",
              )}
              title={m.hint}
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
