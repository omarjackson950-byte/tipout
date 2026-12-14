//! TipOut holds a shift's tip pool and pays each person their weighted share.
//!
//! The house opens a shift with a staff list (role, weight, hours). That
//! account is the only one that can settle or cancel it. Anyone can add
//! token while it is open, including a customer tip. Settlement is one
//! transaction: the contract
//! computes the split, records it, and transfers each share. Cancelling
//! returns whatever is still held to the house account.
//!
//! Hours are hundredths of an hour (550 is 5.50). Points are weight times
//! that integer, so the contract never uses floating point. Status is
//! 1 while funding, 2 after payout, 3 after cancel.

#![no_std]

mod split;

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, Env, MuxedAddress, String, Vec,
};
use split::{split_pool, SplitError, MAX_SHARES};

pub const STATUS_FUNDING: u32 = 1;
pub const STATUS_SETTLED: u32 = 2;
pub const STATUS_CANCELLED: u32 = 3;

const MAX_WEIGHT: u32 = 10_000;
const MAX_HOURS: u32 = 2_400;
const MAX_DEPOSITS: u32 = 32;
const TTL_THRESHOLD: u32 = 17_280;
const TTL_EXTEND: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotAdmin = 1,
    NotFound = 2,
    NoStaff = 3,
    TooManyStaff = 4,
    DuplicateAccount = 5,
    BadWeight = 6,
    BadHours = 7,
    BadText = 8,
    NoPoints = 9,
    NotFunding = 10,
    NothingToPay = 11,
    BadAmount = 12,
    TooManyDeposits = 13,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Member {
    pub account: Address,
    pub name: String,
    pub role: String,
    pub weight: u32,
    pub hours: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deposit {
    pub from: Address,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub account: Address,
    pub name: String,
    pub role: String,
    pub weight: u32,
    pub hours: u32,
    pub points: i128,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Shift {
    pub id: u32,
    pub owner: Address,
    pub label: String,
    pub status: u32,
    pub pool: i128,
    pub escrow: i128,
    pub opened_at: u64,
    pub settled_at: u64,
    pub members: Vec<Member>,
    pub deposits: Vec<Deposit>,
    pub lines: Vec<Line>,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Token,
    Count,
    Shift(u32),
    Staff(Address),
}

#[contractevent(topics = ["created"], data_format = "single-value")]
#[derive(Clone, Debug)]
pub struct ShiftCreated {
    #[topic]
    pub shift_id: u32,
    pub staff: u32,
}

#[contractevent(topics = ["deposit"], data_format = "single-value")]
#[derive(Clone, Debug)]
pub struct TipDeposited {
    #[topic]
    pub shift_id: u32,
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["settled"], data_format = "single-value")]
#[derive(Clone, Debug)]
pub struct ShiftSettled {
    #[topic]
    pub shift_id: u32,
    pub escrow: i128,
}

#[contractevent(topics = ["cancel"], data_format = "single-value")]
#[derive(Clone, Debug)]
pub struct ShiftCancelled {
    #[topic]
    pub shift_id: u32,
    pub refund: i128,
}

#[contract]
pub struct TipOut;

#[contractimpl]
impl TipOut {
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Count, &0u32);
        bump_instance(&env);
    }

    pub fn create_shift(
        env: Env,
        caller: Address,
        label: String,
        members: Vec<Member>,
    ) -> Result<u32, Error> {
        caller.require_auth();
        check_text(&label, 1, 40)?;
        validate_members(&members)?;

        let count: u32 = env.storage().instance().get(&DataKey::Count).unwrap_or(0);
        let id = count + 1;
        let shift = Shift {
            id,
            owner: caller.clone(),
            label,
            status: STATUS_FUNDING,
            pool: 0,
            escrow: 0,
            opened_at: env.ledger().timestamp(),
            settled_at: 0,
            deposits: Vec::new(&env),
            lines: Vec::new(&env),
            members: members.clone(),
        };
        save_shift(&env, &shift);
        env.storage().instance().set(&DataKey::Count, &id);

        let mut index = 0u32;
        let len = members.len();
        while index < len {
            let member = members.get(index).unwrap();
            remember_staff(&env, &member.account, id);
            index += 1;
        }

        bump_instance(&env);
        ShiftCreated {
            shift_id: id,
            staff: members.len(),
        }
        .publish(&env);
        Ok(id)
    }

    pub fn deposit(env: Env, from: Address, shift_id: u32, amount: i128) -> Result<(), Error> {
        from.require_auth();
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        let mut shift = load_shift(&env, shift_id)?;
        if shift.status != STATUS_FUNDING {
            return Err(Error::NotFunding);
        }
        if shift.deposits.len() >= MAX_DEPOSITS {
            return Err(Error::TooManyDeposits);
        }
        let pool = shift.pool.checked_add(amount).ok_or(Error::BadAmount)?;
        let escrow = shift.escrow.checked_add(amount).ok_or(Error::BadAmount)?;
        shift.pool = pool;
        shift.escrow = escrow;
        shift.deposits.push_back(Deposit {
            from: from.clone(),
            amount,
        });
        save_shift(&env, &shift);

        let token_id = token_id(&env);
        transfer(
            &env,
            &token_id,
            &from,
            &env.current_contract_address(),
            amount,
        );
        TipDeposited {
            shift_id,
            from,
            amount,
        }
        .publish(&env);
        Ok(())
    }

    pub fn settle(env: Env, caller: Address, shift_id: u32) -> Result<Vec<Line>, Error> {
        caller.require_auth();
        let mut shift = load_shift(&env, shift_id)?;
        if caller != shift.owner {
            return Err(Error::NotAdmin);
        }
        if shift.status != STATUS_FUNDING {
            return Err(Error::NotFunding);
        }
        if shift.escrow <= 0 {
            return Err(Error::NothingToPay);
        }
        let lines = compute_lines(&env, &shift.members, shift.escrow)?;
        let mut sum = 0i128;
        let mut index = 0u32;
        while index < lines.len() {
            sum = sum
                .checked_add(lines.get(index).unwrap().amount)
                .ok_or(Error::BadAmount)?;
            index += 1;
        }
        if sum != shift.escrow {
            panic!("tipout split does not match escrow");
        }

        let escrow = shift.escrow;
        shift.status = STATUS_SETTLED;
        shift.escrow = 0;
        shift.settled_at = env.ledger().timestamp();
        shift.lines = lines.clone();
        save_shift(&env, &shift);

        let token_id = token_id(&env);
        let contract = env.current_contract_address();
        let mut pay_index = 0u32;
        while pay_index < lines.len() {
            let line = lines.get(pay_index).unwrap();
            if line.amount > 0 {
                transfer(&env, &token_id, &contract, &line.account, line.amount);
            }
            pay_index += 1;
        }
        ShiftSettled { shift_id, escrow }.publish(&env);
        Ok(lines)
    }

    /// Send whatever the shift still holds back to the house account.
    /// A customer tip is part of the pool once it is deposited. Cancel does
    /// not pay that customer back; the house would handle that off the contract.
    pub fn cancel(env: Env, caller: Address, shift_id: u32) -> Result<i128, Error> {
        caller.require_auth();
        let mut shift = load_shift(&env, shift_id)?;
        if caller != shift.owner {
            return Err(Error::NotAdmin);
        }
        if shift.status != STATUS_FUNDING {
            return Err(Error::NotFunding);
        }
        let refund = shift.escrow;
        let owner = shift.owner.clone();
        shift.status = STATUS_CANCELLED;
        shift.escrow = 0;
        shift.settled_at = env.ledger().timestamp();
        save_shift(&env, &shift);
        if refund > 0 {
            let token_id = token_id(&env);
            transfer(
                &env,
                &token_id,
                &env.current_contract_address(),
                &owner,
                refund,
            );
        }
        ShiftCancelled { shift_id, refund }.publish(&env);
        Ok(refund)
    }

    pub fn preview(env: Env, shift_id: u32) -> Result<Vec<Line>, Error> {
        let shift = load_shift(&env, shift_id)?;
        if shift.status == STATUS_SETTLED {
            return Ok(shift.lines);
        }
        if shift.status == STATUS_CANCELLED {
            return Err(Error::NotFunding);
        }
        compute_lines(&env, &shift.members, shift.escrow)
    }

    pub fn get_shift(env: Env, shift_id: u32) -> Result<Shift, Error> {
        load_shift(&env, shift_id)
    }

    pub fn shift_count(env: Env) -> u32 {
        bump_instance(&env);
        env.storage().instance().get(&DataKey::Count).unwrap_or(0)
    }

    pub fn staff_shifts(env: Env, account: Address) -> Vec<u32> {
        let key = DataKey::Staff(account);
        let ids = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or(Vec::new(&env));
        bump_persistent(&env, &key);
        ids
    }

    pub fn admin(env: Env) -> Address {
        bump_instance(&env);
        admin_id(&env)
    }

    pub fn token(env: Env) -> Address {
        bump_instance(&env);
        token_id(&env)
    }
}

