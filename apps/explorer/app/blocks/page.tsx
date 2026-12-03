"use client";

import { endpoints } from "@/lib/api";
import { usePaged } from "@/lib/hooks";
import { BlockTable } from "@/components/Tables";
import { ErrorNote, PageHead, TableFoot } from "@/components/Ui";

export default function BlocksPage() {
  const page = usePaged((cursor) => endpoints.blocks(25, cursor), []);
  return (
    <>
      <PageHead eyebrow="Blocks" title="Blocks" lede="Mined blocks, newest first. Burned is the 70 % share of the base fee that leaves the supply; the other 30 % goes to the miner." />
      <ErrorNote error={page.error && page.items.length === 0 ? page.error : null} what="blocks" />
      <div className="ex-tablewrap">
        {page.loading && page.items.length === 0 ? <div className="ex-empty">Loading blocks…</div> : <BlockTable items={page.items} />}
        <TableFoot shown={page.items.length} total={page.total} done={page.done} loading={page.loading} onMore={() => void page.loadMore()} error={page.items.length ? page.error : null} />
      </div>
    </>
  );
}
