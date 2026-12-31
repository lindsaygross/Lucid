"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { DIMENSIONS, type SingleModelPrediction } from "@/lib/api";
import { naivePredict } from "@/lib/naive";
import { cn } from "@/lib/utils";

type CompareViewProps = {
  text: string;
  /** The fine-tuned model's prediction for this text (the headline result). */
  deep: SingleModelPrediction;
};

// Composite-score mean absolute error on the 100-post human-labelled gold set
// (data/outputs/comparison_gold.json).
const GOLD_MAE = { naive: 11.7, classical: 9.7, deep: 9.1 };

const SHORT_LABEL: Record<string, string> = {
  outrage_bait: "Outrage",
  fomo_trigger: "FOMO",
  engagement_bait: "Engagement",
  emotional_manipulation: "Emotional",
  curiosity_gap: "Curiosity",
  dopamine_design: "Dopamine",
};

export function CompareView({ text, deep }: CompareViewProps) {
  const naive = useMemo(() => naivePredict(text), [text]);

  return (
    <div className="flex w-full flex-col gap-5">
      <header className="flex flex-col gap-1">
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
          side-by-side · baseline vs. fine-tuned model
        </span>
        <p className="text-sm text-zinc-400">
          The same text scored by keyword rules and by the fine-tuned model. Rules only
          fire on exact phrases; the model reads <span className="text-zinc-200">how the post is built</span>.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <ModelCard index={0} label="naive" tag="keyword rules" pred={naive} mae={GOLD_MAE.naive} />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="flex flex-col gap-4 rounded-2xl border border-dashed border-white/10 bg-white/[0.01] p-5"
        >
          <header>
            <h3 className="font-heading text-lg font-semibold text-white">classical</h3>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
              TF-IDF + XGBoost
            </p>
          </header>
          <p className="text-[13px] leading-relaxed text-zinc-400">
            Not run live. This site has no server, and the XGBoost model with its
            feature pipeline needs Python. It was trained and evaluated offline as the
            middle baseline.
          </p>
          <GoldLine mae={GOLD_MAE.classical} />
        </motion.div>
        <ModelCard index={2} label="deep" tag="fine-tuned DistilBERT" pred={deep} mae={GOLD_MAE.deep} />
      </div>
    </div>
  );
}

function GoldLine({ mae }: { mae: number }) {
  return (
    <p className="mt-auto border-t border-white/5 pt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
      gold-set error · <span className="text-zinc-300">{mae.toFixed(1)}</span> pts mae
    </p>
  );
}

function ModelCard({
  index,
  label,
  tag,
  pred,
  mae,
}: {
  index: number;
  label: string;
  tag: string;
  pred: SingleModelPrediction;
  mae: number;
}) {
  const s = Math.round(pred.scroll_trap_score);
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.08 * index }}
      className="flex flex-col gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-5"
    >
      <header className="flex items-baseline justify-between">
        <div>
          <h3 className="font-heading text-lg font-semibold text-white">{label}</h3>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">{tag}</p>
        </div>
        <span
          className={cn(
            "font-heading text-3xl font-semibold tabular-nums",
            s >= 66 ? "text-red-300" : s >= 33 ? "text-amber-300" : "text-emerald-300",
          )}
        >
          {s}
        </span>
      </header>
      <div className="flex flex-col gap-2">
        {DIMENSIONS.map((d) => {
          const p = pred.dimension_scores[d.key] ?? 0;
          return (
            <div key={d.key} className="flex items-center gap-3">
              <span className="w-[88px] shrink-0 text-[11px] text-zinc-400">{SHORT_LABEL[d.key]}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.round(p * 100)}%` }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: d.color, boxShadow: `0 0 8px ${d.color}66` }}
                />
              </div>
              <span className="w-[30px] shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-500">
                {Math.round(p * 100)}
              </span>
            </div>
          );
        })}
      </div>
      <GoldLine mae={mae} />
    </motion.div>
  );
}
