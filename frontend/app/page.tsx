"use client";

import { useRef, useState } from "react";
import type { AnalysisResult } from "@/lib/api";
import { analyzeText } from "@/lib/engine";
import { AnalyzerInput } from "@/components/analyzer-input";
import { DEMO_RESULTS, LiveDemo } from "@/components/live-demo/live-demo";
import { WaitState } from "@/components/wait-state";
import { ResultsView } from "@/components/results-view";
import { SiteNav } from "@/components/site-nav";
import Link from "next/link";
import { Hero } from "@/components/hero";
import { AtmosphereBackground } from "@/components/cinematic/atmosphere-background";
import { ScrollManifesto } from "@/components/cinematic/scroll-manifesto";
import { AnalyzerFrame } from "@/components/cinematic/analyzer-frame";
import { BackToTop } from "@/components/back-to-top";

type Status = "idle" | "loading" | "done" | "error";
type Problem = { headline: string; body: string; retry: boolean };

const CINEMATIC_ENABLED = process.env.NEXT_PUBLIC_CINEMATIC_INTRO !== "false";

/** A bare link with no other words, e.g. a pasted TikTok URL. */
function asLoneUrl(text: string): string | null {
  return /^https?:\/\/\S+$/i.test(text) ? text : null;
}

function videoId(url: string): string | null {
  return url.match(/\/video\/(\d+)/)?.[1] ?? null;
}

// These are guidance, not alarms: every one leaves the visitor with something
// that works (paste the words, or open a TikTok that is already analyzed).
const LINK_PROBLEM: Problem = {
  headline: "That\u2019s a link. LUCID reads the words.",
  body: "Paste what the post says (its caption, or what\u2019s said in it) and it\u2019s scored right here. Or open one of the TikToks below, already analyzed in full.",
  retry: false,
};

function describeFailure(raw: string): Problem {
  const msg = raw.toLowerCase();
  if (msg.includes("memory") || msg.includes("worker") || msg.includes("wasm")) {
    return {
      headline: "The model needs a little more room on this device.",
      body: "Closing a few tabs usually does it. Meanwhile, the TikToks below are already analyzed and open instantly.",
      retry: true,
    };
  }
  return {
    headline: "The model is still on its way.",
    body: "It downloads once, then stays on your device. Give it another go, or open one of the TikToks below while it loads.",
    retry: true,
  };
}

export default function Home() {
  const cinematic = CINEMATIC_ENABLED;
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const runRef = useRef(0);
  const lastTextRef = useRef("");

  function scrollToAnalyzer() {
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 120);
  }

  function showResult(data: AnalysisResult) {
    runRef.current += 1;
    setProblem(null);
    setResult(data);
    setStatus("done");
    scrollToAnalyzer();
  }

  async function handleAnalyze(text: string) {
    const run = ++runRef.current;
    const url = asLoneUrl(text);
    if (url) {
      const id = videoId(url);
      const cached = id ? DEMO_RESULTS.find((r) => videoId(r.source_url) === id) : undefined;
      if (cached) {
        showResult(cached);
      } else {
        setResult(null);
        setProblem(LINK_PROBLEM);
        setStatus("error");
        scrollToAnalyzer();
      }
      return;
    }

    setStatus("loading");
    setProblem(null);
    setResult(null);
    scrollToAnalyzer();
    lastTextRef.current = text;
    try {
      // One quiet second attempt covers a dropped connection mid-download.
      const data = await analyzeText(text).catch(() => analyzeText(text));
      if (run !== runRef.current) return;
      setResult(data);
      setStatus("done");
    } catch (e) {
      if (run !== runRef.current) return;
      setProblem(describeFailure(e instanceof Error ? e.message : String(e)));
      setStatus("error");
    }
  }

  function handleReset() {
    runRef.current += 1;
    setStatus("idle");
    setResult(null);
    setProblem(null);
  }

  return (
    <main className="relative flex min-h-screen w-full flex-col text-white">
      {cinematic && (
        <a
          href="#analyzer"
          className="sr-only z-50 focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:rounded-md focus:border focus:border-white/30 focus:bg-black/90 focus:px-4 focus:py-2 focus:font-mono focus:text-[11px] focus:uppercase focus:tracking-[0.24em] focus:text-white"
        >
          skip to analyzer
        </a>
      )}
      {cinematic && <AtmosphereBackground />}
      <div className="absolute inset-x-0 top-0 z-30">
        <SiteNav current="home" />
      </div>
      <Hero />

      {cinematic && <ScrollManifesto />}

      <AnalyzerFrame cinematic={cinematic} sectionRef={resultsRef}>
        {status === "idle" && (
          <div className="flex w-full flex-col items-center gap-12">
            {cinematic && <LiveDemo onOpen={showResult} />}
            {cinematic && (
              <header className="mt-10 flex w-full flex-col items-center gap-3 border-t border-white/5 pt-16 text-center sm:mt-14 sm:pt-20">
                <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-zinc-500 sm:text-[11px]">
                  your turn
                </span>
                <p className="max-w-[46ch] font-heading text-[20px] font-semibold leading-[1.3] text-white sm:text-[24px]">
                  Pick a post. See how it&rsquo;s engineered.
                </p>
              </header>
            )}
            <AnalyzerInput onSubmit={handleAnalyze} />
            <Link
              href="/about"
              className="rounded-sm font-mono text-[11px] uppercase tracking-[0.28em] text-zinc-500 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/60"
            >
              new here? read the about page ↗
            </Link>
          </div>
        )}

        {status === "loading" && <WaitState />}

        {status === "error" && problem && (
          <div className="flex w-full flex-col items-center gap-8">
            <div
              role="status"
              className="w-full max-w-2xl rounded-2xl border border-white/10 bg-white/[0.03] p-6"
            >
              <p className="font-heading text-[18px] font-semibold text-white">{problem.headline}</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{problem.body}</p>
              {problem.retry && (
                <button
                  type="button"
                  onClick={() => handleAnalyze(lastTextRef.current)}
                  className="mt-4 min-h-[40px] rounded-full bg-white px-5 py-2 text-sm font-medium text-black hover:bg-white/90"
                >
                  Try again
                </button>
              )}
            </div>
            <AnalyzerInput onSubmit={handleAnalyze} />
          </div>
        )}

        {status === "done" && result && (
          <ResultsView result={result} onReset={handleReset} />
        )}
      </AnalyzerFrame>

      <Footer />
      <BackToTop />
    </main>
  );
}

function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/5 bg-black px-4 py-8 text-center sm:px-8">
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-2 text-[12px] text-zinc-500">
        <p>
          LUCID is a research / education tool. Scores are statistical estimates based on a
          rubric grounded in peer-reviewed behavioral research, not a measurement of intent.
        </p>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.22em]">
          <span>
            Built by{" "}
            <a
              href="https://www.linkedin.com/in/lindsay-gross1/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-zinc-400 underline decoration-white/20 decoration-dotted underline-offset-4 transition-colors hover:decoration-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/60"
            >
              Lindsay Gross
            </a>{" "}
            · 2026
          </span>
          <span className="text-zinc-700" aria-hidden="true">·</span>
          <a
            href="https://github.com/lindsaygross/Lucid"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm text-zinc-400 underline decoration-white/20 decoration-dotted underline-offset-4 transition-colors hover:decoration-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/60"
          >
            source on github
          </a>
        </p>
      </div>
    </footer>
  );
}
