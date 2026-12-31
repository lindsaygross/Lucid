"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { MODEL_SIZE_MB, preloadModel, useModelStatus } from "@/lib/engine";
import { DEMO_RESULTS } from "@/components/live-demo/live-demo";
import { posterUrl } from "@/components/live-demo/tiktok-embed";

type AnalyzerInputProps = {
  onSubmit: (text: string) => void;
  disabled?: boolean;
};

// Invented example posts, so there is something to score in one tap.
const SAMPLES: { label: string; text: string }[] = [
  {
    label: "storytime bait",
    text: "WAIT for it 😱 you won't believe what she said at the end... tag someone who NEEDS to see this!! follow for part 2",
  },
  {
    label: "scarcity pitch",
    text: "only 3 spots left and everyone is switching. most people don't know this yet. last chance before it's too late",
  },
  {
    label: "guilt share",
    text: "if you scroll past this you don't have a heart. 99% of people won't share. prove me wrong",
  },
  {
    label: "plain news",
    text: "The city council voted 5-2 on Tuesday to approve next year's transit budget.",
  },
];

const MAX_CHARS = 6000;

export function AnalyzerInput({ onSubmit, disabled }: AnalyzerInputProps) {
  const [text, setText] = useState("");
  const reduce = useReducedMotion();
  const status = useModelStatus();
  const inputId = useId();
  const hintId = useId();
  const trimmed = text.trim();

  function submit() {
    if (disabled || !trimmed) return;
    onSubmit(trimmed);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submit();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  const modelNote =
    status.status === "ready"
      ? "model loaded · runs on your device"
      : status.status === "downloading"
        ? `loading model · ${
            status.total ? Math.round((status.loaded / status.total) * 100) : 0
          }%`
        : status.status === "starting"
          ? "starting model…"
          : `runs in your browser · one-time ${MODEL_SIZE_MB} MB model download`;

  return (
    <form onSubmit={handleSubmit} className="relative w-full max-w-2xl">
      <label
        htmlFor={inputId}
        className="mb-3 block font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400"
      >
        paste a caption, transcript, or any post
      </label>
      <motion.div
        className="group relative overflow-hidden rounded-2xl border border-white/10 bg-black/60 backdrop-blur-sm focus-within:border-white/30"
        animate={
          reduce
            ? undefined
            : {
                boxShadow: [
                  "0 0 0 0 rgba(168,85,247,0.0), 0 0 24px 0 rgba(168,85,247,0.15)",
                  "0 0 0 0 rgba(236,72,153,0.0), 0 0 40px 0 rgba(236,72,153,0.25)",
                  "0 0 0 0 rgba(6,182,212,0.0), 0 0 32px 0 rgba(6,182,212,0.2)",
                  "0 0 0 0 rgba(168,85,247,0.0), 0 0 24px 0 rgba(168,85,247,0.15)",
                ],
              }
        }
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      >
        <textarea
          id={inputId}
          aria-describedby={hintId}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
          onFocus={preloadModel}
          onKeyDown={handleKeyDown}
          placeholder="Paste the words of a post: the caption, what's said, the on-screen text…"
          className="block w-full resize-none bg-transparent px-5 py-5 text-base text-white placeholder:text-zinc-500 focus:outline-none sm:text-lg"
          rows={4}
          disabled={disabled}
        />
        <div className="flex items-center justify-between gap-3 border-t border-white/5 bg-black/40 p-2 pl-4">
          <span
            id={hintId}
            className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.18em] text-zinc-500"
            aria-live="polite"
          >
            {modelNote}
          </span>
          <Button
            type="submit"
            disabled={disabled || !trimmed}
            className="min-h-[40px] shrink-0 bg-white px-5 text-black hover:bg-white/90 disabled:opacity-40"
          >
            Analyze
          </Button>
        </div>
      </motion.div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
          or try a sample
        </span>
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            disabled={disabled}
            onClick={() => {
              setText(s.text);
              onSubmit(s.text);
            }}
            className="min-h-[36px] rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
          or open a real TikTok
        </span>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {DEMO_RESULTS.map((r) => {
            const poster = posterUrl(r.source_url);
            return (
              <button
                key={r.source_url}
                type="button"
                disabled={disabled}
                onClick={() => onSubmit(r.source_url)}
                aria-label={`Open the breakdown of the TikTok from @${r.uploader}`}
                className="group relative aspect-[9/16] overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] text-left transition-colors hover:border-white/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
              >
                {poster && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={poster}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                )}
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-2.5 pt-8">
                  <span className="truncate text-[11px] font-medium text-white">@{r.uploader}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-300">
                    score {Math.round(r.scroll_trap_score)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </form>
  );
}
