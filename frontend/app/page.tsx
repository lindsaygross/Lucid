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
type Problem = { headline: string; body: string; detail?: string };

const CINEMATIC_ENABLED = process.env.NEXT_PUBLIC_CINEMATIC_INTRO !== "false";

/** A bare link with no other words, e.g. a pasted TikTok URL. */
function asLoneUrl(text: string): string | null {
  return /^https?:\/\/\S+$/i.test(text) ? text : null;
}

function videoId(url: string): string | null {
  return url.match(/\/video\/(\d+)/)?.[1] ?? null;
}

const LINK_PROBLEM: Problem = {
  headline: "LUCID can\u2019t open links from here.",
  body: "This site runs entirely in your browser, and a browser isn\u2019t allowed to download a TikTok. Paste the post\u2019s words instead (the caption, or what\u2019s said in it), or open one of the three analyzed TikToks above.",
};

function describeFailure(raw: string): Problem {
  const msg = raw.toLowerCase();
  if (msg.includes("download") || msg.includes("fetch") || msg.includes("network")) {
    return {
      headline: "The model didn\u2019t finish downloading.",
      body: "Check your connection and try again. It only has to download once.",
      detail: raw,
    };
  }
  if (msg.includes("memory") || msg.includes("worker") || msg.includes("wasm")) {
    return {
      headline: "This browser couldn\u2019t start the model.",
      body: "It needs a recent browser with WebAssembly and about 300 MB of free memory. Closing other tabs, or trying on a laptop, usually fixes it.",
      detail: raw,
    };
  }
  return {
    headline: "Something went wrong while scoring that text.",
    body: "Try again. If it keeps happening, reload the page.",
    detail: raw,
  };
}

export default function Home() {
  const cinematic = CINEMATIC_ENABLED;
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const runRef = useRef(0);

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
    try {
      const data = await analyzeText(text);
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
          <div
            role="alert"
            className="w-full max-w-2xl rounded-2xl border border-red-500/40 bg-red-500/5 p-6 text-sm text-red-200"
          >
            <p className="font-medium">{problem.headline}</p>
            <p className="mt-1 text-red-200/90">{problem.body}</p>
            {problem.detail && (
              <details className="mt-3 text-red-300/70">
                <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.22em]">
                  technical detail
                </summary>
                <p className="mt-2 font-mono text-[11px]">{problem.detail}</p>
              </details>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="mt-4 min-h-[36px] rounded-full border border-red-400/40 px-4 py-1.5 text-xs text-red-100 hover:bg-red-500/10"
            >
              back to the analyzer
            </button>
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
