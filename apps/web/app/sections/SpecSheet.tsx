import { NetworkStats } from "@/components/network/NetworkStats";
import { BUILD, PROTOCOL, TESTNET, WALLET, shortHex } from "@/lib/site";

const SPECS: [string, string][] = [
  ["Chain ids", "77137 devnet · 77138 testnet · 77139 mainnet (reserved)"],
  ["Consensus", "Proof of Work, Ethash; genesis difficulty 0x600000 on the testnet"],
  ["Block reward", "1 MRV, halving every 10,500,000 blocks; 21,000,000 MRV total scheduled issuance"],
  ["Fee market", "EIP-1559; 30 % of the base fee to the miner, 70 % burned"],
  ["Transaction type", `${PROTOCOL.txType} (MinervaPQTxV1), the only valid type; about 5.4 KB per transaction`],
  ["Signature scheme", `${PROTOCOL.algorithm}; public key ${PROTOCOL.publicKeyBytes} B, signature ${PROTOCOL.signatureBytes} B`],
  ["Signing context", `${PROTOCOL.signingContext} (transactions) · ${PROTOCOL.accountContext} (account calls)`],
  ["Precompiles", `${PROTOCOL.precompiles[0].address} ML-DSA-65 verify · ${PROTOCOL.precompiles[1].address} MINERVA_TX_CONTEXT`],
  ["System contracts", "0x…0201 SecurityModeRegistry · 0x…0202 AccountReadinessRegistry · 0x…0203 MinervaAccountFactory · 0x…0204 AccountControlRegistry · 0x…0205 MinervaMigrationReserve"],
  ["EVM", "Shanghai-level opcodes; no blob transactions; no EIP-7702; legacy transaction types rejected by consensus"],
  ["Node", `${BUILD.node}; JSON-RPC eth_, net_, web3_, txpool_ and minerva_ namespaces`],
  ["Testnet genesis", shortHex(TESTNET.genesisHash, 12, 10)],
  ["Public endpoints", `${TESTNET.rpc} · ${TESTNET.faucet} · ${TESTNET.relayer} · ${TESTNET.indexer}`],
  ["Client software", `Minerva Wallet ${WALLET.version} (Android, Linux, Chrome, Firefox, web) · @minervaquantum/sdk · @minervaquantum/pq-native-tx`],
];

export function SpecSheet() {
  return (
    <section id="specs" aria-labelledby="specs-heading" className="rule">
      <div className="wrap section">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">Specification</p>
            <h2 id="specs-heading" className="mt-4 text-[clamp(28px,3.4vw,44px)]">
              Network parameters
            </h2>
            <p className="mt-5 text-[14px] text-ink-2">
              Values as configured in the genesis files and chain configuration at commit {BUILD.commit}.
              Protocol changes ship as named forks with a block number, never as silent edits.
            </p>
          </div>
          <dl className="lg:col-span-8">
            {SPECS.map(([k, v]) => (
              <div key={k} className="kv">
                <dt>{k}</dt>
                <dd className="text-left sm:text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="mt-12">
          <NetworkStats />
        </div>
      </div>
    </section>
  );
}
