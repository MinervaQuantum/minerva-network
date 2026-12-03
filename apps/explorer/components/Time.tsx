"use client";

import { absoluteTime, timeAgo } from "@/lib/format";
import { useNow } from "@/lib/hooks";

export function Time({ at, absolute = false }: { at: number | null | undefined; absolute?: boolean }) {
  const now = useNow();
  if (!at) return <span className="dim">unknown</span>;
  if (absolute) {
    return (
      <span title={timeAgo(at, now)}>
        {absoluteTime(at)} <span className="dim">({timeAgo(at, now)})</span>
      </span>
    );
  }
  return (
    <time dateTime={new Date(at * 1000).toISOString()} title={absoluteTime(at)}>
      {timeAgo(at, now)}
    </time>
  );
}
