# Security policy

Takar runs on testnets only (Ethereum Sepolia with test USDC, Solana devnet). The contracts are not audited.

## Reporting a vulnerability

Please report privately through GitHub: **Security → Report a vulnerability** on this repository (a private security advisory). Include the file or contract, what an attacker could do, and steps to reproduce. You should get a first reply within three days.

Please do not open a public issue for a vulnerability, and do not test against funds or keys you do not own.

## Scope

- Contracts in `onchain/src` (TakarSettle, TakarBond) and the Solana program in `solana/`
- The API in `api/` and the site served from this repository
- The `takar-mcp` package (`mcp/`), published from GitHub Actions with npm Trusted Publishing and provenance

A disagreement with a desk verdict about a miner's answer is not a security issue: use the dispute template in Issues instead.
