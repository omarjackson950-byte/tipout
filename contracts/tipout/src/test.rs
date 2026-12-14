use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{Address, Env, String, Vec};

struct Deployed<'a> {
    client: TipOutClient<'a>,
    admin: Address,
    token: Address,
    contract: Address,
    asset: StellarAssetClient<'a>,
}

fn deploy(env: &Env) -> Deployed<'_> {
    env.mock_all_auths();
    env.ledger().set_timestamp(1_735_689_600);
    let admin = Address::generate(env);
    let issuer = Address::generate(env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token = sac.address();
    let contract = env.register(TipOut, (&admin, &token));
    let client = TipOutClient::new(env, &contract);
    let asset = StellarAssetClient::new(env, &token);
    Deployed {
        client,
        admin,
        token,
        contract,
        asset,
    }
}

fn member(env: &Env, account: &Address, role: &str, weight: u32, hours: u32) -> Member {
    Member {
        account: account.clone(),
        name: String::from_str(env, role),
        role: String::from_str(env, role),
        weight,
        hours,
    }
}

fn three_staff(env: &Env) -> (Address, Address, Address, Vec<Member>) {
    let server = Address::generate(env);
    let busser = Address::generate(env);
    let bartender = Address::generate(env);
    let mut members = Vec::new(env);
    members.push_back(member(env, &server, "Server", 10, 500));
    members.push_back(member(env, &busser, "Busser", 10, 500));
    members.push_back(member(env, &bartender, "Bartender", 10, 500));
    (server, busser, bartender, members)
}

fn balances(env: &Env, token: &Address, accounts: &[Address]) -> Vec<i128> {
    let client = TokenClient::new(env, token);
    let mut out = Vec::new(env);
    for account in accounts {
        out.push_back(client.balance(account));
    }
    out
}

#[test]
fn pays_a_pool_that_does_not_divide_evenly() {
    let env = Env::default();
    let deployed = deploy(&env);
    deployed.asset.mint(&deployed.admin, &1_000_000_000);
    let (server, busser, bartender, members) = three_staff(&env);
    let id = deployed.client.create_shift(
        &deployed.admin,
        &String::from_str(&env, "Friday close"),
        &members,
    );

    let customer = Address::generate(&env);
    deployed.asset.mint(&customer, &20_000_000);
    deployed.client.deposit(&deployed.admin, &id, &80_000_000);
    deployed.client.deposit(&customer, &id, &20_000_000);

    let shift = deployed.client.get_shift(&id);
    assert_eq!(shift.status, STATUS_FUNDING);
    assert_eq!(shift.pool, 100_000_000);
    assert_eq!(shift.escrow, 100_000_000);
    assert_eq!(shift.deposits.len(), 2);
    assert_eq!(
        TokenClient::new(&env, &deployed.token).balance(&deployed.contract),
        100_000_000
    );

    let preview = deployed.client.preview(&id);
    let lines = deployed.client.settle(&deployed.admin, &id);
    assert_eq!(lines, preview);
    assert_eq!(lines.get(0).unwrap().amount, 33_333_334);
    assert_eq!(lines.get(1).unwrap().amount, 33_333_333);
    assert_eq!(lines.get(2).unwrap().amount, 33_333_333);
    assert_eq!(
        lines.get(0).unwrap().amount + lines.get(1).unwrap().amount + lines.get(2).unwrap().amount,
        100_000_000
    );

    let paid = deployed.client.get_shift(&id);
    assert_eq!(paid.status, STATUS_SETTLED);
    assert_eq!(paid.escrow, 0);
    assert_eq!(paid.pool, 100_000_000);
    assert_eq!(paid.settled_at, 1_735_689_600);
    assert_eq!(
        TokenClient::new(&env, &deployed.token).balance(&deployed.contract),
        0
    );
    assert_eq!(
        balances(&env, &deployed.token, &[server, busser, bartender]),
        {
            let mut expected = Vec::new(&env);
            expected.push_back(33_333_334);
            expected.push_back(33_333_333);
            expected.push_back(33_333_333);
            expected
        }
    );

    let server_shifts = deployed.client.staff_shifts(&lines.get(0).unwrap().account);
    assert_eq!(server_shifts.len(), 1);
    assert_eq!(server_shifts.get(0).unwrap(), id);
}