fn admin_id(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Admin).unwrap()
}

fn token_id(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Token).unwrap()
}

fn check_text(value: &String, min: u32, max: u32) -> Result<(), Error> {
    let len = value.len();
    if len < min || len > max {
        return Err(Error::BadText);
    }
    Ok(())
}

fn validate_members(members: &Vec<Member>) -> Result<(), Error> {
    let len = members.len();
    if len == 0 {
        return Err(Error::NoStaff);
    }
    if len > MAX_SHARES as u32 {
        return Err(Error::TooManyStaff);
    }
    let mut any_points = false;
    let mut index = 0u32;
    while index < len {
        let member = members.get(index).unwrap();
        if member.weight > MAX_WEIGHT {
            return Err(Error::BadWeight);
        }
        if member.hours > MAX_HOURS {
            return Err(Error::BadHours);
        }
        check_text(&member.role, 1, 24)?;
        check_text(&member.name, 0, 32)?;
        let mut earlier = 0u32;
        while earlier < index {
            if members.get(earlier).unwrap().account == member.account {
                return Err(Error::DuplicateAccount);
            }
            earlier += 1;
        }
        if member.weight > 0 && member.hours > 0 {
            any_points = true;
        }
        index += 1;
    }
    if !any_points {
        return Err(Error::NoPoints);
    }
    Ok(())
}

