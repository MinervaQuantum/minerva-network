import { MAINNET, SUPPLY, TESTNET, WALLET } from "./site";

/**
 * Data for the roadmap page (/roadmap/). One file, maintained by hand.
 *
 * Rules the page follows:
 * - No dates for future work: order and maturity only. The one exception is a scheduled network
 *   upgrade, which carries a block number and a signed release.
 * - Every shipped entry links to something a reader can check.
 * - Every open item says in one observable sentence what "done" means. The item leaves the page
 *   when that sentence is true, and CHANGES records the move.
 * - Nothing about price, markets, listings, partnerships or returns.
 *
 * Release dates follow the public changelog; the mainnet launch time is UTC. Bump ROADMAP_UPDATED
 * and add a CHANGES line with every edit.
 */
export const ROADMAP_UPDATED = "2026-12-06";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-05" as "5 December 2026". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const CHANGELOG_URL = "https://docs.minervachain.org/reference/changelog";
export const DOCS_SITE_URL = "https://docs.minervachain.org/";

export type Horizon = "now" | "next" | "later";
export type Track = "Network" | "Wallet" | "Bridge" | "Security" | "Build" | "Docs" | "Token";

export interface RoadmapItem {
  id: string;
  horizon: Horizon;
  track: Track;
  title: string;
  /** Where things stand and what changes, in one or two plain sentences. */
  outcome: string;
  /** One observable sentence. The item leaves the page when it is true. Later items have none yet. */
  done?: string;
  /** A short dashed tag for a dependency the reader should know about. */
  flag?: string;
  link?: { href: string; label: string; external?: boolean };
}

export const HORIZONS: Record<Horizon, { heading: string; note: string }> = {
  now: {
    heading: "Now",
    note: "Work in hand since launch. A short list on purpose: an item leaves when its done line is true.",
  },
  next: {
    heading: "Next",
    note: "Defined work, in rough order. No dates.",
  },
  later: {
    heading: "Later",
    note: "Designed or under research. Each item waits on a network upgrade, a decision or something outside the project, and may change.",
  },
};

export type StageState = "done" | "current" | "next" | "later";

export const STAGES: { n: string; state: StageState; label: string; title: string; body: string; anchor: "shipped" | Horizon }[] = [
  {
    n: "01",
    state: "done",
    label: "Complete",
    title: "Testnet",
    body: `Chain ${TESTNET.chainId}, relaunched on ${longDate(TESTNET.relaunchedOn)}. It stays up for development.`,
    anchor: "shipped",
  },
  {
    n: "02",
    state: "done",
    label: "Complete",
    title: "Mainnet",
    body: `Chain ${MAINNET.chainId}, launched on ${longDate(MAINNET.launchedOn)} with the wallet, two explorers and the bridge.`,
    anchor: "shipped",
  },
  {
    n: "03",
    state: "current",
    label: "Current",
    title: "Hardening",
    body: "Releases, monitoring and evidence brought to the level a live network needs.",
    anchor: "now",
  },
  {
    n: "04",
    state: "next",
    label: "Next",
    title: "Open participation",
    body: "Independent operators, outside review and standard developer tooling.",
    anchor: "next",
  },
  {
    n: "05",
    state: "later",
    label: "Later",
    title: "Protocol upgrades",
    body: "Work that waits on a network upgrade, a decision or something outside the project. Rule changes ship as a named fork.",
    anchor: "later",
  },
];

