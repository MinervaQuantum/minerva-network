import type { ReactNode } from "react";

export function Panel({ title, aside, children, className = "" }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ex-panel ${className}`.trim()}>
      {title || aside ? (
        <div className="ex-panel-head">
          {title ? <h2 className="ex-h2">{title}</h2> : <span />}
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function KV({ rows }: { rows: Array<[ReactNode, ReactNode] | null | false | undefined> }) {
  return (
    <dl className="ex-kv">
      {rows
        .filter((row): row is [ReactNode, ReactNode] => Boolean(row))
        .map(([k, v], index) => (
          <Fragment2 key={index} k={k} v={v} />
        ))}
    </dl>
  );
}

function Fragment2({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

export function Tile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div className="ex-tile">
      <span className="ex-label">{label}</span>
      <span className={`ex-tile-value ${tone ?? ""}`.trim()}>{value}</span>
      {sub ? <span className="ex-tile-sub">{sub}</span> : null}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="ex-empty">{children}</div>;
}

export function ErrorNote({ error, what = "this data" }: { error: string | null; what?: string }) {
  if (!error) return null;
  return (
    <div className="ex-note bad" role="alert">
      Could not load {what}: {error}
    </div>
  );
}

export function Tag({ children, tone }: { children: ReactNode; tone?: "accent" | "ok" | "warn" | "bad" }) {
  return <span className={`ex-tag ${tone ?? ""}`.trim()}>{children}</span>;
}

export function Tags({ tags, max = 6 }: { tags: string[]; max?: number }) {
  if (!tags.length) return null;
  const shown = tags.slice(0, max);
  return (
    <span className="ex-tags">
      {shown.map((tag) => (
        <Tag key={tag} tone={tag === "failed" ? "bad" : tag === "pq-tx" || tag.startsWith("pq-") ? "accent" : undefined}>
          {tag}
        </Tag>
      ))}
      {tags.length > max ? <Tag>+{tags.length - max}</Tag> : null}
    </span>
  );
}

export function StatusPill({ success, pending }: { success: boolean | undefined; pending?: boolean }) {
  if (pending) return <span className="ex-pill warn"><i className="ex-dot" /> Pending</span>;
  if (success === undefined) return <span className="ex-pill">Unknown</span>;
  return success ? (
    <span className="ex-pill ok"><i className="ex-dot" /> Success</span>
  ) : (
    <span className="ex-pill bad"><i className="ex-dot" /> Failed</span>
  );
}

export function TypeBadge({ type, label }: { type: number; label: string }) {
  return <span className={`ex-pill ${type === 0x4d ? "accent" : ""}`.trim()}>{label}</span>;
}

export function PageHead({ eyebrow, title, lede, aside }: { eyebrow?: string; title: ReactNode; lede?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="ex-row-between">
      <div className="ex-stack-8" style={{ minWidth: 0 }}>
        {eyebrow ? <span className="ex-eyebrow">{eyebrow}</span> : null}
        <h1 className="ex-h1">{title}</h1>
        {lede ? <p className="ex-lede">{lede}</p> : null}
      </div>
      {aside}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: Array<{ id: T; label: ReactNode }>; active: T; onChange: (id: T) => void }) {
  return (
    <div className="ex-tabs" role="tablist">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={tab.id === active} data-active={tab.id === active || undefined} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function TableFoot({ shown, total, done, loading, onMore, error }: { shown: number; total?: number; done: boolean; loading: boolean; onMore: () => void; error?: string | null }) {
  return (
    <div className="ex-tablefoot">
      <span>
        {error ? <span className="bad">{error}</span> : `Showing ${shown.toLocaleString("en-US")}${total !== undefined ? ` of ${total.toLocaleString("en-US")}` : ""}`}
      </span>
      {!done ? (
        <button type="button" className="ex-btn ghost" onClick={onMore} disabled={loading}>
          {loading ? "Loading…" : "Load older"}
        </button>
      ) : null}
    </div>
  );
}

export function Toggle({ open, onToggle, labels = ["Show", "Hide"] }: { open: boolean; onToggle: () => void; labels?: [string, string] }) {
  return (
    <button type="button" className="ex-link" onClick={onToggle} aria-expanded={open}>
      {open ? labels[1] : labels[0]}
    </button>
  );
}
