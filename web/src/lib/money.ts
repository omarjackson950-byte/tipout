const SCALE = 10_000_000n;
const CENT = 100_000n;

export function parseDollars(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d{1,12}(\.\d{0,7})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  const padded = (frac + "0000000").slice(0, 7);
  return BigInt(whole) * SCALE + BigInt(padded);
}

export function formatExact(base: bigint): string {
  const negative = base < 0n;
  const value = negative ? -base : base;
  const whole = value / SCALE;
  const fracRaw = (value % SCALE).toString().padStart(7, "0");
  const trimmed = fracRaw.replace(/0+$/, "");
  const frac = trimmed.length >= 2 ? trimmed : fracRaw.slice(0, 2);
  return `${negative ? "-" : ""}$${whole.toString()}.${frac}`;
}

export function roundToCents(base: bigint): bigint {
  const negative = base < 0n;
  const value = negative ? -base : base;
  const rounded = ((value + CENT / 2n) / CENT) * CENT;
  return negative ? -rounded : rounded;
}

export function formatCents(base: bigint): string {
  return formatExact(roundToCents(base));
}

export function formatUnits(base: bigint): string {
  const negative = base < 0n;
  const digits = (negative ? -base : base).toString();
  const withCommas = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return negative ? `-${withCommas}` : withCommas;
}

export function formatHours(hundredths: number): string {
  const whole = Math.trunc(hundredths / 100);
  const frac = Math.abs(hundredths % 100)
    .toString()
    .padStart(2, "0");
  return `${whole}.${frac}`;
}

export function parseHours(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  const hundredths = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (hundredths > 2400) return null;
  return hundredths;
}

export function parseWeight(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d{1,5}$/.test(trimmed)) return null;
  const weight = Number(trimmed);
  if (weight > 10_000) return null;
  return weight;
}

export function displayPoints(raw: bigint): string {
  const negative = raw < 0n;
  const value = negative ? -raw : raw;
  const whole = value / 100n;
  const frac = value % 100n;
  let body = whole.toString();
  if (frac !== 0n) {
    body =
      frac % 10n === 0n
        ? `${whole}.${(frac / 10n).toString()}`
        : `${whole}.${frac.toString().padStart(2, "0")}`;
  }
  return negative ? `-${body}` : body;
}
