const MAX_SHARES = 20;

export function splitPool(pool: bigint, points: bigint[]): bigint[] {
  if (points.length === 0 || points.length > MAX_SHARES) {
    throw new Error("TipOut can split at most 20 people.");
  }
  if (pool < 0n) throw new Error("A pool cannot be negative.");
  const shares = points.map(() => 0n);
  let total = 0n;
  for (const entry of points) {
    if (entry < 0n) throw new Error("Points cannot be negative.");
    total += entry;
  }
  if (pool === 0n) return shares;
  if (total === 0n) throw new Error("Nobody on this shift has points.");

  const order: number[] = [];
  const remainders: bigint[] = [];
  let allocated = 0n;
  points.forEach((entry, index) => {
    if (entry === 0n) return;
    const product = pool * entry;
    shares[index] = product / total;
    allocated += shares[index];
    order.push(index);
    remainders.push(product % total);
  });

  for (let start = 1; start < order.length; start += 1) {
    let cursor = start;
    while (cursor > 0) {
      const largerRemainder = remainders[cursor] > remainders[cursor - 1];
      const earlierTie =
        remainders[cursor] === remainders[cursor - 1] &&
        order[cursor] < order[cursor - 1];
      if (!largerRemainder && !earlierTie) break;
      [remainders[cursor - 1], remainders[cursor]] = [
        remainders[cursor],
        remainders[cursor - 1],
      ];
      [order[cursor - 1], order[cursor]] = [order[cursor], order[cursor - 1]];
      cursor -= 1;
    }
  }

  let leftover = pool - allocated;
  let placed = 0;
  while (leftover > 0n) {
    if (placed >= order.length) {
      throw new Error("The split could not place every leftover unit.");
    }
    shares[order[placed]] += 1n;
    leftover -= 1n;
    placed += 1;
  }
  return shares;
}