export const ITEMS: RoadmapItem[] = [
  // Now
  {
    id: "wallet-channels",
    horizon: "now",
    track: "Wallet",
    title: "Current wallet on every channel",
    outcome: `Version ${WALLET.version} is a direct download today. The Chrome Web Store listing and the macOS and Windows builds are still at 0.2.1.`,
    done: "The Chrome Web Store, the GitHub release and the download page serve the same version.",
    link: { href: WALLET.downloads, label: "Downloads", external: true },
  },
  {
    id: "node-release",
    horizon: "now",
    track: "Network",
    title: "Mainnet source and a tagged node release",
    outcome:
      "The public node, bridge and wallet repositories lag the launch, and operators build the node from source because no tagged release exists.",
    done: "The repositories hold the mainnet genesis and deployment records, and a tagged node release is published with signed checksums.",
    link: { href: WALLET.github, label: "Repositories", external: true },
  },
  {
    id: "mining",
    horizon: "now",
    track: "Network",
    title: "Steadier blocks and public mining figures",
    outcome:
      "Block times have swung either side of the 12 second target since launch, from under 5 seconds to well over 30, while difficulty follows large swings in hashrate from a handful of miners.",
    done: "Block time holds near the target over a full day, and hashrate and blocks by miner are published.",
    link: { href: `${MAINNET.explorer}/charts`, label: "Explorer charts", external: true },
  },
  {
    id: "bridge-status",
    horizon: "now",
    track: "Bridge",
    title: "Bridge capacity and accurate status",
    outcome:
      "Transfers to Robinhood Chain can only pay out what the vault there holds, and the bridge API still reports placeholder liquidity figures.",
    done: "The app shows capacity, pause state and refunds read from the chain, and the API serves on-chain figures.",
    link: { href: "/bridge/", label: "Bridge status and risk" },
  },
  {
    id: "docs-mainnet",
    horizon: "now",
    track: "Docs",
    title: "Documents in line with mainnet",
    outcome:
      "Several pages still describe the state before launch, and the Core v1 evidence was recorded before the mainnet build.",
    done: "No page labels mainnet data as testnet data or describes a mainnet component as pending, and Core v1 lists a verification run on the mainnet build.",
    link: { href: "/core-v1/", label: "Core v1 evidence" },
  },

  // Next
  {
    id: "bridge-multisig",
    horizon: "next",
    track: "Security",
    title: "Bridge administration behind a multisig",
    outcome:
      "The Robinhood Chain bridge contracts are administered by a single key today. Administration moves to a multisig with a time delay and separate roles.",
    done: "The admin address on the explorer is a multisig, and the guardian set and rotation procedure are published.",
  },
  {
    id: "keys-offline",
    horizon: "next",
    track: "Security",
    title: "Operator keys held offline",
    outcome:
      "Today one operator holds the admin key, which also controls the migration reserve, and the guardian keys; the relayer signs guardian attestations itself. The keys move to separate holders.",
    done: "Guardians sign on their own machines, and the custody arrangement is documented.",
  },
  {
    id: "security-review",
    horizon: "next",
    track: "Security",
    flag: "No reviewer yet",
    title: "Independent security review",
    outcome:
      "Nothing has been reviewed by an outside party. The scope covers the bridge contracts, the account contracts, the verifier precompile and the wallet signing path.",
    done: "A report by a named reviewer is published in full.",
  },
  {
    id: "multi-node",
    horizon: "next",
    track: "Network",
    title: "Multi-node verification",
    outcome:
      "Restart, resync and reorg tests across independently run nodes, a block-import test and FIPS 204 known-answer vectors.",
    done: "Core v1 areas move from locally tested to multi-node verified, with the logs published.",
    link: { href: "/core-v1/", label: "Core v1 evidence" },
  },
  {
    id: "operators",
    horizon: "next",
    track: "Network",
    title: "Independent operators",
    outcome: "Both bootnodes are run by the project today.",
    done: "The published bootnode list includes nodes run by third parties.",
  },
  {
    id: "signed-installers",
    horizon: "next",
    track: "Wallet",
    title: "Signed installers and a Firefox listing",
    outcome:
      "The macOS and Windows builds are not code-signed, so Gatekeeper and SmartScreen warn on first launch, and the Firefox extension is a zip loaded as a temporary add-on.",
    done: "macOS and Windows installers pass the system signature check, and the extension is listed on Firefox Add-ons.",
  },
  {
    id: "wallet-parity",
    horizon: "next",
    track: "Wallet",
    title: "The same wallet features on every platform",
    outcome:
      "The mobile and desktop app still deploy accounts through the testnet faucet, so key rotation and device keys do not work there on mainnet; the extension and the mobile app use different Recovery Kit formats, and only the extension restores from its first screen.",
    done: "A Recovery Kit made on one platform restores on the others.",
  },
  {
    id: "standard-tooling",
    horizon: "next",
    track: "Build",
    title: "Deploying contracts with standard tools",
    outcome:
      "Today forge script --broadcast and Hardhat signers cannot broadcast on Minerva, the wallet provider refuses contract deployments, and an SDK client without a network name targets the testnet.",
    done: "A forge script --broadcast or Hardhat deployment reaches mainnet by following the documentation, and the SDK defaults to mainnet.",
  },
  {
    id: "liquidity-providers",
    horizon: "next",
    track: "Bridge",
    flag: "Terms first",
    title: "Liquidity providers in the bridge app",
    outcome:
      "Deposits and withdrawals with a queue view. Written terms, including how losses are allocated, come first. The reward distributor exists, but whether and how its epochs are funded is undecided.",
    done: "The terms are published, and a deposit and a withdrawal can be made in the app.",
  },

  // Later
  {
    id: "gas-model",
    horizon: "later",
    track: "Network",
    flag: "Needs a fork",
    title: "Gas model for ML-DSA verification",
    outcome: "Replaces the flat 250,000 gas placeholder with a measured cost.",
  },
  {
    id: "pq-networking",
    horizon: "later",
    track: "Network",
    flag: "Needs a fork",
    title: "Post-quantum node identity and transport",
    outcome: "ML-DSA-65 node certificates and a hybrid ML-KEM-768 handshake. A design exists, no code yet. Testnet first.",
  },
  {
    id: "guardian-recovery",
    horizon: "later",
    track: "Wallet",
    flag: "Decision open",
    title: "Guardian recovery",
    outcome: "Specified. It changes the account contract, and how it reaches existing mainnet accounts is undecided.",
  },
  {
    id: "hash-based-accounts",
    horizon: "now",
    track: "Network",
    title: "Hash-based accounts (MHL-1)",
    outcome:
      "A second account key type whose security rests on keccak256 alone, chosen at account creation. Consensus binds each one-time key to the account nonce, so none can be used twice. Built and tested; scheduled on the testnet at block 307,000.",
    done: "Mainnet activates the minervaHashLadder upgrade at an announced block, and Minerva Wallet creates, sends from and rotates hash-based accounts there.",
    link: { href: "https://docs.minervachain.org/protocol/hash-based-accounts", label: "How it works", external: true },
  },
  {
    id: "pq-remote-guardians",
    horizon: "later",
    track: "Bridge",
    title: "Post-quantum control on the Robinhood Chain side",
    outcome: "Guardians there use secp256k1 today. This depends on what the remote chain supports.",
  },
  {
    id: "migration-claims",
    horizon: "later",
    track: "Token",
    flag: "Decision open",
    title: "Migration reserve claims",
    outcome: `The contract is live with ${SUPPLY.migrationReserve} MRV. Eligibility is undecided and no claim root is published.`,
  },
  {
    id: "mobile-stores",
    horizon: "later",
    track: "Wallet",
    title: "Mobile app stores and an iOS build",
    outcome: "Follows an external review and stronger recovery, per the wallet's own release checklist.",
  },
  {
    id: "session-keys",
    horizon: "later",
    track: "Wallet",
    flag: "Design phase",
    title: "Session keys, emergency rotation, passkeys",
    outcome: "Design documents only.",
  },
];

