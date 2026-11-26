import { cn } from "@/lib/cn";

/** Background renders (text-free, 16:9) from the Minerva graphics set, served as WebP at two widths. */
export const BACKGROUNDS = {
  "bridge-reserves": "A stone reservoir basin in wireframe navy",
  "ethereum-bridge": "A stone bridge over still water",
  "key-rotation": "A carved stone socket with a turning column",
  "liquidity-vault": "Columns rising from water",
  "minerva-explorer": "The oculus of a coffered dome",
  "minerva-sdk": "Interlocking stone blocks on a table",
  "minerva-wallet": "A niche carved into a stone wall",
  "open-mining": "A block cut from a rock face",
  "proof-work": "The base of a fluted column",
  "quantum-runtime": "A stone arcade seen in perspective",
  "quantum-signatures": "A marble floor under grid lines",
  "recovery-kit": "A stone chest, lid ajar",
  "smart-accounts": "A monumental doorway",
  "smart-contracts": "A carved entablature",
  "supply-cap": "A stone wall with a capped pier",
} as const;

export type BackgroundName = keyof typeof BACKGROUNDS;

export function Art({
  name,
  className,
  sizes = "(min-width: 1024px) 50vw, 100vw",
  priority = false,
}: {
  name: BackgroundName;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <img
      src={`/brand/bg/${name}-1600.webp`}
      srcSet={`/brand/bg/${name}-960.webp 960w, /brand/bg/${name}-1600.webp 1600w`}
      sizes={sizes}
      alt={BACKGROUNDS[name]}
      width={1600}
      height={900}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={cn("h-full w-full object-cover", className)}
    />
  );
}

/** A framed art panel: the render, a navy vignette so type stays legible, and a thin rule. */
export function ArtPanel({
  name,
  className,
  caption,
  priority = false,
  aspect = "aspect-[16/10]",
}: {
  name: BackgroundName;
  className?: string;
  caption?: string;
  priority?: boolean;
  aspect?: string;
}) {
  return (
    <figure className={cn("relative overflow-hidden rounded-[4px] border border-line", aspect, className)}>
      <Art name={name} priority={priority} className="absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(180deg, rgba(6,7,26,0) 55%, rgba(6,7,26,0.72) 100%)" }}
        aria-hidden="true"
      />
      {caption ? (
        <figcaption className="eyebrow absolute bottom-4 left-5 right-5 text-ink">{caption}</figcaption>
      ) : null}
    </figure>
  );
}

/** Headline flyers (16:9, text baked in) used as linked cards. */
export function Flyer({ slug, alt, sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw", className }: { slug: string; alt: string; sizes?: string; className?: string }) {
  return (
    <img
      src={`/brand/flyers/${slug}-1200.webp`}
      srcSet={`/brand/flyers/${slug}-720.webp 720w, /brand/flyers/${slug}-1200.webp 1200w`}
      sizes={sizes}
      alt={alt}
      width={1200}
      height={675}
      loading="lazy"
      decoding="async"
      className={cn("h-full w-full object-cover", className)}
    />
  );
}

/** Line icons from the graphics set; `tone` picks the lavender (dark surfaces) or navy (pale surfaces) version. */
export function BrandIcon({ n, tone = "lavender", size = 48, className, label }: { n: number; tone?: "lavender" | "navy"; size?: number; className?: string; label?: string }) {
  return (
    <img
      src={`/brand/icons/${n}-${tone}.png`}
      alt={label ?? ""}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={cn("shrink-0", className)}
    />
  );
}
