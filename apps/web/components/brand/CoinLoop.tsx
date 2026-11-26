"use client";

import { useEffect, useRef } from "react";

/** The MRV coin render, looping quietly while visible; a still image under reduced motion. */
export function CoinLoop({ size = 220 }: { size?: number }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) void video.play().catch(() => undefined);
          else video.pause();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      src="/brand/video/coin-spin.webm"
      poster="/brand/emblem-480.png"
      muted
      loop
      playsInline
      preload="metadata"
      width={size}
      height={size}
      className="rounded-full"
      aria-label="The MRV coin, turning"
    />
  );
}
