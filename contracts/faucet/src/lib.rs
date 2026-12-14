//! A one-time claim of the token this contract holds.
//!
//! TipOut uses it so a judge can get Circle testnet USDC without Circle's
//! CAPTCHA. The tokens are the same testnet USDC. Each address claims once.
//! When the contract is empty, claims stop.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, Env, MuxedAddress,
};

const TTL_THRESHOLD: u32 = 17_280;
const TTL_EXTEND: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyClaimed = 1,
    Empty = 2,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Token,
    Each,
    Claimed(Address),
}

#[contractevent(topics = ["claimed"], data_format = "single-value")]
#[derive(Clone, Debug)]
pub struct Claimed {
    #[topic]
    pub caller: Address,
    pub amount: i128,
}

#[contract]
pub struct Faucet;

#[contractimpl]
impl Faucet {
    pub fn __constructor(env: Env, token: Address, each: i128) {
        if each <= 0 {
            panic!("claim size must be positive");
        }
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Each, &each);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    }

    pub fn claim(env: Env, caller: Address) -> Result<i128, Error> {
        caller.require_auth();
        let key = DataKey::Claimed(caller.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyClaimed);
        }
        let token_id: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        let each: i128 = env.storage().instance().get(&DataKey::Each).unwrap();
        let token = TokenClient::new(&env, &token_id);
        if token.balance(&env.current_contract_address()) < each {
            return Err(Error::Empty);
        }
        env.storage().persistent().set(&key, &true);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        token.transfer(
            &env.current_contract_address(),
            &MuxedAddress::from(&caller),
            &each,
        );
        Claimed {
            caller,
            amount: each,
        }
        .publish(&env);
        Ok(each)
    }

    pub fn claimed(env: Env, caller: Address) -> bool {
        let key = DataKey::Claimed(caller);
        let claimed = env.storage().persistent().has(&key);
        if claimed {
            env.storage()
                .persistent()
                .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
        }
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        claimed
    }

    pub fn each(env: Env) -> i128 {
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        env.storage().instance().get(&DataKey::Each).unwrap()
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::token::StellarAssetClient;
    use soroban_sdk::{Address, Env};

    #[test]
    fn pays_each_address_once_and_then_runs_dry() {
        let env = Env::default();
        env.mock_all_auths();
        let issuer = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(issuer);
        let token = sac.address();
        let each = 5_000_000i128;
        let contract = env.register(Faucet, (&token, &each));
        let client = FaucetClient::new(&env, &contract);
        let asset = StellarAssetClient::new(&env, &token);
        asset.mint(&contract, &(each * 2));

        let first = Address::generate(&env);
        let second = Address::generate(&env);
        let third = Address::generate(&env);
        assert_eq!(client.claim(&first), each);
        assert!(client.claimed(&first));
        assert_eq!(client.try_claim(&first), Err(Ok(Error::AlreadyClaimed)));
        assert_eq!(client.claim(&second), each);
        assert_eq!(client.try_claim(&third), Err(Ok(Error::Empty)));
        let balances = soroban_sdk::token::TokenClient::new(&env, &token);
        assert_eq!(balances.balance(&first), each);
        assert_eq!(balances.balance(&contract), 0);
    }
}
