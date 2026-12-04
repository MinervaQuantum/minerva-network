export const SITE_URL = "https://minervachain.org";

/** Binance Web3 token page for MRV on Robinhood Chain (price chart and trades). */
export const CHART_URL = "https://web3.binance.com/en-PH/token/robinhood/0xbcc08d83defafd003ec20dbab1de2bf9e9e5e880";

export const NAV = [
  { href: "/network/", label: "Network" },
  { href: "/accounts/", label: "Accounts" },
  { href: "/build/", label: "Build" },
  { href: "/token/", label: "Token" },
  { href: CHART_URL, label: "Chart" },
  { href: "/security/", label: "Security" },
  { href: "/bridge/", label: "Bridge" },
  { href: "/roadmap/", label: "Roadmap" },
  { href: "/docs/", label: "Docs" },
  { href: "https://mainnet.minervachain.org/explorer", label: "Explorer" },
] as const;

export const TESTNET = {
  name: "Minerva Testnet",
  chainId: 77138,
  profile: "minerva-testnet",
  site: "https://testnet.minervachain.org",
  rpc: "https://testnet.minervachain.org/rpc",
  faucet: "https://testnet.minervachain.org/faucet",
  relayer: "https://testnet.minervachain.org/pq-dev/send-raw",
  indexer: "https://testnet.minervachain.org/api/indexer",
  explorer: "https://testnet.minervachain.org/explorer",
  blockscout: "https://blockscout.minervachain.org",
  genesisFile: "https://testnet.minervachain.org/genesis.json",
  bootnodesFile: "https://testnet.minervachain.org/bootnodes.json",
  genesisHash: "0x364c9c46ce915db7a4bbd746fabbab83a07ae3626773830090b4704a9799af38",
  bootnode:
    "enode://4137d64994dc7bc3d4cb86df2cfe7958ee8c55d004dc716594301b82b237734c0ed34a77853274884753f24bac653dec9232f01ad8789f14eaed8c826961fe16@148.113.213.71:30303",
  treasury: "0x0EF097003411a6E1e086940653B75686f833aa49",
  testAssets: {
    token: { symbol: "MTT", name: "Minerva Test Token", address: "0x411F287585f9aeaCfA1A03A229662e89B2e5B6f1" },
    collectible: { symbol: "MTC", name: "Minerva Test Collectible", address: "0xa3cb144C854317C247611dF08B8970792e521956" },
  },
  genesisDifficulty: "0x600000",
  relaunchedOn: "2026-10-23",
  operatorNodes: 1,
} as const;

export const DEVNET = { chainId: 77137, profile: "minerva-devnet" } as const;
export const MAINNET = {
  name: "Minerva",
  chainId: 77139,
  profile: "minerva-mainnet",
  site: "https://mainnet.minervachain.org",
  rpc: "https://mainnet.minervachain.org/rpc",
  relayer: "https://mainnet.minervachain.org/pq-dev/send-raw",
  indexer: "https://mainnet.minervachain.org/api/indexer",
  explorer: "https://mainnet.minervachain.org/explorer",
  blockscout: "https://blockscout-mainnet.minervachain.org",
  bridge: "https://mainnet.minervachain.org/bridge",
  genesisFile: "https://mainnet.minervachain.org/genesis.json",
  bootnodesFile: "https://mainnet.minervachain.org/bootnodes.json",
  genesisHash: "0xc6c1ed201cf79b13116217843a4711628f02d58bedfa4100a7fb3b4385f7dd07",
  bootnodes: [
    "enode://d2c423002b5fe7564791948210966b521434010ccf7041d31df0205ffe4a31223895974f1778ede6e742bea0ab4cb7f25f8833e2c7da5bde0d35d2ee0240aa17@40.160.80.95:30303",
    "enode://78cf6e41f4c046cdbfce7b339f1ed4cbb54ff30660323e323fa12f9717bcd865aa4c5619aea0368e904e7b83e858c71f491eb6e1b0a3282a80d4ae0fb9ff0bd0@148.113.222.230:30303",
  ],
  genesisDifficulty: "0x600000",
  launchedOn: "2026-12-04",
  operatorNodes: 2,
  /** Genesis allocations, see docs/05-supply-statement.md: nothing else holds a balance at block 0. */
  genesisAlloc: [
    ["0x…0303", "MinervaNativeBridgeVault", "994,141,665 MRV bridge reserve"],
    ["0x…0205", "MinervaMigrationReserve", "1,000,000 MRV migration reserve"],
  ],
} as const;

