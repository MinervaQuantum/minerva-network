import { readFileSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";

export type DocGroup = "Network" | "Protocol" | "Build" | "Security" | "Bridge" | "Releases";

export interface DocEntry {
  slug: string;
  title: string;
  group: DocGroup;
  summary: string;
  /** Path relative to the repository root. */
  file: string;
}

const ROOT = path.resolve(process.cwd(), "../../..");

export const DOCS: DocEntry[] = [
  { slug: "mainnet-config", title: "Minerva mainnet: genesis, bootnodes, endpoints", group: "Network", summary: "Chain id 77139, genesis hash, the two bootnode enodes, genesis allocations, public RPC and relayer, and how to join as a peer.", file: "network/clients/minerva-node/config/minerva-mainnet/README.md" },
  { slug: "testnet-config", title: "Minerva testnet: genesis, bootnode, endpoints", group: "Network", summary: "Chain id 77138, genesis hash, bootnode enode, public RPC, faucet and relayer, and how to join as a peer.", file: "network/clients/minerva-node/config/minerva-testnet/README.md" },
  { slug: "testnet-launch", title: "Testnet launch runbook", group: "Network", summary: "How a Minerva testnet is frozen, launched and checked: genesis, launch material, preflight, node image, doctor.", file: "network/docs/testnet/minerva-launch.md" },
  { slug: "run-devnet", title: "Run a local devnet", group: "Network", summary: "Build the node, start the devnet, run the smoke chain and the services.", file: "network/docs/devnet/run-devnet.md" },
  { slug: "architecture", title: "Architecture overview", group: "Protocol", summary: "Node, precompile, system contracts, services, and the No EOA anywhere rule.", file: "network/docs/architecture/overview.md" },
  { slug: "pq-native-transaction-layer", title: "PQ-native transaction layer", group: "Protocol", summary: "MinervaPQTxV1, sender and address rule, node responsibilities, account control and device keys.", file: "network/docs/architecture/pq-native-transaction-layer.md" },
  { slug: "precompile-adapter", title: "ML-DSA-65 precompile", group: "Protocol", summary: "The verifier precompile at 0x…4D00: ABI, activation and tests.", file: "network/docs/devnet/coregeth-precompile-adapter.md" },
  { slug: "pq-networking", title: "PQ node identity and transport (design)", group: "Protocol", summary: "Design for post-quantum node identity and hybrid transport; not implemented.", file: "network/docs/architecture/pq-networking.md" },
  { slug: "supply-statement", title: "Supply statement", group: "Protocol", summary: "Issuance schedule, fee split, genesis allocations and the migration reserve, reconciled from code.", file: "docs/05-supply-statement.md" },
  { slug: "sdk", title: "@minervaquantum/sdk", group: "Build", summary: "TypeScript SDK: client, PQ accounts, balances, native transactions.", file: "network/packages/sdk/README.md" },
  { slug: "pq-native-tx", title: "@minervaquantum/pq-native-tx", group: "Build", summary: "The MinervaPQTxV1 encoder and signer, ML-DSA-65 key handling, release signing.", file: "network/packages/pq-native-tx/README.md" },
  { slug: "threat-model", title: "Threat model", group: "Security", summary: "The exact claim, protected assets, adversary model and what is not claimed.", file: "network/docs/security/threat-model.md" },
  { slug: "coverage-matrix", title: "Quantum-readiness coverage matrix", group: "Security", summary: "Surface by surface: ECDSA break impact, PQ control, current proof and claim status.", file: "network/docs/quantum-readiness/coverage-matrix.md" },
  { slug: "admin-control-inventory", title: "Admin control inventory", group: "Security", summary: "Every privileged control surface and its signer mode.", file: "network/docs/security/admin-control-inventory.md" },
  { slug: "sphincs-minus-track", title: "SPHINCS- research track", group: "Security", summary: "Hash-based fallback research; not consensus code.", file: "network/docs/quantum-readiness/sphincs-minus-track.md" },
  { slug: "bridge-architecture", title: "Bridge architecture", group: "Bridge", summary: "Liquidity-backed bridge between Ethereum MRV and native MRV; components and model.", file: "bridge/docs/architecture.md" },
  { slug: "bridge-security-assumptions", title: "Bridge security assumptions", group: "Bridge", summary: "Releases verified on both chains, cancellation by evidence, ledgers and invariants.", file: "bridge/docs/security-assumptions.md" },
  { slug: "bridge-spec", title: "Bridge accounting and rewards specification", group: "Bridge", summary: "Ledgers, invariants, safe cancellation and time-weighted ETH rewards.", file: "docs/03-bridge-accounting-and-rewards-spec.md" },
  { slug: "bridge-lp-guide", title: "Bridge liquidity provider guide", group: "Bridge", summary: "What LP deposits do, how rewards accrue and what can go wrong.", file: "bridge/docs/lp-guide.md" },
  { slug: "release-process", title: "Release process", group: "Releases", summary: "Reproducible node builds, SSH and ML-DSA-65 signing, verification.", file: "network/docs/release-process.md" },
];

export const DOC_GROUPS: DocGroup[] = ["Network", "Protocol", "Build", "Security", "Bridge", "Releases"];

const BASENAME_TO_SLUG: Record<string, string> = Object.fromEntries(
  DOCS.map((d) => [path.basename(d.file), d.slug]),
);
// README.md is ambiguous; map the testnet config README explicitly.
delete BASENAME_TO_SLUG["README.md"];
BASENAME_TO_SLUG["PRIVACY.md"] = "__privacy__";

export function getDoc(slug: string): DocEntry | undefined {
  return DOCS.find((d) => d.slug === slug);
}

export interface RenderedDoc {
  title: string;
  html: string;
}

function rewriteLinks(md: string): string {
  // [text](relative/file.md#hash) -> a published document, or plain text when the file is not published.
  return md.replace(/\[([^\]]+)\]\(([^)\s]+\.md)(#[^)]*)?\)/g, (match, text: string, target: string, hash: string | undefined) => {
    if (/^https?:\/\//.test(target)) return match;
    const slug = BASENAME_TO_SLUG[path.basename(target)];
    if (!slug) return `${text} (\`${path.basename(target)}\`, not published)`;
    if (slug === "__privacy__") return `[${text}](/privacy/${hash ?? ""})`;
    return `[${text}](/docs/${slug}/${hash ?? ""})`;
  });
}

export function renderMarkdownFile(relativeFile: string): RenderedDoc {
  const raw = readFileSync(path.join(ROOT, relativeFile), "utf8");
  const lines = raw.split("\n");
  let title = "";
  const body: string[] = [];
  for (const line of lines) {
    if (!title && /^# /.test(line)) {
      title = line.replace(/^# /, "").trim();
      continue;
    }
    body.push(line);
  }
  const html = marked.parse(rewriteLinks(body.join("\n")), { gfm: true, async: false }) as string;
  return { title, html };
}

export function renderDoc(entry: DocEntry): RenderedDoc {
  const rendered = renderMarkdownFile(entry.file);
  return { title: rendered.title || entry.title, html: rendered.html };
}
