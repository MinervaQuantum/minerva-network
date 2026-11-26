"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

/** Click-to-play video with a poster. Nothing loads until the viewer asks for it. */
export function Film({
  src,
  poster,
  title,
  duration,
  aspect = "aspect-video",
  className,
}: {
  src: string;
  poster: string;
  title: string;
  duration: string;
  aspect?: string;
  className?: string;
}) {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className={cn("relative overflow-hidden rounded-[4px] border border-line bg-surface", aspect, className)}>
      {playing ? (
        <video src={src} poster={poster} controls autoPlay playsInline className="absolute inset-0 h-full w-full" aria-label={title} />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group absolute inset-0 h-full w-full text-left"
          aria-label={`Play ${title} (${duration})`}
        >
          <img src={poster} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
          <span
            className="pointer-events-none absolute inset-0"
            style={{ background: "linear-gradient(180deg, rgba(6,7,26,0) 50%, rgba(6,7,26,0.75) 100%)" }}
            aria-hidden="true"
          />
          <span className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
            <span>
              <span className="eyebrow block text-ink">{title}</span>
              <span className="mono mt-1 block text-[11px] text-ink-2">{duration} · plays on request, no autoplay</span>
            </span>
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-ink bg-navy/70 text-ink transition-colors group-hover:bg-ink group-hover:text-navy">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </span>
        </button>
      )}
    </figure>
  );
}
