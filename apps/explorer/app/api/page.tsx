import { readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import { INDEXER_URL, RPC_URL } from "@/lib/config";
import { PageHead } from "@/components/Ui";

export const metadata = { title: "API" };

async function loadDoc() {
  const candidates = [path.resolve(process.cwd(), "../../docs/explorer/indexer-api.md"), path.resolve(process.cwd(), "docs/explorer/indexer-api.md")];
  for (const file of candidates) {
    try {
      return await readFile(file, "utf8");
    } catch {
      // try the next location
    }
  }
  return null;
}

export default async function ApiPage() {
  const md = await loadDoc();
  const html = md ? await marked.parse(md, { gfm: true }) : null;
  return (
    <>
      <PageHead eyebrow="API" title="Indexer API" lede="Everything on this site comes from these JSON endpoints. They are public and unauthenticated." />
      <div className="ex-grid-2">
        <div className="ex-panel">
          <span className="ex-label">Indexer base URL</span>
          <code className="mono break">{INDEXER_URL}</code>
        </div>
        <div className="ex-panel">
          <span className="ex-label">JSON-RPC</span>
          <code className="mono break">{RPC_URL}</code>
        </div>
      </div>
      <pre className="ex-pre">{`curl ${INDEXER_URL}/status\ncurl "${INDEXER_URL}/txs?type=pq&limit=5"`}</pre>
      {html ? <article className="ex-md" dangerouslySetInnerHTML={{ __html: html }} /> : <div className="ex-note warn">The API reference (docs/explorer/indexer-api.md) was not found at build time.</div>}
    </>
  );
}
