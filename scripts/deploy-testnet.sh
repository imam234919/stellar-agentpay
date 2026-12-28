#!/usr/bin/env bash
# Deploy AgentPay Receipt Soroban contract to Stellar TESTNET.
# Prereqs: Rust + wasm32v1-none target + Stellar CLI.
#   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
#   rustup target add wasm32v1-none
#   cargo install --locked stellar-cli
set -euo pipefail
cd "$(dirname "$0")/../contracts/agentpay-receipt"

stellar keys generate --fund agentpay-deployer --network testnet || true
DEPLOYER=$(stellar keys address agentpay-deployer)
echo "deployer: $DEPLOYER"

stellar contract build
WASM=$(ls target/wasm32v1-none/release/*.wasm | head -1)
CONTRACT_ID=$(stellar contract deploy --wasm "$WASM" --source agentpay-deployer --network testnet)
echo "contract: $CONTRACT_ID"
echo "explorer: https://stellar.expert/explorer/testnet/contract/$CONTRACT_ID"

# Native XLM Stellar Asset Contract id on testnet:
XLM_SAC=$(stellar contract id asset --asset native --network testnet)
stellar contract invoke --id "$CONTRACT_ID" --source agentpay-deployer --network testnet -- \
  initialize --admin "$DEPLOYER" --token "$XLM_SAC"
echo "initialized with token SAC: $XLM_SAC"
echo "$CONTRACT_ID" > ../../deployment.testnet.txt
