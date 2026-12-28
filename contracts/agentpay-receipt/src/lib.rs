#![no_std]
//! AgentPay Receipt — escrow for AI-agent API payments on Stellar (Soroban).
//!
//! Flow:
//! 1. `initialize(admin, token)` once (token = SAC, e.g. native XLM SAC on testnet).
//! 2. An agent (payer) calls `create_job(provider, amount, receipt_hash, deadline)`;
//!    funds move payer -> contract and are locked.
//! 3. The API provider calls `claim(job_id, receipt_hash)` presenting the hash of
//!    the delivered result; on match, funds move contract -> provider.
//! 4. If the deadline passes unclaimed, the payer calls `refund(job_id)`.
//!
//! The receipt hash binds payment to a specific delivered payload without
//! putting the payload on-chain. Testnet demo only — unaudited.

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, token, Address, BytesN, Env,
};

#[derive(Clone)]
#[contracttype]
pub enum DataKey {
    Admin,
    Token,
    NextId,
    Job(u64),
}

#[derive(Clone, PartialEq, Debug)]
#[contracttype]
pub enum Status {
    Locked,
    Claimed,
    Refunded,
}

#[derive(Clone, Debug)]
#[contracttype]
pub struct Job {
    pub payer: Address,
    pub provider: Address,
    pub amount: i128,
    pub receipt_hash: BytesN<32>,
    pub deadline: u64,
    pub status: Status,
}

#[contract]
pub struct AgentPayReceipt;

#[contractimpl]
impl AgentPayReceipt {
    pub fn initialize(env: Env, admin: Address, token: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("already initialized");
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::NextId, &0u64);
    }

    pub fn create_job(
        env: Env,
        payer: Address,
        provider: Address,
        amount: i128,
        receipt_hash: BytesN<32>,
        deadline: u64,
    ) -> u64 {
        payer.require_auth();
        if amount <= 0 {
            panic!("amount must be positive");
        }
        if deadline <= env.ledger().timestamp() {
            panic!("deadline must be in the future");
        }
        let token_id: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        let token_client = token::Client::new(&env, &token_id);
        token_client.transfer(&payer, &env.current_contract_address(), &amount);

        let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap();
        env.storage().instance().set(&DataKey::NextId, &(id + 1));
        let job = Job {
            payer,
            provider,
            amount,
            receipt_hash,
            deadline,
            status: Status::Locked,
        };
        env.storage().persistent().set(&DataKey::Job(id), &job);
        env.events()
            .publish((symbol_short!("created"), id), job.amount);
        id
    }

    pub fn claim(env: Env, job_id: u64, receipt_hash: BytesN<32>) {
        let mut job = Self::load(&env, job_id);
        job.provider.require_auth();
        if job.status != Status::Locked {
            panic!("job not locked");
        }
        if env.ledger().timestamp() > job.deadline {
            panic!("deadline passed");
        }
        if receipt_hash != job.receipt_hash {
            panic!("receipt hash mismatch");
        }
        job.status = Status::Claimed;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);
        Self::pay(&env, &job.provider, job.amount);
        env.events()
            .publish((symbol_short!("claimed"), job_id), job.amount);
    }

    pub fn refund(env: Env, job_id: u64) {
        let mut job = Self::load(&env, job_id);
        job.payer.require_auth();
        if job.status != Status::Locked {
            panic!("job not locked");
        }
        if env.ledger().timestamp() <= job.deadline {
            panic!("deadline not reached");
        }
        job.status = Status::Refunded;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);
        Self::pay(&env, &job.payer, job.amount);
        env.events()
            .publish((symbol_short!("refunded"), job_id), job.amount);
    }

    pub fn get_job(env: Env, job_id: u64) -> Job {
        Self::load(&env, job_id)
    }

    fn load(env: &Env, job_id: u64) -> Job {
        env.storage()
            .persistent()
            .get(&DataKey::Job(job_id))
            .expect("job not found")
    }

    fn pay(env: &Env, to: &Address, amount: i128) {
        let token_id: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(env, &token_id).transfer(
            &env.current_contract_address(),
            to,
            &amount,
        );
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger as _};
    use soroban_sdk::{token::StellarAssetClient, BytesN};

    fn setup() -> (Env, AgentPayReceiptClient<'static>, Address, Address, Address) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000);
        let admin = Address::generate(&env);
        let payer = Address::generate(&env);
        let provider = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let token_id = sac.address();
        StellarAssetClient::new(&env, &token_id).mint(&payer, &10_000);
        let contract_id = env.register(AgentPayReceipt, ());
        let client = AgentPayReceiptClient::new(&env, &contract_id);
        client.initialize(&admin, &token_id);
        (env, client, payer, provider, token_id)
    }

    #[test]
    fn claim_with_matching_receipt_pays_provider() {
        let (env, client, payer, provider, token_id) = setup();
        let hash = BytesN::from_array(&env, &[7u8; 32]);
        let id = client.create_job(&payer, &provider, &2_500, &hash, &2_000);
        client.claim(&id, &hash);
        let token = token::Client::new(&env, &token_id);
        assert_eq!(token.balance(&provider), 2_500);
        assert_eq!(token.balance(&payer), 7_500);
        assert_eq!(client.get_job(&id).status, Status::Claimed);
    }

    #[test]
    #[should_panic(expected = "receipt hash mismatch")]
    fn claim_with_wrong_receipt_fails() {
        let (env, client, payer, provider, _) = setup();
        let hash = BytesN::from_array(&env, &[7u8; 32]);
        let wrong = BytesN::from_array(&env, &[9u8; 32]);
        let id = client.create_job(&payer, &provider, &2_500, &hash, &2_000);
        client.claim(&id, &wrong);
    }

    #[test]
    fn refund_after_deadline_returns_funds() {
        let (env, client, payer, provider, token_id) = setup();
        let hash = BytesN::from_array(&env, &[7u8; 32]);
        let id = client.create_job(&payer, &provider, &2_500, &hash, &2_000);
        env.ledger().set_timestamp(2_001);
        client.refund(&id);
        let token = token::Client::new(&env, &token_id);
        assert_eq!(token.balance(&payer), 10_000);
        assert_eq!(client.get_job(&id).status, Status::Refunded);
    }
}
