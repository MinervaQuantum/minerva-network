import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { MAINNET, TOKEN } from "@/lib/site";
import { VERIFY } from "@/lib/verify";
import { LiveChecks } from "./LiveChecks";

export const metadata: Metadata = {
  title: "Check it yourself",
  description:
    "The exact RPC calls that show the Minerva bridge reserve, the MRV supply and the ML-DSA-65 verifier precompile on mainnet, with the answers to expect. No trust in this site required.",
};

const SITE = "https://minervachain.org";

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded border border-line bg-surface p-4 font-mono text-[12.5px] leading-[1.6] text-ink">
      <code>{children}</code>
    </pre>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mono mt-1 text-[13px] text-ink">{value}</dd>
    </div>
  );
}

const RESERVE_COMMANDS = `# 1. Native MRV held by the bridge vault on Minerva mainnet (wei, hex)
curl -s -X POST -H 'content-type: application/json' ${MAINNET.rpc} \\
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_getBalance","params":["${VERIFY.minervaVault}","latest"]}'

# 2. The vault is a contract: its code (14,075 bytes) is at the same address
curl -s -X POST -H 'content-type: application/json' ${MAINNET.rpc} \\
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":["${VERIFY.minervaVault}","latest"]}' | wc -c

# 3. Fixed ERC-20 supply on Robinhood Chain (totalSupply())
curl -s -X POST -H 'content-type: application/json' ${VERIFY.robinhoodRpc} \\
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"${TOKEN.address}","data":"0x18160ddd"},"latest"]}'

# 4. ERC-20 MRV held by the Robinhood Chain liquidity vault (balanceOf(vault))
curl -s -X POST -H 'content-type: application/json' ${VERIFY.robinhoodRpc} \\
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"${TOKEN.address}","data":"0x70a08231000000000000000000000000${VERIFY.robinhoodVault.slice(2).toLowerCase()}"},"latest"]}'

# hex wei to MRV
python3 -c 'print(int("0x3365575c9b9ca7b44320f16",16)/1e18)'`;

const PRECOMPILE_COMMANDS = `# Valid ML-DSA-65 signature: the precompile returns true (…01)
curl -s ${SITE}${VERIFY.callJson} | curl -s -X POST -H 'content-type: application/json' --data @- ${MAINNET.rpc}

# Same signature over a message with one letter changed: returns false (…00)
curl -s ${SITE}${VERIFY.callJsonTampered} | curl -s -X POST -H 'content-type: application/json' --data @- ${MAINNET.rpc}

# No bytecode at a precompile address is normal. Compare ecrecover on Ethereum:
curl -s -X POST -H 'content-type: application/json' ${MAINNET.rpc} \\
  --data '{"jsonrpc":"2.0","id":1,"method":"eth_getCode","params":["${VERIFY.mldsaPrecompile}","latest"]}'`;

const REGENERATE = `import { generateMLDSA65KeyPair, signMLDSA65 } from "@minervaquantum/pq-native-tx";
import { encodeAbiParameters, stringToHex, keccak256 } from "viem";

const kp = generateMLDSA65KeyPair(keccak256(stringToHex("minervachain.org verify-it-yourself 2026-12-05")));
const message = stringToHex("Minerva mainnet 77139: anyone can check this signature");
const signature = signMLDSA65(message, kp.privateKey, { context: "MINERVA_DOCS_DEMO", deterministic: true });
const data = encodeAbiParameters(
  [{ type: "bytes" }, { type: "bytes" }, { type: "bytes" }, { type: "bytes" }],
  [kp.publicKey, message, stringToHex("MINERVA_DOCS_DEMO"), signature],
);
// eth_call { to: "${VERIFY.mldsaPrecompile}", data } on any Minerva RPC returns 0x…01`;

