import { describe, expect, it } from "vitest";
import { centGapNote, explainShare, type ShareLine } from "./explain";

const lines: ShareLine[] = [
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
];

describe("explainShare", () => {
  it("tells the first person where the leftover unit went", () => {
    const explained = explainShare(0, lines, 100_000_000n, "you");
    expect(explained.paragraphs[0]).toBe("You worked 5.00 hours as a server.");
    expect(explained.paragraphs.join(" ")).toContain("50 points");
    expect(explained.paragraphs.join(" ")).toContain("1 of 3");
    expect(explained.paragraphs.join(" ")).toContain("33.33%");
    expect(explained.paragraphs.join(" ")).toContain("$10.00");
    expect(explained.paragraphs.join(" ")).toContain("1 base unit was left over");
    expect(explained.paragraphs.join(" ")).toContain("That unit was added here");
    expect(explained.paragraphs.join(" ")).toContain("$3.33");
    expect(explained.paragraphs.join(" ")).toContain("$3.3333334");
    expect(explained.paragraphs.join(" ")).toContain("33,333,334 base units");
    expect(explained.contractNote).toContain("10 × 500 = 5,000");
  });

  it("tells the others they did not receive the leftover", () => {
    const explained = explainShare(1, lines, 100_000_000n, "third");
    expect(explained.paragraphs[0]).toBe("A busser worked 5.00 hours.");
    expect(explained.paragraphs.join(" ")).toContain("None were added here");
    expect(explained.paragraphs.join(" ")).toContain("$3.3333333");
  });

  it("uses a person's name when it is not just the role", () => {
    const named = lines.map((line, index) =>
      index === 1 ? { ...line, name: "Sam" } : line,
    );
    const explained = explainShare(1, named, 100_000_000n, "third");
    expect(explained.paragraphs[0]).toBe("Sam worked 5.00 hours as a busser.");
  });

  it("explains a zero-point line and an even pool", () => {
    const zero: ShareLine = {
      name: "Host",
      role: "Host",
      weight: 5,
      hoursHundredths: 0,
      points: 0n,
      amount: 0n,
    };
    const only: ShareLine = {
      name: "Server",
      role: "Server",
      weight: 10,
      hoursHundredths: 400,
      points: 4000n,
      amount: 10_000_000n,
    };
    expect(explainShare(1, [only, zero], 10_000_000n, "third").paragraphs.join(" ")).toContain(
      "no points",
    );
    const even = explainShare(0, [only], 10_000_000n, "you");
    expect(even.paragraphs.join(" ")).toContain("divides evenly");
    expect(even.paragraphs.join(" ")).toContain("The payout is $1.00");
  });

  it("flags a cent display that does not add up to the pool", () => {
    const note = centGapNote(lines, 100_000_000n);
    expect(note).toContain("$9.99");
    expect(note).toContain("$10.00");
    expect(centGapNote([{ ...lines[0], amount: 10_000_000n }], 10_000_000n)).toBeNull();
  });
});
