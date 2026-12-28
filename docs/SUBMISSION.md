# DoraHacks BUIDL draft — Stellar Hacks: Full Orbit
Register/submit: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
Deadline: 29 Dec 2026 20:00 UTC (30 Dec 03:00 WIB). Pool $10,000 XLM, top 10.

## Title
AgentPay Receipt — escrowed per-call payments between AI agents on Stellar

## Description (paste-ready)
AI agents can already sell API calls; paying for them still needs a human card.
AgentPay Receipt lets an agent lock XLM in escrow against a receipt hash of the
delivered result. The provider claims by presenting the matching hash; if the
deadline passes, the payer refunds automatically. We built it from a real
weather-oracle agent that sells calls per request, and demo the full loop on
Stellar testnet: lock -> deliver -> verify receipt -> claim, with explorer links.
Soroban contract (hash-gated claim, refund path, unit tests) plus a runnable
JS demo using claimable balances with the receipt hash in the memo.

## Checklist before submit
- [ ] Push local code to public repo https://github.com/imam234919/stellar-agentpay (currently README only, verified 16 Dec 2026) — needs gh login (parent/browser)
- [x] Run app demo, paste tx hashes + explorer links here
  - Escrow lock: aec821f3ac304713ea8bb4154fbaef5d3a1b3a8255416837f1f7d93463d8d523
    https://stellar.expert/explorer/testnet/tx/aec821f3ac304713ea8bb4154fbaef5d3a1b3a8255416837f1f7d93463d8d523
  - Claimable balance: 00000000aae8e81fca7f1b6c7902fbce37f72a6339e75088eeb71f05c56a9782e9a6a127
  - Provider claim: d3cdeedd8de303a297b600ca91980c2b8936289060c4834fb4102eb860011410
    https://stellar.expert/explorer/testnet/tx/d3cdeedd8de303a297b600ca91980c2b8936289060c4834fb4102eb860011410
  - Receipt hash (tx memo): 2532bff248871f54843b92125554cb741ad9115ea460c4a45c040e6017aeb579
- [ ] Deploy Soroban contract if Rust toolchain available; paste contract ID
- [ ] 2-min faceless demo video (screen record + AI voiceover), upload YouTube
- [ ] DoraHacks registered + AgentPay Receipt Build draft created 16 Dec 2026; finalize + submit before 29 Dec 20:00 UTC
- [ ] XLM payout wallet ready if placed (create Stellar wallet, save seed securely — Imam only)
