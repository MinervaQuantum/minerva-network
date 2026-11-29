import assert from "node:assert/strict";
import { minervaAdminControlSurfaces, minervaDevnet } from "@minervaquantum/chain-config";

assert.equal(minervaDevnet.chainId, 77137);
assert.equal(minervaAdminControlSurfaces.some((surface) => surface.id === "pq-native-faucet-treasury"), true);
assert.equal(minervaAdminControlSurfaces.some((surface) => surface.id === "faucet-gas-payer"), false);
console.log("@minerva/rpc-gateway tests passed");
