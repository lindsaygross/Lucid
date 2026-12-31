"use client";

import { useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/engine";

export function extractVideoId(url: string): string | null {
  const match = url.match(/\/video\/(\d+)/);
  return match ? match[1] : null;
}

// Cover frames saved with the site for the demo videos, so a video always has
// a picture even where TikTok's player or image hosts are blocked.
const POSTER_IDS = new Set([
  "7629373125142072589",
  "7626517733709974797",
  "7627919655302155550",
]);

export function posterUrl(sourceUrl: string): string | null {
  const id = extractVideoId(sourceUrl);
  return id && POSTER_IDS.has(id) ? `${BASE_PATH}/thumbs/${id}.jpg` : null;
}

// TikTok's official embed player: one iframe, no third-party script on the
// page, and it never autoplays.
function playerUrl(videoId: string): string {
  const params = new URLSearchParams({
    controls: "1",
    progress_bar: "1",
    play_button: "1",
    volume_control: "1",
    fullscreen_button: "1",
    timestamp: "0",
    music_info: "0",
    description: "0",
    rel: "0",
    native_context_menu: "0",
    closed_caption: "1",
    autoplay: "0",
  });
  return `https://www.tiktok.com/player/v1/${videoId}?${params}`;
}

type TikTokEmbedProps = {
  sourceUrl: string;
  uploader: string;
  label: string;
};

export function TikTokEmbed({ sourceUrl, uploader, label }: TikTokEmbedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const videoId = extractVideoId(sourceUrl);
  const poster = posterUrl(sourceUrl);

  // Only create the iframe once the card is close to the viewport.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !videoId) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          setNear(true);
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [videoId]);

  if (!videoId) {
    return (
      <EmbedFallback sourceUrl={sourceUrl} uploader={uploader} label={label} reason="unavailable" />
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative mx-auto aspect-[9/16] w-full max-w-[340px] overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] md:mx-0"
    >
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt={`Cover frame of the TikTok from @${uploader}`}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        !loaded && (
          <div
            aria-hidden
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center"
          >
            <span className="h-10 w-10 animate-pulse rounded-full bg-white/10" />
            <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
              @{uploader}
            </span>
          </div>
        )
      )}
      {near && (
        <iframe
          src={playerUrl(videoId)}
          title={`TikTok from @${uploader}: ${label}`}
          loading="lazy"
          allow="fullscreen; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 h-full w-full border-0"
        />
      )}
    </div>
  );
}

type EmbedFallbackProps = {
  sourceUrl: string;
  uploader: string;
  label: string;
  reason: "unavailable";
};

function EmbedFallback({ sourceUrl, uploader, label, reason }: EmbedFallbackProps) {
  const caption = "Video unavailable. Open it on TikTok to watch.";
  return (
    <div className="flex aspect-[9/16] w-full max-w-[360px] flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center">
      <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
        video {reason}
      </span>
      <p className="text-[13px] leading-[1.5] text-zinc-300">
        @{uploader}
      </p>
      <p className="max-w-[28ch] text-[12px] leading-[1.5] text-zinc-500">
        {caption}
      </p>
      <a
        href={sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Watch ${label} on TikTok`}
        className="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/20 px-4 py-2 text-[12px] font-medium text-white hover:border-white/40"
      >
        Watch on TikTok
      </a>
    </div>
  );
}
