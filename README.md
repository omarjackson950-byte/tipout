# TipOut

TipOut is a tip-pool payout for a small bar or restaurant. The house enters one shift: who worked, the role weights, the hours, and the tips. A Soroban contract holds the pool and pays each person their share in testnet USDC. Every share comes with a plain-language explanation of the arithmetic.

The idea comes from Omar Jackson's experience bussing at Wonderbarz, where the tip-out was counted by hand at the end of the night. This repository does not claim anything else about that job, and it does not invent users or volume.

Testnet only. The USDC in this project has no dollar value.

## The problem

At close, someone dumps the jar and the card tips on the bar and splits them with a calculator or a group text. The points differ by role. The hours differ by who got cut. Rounding never lands on a clean cent. People argue, and the cash often goes out late.

TipOut keeps that same house split, writes it down, and pays it from an escrow so the total that leaves the contract is the total that went in.

## What a shift does

1. The house account opens a shift with a name, a staff list, a weight per role, and hours.
2. The house deposits the counted tips. Anyone else can add testnet USDC while the shift is open, which is how a QR tip lands in the same pool.
3. The contract splits the escrow in USDC base units (7 decimal places). Shares sum to the escrow exactly.
4. Settle pays every non-zero share in one transaction. Cancel sends whatever is still held back to the account that opened the shift.

Only the account that opened a shift can settle or cancel it. The address stored as `admin` is the deployer. It does not own other people's shifts.

## How a share is computed

Hours are stored as hundredths of an hour, so 5.50 hours is `550`. Points are `weight × hours`. There are no floats.

Each person's floor is `pool × points / total_points`, in base units. The units the floors do not cover go, one each, to the largest remainders. A tie goes to the earlier person on the list. Someone with zero points is listed and paid nothing.

The example shift on testnet is three roles at weight 10 and 5.00 hours, so each has 5,000 raw points, which is 50 points after dividing by 100. The pool is $10.00 (`100,000,000` base units): $8.00 from the house and $2.00 from a second account.

| Role | Exact payout | To the cent |
| --- | --- | --- |
| Server | 33,333,334 units ($3.3333334) | $3.33 |
| Busser | 33,333,333 units ($3.3333333) | $3.33 |
| Bartender | 33,333,333 units ($3.3333333) | $3.33 |

The cent amounts add to $9.99. The exact amounts add to $10.00. The one leftover base unit went to the server because the remainders tied and that name is first. A base unit is one ten-millionth of one USDC. The receipt says this in sentences, so nobody has to reverse the rounding from a group text.

Those sentences are a fixed template over the on-chain numbers. The same shift always produces the same words. There is no language-model API and no API key. The web preview uses the same split as the contract. `fixtures/splits.json` is checked by both the Rust tests and the TypeScript tests.

## Architecture

```mermaid
flowchart LR
  house[House phone] --> app[TipOut web app]
  customer[Customer QR] --> app
  app --> rpc[Stellar testnet RPC]
  rpc --> tipout[TipOut contract]
  tipout --> usdc[Circle testnet USDC]
  usdc --> staff[Staff accounts]
```

- `contracts/tipout` is the Soroban contract. `src/split.rs` is the rounding. `src/lib.rs` is the escrow: open, deposit, settle, cancel, and the views a phone needs.
- `web` is a React app. It reads the contract for the example shift and, when you paste a testnet secret, signs from the browser. The secret stays in `sessionStorage`. Nothing is sent to a TipOut server, because there isn't one.
- State lives on the contract. The app does not have its own database.

USDC is the Circle testnet asset, not a lookalike token.

| | |
| --- | --- |
| Code | USDC |
| Issuer | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| Stellar Asset Contract | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Decimals | 7 |

## Deployed on testnet

Network passphrase: `Test SDF Network ; September 2015`

RPC: `https://soroban-testnet.stellar.org`