export const UPGRADES = {
  /** A scheduled fork: name, activation block and the release that carries it. Empty means none. */
  scheduled: [] as { name: string; block: string; release: string }[],
  rule: "A rule change ships as a named fork with a block number. It is announced in advance with a signed release. It is never a silent edit.",
  facts: [
    ["Forks at genesis", "all four protocol forks, block 0"],
    ["Forks since genesis", "none"],
    ["Would need a fork", "ML-DSA gas model · node identity and transport · hash-based accounts (scheduled on testnet)"],
  ] as const,
};

export const SHIPPED: { date: string; title: string; proof: { href: string; label: string; external?: boolean } }[] = [
  {
    date: "2026-12-06",
    title: "Minerva Wallet 0.4.0: hash-based accounts and hedged ML-DSA-65 signing",
    proof: { href: CHANGELOG_URL, label: "Changelog", external: true },
  },
  {
    date: "2026-12-05",
    title: "Public documentation site",
    proof: { href: DOCS_SITE_URL, label: "docs.minervachain.org", external: true },
  },
  {
    date: "2026-12-05",
    title: `Minerva Wallet ${WALLET.version}: first send from a new mainnet account`,
    proof: { href: WALLET.downloads, label: "Downloads", external: true },
  },
  {
    date: "2026-12-05",
    title: "Check-it-yourself page: reserve and verifier calls with expected answers",
    proof: { href: "/verify/", label: "Check it yourself" },
  },
  {
    date: "2026-12-05",
    title: "Minerva Wallet 0.3.1: network switch in the extension",
    proof: { href: CHANGELOG_URL, label: "Changelog", external: true },
  },
  {
    date: "2026-12-04",
    title: "SDK 0.4.0 with mainnet support",
    proof: { href: "https://www.npmjs.com/package/@minervaquantum/sdk", label: "npm", external: true },
  },
  {
    date: "2026-12-04",
    title: "Minerva Wallet 0.3.0: mainnet by default",
    proof: { href: CHANGELOG_URL, label: "Changelog", external: true },
  },
  {
    date: "2026-12-04",
    title: "Bridge open on mainnet in both directions, fast lane up to 1,000 MRV",
    proof: { href: `${MAINNET.explorer}/address/0x0000000000000000000000000000000000000303`, label: "Native vault", external: true },
  },
  {
    date: "2026-12-04",
    title: `Mainnet launch, chain ${MAINNET.chainId}: RPC, explorer and Blockscout`,
    proof: { href: `${MAINNET.explorer}/block/0`, label: "Mainnet genesis block", external: true },
  },
  {
    date: "2026-12-04",
    title: "ML-DSA-65 guardian verifier for the bridge, in the mainnet genesis",
    proof: { href: "https://docs.minervachain.org/bridge/contract-addresses", label: "Contract addresses", external: true },
  },
  {
    date: "2026-12-03",
    title: `Supply fixed at ${SUPPLY.total} MRV, token page`,
    proof: { href: "/token/", label: "Token page" },
  },
  {
    date: "2026-12-03",
    title: "Bridge on the testnet pairing, first round trip",
    proof: {
      href: `${TESTNET.explorer}/tx/0xb31ae79c75274a6c79e04ce344620b8c80c0966ed3be3417710cf3c4cc4e100c`,
      label: "Release transaction",
      external: true,
    },
  },
  {
    date: "2026-11-29",
    title: "SDK packages on npm",
    proof: { href: "https://www.npmjs.com/package/@minervaquantum/sdk", label: "npm", external: true },
  },
  {
    date: "2026-11-26",
    title: "Source published on GitHub, four repositories",
    proof: { href: WALLET.github, label: "GitHub", external: true },
  },
  {
    date: "2026-11-19",
    title: "Chrome Web Store listing",
    proof: { href: WALLET.chromeWebStore, label: "Store listing", external: true },
  },
  {
    date: "2026-11-08",
    title: "First application contracts deployed with native post-quantum transactions",
    proof: {
      href: `${TESTNET.explorer}/tx/0x0c2fdb02cbe22733e362dce54f0511abd84bd5ddc888f7a27af2dd72121391af`,
      label: "Deployment transaction",
      external: true,
    },
  },
  {
    date: "2026-11-07",
    title: "minervachain.org and the public indexer API",
    proof: { href: `${TESTNET.site}/api/indexer/stats`, label: "Indexer API", external: true },
  },
  {
    date: "2026-10-23",
    title: `Testnet relaunch, chain ${TESTNET.chainId}, and Minerva Wallet 0.1.2`,
    proof: { href: `${TESTNET.explorer}/block/0`, label: "Testnet genesis block", external: true },
  },
];

