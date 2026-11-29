import assert from "node:assert/strict";
import { getConfiguredMinervaNetwork, minervaDevnet } from "@minervaquantum/chain-config";
import { formatMrvAmount, renderFaucetPage } from "./faucet-page.js";

assert.equal(minervaDevnet.nativeCurrency.symbol, "MRV");
assert.equal(getConfiguredMinervaNetwork("testnet").name, "Minerva Testnet");
assert.equal(formatMrvAmount(1_000_000_000_000_000_000n), "1 MRV");
assert.equal(formatMrvAmount(1_500_000_000_000_000_000n), "1.5 MRV");

const faucetPage = renderFaucetPage({
  networkName: "Minerva Testnet",
  chainId: 77138,
  rpcUrl: "https://testnet.minervachain.org/rpc",
  explorerUrl: "",
  faucetAddress: "0x0000000000000000000000000000000000000303",
  amountWei: 1_000_000_000_000_000_000n,
  claimWindowMs: 60_000,
});
assert.match(faucetPage, /Minerva Testnet Faucet/);
assert.match(faucetPage, /\/faucet\/request/);
assert.match(faucetPage, /https:\/\/testnet\.minervachain\.org\/rpc/);
console.log("@minerva/faucet-api tests passed");