export default function VerifyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Check it yourself"
        title="The reserve, the supply and the verifier, read straight from the chains"
        lede="The bridge reserve, the MRV supply and the post-quantum verifier live on public chains. This page gives the exact calls, the answers to expect, and what those answers do and do not prove. Nothing here needs trust in this site."
        art="bridge-reserves"
        artCaption={`Bridge reserve · chain ${MAINNET.chainId}`}
      >
        <dl className="grid gap-x-10 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Native vault" value={`${VERIFY.minervaVault.slice(0, 6)}…${VERIFY.minervaVault.slice(-4)} on ${MAINNET.chainId}`} />
          <Fact label="ERC-20 MRV" value={`${TOKEN.address.slice(0, 6)}…${TOKEN.address.slice(-4)} on ${TOKEN.chainId}`} />
          <Fact label="Verifier precompile" value={`${VERIFY.mldsaPrecompile.slice(0, 6)}…${VERIFY.mldsaPrecompile.slice(-4)}`} />
          <Fact label="Expected values read" value={VERIFY.readOn} />
        </dl>
      </PageHeader>

      <section className="wrap py-10">
        <LiveChecks />
      </section>

      <section id="reserve" className="wrap rule grid gap-10 py-14 scroll-mt-24 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">1 · The bridge reserve</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            MRV exists as a fixed-supply ERC-20 on Robinhood Chain and as the native coin of Minerva. At Minerva genesis the native
            bridge vault was given the same amount as the ERC-20 supply. Every deposit on Robinhood Chain releases native MRV from
            that vault, and every lock of native MRV releases ERC-20 from the Robinhood Chain liquidity vault. Nothing mints.
          </p>
          <p className="mt-4 text-[14px] text-ink-2">
            So the ERC-20 total supply minus the native vault balance is the native MRV released so far, and the Robinhood Chain
            vault holds the matching ERC-20 deposits.
          </p>
        </div>
        <div className="lg:col-span-8">
          <Code>{RESERVE_COMMANDS}</Code>
          <dl className="mt-6 divide-y divide-line-soft border-y border-line-soft">
            {VERIFY.expected.slice(0, 5).map((e) => (
              <div key={e.label} className="grid gap-1 py-3 sm:grid-cols-12">
                <dt className="text-[14px] text-ink-2 sm:col-span-7">{e.label}</dt>
                <dd className="mono text-[13px] sm:col-span-5 sm:text-right">{e.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[13px] text-ink-3">Values as read on {VERIFY.readOn}; the first four move with every bridge transfer.</p>
          <div className="mt-6 rounded border border-warn/40 bg-surface p-4 text-[14px] text-ink-2">
            <p>
              <strong className="text-ink">A common misread.</strong> The Robinhood Chain vault holds ERC-20 MRV, not the chain&apos;s
              native coin. <code className="mono text-[13px]">eth_getBalance</code> on it returns zero ETH and says nothing about MRV.
              Use <code className="mono text-[13px]">balanceOf</code> on the token contract, as in call 4. On Minerva, MRV is the native
              coin, so <code className="mono text-[13px]">eth_getBalance</code> on the vault is the right call, as in call 1.
            </p>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
            <li>
              <a href={`${MAINNET.blockscout}/address/${VERIFY.minervaVault}`} className="link arrow text-[15px]" target="_blank" rel="noreferrer noopener">
                Vault on Blockscout, an independent explorer
              </a>
            </li>
            <li>
              <a href={`${MAINNET.explorer}/address/${VERIFY.minervaVault}`} className="link arrow text-[15px]" target="_blank" rel="noreferrer noopener">
                Vault on the Minerva explorer
              </a>
            </li>
            <li>
              <a href={`https://robinhoodchain.blockscout.com/address/${VERIFY.robinhoodVault}`} className="link arrow text-[15px]" target="_blank" rel="noreferrer noopener">
                Liquidity vault on Robinhood Chain Blockscout
              </a>
            </li>
          </ul>
        </div>
      </section>

      <section id="precompile" className="wrap rule grid gap-10 py-14 scroll-mt-24 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">2 · The ML-DSA-65 verifier</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            The verifier at {VERIFY.mldsaPrecompile.slice(0, 6)}…4D00 is a precompile: it is implemented inside the node, like
            ecrecover at address 0x…01 on Ethereum. A precompile address has no bytecode, so{" "}
            <code className="mono text-[13px]">eth_getCode</code> returns <code className="mono text-[13px]">0x</code>. That is the
            design, not a missing deployment.
          </p>
          <p className="mt-4 text-[14px] text-ink-2">
            The test that matters is behaviour. The two calls on the right send a real ML-DSA-65 signature to the precompile. The
            first returns true. The second, with one letter of the message changed, returns false. Active since block 0 on mainnet
            and testnet.
          </p>
          <p className="mt-4 text-[14px] text-ink-2">
            Separately, every transaction on Minerva mainnet is type 0x4D and carries an ML-DSA-65 signature that consensus checks
            before the block is valid. Open any transaction in the explorer.
          </p>
        </div>
        <div className="lg:col-span-8">
          <Code>{PRECOMPILE_COMMANDS}</Code>
          <p className="mt-4 text-[14px] text-ink-2">
            The signed vector is public and reproducible. The key comes from a public seed and holds nothing. It is signed deterministically so it reproduces byte for byte; wallets sign hedged, with fresh randomness each time. Regenerate it with
            the SDK:
          </p>
          <Code>{REGENERATE}</Code>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
            <li>
              <a href={VERIFY.vectorJson} className="link arrow text-[15px]">
                Vector: key, message, context, signature
              </a>
            </li>
            <li>
              <Link href="/docs/" className="link arrow text-[15px]">
                Precompile ABI and gas
              </Link>
            </li>
            <li>
              <a href={`${MAINNET.explorer}/txs`} className="link arrow text-[15px]" target="_blank" rel="noreferrer noopener">
                Mainnet transactions
              </a>
            </li>
          </ul>
        </div>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">What these calls do not prove</h2>
        </div>
        <ul className="grid gap-3 text-[15px] text-ink-2 lg:col-span-8">
          {[
            "No independent review or audit of the vault, the bridge or the node has taken place. A balance proves inventory, not code correctness.",
            "The Robinhood Chain side of the bridge is controlled by classical secp256k1 guardian keys and a single admin key today; bridged funds there sit outside the post-quantum claim.",
            "The reserve backs ERC-20 MRV one for one by construction. It says nothing about price, markets or liquidity on any venue.",
            "The figures move with every transfer. A figure read yesterday is not today's figure; read it again.",
          ].map((t) => (
            <li key={t} className="border-l-2 border-warn pl-4">
              {t}
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Related</h2>
        <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
          <li>
            <Link href="/token/" className="link arrow text-[15px]">
              MRV and supply
            </Link>
          </li>
          <li>
            <Link href="/bridge/" className="link arrow text-[15px]">
              Bridge status and risk
            </Link>
          </li>
          <li>
            <Link href="/core-v1/" className="link arrow text-[15px]">
              Core v1 evidence
            </Link>
          </li>
          <li>
            <Link href="/roadmap/" className="link arrow text-[15px]">
              Roadmap
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}
