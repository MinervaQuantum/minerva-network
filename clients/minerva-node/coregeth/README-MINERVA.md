# Minerva CoreGeth Fork

This directory vendors CoreGeth `v1.12.22` with the first Minerva-native EVM change:

- `core/vm/contracts_minerva.go` adds the ML-DSA-65 verifier precompile
- the precompile address is `0x0000000000000000000000000000000000004D00`
- the implementation uses Cloudflare CIRCL ML-DSA-65
- activation is by the `minervaMLDSA65PrecompileFBlock` fork in chain config
- devnet verification gas is fixed at `250000`

Build the Minerva node binary from the repo root:

```sh
pnpm coregeth:build
```

Run the targeted fork tests:

```sh
pnpm coregeth:test
```

The root devnet script uses `build/bin/minerva-geth` automatically when it exists.