#[test]
fn weighted_hours_match_the_shared_vector() {
    let env = Env::default();
    let deployed = deploy(&env);
    deployed.asset.mint(&deployed.admin, &165_000_000);
    let mut members = Vec::new(&env);
    members.push_back(member(&env, &Address::generate(&env), "Server", 10, 600));
    members.push_back(member(&env, &Address::generate(&env), "Busser", 6, 550));
    members.push_back(member(&env, &Address::generate(&env), "Bartender", 10, 700));
    members.push_back(member(&env, &Address::generate(&env), "Host", 5, 400));
    let id = deployed.client.create_shift(
        &deployed.admin,
        &String::from_str(&env, "Saturday"),
        &members,
    );
    deployed.client.deposit(&deployed.admin, &id, &165_000_000);
    let lines = deployed.client.settle(&deployed.admin, &id);
    assert_eq!(lines.get(0).unwrap().points, 6_000);
    assert_eq!(lines.get(1).unwrap().points, 3_300);
    assert_eq!(lines.get(2).unwrap().points, 7_000);
    assert_eq!(lines.get(3).unwrap().points, 2_000);
    assert_eq!(lines.get(0).unwrap().amount, 54_098_361);
    assert_eq!(lines.get(1).unwrap().amount, 29_754_098);
    assert_eq!(lines.get(2).unwrap().amount, 63_114_754);
    assert_eq!(lines.get(3).unwrap().amount, 18_032_787);
}

#[test]
fn zero_hours_take_nothing_and_two_shifts_stay_separate() {
    let env = Env::default();
    let deployed = deploy(&env);
    deployed.asset.mint(&deployed.admin, &50_000_000);
    let working = Address::generate(&env);
    let cut = Address::generate(&env);
    let mut first = Vec::new(&env);
    first.push_back(member(&env, &working, "Server", 10, 400));
    first.push_back(member(&env, &cut, "Busser", 6, 0));
    let mut second_members = Vec::new(&env);
    second_members.push_back(member(&env, &working, "Server", 1, 100));
    let first_id =
        deployed
            .client
            .create_shift(&deployed.admin, &String::from_str(&env, "Lunch"), &first);
    let second_id = deployed.client.create_shift(
        &deployed.admin,
        &String::from_str(&env, "Dinner"),
        &second_members,
    );
    deployed
        .client
        .deposit(&deployed.admin, &first_id, &10_000_000);
    deployed
        .client
        .deposit(&deployed.admin, &second_id, &4_000_000);

    let lines = deployed.client.settle(&deployed.admin, &first_id);
    assert_eq!(lines.get(0).unwrap().amount, 10_000_000);
    assert_eq!(lines.get(1).unwrap().amount, 0);
    assert_eq!(
        TokenClient::new(&env, &deployed.token).balance(&deployed.contract),
        4_000_000
    );
    let still_open = deployed.client.get_shift(&second_id);
    assert_eq!(still_open.status, STATUS_FUNDING);
    assert_eq!(still_open.escrow, 4_000_000);

    let shifts = deployed.client.staff_shifts(&working);
    assert_eq!(shifts.len(), 2);
    assert_eq!(deployed.client.shift_count(), 2);
}

#[test]
fn cancel_returns_the_escrow_to_the_house() {
    let env = Env::default();
    let deployed = deploy(&env);
    deployed.asset.mint(&deployed.admin, &30_000_000);
    let (_, _, _, members) = three_staff(&env);
    let id =
        deployed
            .client
            .create_shift(&deployed.admin, &String::from_str(&env, "Void"), &members);
    deployed.client.deposit(&deployed.admin, &id, &12_500_000);
    let before = TokenClient::new(&env, &deployed.token).balance(&deployed.admin);
    let refund = deployed.client.cancel(&deployed.admin, &id);
    assert_eq!(refund, 12_500_000);
    assert_eq!(
        TokenClient::new(&env, &deployed.token).balance(&deployed.admin),
        before + refund
    );
    assert_eq!(
        TokenClient::new(&env, &deployed.token).balance(&deployed.contract),
        0
    );
    let shift = deployed.client.get_shift(&id);
    assert_eq!(shift.status, STATUS_CANCELLED);
    assert_eq!(shift.pool, 12_500_000);
    assert_eq!(shift.escrow, 0);
    assert_eq!(
        deployed.client.try_deposit(&deployed.admin, &id, &1),
        Err(Ok(Error::NotFunding))
    );
    assert_eq!(
        deployed.client.try_settle(&deployed.admin, &id),
        Err(Ok(Error::NotFunding))
    );
}

