import type { ReactNode } from "react";
import { CopyInline } from "@/components/ui/CopyInline";
import { BUILD, MAINNET, PROTOCOL, TESTNET, WALLET, shortHex } from "@/lib/site";

const SYSTEM_CONTRACTS: [string, string][] = [
  ["0x…0201", "SecurityModeRegistry"],
  ["0x…0202", "AccountReadinessRegistry"],
  ["0x…0203", "MinervaAccountFactory"],
  ["0x…0204", "AccountControlRegistry"],
  ["0x…0205", "MinervaMigrationReserve"],
];

const SPECS: [string, ReactNode][] = [
  ["Chain ids", "77137 devnet · 77138 testnet · 77139 mainnet (reserved)"],
  ["Consensus", "Proof of Work, Ethash; genesis difficulty 0x600000 on the testnet"],
  ["Block reward", "1 MRV, halving every 10,500,000 blocks; 21,000,000 MRV total scheduled issuance"],
  ["Fee market", "EIP-1559; 30 % of the base fee to the miner, 70 % burned"],
  ["Transaction type", `${PROTOCOL.txType} (MinervaPQTxV1), the only valid type; about 5.4 KB per transaction`],
  ["Signature scheme", `${PROTOCOL.algorithm}; public key ${PROTOCOL.publicKeyBytes} B, signature ${PROTOCOL.signatureBytes} B`],
  ["Signing context", `${PROTOCOL.signingContext} (transactions) · ${PROTOCOL.accountContext} (account calls)`],
  [
    "Precompiles",
    <span key="pre" className="flex flex-col gap-1">
      <span>
        <CopyInline value={PROTOCOL.precompiles[0].address} display={shortHex(PROTOCOL.precompiles[0].address, 6, 4)} /> ML-DSA-65 verify
      </span>
      <span>
        <CopyInline value={PROTOCOL.precompiles[1].address} display={shortHex(PROTOCOL.precompiles[1].address, 6, 4)} /> MINERVA_TX_CONTEXT
      </span>
    </span>,
  ],
  [
    "System contracts",
    <span key="sys" className="flex flex-col gap-1">
      {SYSTEM_CONTRACTS.map(([addr, name]) => (
        <span key={addr}>
          {addr} {name}
        </span>
      ))}
    </span>,
  ],
  ["EVM", "Shanghai-level opcodes; no blob transactions; no EIP-7702; legacy transaction types rejected by consensus"],
  ["Node", `${BUILD.node}; JSON-RPC eth_, net_, web3_, txpool_ and minerva_ namespaces`],
  ["Mainnet genesis", <CopyInline key="gen-main" value={MAINNET.genesisHash} display={shortHex(MAINNET.genesisHash, 10, 8)} />],
  ["Testnet genesis", <CopyInline key="gen-test" value={TESTNET.genesisHash} display={shortHex(TESTNET.genesisHash, 10, 8)} />],
  ["Client software", `Minerva Wallet ${WALLET.version} (Android, Linux, Chrome, Firefox, web) · @minervaquantum/sdk · @minervaquantum/pq-native-tx`],
];

export function SpecSheet() {
  return (
    <section id="specs" aria-labelledby="specs-heading" className="rule scroll-mt-24">
      <div className="wrap section">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">Specification</p>
            <h2 id="specs-heading" className="mt-4 text-[clamp(28px,3.4vw,44px)]">
              Network parameters
            </h2>
            <p className="mt-5 text-[15px] text-ink-2">
              Values as configured in the genesis files and chain configuration at commit {BUILD.commit}.
              Protocol changes ship as named forks with a block number, never as silent edits.
            </p>
          </div>
          <div className="lg:col-span-8">
            <dl>
              {SPECS.map(([k, v]) => (
                <div key={k} className="kv kv-left">
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="eyebrow mt-10">Public endpoints</p>
            <pre className="panel mono mt-3 overflow-x-auto p-5 text-[13px] leading-relaxed">{`${MAINNET.rpc}          # mainnet JSON-RPC (POST, rate limited)
${MAINNET.relayer}  # mainnet PQ relayer
${MAINNET.indexer}  # mainnet indexer
${MAINNET.explorer}     # explorer · ${MAINNET.blockscout.replace("https://", "")}
${TESTNET.rpc}          # testnet JSON-RPC
${TESTNET.faucet}       # testnet faucet`}</pre>
          </div>
        </div>
      </div>
    </section>
  );
}
