export const INDEXER_URL = (process.env.NEXT_PUBLIC_INDEXER_URL?.trim() || "https://testnet.minervachain.org/api/indexer").replace(/\/$/, "");
export const RPC_URL = process.env.NEXT_PUBLIC_MINERVA_RPC_URL?.trim() || "https://testnet.minervachain.org/rpc";
export const BRIDGE_URL = process.env.NEXT_PUBLIC_BRIDGE_URL?.trim() || "https://testnet.minervachain.org/bridge";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://testnet.minervachain.org/explorer";
export const CHAIN_NAME = "Minerva testnet";
export const CHAIN_ID = 77138;
export const MRV_SYMBOL = "MRV";
/** The native bridge vault on the testnet; transactions to it link to the bridge tracker. */
export const BRIDGE_VAULT = "0x3fb3777e302e2d9bfea2c70f7bc70fc43ee8682b";

/** Project links shown in the navigation and footer. */
export const SOCIAL = {
  x: process.env.NEXT_PUBLIC_X_URL?.trim() || "https://x.com/MinervaQuantum",
  github: "https://github.com/MinervaQuantum",
  website: "https://minervachain.org",
  /** Independent upstream Blockscout over a dedicated archive node (infra/blockscout). */
  blockscout: process.env.NEXT_PUBLIC_BLOCKSCOUT_URL?.trim() || "https://blockscout.minervachain.org",
} as const;

/** The MRV ERC-20 on Robinhood Chain (same values as apps/web/lib/site.ts TOKEN). */
export const MRV_TOKEN = {
  symbol: "MRV",
  chain: "Robinhood Chain",
  chainId: 4663,
  address: "0xBCc08d83dEFafd003ec20dBAB1De2bf9E9E5E880",
  explorerUrl: "https://robinhoodchain.blockscout.com/token/0xBCc08d83dEFafd003ec20dBAB1De2bf9E9E5E880",
  chartUrl: "https://dexscreener.com/robinhood/0xf967a79f47a9a82d31f137d201319e997e8237ac39539d977b1657e8c1ce7b7c",
} as const;
