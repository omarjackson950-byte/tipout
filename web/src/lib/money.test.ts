import { describe, expect, it } from "vitest";
import {
  formatCents,
  formatExact,
  formatUnits,
  parseDollars,
  parseHours,
  parseWeight,
  roundToCents,
} from "./money";

describe("money", () => {
  it("parses restaurant amounts into 7-decimal base units", () => {
    expect(parseDollars("10")).toBe(100_000_000n);
    expect(parseDollars("10.00")).toBe(100_000_000n);
    expect(parseDollars("0.0000001")).toBe(1n);
    expect(parseDollars("16.50")).toBe(165_000_000n);
    expect(parseDollars("10.12345678")).toBeNull();
    expect(parseDollars("")).toBeNull();
    expect(parseDollars("-1")).toBeNull();
  });

  it("shows cents and the exact base-unit amount", () => {
    expect(formatExact(100_000_000n)).toBe("$10.00");
    expect(formatExact(33_333_333n)).toBe("$3.3333333");
    expect(formatExact(33_333_334n)).toBe("$3.3333334");
    expect(formatCents(33_333_333n)).toBe("$3.33");
    expect(formatCents(33_333_334n)).toBe("$3.33");
    expect(roundToCents(33_333_333n)).toBe(33_300_000n);
    expect(formatUnits(33_333_334n)).toBe("33,333,334");
  });

  it("parses hours and weights inside the contract limits", () => {
    expect(parseHours("5")).toBe(500);
    expect(parseHours("5.5")).toBe(550);
    expect(parseHours("5.50")).toBe(550);
    expect(parseHours("24")).toBe(2400);
    expect(parseHours("24.01")).toBeNull();
    expect(parseHours("5.555")).toBeNull();
    expect(parseWeight("0")).toBe(0);
    expect(parseWeight("10000")).toBe(10_000);
    expect(parseWeight("10001")).toBeNull();
  });
});
