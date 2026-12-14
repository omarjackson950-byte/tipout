import { basicNodeSigner, Client } from "@stellar/stellar-sdk/contract";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { deployed } from "./config";
import type { ShareLine } from "./explain";

export type HouseSigner = {
  publicKey: string;
  secret: string;
};

export type ChainMember = {
  account: string;
  name: string;
  role: string;
  weight: number;
  hours: number;
};

export type ChainShift = {
  id: number;
  label: string;
  status: number;
  pool: bigint;
  escrow: bigint;
  openedAt: number;
  settledAt: number;
  members: ChainMember[];
  deposits: { from: string; amount: bigint }[];
  lines: ShareLine[];
};

type SignerFns = ReturnType<typeof basicNodeSigner>;

type InvokeResult = {
  result: unknown;
  signAndSend: (options?: { signTransaction?: SignerFns["signTransaction"] }) => Promise<{
    result: unknown;
    sendTransactionResponse?: { hash?: string };
  }>;
};

type TipClient = {
  create_shift: (args: Record<string, unknown>, options?: SignerFns & { publicKey?: string }) => Promise<InvokeResult>;
  deposit: (args: Record<string, unknown>, options?: SignerFns & { publicKey?: string }) => Promise<InvokeResult>;
  settle: (args: Record<string, unknown>, options?: SignerFns & { publicKey?: string }) => Promise<InvokeResult>;
  cancel: (args: Record<string, unknown>, options?: SignerFns & { publicKey?: string }) => Promise<InvokeResult>;
  get_shift: (args: Record<string, unknown>) => Promise<InvokeResult>;
  staff_shifts: (args: Record<string, unknown>) => Promise<InvokeResult>;
};

const clients = new Map<string, Promise<TipClient>>();

async function clientFor(publicKey?: string): Promise<TipClient> {
  if (!deployed.contractId.startsWith("C")) {
    throw new Error("This build does not have a deployed contract yet.");
  }
  const source = publicKey || deployed.admin;
  if (!source) throw new Error("A funded testnet account is required to read the contract.");
  const cached = clients.get(source);
  if (cached) return cached;
  const created = Client.from({
    contractId: deployed.contractId,
    rpcUrl: deployed.rpcUrl,
    networkPassphrase: deployed.passphrase,
    publicKey: source,
  }).then((client: Client) => client as unknown as TipClient);
  clients.set(source, created);
  return created;
}

function unwrap<T>(value: unknown): T {
  if (
    value &&
    typeof value === "object" &&
    "unwrap" in value &&
    typeof (value as { unwrap: unknown }).unwrap === "function"
  ) {
    return (value as { unwrap: () => T }).unwrap();
  }
  return value as T;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") throw new Error("Unexpected contract value.");
  return value as Record<string, unknown>;
}

function readString(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string") return value;
  }
  return "";
}

function readNumber(record: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number") return value;
    if (typeof value === "bigint") return Number(value);
  }
  return 0;
}

function readBigint(record: Record<string, unknown>, ...keys: string[]): bigint {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "bigint") return value;
    if (typeof value === "number") return BigInt(value);
    if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
  }
  return 0n;
}

function toLine(value: unknown): ShareLine {
  const record = asRecord(value);
  return {
    account: readString(record, "account"),
    name: readString(record, "name"),
    role: readString(record, "role"),
    weight: readNumber(record, "weight"),
    hoursHundredths: readNumber(record, "hours"),
    points: readBigint(record, "points"),
    amount: readBigint(record, "amount"),
  };
}

