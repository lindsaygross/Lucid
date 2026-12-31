"use client";

// Main-thread client for the in-browser model. The fine-tuned DistilBERT runs
// in a Web Worker (public/lucid/worker.mjs) via onnxruntime-web; this module
// starts it on demand, tracks download progress, and exposes promise-based
// predict / explain calls.

import { useSyncExternalStore } from "react";
import type { AnalysisResult, ExplainResult, SingleModelPrediction } from "@/lib/api";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const MODEL_SIZE_MB = 74;

export type ModelStatus =
  | { status: "idle" }
  | { status: "downloading"; loaded: number; total: number }
  | { status: "starting" }
  | { status: "ready" }
  | { status: "error"; message: string };

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  onProgress?: (fraction: number) => void;
};

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let modelStatus: ModelStatus = { status: "idle" };
const listeners = new Set<() => void>();
const IDLE: ModelStatus = { status: "idle" };

function setStatus(next: ModelStatus) {
  modelStatus = next;
  listeners.forEach((l) => l());
}

function failAll(message: string) {
  for (const p of pending.values()) p.reject(new Error(message));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  if (typeof Worker === "undefined") throw new Error("This browser does not support Web Workers.");
  const w = new Worker(`${BASE_PATH}/lucid/worker.mjs`, { type: "module" });
  w.onmessage = (event: MessageEvent) => {
    const msg = event.data;
    if (msg.type === "status") {
      if (msg.status === "downloading") {
        setStatus({ status: "downloading", loaded: msg.loaded, total: msg.total });
      } else if (msg.status === "error") {
        setStatus({ status: "error", message: msg.message });
      } else {
        setStatus({ status: msg.status });
      }
    } else if (msg.type === "progress") {
      pending.get(msg.id)?.onProgress?.(msg.fraction);
    } else if (msg.type === "result") {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error));
      else p.resolve(msg.result);
    }
  };
  w.onerror = (event) => {
    const message = event.message || "The model worker failed to start.";
    setStatus({ status: "error", message });
    failAll(message);
    w.terminate();
    worker = null;
  };
  worker = w;
  return w;
}

function request<T>(
  type: "load" | "predict" | "explain",
  payload: { text?: string; topK?: number } = {},
  onProgress?: (fraction: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let w: Worker;
    try {
      w = getWorker();
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    const id = nextId++;
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress });
    w.postMessage({ id, type, ...payload });
  });
}

/** Start downloading the model in the background (e.g. when the input is focused). */
export function preloadModel(): void {
  if (modelStatus.status !== "idle" && modelStatus.status !== "error") return;
  request("load").catch(() => {});
}

export function useModelStatus(): ModelStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => modelStatus,
    () => IDLE,
  );
}

export function predict(text: string): Promise<SingleModelPrediction> {
  return request<SingleModelPrediction>("predict", { text });
}

const explainCache = new Map<string, ExplainResult>();

export async function explain(
  text: string,
  topK = 10,
  onProgress?: (fraction: number) => void,
): Promise<ExplainResult> {
  const hit = explainCache.get(text);
  if (hit) return hit;
  const result = await request<ExplainResult>("explain", { text, topK }, onProgress);
  explainCache.set(text, result);
  return result;
}

/** Score pasted text with the in-browser model, shaped like a full analysis. */
export async function analyzeText(text: string): Promise<AnalysisResult> {
  const prediction = await predict(text);
  return {
    source_url: "",
    platform: "text",
    uploader: "",
    duration_seconds: 0,
    caption: text,
    transcript: "",
    overlay_text: "",
    fused_text: text,
    ...prediction,
    rewrite: "",
    engagement: { likes: null, views: null, comments: null },
  };
}
