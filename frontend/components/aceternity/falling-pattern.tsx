"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

type Drop = {
  id: number;
  left: number;
  delay: number;
  duration: number;
  char: string;
  color: string;
};

const CHARS = "01░▒▓█";
const DEFAULT_COLORS = ["#EF4444", "#F59E0B", "#14B8A6", "#EC4899", "#A855F7", "#06B6D4"];

type FallingPatternProps = {
  density?: number;
  intensify?: boolean;
  colors?: string[];
  className?: string;
};

export function FallingPattern({
  density = 60,
  intensify = false,
  colors = DEFAULT_COLORS,
  className,
}: FallingPatternProps) {
  // Seeded pseudo-random layout: stable across renders, no effect needed.
  const drops = useMemo<Drop[]>(() => {
    const n = intensify ? density * 2 : density;
    const rand = seeded(n);
    return Array.from({ length: n }).map((_, i) => ({
      id: i,
      left: rand() * 100,
      delay: rand() * 4,
      duration: 3 + rand() * 4,
      char: CHARS[Math.floor(rand() * CHARS.length)],
      color: colors[Math.floor(rand() * colors.length)],
    }));
  }, [density, intensify, colors]);

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {drops.map((d) => (
        <motion.span
          key={d.id}
          className="absolute top-[-10%] font-mono text-xs tracking-widest"
          style={{ left: `${d.left}%`, color: d.color, textShadow: `0 0 6px ${d.color}` }}
          initial={{ y: "-10%", opacity: 0 }}
          animate={{ y: "110%", opacity: [0, 1, 1, 0] }}
          transition={{
            duration: d.duration,
            delay: d.delay,
            repeat: Infinity,
            ease: "linear",
          }}
        >
          {d.char}
        </motion.span>
      ))}
    </div>
  );
}

/** Small deterministic PRNG (mulberry32). */
function seeded(seed: number) {
  let a = seed + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
