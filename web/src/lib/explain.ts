import {
  displayPoints,
  formatCents,
  formatExact,
  formatHours,
  formatUnits,
  roundToCents,
} from "./money";

export type ShareLine = {
  name: string;
  role: string;
  weight: number;
  hoursHundredths: number;
  points: bigint;
  amount: bigint;
  account?: string;
};

export type Explanation = {
  summary: string;
  paragraphs: string[];
  contractNote: string;
};

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;
  while (b !== 0n) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a === 0n ? 1n : a;
}

function formatPercent(basisPoints: bigint): string {
  const whole = basisPoints / 100n;
  const frac = (basisPoints % 100n).toString().padStart(2, "0");
  return `${whole.toString()}.${frac}%`;
}

function payoutSentence(amount: bigint): string {
  const cents = formatCents(amount);
  const exact = formatExact(amount);
  const units = `${formatUnits(amount)} base units`;
  if (cents === exact) return `The payout is ${exact} (${units}).`;
  return `To the cent, this reads ${cents}. The exact payout is ${exact} (${units}). A base unit is one ten-millionth of one USDC.`;
}

function contractNote(line: ShareLine): string {
  return `On the contract, hours are hundredths of an hour (${line.hoursHundredths.toString()}) and raw points are the weight times that number (${line.weight.toString()} × ${line.hoursHundredths.toString()} = ${formatUnits(line.points)}). The points in the sentences above divide those raw points by 100. Every share uses the same scale, so the fraction does not change.`;
}

function who(line: ShareLine, voice: "you" | "third"): string {
  const hours = formatHours(line.hoursHundredths);
  const role = line.role.toLowerCase();
  if (voice === "you") return `You worked ${hours} hours as a ${role}.`;
  const name = line.name.trim();
  if (name && name.toLowerCase() !== line.role.toLowerCase()) {
    return `${name} worked ${hours} hours as a ${role}.`;
  }
  const article = /^[aeiou]/i.test(role) ? "An" : "A";
  return `${article} ${role} worked ${hours} hours.`;
}

export function explainShare(
  index: number,
  lines: ShareLine[],
  pool: bigint,
  voice: "you" | "third",
): Explanation {
  const line = lines[index];
  if (!line) throw new Error("That person is not on this shift.");
  const summary = `${line.role} · ${formatHours(line.hoursHundredths)} h · ${displayPoints(line.points)} pts · ${formatCents(line.amount)}`;
  if (line.points === 0n) {
    return {
      summary,
      paragraphs: [
        who(line, voice),
        "This line has no points, so it does not take any of the pool. That happens when the hours or the weight are zero.",
        "The payout is $0.00.",
      ],
      contractNote: contractNote(line),
    };
  }

  const total = lines.reduce((sum, entry) => sum + entry.points, 0n);
  const divisor = gcd(line.points, total);
  const weightWord = line.weight === 1 ? "point" : "points";
  const floor = (pool * line.points) / total;
  const extra = line.amount - floor;
  const leftover =
    pool -
    lines.reduce((sum, entry) => {
      if (entry.points === 0n || total === 0n) return sum;
      return sum + (pool * entry.points) / total;
    }, 0n);
  const unit = leftover === 1n ? "base unit was" : "base units were";

  let rounding: string;
  if (leftover === 0n) {
    rounding =
      "The pool divides evenly in base units, so nobody needed a rounding adjustment.";
  } else if (extra > 0n) {
    const added =
      extra === 1n
        ? "That unit was added here"
        : `${formatUnits(extra)} of them were added here`;
    rounding = `${formatUnits(leftover)} ${unit} left over after the even division. ${added}. Leftover units go to the largest remainders, and a tie goes to the earlier name on the list.`;
  } else {
    rounding = `${formatUnits(leftover)} ${unit} left over after the even division. None were added here. They went to the larger remainders, and a tie goes to the earlier name on the list.`;
  }

  return {
    summary,
    paragraphs: [
      who(line, voice),
      `The weight for that role is ${line.weight.toString()} ${weightWord} an hour, which comes to ${displayPoints(line.points)} points.`,
      `These points are ${displayPoints(line.points)} of ${displayPoints(total)} (${(line.points / divisor).toString()} of ${(total / divisor).toString()}, ${formatPercent((line.points * 10000n) / total)}). The pool is ${formatExact(pool)}.`,
      rounding,
      payoutSentence(line.amount),
    ],
    contractNote: contractNote(line),
  };
}

export function centGapNote(lines: ShareLine[], pool: bigint): string | null {
  if (pool <= 0n || lines.length === 0) return null;
  const shown = lines.reduce((sum, line) => sum + roundToCents(line.amount), 0n);
  if (shown === roundToCents(pool)) return null;
  const exact = lines.reduce((sum, line) => sum + line.amount, 0n);
  return `To the cent, the shares add to ${formatExact(shown)} and the pool is ${formatCents(pool)}. That gap is smaller than a cent. The exact amounts add to ${formatExact(exact)}.`;
}