#[test]
fn rejects_bad_shifts_and_a_second_payout() {
    let env = Env::default();
    let deployed = deploy(&env);
    deployed.asset.mint(&deployed.admin, &100_000_000);
    let stranger = Address::generate(&env);
    let (server, busser, _, members) = three_staff(&env);

    let stranger_shift =
        deployed
            .client
            .create_shift(&stranger, &String::from_str(&env, "Theirs"), &members);
    assert_eq!(
        deployed.client.try_settle(&deployed.admin, &stranger_shift),
        Err(Ok(Error::NotAdmin))
    );
    assert_eq!(
        deployed
            .client
            .try_create_shift(&deployed.admin, &String::from_str(&env, ""), &members),
        Err(Ok(Error::BadText))
    );

    let mut empty = Vec::new(&env);
    empty.push_back(member(&env, &server, "Server", 10, 0));
    assert_eq!(
        deployed
            .client
            .try_create_shift(&deployed.admin, &String::from_str(&env, "Zero"), &empty),
        Err(Ok(Error::NoPoints))
    );

    let mut duplicate = Vec::new(&env);
    duplicate.push_back(member(&env, &server, "Server", 10, 100));
    duplicate.push_back(member(&env, &server, "Busser", 6, 100));
    assert_eq!(
        deployed.client.try_create_shift(
            &deployed.admin,
            &String::from_str(&env, "Dupe"),
            &duplicate
        ),
        Err(Ok(Error::DuplicateAccount))
    );

    let mut heavy = Vec::new(&env);
    heavy.push_back(member(&env, &server, "Server", 10_001, 100));
    assert_eq!(
        deployed
            .client
            .try_create_shift(&deployed.admin, &String::from_str(&env, "Heavy"), &heavy),
        Err(Ok(Error::BadWeight))
    );
    let mut long_day = Vec::new(&env);
    long_day.push_back(member(&env, &server, "Server", 10, 2_401));
    assert_eq!(
        deployed.client.try_create_shift(
            &deployed.admin,
            &String::from_str(&env, "Long"),
            &long_day
        ),
        Err(Ok(Error::BadHours))
    );

    let mut crowd = Vec::new(&env);
    let mut n = 0u32;
    while n < 21 {
        crowd.push_back(member(&env, &Address::generate(&env), "Server", 1, 100));
        n += 1;
    }
    assert_eq!(
        deployed
            .client
            .try_create_shift(&deployed.admin, &String::from_str(&env, "Crowd"), &crowd),
        Err(Ok(Error::TooManyStaff))
    );

    let id =
        deployed
            .client
            .create_shift(&deployed.admin, &String::from_str(&env, "Once"), &members);
    assert_eq!(
        deployed.client.try_deposit(&deployed.admin, &id, &0),
        Err(Ok(Error::BadAmount))
    );
    assert_eq!(
        deployed.client.try_deposit(&deployed.admin, &99, &1),
        Err(Ok(Error::NotFound))
    );
    assert_eq!(
        deployed.client.try_settle(&deployed.admin, &id),
        Err(Ok(Error::NothingToPay))
    );
    deployed.client.deposit(&deployed.admin, &id, &9_000_000);
    deployed.client.settle(&deployed.admin, &id);
    assert_eq!(
        deployed.client.try_settle(&deployed.admin, &id),
        Err(Ok(Error::NotFunding))
    );
    assert_eq!(
        deployed.client.try_settle(&stranger, &id),
        Err(Ok(Error::NotAdmin))
    );
    assert_eq!(
        deployed.client.try_deposit(&busser, &id, &1_000_000),
        Err(Ok(Error::NotFunding))
    );
    assert_eq!(deployed.client.admin(), deployed.admin);
    assert_eq!(deployed.client.token(), deployed.token);
}
