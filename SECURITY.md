# Security policy

Takar runs on testnets only (Ethereum Sepolia with test USDC, Solana devnet). The contracts are not audited.

## Reporting a vulnerability

Please report privately through GitHub: **Security → Report a vulnerability** on this repository, or directly at https://github.com/PugarHuda/takar/security/advisories/new (a private security advisory). Include the file or contract, what an attacker could do, and steps to reproduce. You should get a first reply within three days. We aim to confirm or rule out a report within seven days, fix confirmed issues in testnet code within fourteen, and publish the advisory with credit to the reporter once the fix is live (coordinated disclosure).

Please do not open a public issue for a vulnerability, and do not test against funds or keys you do not own.

## Scope

- Contracts in `onchain/src` (TakarSettle, TakarBond) and the Solana program in `solana/`
- The API in `api/` and the site served from this repository
- The `takar-mcp` package (`mcp/`), published from GitHub Actions with npm Trusted Publishing and provenance

A disagreement with a desk verdict about a miner's answer is not a security issue: use the dispute template in Issues instead.

## Known advisories we cannot fix yet

The Solana devnet escrow pins dependencies through Anchor 0.31 and `@solana/web3.js` 1.x. These advisories have no fix that keeps those versions, and the code that carries them runs only on devnet from a maintainer's machine, never in the API or the site:

- `bigint-buffer` (GHSA-3gc7-fjrx-p6mg), through `@solana/spl-token`: no patched release exists.
- Rust crates in `solana/Cargo.lock` through the Solana SDK: `curve25519-dalek` 4.x (fixed only in 5.1), `rand` 0.7, and the unmaintained `bincode` 1.x and `libsecp256k1`.

They are listed here rather than suppressed, and get upgraded when Anchor moves.
