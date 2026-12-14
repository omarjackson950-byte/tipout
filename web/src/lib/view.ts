import { shorten } from "./config";
import type { ChainShift } from "./chain";
import type { ShareLine } from "./explain";
import { splitPool } from "./split";

export type ReceiptModel = {
  label: string;
  status: "draft" | "funding" | "settled" | "cancelled";
  pool: bigint;
  lines: ShareLine[];
  deposits: { label: string; amount: bigint }[];
  openedAt?: number;
  settledAt?: number;
  sourceNote?: string;
};

export function statusLabel(status: ReceiptModel["status"]): string {
  if (status === "draft") return "Preview";
  if (status === "funding") return "Open";
  if (status === "settled") return "Paid out";
  return "Cancelled";
}

function linesFor(shift: ChainShift): ShareLine[] {
  if (shift.status === 2 && shift.lines.length > 0) return shift.lines;
  const points = shift.members.map((member) => BigInt(member.weight) * BigInt(member.hours));
  const shares =
    shift.status === 1 && shift.escrow > 0n && points.some((entry) => entry > 0n)
      ? splitPool(shift.escrow, points)
      : points.map(() => 0n);
  return shift.members.map((member, index) => ({
    account: member.account,
    name: member.name,
    role: member.role,
    weight: member.weight,
    hoursHundredths: member.hours,
    points: points[index] ?? 0n,
    amount: shares[index] ?? 0n,
  }));
}

export function shiftReceipt(shift: ChainShift, sourceNote?: string): ReceiptModel {
  const status = shift.status === 2 ? "settled" : shift.status === 3 ? "cancelled" : "funding";
  return {
    label: shift.label,
    status,
    pool: shift.pool,
    lines: linesFor(shift),
    deposits: shift.deposits.map((deposit) => ({
      label: shorten(deposit.from),
      amount: deposit.amount,
    })),
    openedAt: shift.openedAt || undefined,
    settledAt: shift.settledAt || undefined,
    sourceNote,
  };
}

export function sampleReceipt(): ReceiptModel {
  return {
    label: "Sample Friday close",
    status: "draft",
    pool: 100_000_000n,
    deposits: [
      { label: "House count", amount: 80_000_000n },
      { label: "Second payer", amount: 20_000_000n },
    ],
    lines: [
      {
        name: "Server",
        role: "Server",
        weight: 10,
        hoursHundredths: 500,
        points: 5000n,
        amount: 33_333_334n,
      },
      {
        name: "Busser",
        role: "Busser",
        weight: 10,
        hoursHundredths: 500,
        points: 5000n,
        amount: 33_333_333n,
      },
      {
        name: "Bartender",
        role: "Bartender",
        weight: 10,
        hoursHundredths: 500,
        points: 5000n,
        amount: 33_333_333n,
      },
    ],
    sourceNote:
      "Sample math, not a live payout. When testnet is reachable, the home page shows the example shift from the contract.",
  };
}

export function when(seconds?: number): string {
  if (!seconds) return "";
  return new Date(seconds * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
