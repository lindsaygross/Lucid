"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FallingPattern } from "@/components/aceternity/falling-pattern";
import { MODEL_SIZE_MB, useModelStatus } from "@/lib/engine";

export function WaitState() {
  const status = useModelStatus();

  const downloading = status.status === "downloading";
  const fraction = downloading && status.total ? status.loaded / status.total : 0;
  const phase = downloading
    ? "Loading the model…"
    : status.status === "ready"
      ? "Measuring the trap…"
      : "Waking the model…";

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex min-h-[40vh] w-full items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-black px-6 py-16"
    >
      <FallingPattern density={80} intensify />
      <div className="relative z-10 flex flex-col items-center gap-6 text-center">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-500 opacity-70" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-purple-400" />
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.28em] text-zinc-400">
            lucid is reading
          </span>
        </div>
        <AnimatePresence mode="wait">
          <motion.p
            key={phase}
            initial={{ y: 18, opacity: 0, filter: "blur(8px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -18, opacity: 0, filter: "blur(8px)" }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="text-balance text-2xl font-light text-white sm:text-4xl"
          >
            {phase}
          </motion.p>
        </AnimatePresence>
        {downloading && (
          <div className="flex w-full max-w-xs flex-col gap-2">
            <div
              className="h-1 w-full overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-label="Model download"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(fraction * 100)}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-purple-300 to-pink-300 transition-[width] duration-150"
                style={{ width: `${Math.round(fraction * 100)}%` }}
              />
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500 tabular-nums">
              {(status.loaded / 1e6).toFixed(0)} / {MODEL_SIZE_MB} MB
            </span>
          </div>
        )}
        <p className="max-w-md text-sm text-zinc-500">
          The classifier runs on your device, so your text never leaves this page. The
          first run downloads the model once; after that it&rsquo;s instant.
        </p>
      </div>
    </div>
  );
}
