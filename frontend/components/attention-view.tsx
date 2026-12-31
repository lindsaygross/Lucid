"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  DIMENSIONS,
  type DimensionKey,
  type ExplainResult,
  type SingleModelPrediction,
  type TokenAttribution,
} from "@/lib/api";
import { explain } from "@/lib/engine";
import { cn } from "@/lib/utils";

type AttentionViewProps = {
  text: string;
  /** Headline prediction, used for the per-dimension chips. */
  prediction: SingleModelPrediction;
  /** Attributions computed ahead of time (the demo TikToks); skips the live run. */
  precomputed?: Attributions;
};

type Attributions = Pick<ExplainResult, "dimension_tokens" | "words_scored" | "words_total">;

type Loaded = { text: string; data?: Attributions; error?: string; progress: number };

function strongestDimension(prediction: SingleModelPrediction): DimensionKey {
  return DIMENSIONS.reduce((best, d) =>
    prediction.dimension_scores[d.key] > prediction.dimension_scores[best.key] ? d : best,
  ).key;
}

export function AttentionView({ text, prediction, precomputed }: AttentionViewProps) {
  const [loaded, setLoaded] = useState<Loaded>({ text, progress: 0 });
  const [picked, setPicked] = useState<DimensionKey | null>(null);
  const active = picked ?? strongestDimension(prediction);

  useEffect(() => {
    if (precomputed) return;
    let cancelled = false;
    explain(text, 10, (progress) => {
      if (!cancelled) setLoaded((prev) => (prev.data ? prev : { text, progress }));
    })
      .then((data) => {
        if (!cancelled) setLoaded({ text, data, progress: 1 });
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoaded({ text, error: e instanceof Error ? e.message : String(e), progress: 0 });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [text, precomputed]);

  // Ignore results that belong to a previous text.
  const current: Loaded = loaded.text === text ? loaded : { text, progress: 0 };
  const data = precomputed ?? current.data;
  const activeTokens = useMemo(() => data?.dimension_tokens?.[active] ?? [], [data, active]);
  const maxAbs = useMemo(
    () => Math.max(0.0001, ...activeTokens.map((t) => Math.abs(t.attribution))),
    [activeTokens],
  );
  const activeDim = DIMENSIONS.find((d) => d.key === active)!;

  if (current.error) {
    return (
      <div className="rounded-2xl border border-red-500/40 bg-red-500/5 p-4 text-sm text-red-200">
        Couldn&rsquo;t compute the explanation: {current.error}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <header className="flex flex-col gap-1">
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
          why · occlusion · per-dimension word attribution
        </span>
        <p className="text-sm text-zinc-400">
          Each dimension is a separate classifier head on top of DistilBERT. To see what
          drives one, the model re-scores the text with each word blanked out. Words
          whose removal <span className="text-zinc-200">lowers the score</span> are the ones
          pushing it up (positive); words whose removal raises it are holding it down.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {DIMENSIONS.map((d) => {
          const rawScore = prediction.dimension_scores[d.key] ?? 0;
          const dimScore = rawScore >= 0.01 ? rawScore.toFixed(2) : rawScore.toFixed(3);
          const isActive = d.key === active;
          return (
            <button
              key={d.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setPicked(d.key)}
              className={cn(
                "flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60",
                isActive
                  ? "border-white/30 bg-white/10 text-white"
                  : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200",
              )}
              style={
                isActive
                  ? { boxShadow: `inset 0 0 0 1px ${d.color}55, 0 0 14px -6px ${d.color}` }
                  : undefined
              }
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: d.color, boxShadow: `0 0 6px ${d.color}aa` }}
              />
              <span>{d.label}</span>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">{dimScore}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="font-heading text-sm font-semibold uppercase tracking-wider text-white">
            what drives <span style={{ color: activeDim.color }}>{activeDim.label}</span>
          </h3>
          <span className="font-mono text-[10px] text-zinc-500">
            change in logit when the word is removed
          </span>
        </div>

        <p className="text-xs leading-relaxed text-zinc-500">{activeDim.blurb}</p>

        {!data ? (
          <div className="flex flex-col gap-3" role="status" aria-live="polite">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
              <span>re-scoring with each word removed</span>
              <span className="tabular-nums">{Math.round(current.progress * 100)}%</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/5">
              <div
                className="h-full rounded-full bg-white/50 transition-[width] duration-200"
                style={{ width: `${Math.round(current.progress * 100)}%` }}
              />
            </div>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-8 w-full animate-pulse rounded bg-white/5" />
            ))}
          </div>
        ) : activeTokens.length === 0 ? (
          <p className="text-sm text-zinc-500">No words to attribute in this text.</p>
        ) : (
          <>
            <ol className="flex flex-col gap-1.5">
              {activeTokens.map((tok, i) => (
                <TokenRow
                  key={`${active}-${tok.position}-${i}`}
                  token={tok}
                  maxAbs={maxAbs}
                  color={activeDim.color}
                  rank={i + 1}
                />
              ))}
            </ol>
            {data.words_scored < data.words_total && (
              <p className="text-[11px] leading-relaxed text-zinc-500">
                Long text: scored in passages first, then word by word inside the{" "}
                {data.words_scored} words of the passages that moved the model most
                (of {data.words_total}).
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TokenRow({
  token,
  maxAbs,
  color,
  rank,
}: {
  token: TokenAttribution;
  maxAbs: number;
  color: string;
  rank: number;
}) {
  const pct = Math.round((Math.abs(token.attribution) / maxAbs) * 100);
  const pushesToFire = token.attribution > 0;
  return (
    <motion.li
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: 0.02 * rank }}
      className="flex items-center gap-3"
    >
      <span className="w-5 shrink-0 text-right font-mono text-[10px] text-zinc-600 tabular-nums">
        {rank}
      </span>
      <span
        className={cn(
          "w-[104px] shrink-0 truncate rounded px-2 py-1 font-mono text-xs sm:w-[140px]",
          pushesToFire ? "bg-white/5 text-white" : "text-zinc-500",
        )}
        style={
          pushesToFire
            ? {
                boxShadow: `inset 0 -2px 0 0 ${color}`,
              }
            : undefined
        }
      >
        {token.token || "·"}
      </span>
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            "h-full rounded-full",
            pushesToFire ? "" : "opacity-50",
          )}
          style={{
            backgroundColor: pushesToFire ? color : "#525252",
            boxShadow: pushesToFire ? `0 0 10px ${color}88` : undefined,
          }}
        />
      </div>
      <span className="w-[60px] shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-500">
        {pushesToFire ? "+" : ""}
        {token.attribution.toFixed(3)}
      </span>
    </motion.li>
  );
}