export function toShift(value: unknown): ChainShift {
  const record = asRecord(value);
  const lines = Array.isArray(record.lines) ? record.lines.map(toLine) : [];
  const members = Array.isArray(record.members)
    ? record.members.map((entry) => {
        const member = asRecord(entry);
        return {
          account: readString(member, "account"),
          name: readString(member, "name"),
          role: readString(member, "role"),
          weight: readNumber(member, "weight"),
          hours: readNumber(member, "hours"),
        };
      })
    : [];
  const deposits = Array.isArray(record.deposits)
    ? record.deposits.map((entry) => {
        const deposit = asRecord(entry);
        return {
          from: readString(deposit, "from"),
          amount: readBigint(deposit, "amount"),
        };
      })
    : [];
  return {
    id: readNumber(record, "id"),
    label: readString(record, "label"),
    status: readNumber(record, "status"),
    pool: readBigint(record, "pool"),
    escrow: readBigint(record, "escrow"),
    openedAt: readNumber(record, "opened_at", "openedAt"),
    settledAt: readNumber(record, "settled_at", "settledAt"),
    members,
    deposits,
    lines,
  };
}

export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const message = raw.replace(/S[A-Z2-7]{55}/g, "[secret hidden]");
  const known: [RegExp, string][] = [
    [/NotAdmin|Error\(Contract, #1\)/, "Only the house account can do that."],
    [/NotFound|Error\(Contract, #2\)/, "That shift is not on this contract."],
    [/NoStaff|Error\(Contract, #3\)/, "Add at least one person."],
    [/TooManyStaff|Error\(Contract, #4\)/, "A shift can hold at most 20 people."],
    [/DuplicateAccount|Error\(Contract, #5\)/, "Each person needs their own Stellar address."],
    [/BadWeight|Error\(Contract, #6\)/, "Weights must be from 0 to 10,000."],
    [/BadHours|Error\(Contract, #7\)/, "Hours must be from 0 to 24.00."],
    [/BadText|Error\(Contract, #8\)/, "Check the shift name and the role labels."],
    [/NoPoints|Error\(Contract, #9\)/, "Someone needs hours and a weight, or the pool has nowhere to go."],
    [/NotFunding|Error\(Contract, #10\)/, "This shift is no longer open."],
    [/NothingToPay|Error\(Contract, #11\)/, "Deposit the pool before paying it out."],
    [/BadAmount|Error\(Contract, #12\)/, "That amount cannot be deposited."],
    [/TooManyDeposits|Error\(Contract, #13\)/, "This shift already has 32 deposits."],
    [/trustline|op_no_trust|not authorized to hold/i, "An account needs a testnet USDC trustline before it can receive the payout. The guide shows how."],
    [/op_underfunded|account not found|does not exist/i, "That account is not on testnet yet. Fund it with Friendbot first."],
  ];
  for (const [pattern, text] of known) {
    if (pattern.test(message)) return text;
  }
  return message.length > 320 ? `${message.slice(0, 320)}…` : message;
}

function signing(secret: string): SignerFns & { publicKey: string } {
  const keypair = Keypair.fromSecret(secret);
  return { publicKey: keypair.publicKey(), ...basicNodeSigner(keypair, Networks.TESTNET) };
}

async function submit(
  ready: Promise<InvokeResult>,
  secret: string,
): Promise<{ hash: string; value: unknown }> {
  const tx = await ready;
  const sent = await tx.signAndSend({ signTransaction: signing(secret).signTransaction });
  return { hash: sent.sendTransactionResponse?.hash ?? "", value: sent.result };
}

export async function readShift(id: number): Promise<ChainShift> {
  const client = await clientFor();
  const tx = await client.get_shift({ shift_id: id });
  return toShift(unwrap(tx.result));
}

export async function readStaffShifts(account: string): Promise<number[]> {
  const client = await clientFor();
  const tx = await client.staff_shifts({ account });
  const value = unwrap<unknown>(tx.result);
  if (!Array.isArray(value)) return [];
  return value.map((entry) => (typeof entry === "bigint" ? Number(entry) : Number(entry)));
}

export async function createShift(
  signer: HouseSigner,
  label: string,
  members: ChainMember[],
): Promise<{ id: number; hash: string }> {
  const client = await clientFor(signer.publicKey);
  const sent = await submit(
    client.create_shift({ caller: signer.publicKey, label, members }, signing(signer.secret)),
    signer.secret,
  );
  return { id: Number(unwrap(sent.value)), hash: sent.hash };
}

export async function deposit(
  signer: HouseSigner,
  shiftId: number,
  amount: bigint,
): Promise<string> {
  const client = await clientFor(signer.publicKey);
  const sent = await submit(
    client.deposit(
      { from: signer.publicKey, shift_id: shiftId, amount },
      signing(signer.secret),
    ),
    signer.secret,
  );
  return sent.hash;
}

export async function settle(signer: HouseSigner, shiftId: number): Promise<string> {
  const client = await clientFor(signer.publicKey);
  const sent = await submit(
    client.settle({ caller: signer.publicKey, shift_id: shiftId }, signing(signer.secret)),
    signer.secret,
  );
  return sent.hash;
}

export async function cancelShift(signer: HouseSigner, shiftId: number): Promise<string> {
  const client = await clientFor(signer.publicKey);
  const sent = await submit(
    client.cancel({ caller: signer.publicKey, shift_id: shiftId }, signing(signer.secret)),
    signer.secret,
  );
  return sent.hash;
}

export async function fundWithFriendbot(publicKey: string): Promise<void> {
  const response = await fetch(`${deployed.friendbotUrl}?addr=${encodeURIComponent(publicKey)}`);
  if (!response.ok) {
    const text = await response.text();
    if (/exist/i.test(text)) return;
    throw new Error(text.slice(0, 180) || "Friendbot did not fund this account.");
  }
}

export async function readUsdc(
  publicKey: string,
): Promise<{ funded: boolean; trusts: boolean; balance: string }> {
  const server = new Horizon.Server(deployed.horizonUrl);
  try {
    const account = await server.loadAccount(publicKey);
    const usdc = account.balances.find(
      (entry) =>
        "asset_code" in entry &&
        entry.asset_code === deployed.usdc.code &&
        entry.asset_issuer === deployed.usdc.issuer,
    );
    return {
      funded: true,
      trusts: Boolean(usdc),
      balance: usdc && "balance" in usdc ? usdc.balance : "0",
    };
  } catch {
    return { funded: false, trusts: false, balance: "0" };
  }
}

export async function openUsdcTrustline(secret: string): Promise<string> {
  const keypair = Keypair.fromSecret(secret);
  const server = new Horizon.Server(deployed.horizonUrl);
  const account = await server.loadAccount(keypair.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.changeTrust({
        asset: new Asset(deployed.usdc.code, deployed.usdc.issuer),
      }),
    )
    .setTimeout(180)
    .build();
  tx.sign(keypair);
  try {
    const result = await server.submitTransaction(tx);
    return result.hash;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/op_already_exists|already exists/i.test(message)) return "existing";
    throw error;
  }
}

type FaucetClient = {
  claim: (args: { caller: string }, options?: SignerFns & { publicKey?: string }) => Promise<InvokeResult>;
};

export async function claimDemoUsdc(signer: HouseSigner): Promise<string> {
  if (!deployed.faucetId.startsWith("C")) {
    throw new Error("This build has no demo faucet.");
  }
  const client = (await Client.from({
    contractId: deployed.faucetId,
    rpcUrl: deployed.rpcUrl,
    networkPassphrase: deployed.passphrase,
    publicKey: signer.publicKey,
  })) as unknown as FaucetClient;
  try {
    const sent = await submit(
      client.claim({ caller: signer.publicKey }, signing(signer.secret)),
      signer.secret,
    );
    return sent.hash;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/AlreadyClaimed|#1\b/.test(message)) {
      throw new Error("This account already claimed its 5 testnet USDC.");
    }
    if (/Empty|#2\b/.test(message)) {
      throw new Error(
        "The demo faucet is empty. Use Circle's faucet instead: it asks you to solve a CAPTCHA, then sends 20 USDC.",
      );
    }
    throw error;
  }
}

export async function makeStaffAddress(): Promise<string> {
  const keypair = Keypair.random();
  await fundWithFriendbot(keypair.publicKey());
  await openUsdcTrustline(keypair.secret());
  return keypair.publicKey();
}

export function randomAccount(): HouseSigner {
  const keypair = Keypair.random();
  return { publicKey: keypair.publicKey(), secret: keypair.secret() };
}