export const NOT_PROMISED = [
  "No dates. Order and maturity only, except for a scheduled network upgrade.",
  "Nothing about price, listings, markets or returns.",
  "No independent review or audit has taken place. Nothing here has been examined by a party outside the project.",
  "Items under Later can change or be dropped. The list of changes to this page records it when they do.",
  "Whether liquidity provider rewards are funded, migration reserve eligibility and further chains are undecided.",
];

export const CHANGES: { date: string; text: string }[] = [
  { date: "2026-12-05", text: "Page published." },
  { date: "2026-12-05", text: "Shipped log: check-it-yourself page added." },
  { date: "2026-12-06", text: "Hash-based accounts moved from Later to Now: built, and scheduled on the testnet at block 307,000." },
  { date: "2026-12-06", text: "Shipped log: Minerva Wallet 0.4.0." },
];

export const RELATED: { href: string; title: string; note: string; external?: boolean }[] = [
  { href: "/core-v1/", title: "Core v1 evidence", note: "What is implemented and tested, area by area, and what remains." },
  { href: "/bridge/", title: "Bridge status and risk", note: "Limits, guardians and what is unaudited." },
  { href: DOCS_SITE_URL, title: "Documentation", note: "Wallet, node and bridge guides.", external: true },
  { href: "/network/", title: "Run, mine, participate", note: "Node setup, mining and the bootnode list." },
];

export function itemsIn(horizon: Horizon): RoadmapItem[] {
  return ITEMS.filter((item) => item.horizon === horizon);
}