export const TOKEN = {
  name: "Minerva",
  symbol: "MRV",
  decimals: 18,
  chain: "Robinhood Chain",
  chainId: 4663,
  address: "0xBCc08d83dEFafd003ec20dBAB1De2bf9E9E5E880",
  explorer: "https://robinhoodchain.blockscout.com/token/0xBCc08d83dEFafd003ec20dBAB1De2bf9E9E5E880",
  chart: CHART_URL,
  /** totalSupply() read on 2026-12-03; the token has no mint function reachable by anyone. */
  totalSupply: "994,141,665",
  totalSupplyReadOn: "2026-12-03",
} as const;

/**
 * Supply decision of 2026-12-03: the ERC-20 MRV on Robinhood Chain is backed one for one by a
 * bridge reserve locked in the native vault at Minerva mainnet genesis. Mining issuance and the
 * migration reserve come on top. This supersedes the 26,500,000 MRV cap in the original whitepaper.
 */
export const SUPPLY = {
  bridgeReserve: "994,141,665",
  mining: "21,000,000",
  migrationReserve: "1,000,000",
  total: "1,016,141,665",
  supersededCap: "26,500,000",
  decidedOn: "2026-12-03",
} as const;

export const WALLET = {
  version: "0.3.2",
  downloads: "https://testnet.minervachain.org/downloads/0.3.2/",
  downloadsIndex: "https://testnet.minervachain.org/downloads/",
  chromeWebStore: "https://chromewebstore.google.com/detail/minerva-wallet/iegidkffkmhmbmdhckcgdcphjkakjjno",
  githubReleases: "https://github.com/MinervaQuantum/minerva-wallet/releases",
  github: "https://github.com/MinervaQuantum",
} as const;

export const BUILD = {
  commit: "e561109",
  date: "2026-10-23",
  node: "minerva-geth 1.12.22 (CoreGeth fork)",
  goToolchain: "go1.22.12",
} as const;

export const PROTOCOL = {
  txType: "0x4D",
  signingContext: "MINERVA_PQ_TX_V1",
  accountContext: "MINERVA_ACCOUNT_V1",
  algorithm: "ML-DSA-65 (FIPS 204)",
  publicKeyBytes: 1952,
  signatureBytes: 3309,
  precompiles: [
    { address: "0x0000000000000000000000000000000000004D00", name: "ML-DSA-65 verify" },
    { address: "0x0000000000000000000000000000000000004D01", name: "MINERVA_TX_CONTEXT" },
  ],
  systemContracts: [
    { address: "0x…0201", name: "SecurityModeRegistry" },
    { address: "0x…0202", name: "AccountReadinessRegistry" },
    { address: "0x…0203", name: "MinervaAccountFactory" },
    { address: "0x…0204", name: "AccountControlRegistry" },
    { address: "0x…0205", name: "MinervaMigrationReserve" },
  ],
  evm: "Shanghai-level EVM at genesis; no blob transactions; no EIP-7702; every transaction type other than 0x4D is invalid",
  emission:
    "1 MRV per block, halving every 10,500,000 blocks, 21,000,000 MRV scheduled issuance; 30 % of the base fee to the miner, 70 % burned",
} as const;

export const EXACT_CLAIM =
  "Breaking ECDSA/secp256k1 alone cannot move default Minerva Account funds or control protocol/admin accounts.";

export function shortHex(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 2) return value;
  return `${value.slice(0, head + 2)}…${value.slice(-tail)}`;
}
