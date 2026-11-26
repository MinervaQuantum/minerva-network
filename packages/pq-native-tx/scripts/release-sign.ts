// ML-DSA-65 (FIPS 204) signatures over release files, alongside the classical SSH signature.
//
//   tsx scripts/release-sign.ts keygen <seed-out> <public-key-out>
//   tsx scripts/release-sign.ts sign   <seed-file> <file> <signature-out.json>
//   tsx scripts/release-sign.ts verify <public-key-file> <file> <signature.json>
//
// The signature file records the algorithm, the context string, the signer's public key, the
// SHA-256 of the signed file and the signature over the file bytes. Verification recomputes
// everything from the file; the public key in the signature file is only informational and the
// one supplied on the command line is the one trusted.
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { bytesToHex, generateMLDSA65KeyPair, hexToBytes, signMLDSA65, verifyMLDSA65 } from "../src/index.js";
import type { Hex } from "viem";

const CONTEXT = "MINERVA_RELEASE_V1";
const ALGORITHM = "ML-DSA-65";

function readHexFile(path: string, label: string): Hex {
  const text = readFileSync(path, "utf8").trim();
  if (!/^0x[0-9a-fA-F]+$/.test(text)) throw new Error(`${label} must contain one 0x hex value`);
  return text as Hex;
}
function sha256(bytes: Uint8Array): Hex {
  return `0x${createHash("sha256").update(bytes).digest("hex")}`;
}
function fail(message: string): never {
  console.error(`[minerva-release-pq] ${message}`);
  process.exit(1);
}

const [command, ...args] = process.argv.slice(2);
switch (command) {
  case "keygen": {
    const [seedOut, publicOut] = args;
    if (!seedOut || !publicOut) fail("usage: keygen <seed-out> <public-key-out>");
    const seed = bytesToHex(randomBytes(32));
    const key = generateMLDSA65KeyPair(seed);
    writeFileSync(seedOut, `${seed}\n`, { mode: 0o600 });
    chmodSync(seedOut, 0o600);
    writeFileSync(publicOut, `${key.publicKey}\n`);
    console.log(`[minerva-release-pq] ${ALGORITHM} key generated; keep ${seedOut} offline, publish ${publicOut}`);
    break;
  }
  case "sign": {
    const [seedFile, file, out] = args;
    if (!seedFile || !file || !out) fail("usage: sign <seed-file> <file> <signature-out.json>");
    const key = generateMLDSA65KeyPair(readHexFile(seedFile, "seed file"));
    const message = new Uint8Array(readFileSync(file));
    const signature = signMLDSA65(message, key.privateKey, { context: CONTEXT });
    const record = { algorithm: ALGORITHM, context: CONTEXT, file: file.split("/").pop(), sha256: sha256(message), publicKey: key.publicKey, signature };
    writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
    console.log(`[minerva-release-pq] signed ${file} -> ${out} (${ALGORITHM}, context ${CONTEXT})`);
    break;
  }
  case "verify": {
    const [publicFile, file, sigFile] = args;
    if (!publicFile || !file || !sigFile) fail("usage: verify <public-key-file> <file> <signature.json>");
    const trustedPublicKey = readHexFile(publicFile, "public key file");
    const record = JSON.parse(readFileSync(sigFile, "utf8")) as { algorithm?: string; context?: string; sha256?: string; signature?: Hex; publicKey?: Hex };
    if (record.algorithm !== ALGORITHM || record.context !== CONTEXT) fail(`unexpected algorithm/context in ${sigFile}`);
    if (!record.signature) fail(`no signature in ${sigFile}`);
    const message = new Uint8Array(readFileSync(file));
    if (record.sha256 && record.sha256.toLowerCase() !== sha256(message).toLowerCase()) fail(`${file} does not match the sha256 recorded in ${sigFile}`);
    if (record.publicKey && record.publicKey.toLowerCase() !== trustedPublicKey.toLowerCase()) fail("signature file names a different public key than the trusted one");
    if (!verifyMLDSA65(record.signature, message, trustedPublicKey, { context: CONTEXT })) fail(`${ALGORITHM} signature over ${file} is INVALID`);
    console.log(`[minerva-release-pq] ${ALGORITHM} signature over ${file} is valid (key ${trustedPublicKey.slice(0, 18)}..., ${hexToBytes(trustedPublicKey).length} bytes)`);
    break;
  }
  default:
    fail("usage: keygen | sign | verify");
}
