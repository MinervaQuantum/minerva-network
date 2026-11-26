import { ArtPanel, type BackgroundName } from "@/components/brand/Art";

export function PageHeader({
  eyebrow,
  title,
  lede,
  art,
  artCaption,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  art?: BackgroundName;
  artCaption?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="wrap pt-36 pb-16 md:pt-44 md:pb-20">
      <div className={art ? "grid gap-10 lg:grid-cols-12 lg:items-end" : undefined}>
        <div className={art ? "lg:col-span-7" : undefined}>
          <p className="eyebrow reveal reveal-1">{eyebrow}</p>
          <h1 className="reveal reveal-2 mt-4 max-w-[22ch] text-[clamp(32px,4.5vw,60px)]">{title}</h1>
          {lede ? <p className="lede reveal reveal-3 mt-8">{lede}</p> : null}
          {children ? <div className="reveal reveal-4 mt-8">{children}</div> : null}
        </div>
        {art ? (
          <div className="reveal reveal-3 lg:col-span-5">
            <ArtPanel name={art} caption={artCaption} priority aspect="aspect-[4/3]" />
          </div>
        ) : null}
      </div>
    </header>
  );
}
