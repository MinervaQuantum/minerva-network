/** Addresses and expected readings for the check-it-yourself page and the GitBook mirror. */
export const VERIFY = {
  minervaVault: "0x0000000000000000000000000000000000000303",
  mldsaPrecompile: "0x0000000000000000000000000000000000004D00",
  robinhoodVault: "0xA69b9c5c46431C746a0761c8D1F48452c39D999a",
  robinhoodRpc: "https://rpc.mainnet.chain.robinhood.com",
  callJson: "/verify/mldsa65-call.json",
  callJsonTampered: "/verify/mldsa65-call-tampered.json",
  vectorJson: "/verify/mldsa65-vector.json",
  /** Read on 2026-12-05 about 01:30 UTC; the first four move with every bridge transfer. */
  readOn: "2026-12-05",
  expected: [
    { label: "Native vault balance (Minerva)", value: "994,140,597.68 MRV" },
    { label: "Code at the vault address", value: "14,075 bytes" },
    { label: "ERC-20 total supply (Robinhood Chain)", value: "994,141,665.19 MRV" },
    { label: "Liquidity vault ERC-20 balance (Robinhood Chain)", value: "1,070.61 MRV" },
    { label: "Native MRV released so far (supply minus vault)", value: "1,067.51 MRV" },
    { label: "ML-DSA-65 precompile, valid signature", value: "returns true" },
    { label: "ML-DSA-65 precompile, tampered message", value: "returns false" },
  ],
} as const;
