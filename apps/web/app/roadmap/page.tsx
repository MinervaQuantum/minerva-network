import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/cn";
import {
  CHANGELOG_URL,
  CHANGES,
  HORIZONS,
  longDate,
  NOT_PROMISED,
  RELATED,
  ROADMAP_UPDATED,
  SHIPPED,
  STAGES,
  UPGRADES,
  itemsIn,
  type Horizon,
  type RoadmapItem,
  type StageState,
} from "@/lib/roadmap";
import { MAINNET, TESTNET } from "@/lib/site";

export const metadata: Metadata = {
  title: "Roadmap",
  description:
    "What is live on Minerva, what is in hand and what follows, in order and without dates. Shipped items link to evidence; work in hand or next says what done means.",
};

const STAGE_BOX: Record<StageState, string> = {
  done: "border border-navy bg-navy text-pale",
  current: "border-2 border-navy bg-white text-navy",
  next: "border border-dashed border-pale-ink-2 text-pale-ink-2",
  later: "border border-dashed border-pale-ink-2 text-pale-ink-2",
};

export default function RoadmapPage() {
  const now = itemsIn("now");
  const counts: Record<"shipped" | Horizon, number> = {
    shipped: SHIPPED.length,
    now: now.length,
    next: itemsIn("next").length,
    later: itemsIn("later").length,
  };
  const nextUpgrade = UPGRADES.scheduled[0];

  return (
    <>
      <PageHeader
        eyebrow={`Roadmap · updated ${longDate(ROADMAP_UPDATED)}`}
        title="What is live, what is in hand, and what follows"
        lede={`Mainnet has been live since ${longDate(MAINNET.launchedOn)}. This page lists the work in order and, for everything in hand or next, says what done means. It carries no dates for anything that is not scheduled.`}
        art="open-mining"
        artCaption={`Open mining · chain ${MAINNET.chainId}`}
      >
        <dl className="grid gap-x-10 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Mainnet since" value={MAINNET.launchedOn} />
          <Fact label="Next upgrade" value={nextUpgrade ? `${nextUpgrade.name} · block ${nextUpgrade.block}` : "none scheduled"} />
          <Fact label="In progress" value={`${counts.now} items`} />
          <Fact label="Updated" value={ROADMAP_UPDATED} />
        </dl>
      </PageHeader>

      <section id="stages" aria-labelledby="stages-heading" className="pale scroll-mt-24">
        <div className="wrap py-16 md:py-20">
          <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2">
            <h2 id="stages-heading" className="eyebrow">
              Where the network stands
            </h2>
            <p className="max-w-[62ch] text-[14px] text-pale-ink-2">
              Five stages, in order. A stage is complete when its items are live and can be checked, not when a date passes.
            </p>
          </div>
          <ol className="mt-10 grid gap-8 md:grid-cols-5 md:gap-0">
            {STAGES.map((stage, i) => (
              <li key={stage.title} className="md:pr-6">
                <div className="flex items-center gap-3">
                  <span
                    className={cn("mono flex h-8 w-8 shrink-0 items-center justify-center text-[13px]", STAGE_BOX[stage.state])}
                    aria-hidden="true"
                  >
                    {stage.n}
                  </span>
                  {i < STAGES.length - 1 ? (
                    <span
                      className={cn("hidden flex-1 md:block", stage.state === "done" ? "h-px bg-pale-ink-2" : "h-0 border-t border-dashed border-pale-ink-2")}
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
                <p className={cn("eyebrow mt-5", stage.state === "current" && "font-semibold")}>{stage.label}</p>
                <h3 className="mt-1 font-display text-[20px]">{stage.title}</h3>
                <p className="mt-3 text-[14px] leading-relaxed text-pale-ink-2">{stage.body}</p>
                <p className="mt-4">
                  <a href={`#${stage.anchor}`} className="link arrow mono text-[12px]">
                    {stage.anchor === "shipped" ? (
                      "Shipped log"
                    ) : (
                      <>
                        {counts[stage.anchor]} items<span className="sr-only"> under {HORIZONS[stage.anchor].heading}</span>
                      </>
                    )}
                  </a>
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <HorizonSection horizon="now" />
      <HorizonSection horizon="next" />
      <HorizonSection horizon="later" />

      <section id="upgrades" aria-labelledby="upgrades-heading" className="wrap rule grid gap-10 py-14 scroll-mt-24 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 id="upgrades-heading" className="eyebrow">
            Network upgrades
          </h2>
          <p className="mt-4 max-w-[36ch] text-[14px] text-ink-2">
            For miners and node operators. If this block says none, there is nothing you need to do.
          </p>
        </div>
        <div className="panel p-6 md:p-8 lg:col-span-8">
          {nextUpgrade ? (
            <>
              <p className="font-display text-[clamp(22px,2.2vw,26px)] leading-tight">
                {nextUpgrade.name} activates at block {nextUpgrade.block}.
              </p>
              <p className="mt-3 max-w-[70ch] text-[14px] text-ink-2">Carried by release {nextUpgrade.release}. Update before the block.</p>
            </>
          ) : (
            <p className="font-display text-[clamp(22px,2.2vw,26px)] leading-tight">No network upgrade is scheduled.</p>
          )}
          <p className="mt-3 max-w-[70ch] text-[14px] text-ink-2">{UPGRADES.rule}</p>
          <dl className="mt-5">
            {UPGRADES.facts.map(([label, value]) => (
              <div key={label} className="kv kv-left">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="shipped" aria-labelledby="shipped-heading" className="wrap rule grid gap-10 py-14 scroll-mt-24 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 id="shipped-heading" className="font-display text-[28px]">
            Shipped
          </h2>
          <p className="mt-5 max-w-[36ch] text-[14px] text-ink-2">
            The record since {longDate(TESTNET.relaunchedOn)}, newest first. Every line links to something you can check.
          </p>
          <p className="mt-5">
            <a href={CHANGELOG_URL} className="link arrow text-[14px]" rel="noreferrer noopener">
              Full changelog
            </a>
          </p>
        </div>
        <dl className="border-b border-line lg:col-span-8">
          {SHIPPED.map((entry) => (
            <div
              key={`${entry.date}-${entry.title}`}
              className="grid gap-x-6 gap-y-1 border-t border-line py-4 md:grid-cols-[112px_minmax(0,1fr)_auto] md:items-baseline"
            >
              <dt className="mono text-[13px] text-ink-2">{entry.date}</dt>
              <dd className="font-display text-[16px] leading-snug">{entry.title}</dd>
              <dd className="md:text-right">
                <ProofLink href={entry.proof.href} external={entry.proof.external}>
                  {entry.proof.label}
                </ProofLink>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 className="eyebrow">What this roadmap does not promise</h2>
          <ul className="mt-6 flex flex-col gap-3">
            {NOT_PROMISED.map((item) => (
              <li key={item} className="border-l-2 border-warn pl-4 text-[14px] text-ink-2">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div id="changes" className="scroll-mt-24 lg:col-span-7">
          <h2 className="eyebrow">Changes to this page</h2>
          <p className="mt-4 max-w-[60ch] text-[14px] text-ink-2">
            Every edit to the roadmap is listed here, including items moved back or removed.
          </p>
          <dl className="mt-4 border-b border-line">
            {CHANGES.map((change) => (
              <div key={`${change.date}-${change.text}`} className="grid gap-x-6 gap-y-1 border-t border-line py-3 md:grid-cols-[112px_minmax(0,1fr)] md:items-baseline">
                <dt className="mono text-[13px] text-ink-2">{change.date}</dt>
                <dd className="text-[14px]">{change.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Related</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RELATED.map((card) => (
            <li key={card.href} className="panel p-5">
              {card.external ? (
                <a href={card.href} className="arrow font-display text-[17px]" rel="noreferrer noopener">
                  {card.title}
                </a>
              ) : (
                <Link href={card.href} className="arrow font-display text-[17px]">
                  {card.title}
                </Link>
              )}
              <p className="mt-1 text-[13px] text-ink-2">{card.note}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function HorizonSection({ horizon }: { horizon: Horizon }) {
  const items = itemsIn(horizon);
  const meta = HORIZONS[horizon];
  const later = horizon === "later";
  return (
    <section id={horizon} aria-labelledby={`${horizon}-heading`} className="wrap rule grid gap-10 py-14 scroll-mt-24 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <h2 id={`${horizon}-heading`} className="font-display text-[28px]">
          {meta.heading}
        </h2>
        <p className="mt-5 max-w-[36ch] text-[14px] text-ink-2">{meta.note}</p>
        <p className="eyebrow mt-4 text-ink-3">{items.length} items</p>
      </div>
      {later ? (
        <div className="grid content-start gap-x-10 border-t border-dashed border-line md:grid-cols-2 lg:col-span-8">
          {items.map((item) => (
            <LaterCell key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col border-b border-line lg:col-span-8">
          {items.map((item) => (
            <ItemRow key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

function ItemRow({ item }: { item: RoadmapItem }) {
  return (
    <article id={item.id} className="scroll-mt-24 border-t border-line py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h3 className="font-display text-[19px] leading-tight">{item.title}</h3>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {item.flag ? <Flag>{item.flag}</Flag> : null}
          <TrackTag>{item.track}</TrackTag>
        </span>
      </div>
      <p className="mt-3 max-w-[70ch] text-[14px] text-ink-2">{item.outcome}</p>
      {item.done ? (
        <dl className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-[104px_minmax(0,1fr)] sm:items-baseline">
          <dt className="eyebrow text-ink-3">Done when</dt>
          <dd className="text-[13px] text-ink">{item.done}</dd>
        </dl>
      ) : null}
      {item.link ? (
        <p className="mt-3">
          <ProofLink href={item.link.href} external={item.link.external}>
            {item.link.label}
          </ProofLink>
        </p>
      ) : null}
    </article>
  );
}

function LaterCell({ item }: { item: RoadmapItem }) {
  return (
    <article id={item.id} className="scroll-mt-24 border-b border-dashed border-line py-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {item.flag ? <Flag>{item.flag}</Flag> : null}
        <TrackTag>{item.track}</TrackTag>
      </div>
      <h3 className="mt-2 font-display text-[17px] leading-snug">{item.title}</h3>
      <p className="mt-2 text-[14px] text-ink-2">{item.outcome}</p>
    </article>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <span className="mono inline-flex items-center whitespace-nowrap rounded-[2px] border border-dashed border-ink-3 px-2 py-[3px] text-[11px] uppercase tracking-[0.14em] text-ink-2">
      {children}
    </span>
  );
}

function TrackTag({ children }: { children: React.ReactNode }) {
  return <span className="mono whitespace-nowrap text-[11px] uppercase tracking-[0.16em] text-ink-2">{children}</span>;
}

function ProofLink({ href, external, children }: { href: string; external?: boolean; children: React.ReactNode }) {
  return external ? (
    <a href={href} className="link arrow text-[13px]" rel="noreferrer noopener">
      {children}
    </a>
  ) : (
    <Link href={href} className="link arrow text-[13px]">
      {children}
    </Link>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mono mt-2 text-[13px]">{value}</dd>
    </div>
  );
}
