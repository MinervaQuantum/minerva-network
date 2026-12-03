import { CopyButton } from "./Hash";
import { BRIDGE_URL, MRV_TOKEN, SOCIAL } from "@/lib/config";

export function XIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

/** Icon link to the project's X account (navigation). */
export function XLink({ compact = false }: { compact?: boolean }) {
  return (
    <a href={SOCIAL.x} className="ex-x-link" target="_blank" rel="noopener noreferrer" aria-label="Minerva on X" title="Minerva on X">
      <XIcon size={compact ? 14 : 16} />
      {compact ? null : <span>X</span>}
    </a>
  );
}

/** The MRV ERC-20 contract on Robinhood Chain, with copy and outbound links. */
export function TokenStrip({ full = false }: { full?: boolean }) {
  const shown = full ? MRV_TOKEN.address : `${MRV_TOKEN.address.slice(0, 10)}…${MRV_TOKEN.address.slice(-8)}`;
  return (
    <div className={`ex-token-strip${full ? " full" : ""}`}>
      <span className="ex-token-strip-label">
        {MRV_TOKEN.symbol} ERC-20 · {MRV_TOKEN.chain} ({MRV_TOKEN.chainId})
      </span>
      <span className="ex-token-strip-addr">
        <a href={MRV_TOKEN.explorerUrl} className="mono" target="_blank" rel="noopener noreferrer" title={MRV_TOKEN.address}>
          {shown}
        </a>
        <CopyButton value={MRV_TOKEN.address} label="Copy contract address" />
      </span>
      <span className="ex-token-strip-links">
        <a href={MRV_TOKEN.explorerUrl} target="_blank" rel="noopener noreferrer">Blockscout</a>
        <a href={MRV_TOKEN.chartUrl} target="_blank" rel="noopener noreferrer">Dexscreener</a>
        <a href={BRIDGE_URL}>Bridge</a>
      </span>
    </div>
  );
}

/** "Check on Blockscout" for a block, transaction, address or token: the independent second reader. */
export function BlockscoutLink({ kind, id }: { kind: "block" | "tx" | "address" | "token"; id: string | number }) {
  return (
    <a className="ex-btn ghost ex-blockscout" href={`${SOCIAL.blockscout}/${kind}/${id}`} target="_blank" rel="noopener noreferrer" title="Open the same page on the independent Blockscout instance">
      Blockscout ↗
    </a>
  );
}
