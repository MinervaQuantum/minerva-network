import { existsSync, rmSync } from "node:fs";
import { config } from "./config.js";
import { openDatabase } from "./db.js";
import { createServer } from "./server.js";
import { refreshSyncStateFromDb, startSyncLoop, syncState } from "./sync.js";

openDatabase();
refreshSyncStateFromDb();

// Indexer v1 kept a JSON store next to the database; it is superseded.
if (existsSync(config.legacyStoreFile)) {
  rmSync(config.legacyStoreFile, { force: true });
  console.log(`[minerva-indexer] removed legacy store ${config.legacyStoreFile}`);
}

const server = createServer();
server.listen(config.port, () => {
  console.log(`[minerva-indexer] listening on http://127.0.0.1:${config.port}`);
  console.log(`[minerva-indexer] ${config.networkName} (chain ${config.chainId}) via ${config.rpcUrl}; store ${config.dbFile}; resuming at block ${syncState.lastIndexedBlock + 1}`);
});

startSyncLoop();
