import { describe, expect, it } from "vitest";
import cases from "../../../fixtures/splits.json";
import { splitPool } from "./split";

describe("splitPool", () => {
  it("matches the shared vectors used by the contract", () => {
    for (const entry of cases.cases) {
      const shares = splitPool(BigInt(entry.pool), entry.points.map(BigInt));
      expect(shares.map(Number), entry.name).toEqual(entry.shares);
      expect(shares.reduce((sum, share) => sum + share, 0n)).toBe(BigInt(entry.pool));
    }
  });

  it("keeps every share within one base unit of the floor", () => {
    const pools = [0n, 1n, 2n, 7n, 100n, 100_000_000n];
    for (const pool of pools) {
      for (let a = 0; a < 5; a += 1) {
        for (let b = 0; b < 5; b += 1) {
          for (let c = 0; c < 4; c += 1) {
            const points = [BigInt(a), BigInt(b), BigInt(c)];
            if (a + b + c === 0) {
              if (pool === 0n) expect(splitPool(pool, points)).toEqual([0n, 0n, 0n]);
              else expect(() => splitPool(pool, points)).toThrow(/points/);
              continue;
            }
            const shares = splitPool(pool, points);
            const total = points.reduce((sum, entry) => sum + entry, 0n);
            expect(shares.reduce((sum, share) => sum + share, 0n)).toBe(pool);
            shares.forEach((share, index) => {
              if (points[index] === 0n) {
                expect(share).toBe(0n);
                return;
              }
              const floor = (pool * points[index]) / total;
              const extra = share - floor;
              expect(extra === 0n || extra === 1n).toBe(true);
            });
          }
        }
      }
    }
  });
});