fn compute_lines(env: &Env, members: &Vec<Member>, escrow: i128) -> Result<Vec<Line>, Error> {
    let len = members.len() as usize;
    let mut points = [0i128; MAX_SHARES];
    let mut index = 0u32;
    while (index as usize) < len {
        let member = members.get(index).unwrap();
        let product = (member.weight as i128)
            .checked_mul(member.hours as i128)
            .ok_or(Error::BadWeight)?;
        points[index as usize] = product;
        index += 1;
    }
    let mut shares = [0i128; MAX_SHARES];
    if let Err(error) = split_pool(escrow, &points[..len], &mut shares[..len]) {
        return Err(match error {
            SplitError::NoPoints => Error::NoPoints,
            SplitError::Negative | SplitError::Overflow => Error::BadAmount,
            SplitError::Length => Error::TooManyStaff,
        });
    }

    let mut lines = Vec::new(env);
    let mut line_index = 0u32;
    while (line_index as usize) < len {
        let member = members.get(line_index).unwrap();
        lines.push_back(Line {
            account: member.account.clone(),
            name: member.name.clone(),
            role: member.role.clone(),
            weight: member.weight,
            hours: member.hours,
            points: points[line_index as usize],
            amount: shares[line_index as usize],
        });
        line_index += 1;
    }
    Ok(lines)
}

fn load_shift(env: &Env, shift_id: u32) -> Result<Shift, Error> {
    let key = DataKey::Shift(shift_id);
    let shift = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::NotFound)?;
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(shift)
}

fn save_shift(env: &Env, shift: &Shift) {
    let key = DataKey::Shift(shift.id);
    env.storage().persistent().set(&key, shift);
    bump_persistent(env, &key);
    bump_instance(env);
}

fn remember_staff(env: &Env, account: &Address, shift_id: u32) {
    let key = DataKey::Staff(account.clone());
    let mut ids: Vec<u32> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or(Vec::new(env));
    ids.push_back(shift_id);
    env.storage().persistent().set(&key, &ids);
    bump_persistent(env, &key);
}

fn transfer(env: &Env, token_id: &Address, from: &Address, to: &Address, amount: i128) {
    let token = TokenClient::new(env, token_id);
    let dest = MuxedAddress::from(to);
    token.transfer(from, &dest, &amount);
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND);
}

#[cfg(test)]
mod test;
