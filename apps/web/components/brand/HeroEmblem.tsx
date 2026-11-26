"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { ArchLines } from "@/components/brand/ArchLines";

/** The emblem, enlarged, with a restrained relief and guide lines. It recedes slightly on scroll. */
export function HeroEmblem() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
      gsap.to(el, {
        scale: 0.88,
        y: 48,
        opacity: 0.55,
        ease: "none",
        scrollTrigger: { trigger: el, start: "top 20%", end: "bottom top", scrub: 0.4 },
      });
    });
    ScrollTrigger.refresh();
    return () => mm.revert();
  }, []);

  return (
    <div ref={ref} className="relative mx-auto aspect-square w-full max-w-[560px] will-change-transform">
      <ArchLines className="absolute inset-[-8%] h-[116%] w-[116%]" />
      <div
        className="absolute inset-[8%] rounded-full"
        style={{ background: "radial-gradient(closest-side, rgba(164,155,255,0.10), rgba(164,155,255,0) 72%)" }}
        aria-hidden="true"
      />
      <Image
        src="/brand/emblem.png"
        alt="The Minerva emblem: a helmeted classical figure inside a ring reading Minerva, MRV, post-quantum, proof of work."
        width={1200}
        height={1200}
        priority
        sizes="(min-width: 1024px) 560px, 80vw"
        className="emblem-relief relative h-full w-full"
      />
    </div>
  );
}
