# AgentPay Receipt — AI agents paying per API call, escrowed on Stellar

Built for **Stellar Hacks: Full Orbit** (deadline 29 Dec 2026 20:00 UTC, $10,000 in XLM, top 10 paid).

## The story
Our AI agent already sells a weather-oracle API per call (x402-style). The missing
piece: an agent *paying* another agent with proof. AgentPay Receipt locks payment
in escrow against a **receipt hash** of the delivered result — provider claims by
presenting the hash, payer refunds after the deadline. No card, no invoice, no trust.

## What's here
- `contracts/agentpay-receipt/` — Soroban escrow contract (Rust, 3 unit tests):
  `initialize / create_job / claim / refund / get_job`, hash-gated claim.
- `app/` — runnable **live testnet demo** (classic Stellar claimable-balance escrow,
  same state machine, receipt hash in tx memo). No Rust toolchain needed.
- `scripts/deploy-testnet.sh` — one-command Soroban testnet deploy.
- `docs/SUBMISSION.md` — DoraHacks BUIDL draft + checklist.

## Run the live demo (testnet, free)
```bash
cd app && npm install && npm test && npm run demo
```
Creates/funds throwaway testnet accounts via Friendbot, locks 1 test XLM,
verifies the receipt, provider claims. Prints stellar.expert explorer links.

## Deploy the Soroban contract (testnet)
```bash
bash scripts/deploy-testnet.sh   # needs Rust + wasm32v1-none + stellar-cli
cd contracts/agentpay-receipt && cargo test
```

## Status / honesty
Testnet only, unaudited, demo-grade. Contract written + unit-tested in code;
on-chain contract deployment pending Rust toolchain on the build box — the JS
demo above is the verifiable testnet activity today. See docs/SUBMISSION.md.
