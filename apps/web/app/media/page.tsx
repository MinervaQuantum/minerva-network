import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { Film } from "@/components/brand/Film";

export const metadata: Metadata = {
  title: "Media and brand assets",
  description: "Minerva brand film, short clips, banners and logo files for press and community use.",
};

const SHORTS = [
  { src: "/brand/video/your-control.mp4", poster: "/brand/video/poster-your-control.webp", title: "Your control", duration: "0:10" },
  { src: "/brand/video/minerva-identity.mp4", poster: "/brand/video/poster-minerva-identity.webp", title: "Minerva identity", duration: "0:10" },
  { src: "/brand/video/two-networks.mp4", poster: "/brand/video/poster-two-networks.webp", title: "Two networks", duration: "0:10" },
  { src: "/brand/video/shared-power.mp4", poster: "/brand/video/poster-shared-power.webp", title: "Shared power", duration: "0:10" },
  { src: "/brand/video/build-beyond.mp4", poster: "/brand/video/poster-build-beyond.webp", title: "Build beyond", duration: "0:10" },
];

const BANNERS = [
  ["minerva-wordmark", "Minerva wordmark with the emblem"],
  ["minerva-simple", "Minerva, under a stone arch"],
  ["pantheon-dome", "Minerva, inside a coffered dome"],
  ["imperial-columns", "Minerva, between columns"],
  ["trajan-column", "Minerva, proof of work carved in stone"],
  ["roman-foundations", "Decentralization that endures"],
  ["carved-capital", "The next era of proof of work"],
  ["coffer-study", "Mining the post-quantum future"],
  ["colosseum", "Built to outlast the quantum age"],
  ["imperial-alpha", "Proof of work, built for what's next"],
] as const;

const LOGOS = [
  { file: "minerva-emblem.png", label: "Emblem (seal)", note: "1500 × 1500, transparent" },
  { file: "minerva-symbol.png", label: "Symbol (simplified mark)", note: "973 × 1500, transparent" },
  { file: "minerva-lockup-horizontal.png", label: "Horizontal lockup", note: "1500 × 384, transparent" },
  { file: "minerva-lockup-vertical.png", label: "Vertical lockup", note: "1500 × 1387, transparent" },
  { file: "minerva-avatar.png", label: "Avatar", note: "1500 × 1500, navy field" },
];

export default function MediaPage() {
  return (
    <>
      <PageHeader
        eyebrow="Media"
        title="Brand assets"
        lede="Films, banners and logo files for press, community pages and integrations. Use the emblem unmodified; use the symbol rather than a crop at small sizes."
        art="minerva-explorer"
        artCaption="Oculus"
      />

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Brand film</h2>
        <div className="mt-6">
          <Film src="/brand/video/minerva-film.mp4" poster="/brand/video/poster-minerva-film.webp" title="Minerva" duration="0:45" />
        </div>
        <h2 className="eyebrow mt-14">Short clips</h2>
        <ul className="mt-6 grid gap-5 md:grid-cols-3">
          {SHORTS.map((s) => (
            <li key={s.src}>
              <Film {...s} />
            </li>
          ))}
        </ul>
        <p className="mono mt-4 text-[12px] text-ink-2">
          Technical claims on this site are made only where the{" "}
          <a href="/core-v1/" className="link">
            verification status
          </a>{" "}
          supports them.
        </p>
      </section>

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Banners</h2>
        <ul className="mt-6 grid gap-5 md:grid-cols-2">
          {BANNERS.map(([slug, alt]) => (
            <li key={slug} className="overflow-hidden rounded-[4px] border border-line">
              <a href={`/brand/banners/${slug}-1500.webp`} rel="noreferrer noopener">
                <img src={`/brand/banners/${slug}-1500.webp`} alt={alt} width={1500} height={500} loading="lazy" decoding="async" className="h-auto w-full" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Marks</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Original PNG files. Midnight navy #06071A and pale lavender #E1E5FB are the brand colours;
            everything else on this site is a supporting tone.
          </p>
        </div>
        <ul className="lg:col-span-8 grid gap-4 sm:grid-cols-2">
          {LOGOS.map((logo) => (
            <li key={logo.file} className="panel flex items-center gap-5 p-4">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[3px] bg-navy">
                <img src={`/brand/press/${logo.file}`} alt="" className="max-h-16 max-w-16 object-contain" loading="lazy" decoding="async" />
              </span>
              <span className="min-w-0">
                <a href={`/brand/press/${logo.file}`} className="link font-display text-[16px]" download>
                  {logo.label}
                </a>
                <span className="mono mt-1 block text-[11px] text-ink-2">{logo.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