| | |
| --- | --- |
| TipOut contract | [`CDB5FYKRGRTW27A2LHPVH7GNJRTGP3V5WSNUJAXEJEDNU4MXITCI7YZB`](https://stellar.expert/explorer/testnet/contract/CDB5FYKRGRTW27A2LHPVH7GNJRTGP3V5WSNUJAXEJEDNU4MXITCI7YZB) |
| Wasm hash | `b7cc1d2e293daec6ea562ff8dbf54d90f5d33feca0e1b5b9e189f63c8d1185b4` |
| Wasm upload | [`fb8d726ab956ff5e7bd4d6361511ea88ed3076be7bd3f6909df36e483532aa5b`](https://stellar.expert/explorer/testnet/tx/fb8d726ab956ff5e7bd4d6361511ea88ed3076be7bd3f6909df36e483532aa5b) |
| Deploy | [`c29f88ad7bfdc79f0208a620ddb58e1496d48779f50c47e8bcce6a7f3d79167b`](https://stellar.expert/explorer/testnet/tx/c29f88ad7bfdc79f0208a620ddb58e1496d48779f50c47e8bcce6a7f3d79167b) |
| Create shift 1 | [`b5eda4a4d811d86460683050adac9e991ef71faa75d07a85ab0c1fe25fd5eff1`](https://stellar.expert/explorer/testnet/tx/b5eda4a4d811d86460683050adac9e991ef71faa75d07a85ab0c1fe25fd5eff1) |
| House deposit, $8.00 | [`2562a4261d4e27bab0186929d49e30acf5c14996a3e88dd857306ca90962b09e`](https://stellar.expert/explorer/testnet/tx/2562a4261d4e27bab0186929d49e30acf5c14996a3e88dd857306ca90962b09e) |
| Second payer, $2.00 | [`d97a15c39024a0b43b83024b4496cf46140b5a458e2801c189e4424b8952989d`](https://stellar.expert/explorer/testnet/tx/d97a15c39024a0b43b83024b4496cf46140b5a458e2801c189e4424b8952989d) |
| Settle | [`c17e83802214470a5c706138105dd53609e7d662ff43286ca0304fbd02444b34`](https://stellar.expert/explorer/testnet/tx/c17e83802214470a5c706138105dd53609e7d662ff43286ca0304fbd02444b34) |

After settle, Horizon shows these Circle USDC balances for the three staff accounts. They are test accounts created for the demo, not employees.

| Role | Account | Balance |
| --- | --- | --- |
| Server | `GBZ2NLKMDALWCJDSKLZT6HWLLNKDMFK4VWGM4YMFR2ZM6SVD2AIBDDCL` | 3.3333334 |
| Busser | `GAX7PXFZ56VX5O6NEOVG3K4HAQTUBYXEEMS2BFZVIM4KSAJCQBIEFMNC` | 3.3333333 |
| Bartender | `GCS6KLOPI7MYBXAG3XDO46PLPA2W6KMQFTWYCYNRZSDNZIRJO7667LRG` | 3.3333333 |

The deployer address is `GCHYTJNZRIX5LWOHBN6AF7MQGQGB45FIHTA3T6X57RLCM3RE4UGOUDCS`. Its secret is not in this repository. You do not need it to read shift 1 or to open a new shift with your own key.

## How to run

You need Rust 1.100 or newer (the `rust-toolchain.toml` pins 1.100.1), the `wasm32v1-none` target, Stellar CLI 30.0.1 or newer, and Node.js 22.

```bash
rustup target add wasm32v1-none
cargo test --manifest-path contracts/tipout/Cargo.toml
cd web
npm install
npm test
npm run dev
```

Open the URL Vite prints. The home page loads shift 1 from testnet and shows each explanation. Lookup accepts one of the staff addresses above. No secret is required to read.

To pay a shift of your own on the same contract:

1. In the app, choose **Make a key**, then **Fund with Friendbot**, then **Trust USDC**. Friendbot creates the account with test XLM. The trustline lets it hold Circle testnet USDC.
2. Get testnet USDC from the [Circle faucet](https://faucet.circle.com/). Choose USDC and Stellar Testnet, and paste the public address. Circle asks for a CAPTCHA and sends 20 USDC per address every two hours. A proof-of-work faucet for the same Circle asset is `npx @sozu/faucet@0.2.0 claim <YOUR_G_ADDRESS>` after the trustline exists.
3. On each staff row, **Make a testnet address** funds an account and opens its USDC trustline. A payout fails for the whole shift if any recipient cannot hold USDC.
4. Enter the weights your house already uses and the hours. **Pay the shift** creates the shift, deposits the pool, and settles it. **Leave the pool open** stops before settle and shows a QR code. A second funded account can add USDC from that page. Then the opener pays everyone.

From the CLI, the same path is `bash scripts/demo-shift.sh` after you set `HOUSE`, `TIPPER`, `SERVER`, `BUSSER`, and `BARTENDER` to Stellar CLI identity names. The script does not contain secrets.

A classic trustline, if you prefer the CLI to the button:

```bash
stellar contract invoke \
  --contract-id CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA \
  --source-account YOUR_IDENTITY \
  --network testnet \
  --send yes \
  -- trust \
  --addr YOUR_G_ADDRESS
```

To deploy a fresh copy instead of using the contract above:

```bash
stellar contract build --manifest-path contracts/tipout/Cargo.toml
stellar contract deploy \
  --wasm contracts/tipout/target/wasm32v1-none/release/tipout.wasm \
  --source-account YOUR_IDENTITY \
  --network testnet \
  -- \
  --admin YOUR_G_ADDRESS \
  --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
```

Put the new contract id in `deployments/testnet.json` if you want the app to read it. Do not put a secret in that file.

## Tests

`cargo test --manifest-path contracts/tipout/Cargo.toml` covers the split vectors, a property check that every share is the floor or one base unit above it and that the shares sum to the pool, plus contract flows: an uneven payout, weighted hours, a zero-hour line, two shifts that do not share escrow, cancel back to the opener, duplicate addresses, too many people, a second settle, and a stranger who cannot settle someone else's shift.

`cd web && npm test` checks the same vectors, dollar parsing, and the wording of the explanation, including the cent gap.

## How this maps to the rubric

- **Working product.** The contract is deployed. Shift 1 was funded by two accounts and paid three staff in Circle testnet USDC. The transactions above are the record. `npm run dev` shows that shift without a secret.
- **Innovation.** The escrow is not a new idea. The part that is meant to matter at close is the explanation of the leftover base units, including when the cent display adds up short of the pool. The QR page is the same deposit function a second payer uses.
- **Market fit.** The user is the person closing a small bar: one shift, role weights the house already chose, hours, and a payout people can read. Weights in the form are starting numbers, not an industry rule.
- **Code quality.** The rounding lives in one function with shared fixtures. The contract updates escrow before it transfers. Tests cover the awkward cases. Secrets are not in the repo.

## What was left out

Passkey staff wallets were not included. Stellar's Smart Account Kit creates a wallet with a WebAuthn ceremony and submits through the OpenZeppelin Channels relayer, which needs an API key. This environment has no platform authenticator, and a relayer key would be a secret. The contract pays any Stellar address, so a passkey account can be a recipient later without a contract change.

Customer tipping is the QR page and the second deposit on shift 1. There is no claim that a phone camera was used in a bar.

Cancel returns the whole remaining escrow to the opener. It does not refund a customer tip to that customer.

## A public link

`npm run build` writes a static site to `web/dist`. Routes use a hash (`/#/shift/1`), so the build can be hosted as files. GitHub Pages, Cloudflare Pages, or any static host will do, at no cost beyond the host's free tier. The app talks only to public testnet RPC and Horizon.

The one-command local demo remains `cd web && npm install && npm test && npm run dev`.

## License

MIT. See [LICENSE](LICENSE).
