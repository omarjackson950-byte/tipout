//! Largest-remainder split.
//!
//! Each person has integer points (role weight times hours in hundredths).
//! Their floor share is `pool * points / total_points`, using the token's
//! base units so the contract never uses decimals. The units that the floors
//! do not cover go, one each, to the largest remainders. A tie goes to the
//! earlier index. People with zero points are skipped, and the shares add
//! up to the pool exactly.
//!
//! `points.len()` must equal `out.len()` and be at most [`MAX_SHARES`].

pub const MAX_SHARES: usize = 20;

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum SplitError {
    Length,
    Negative,
    NoPoints,
    Overflow,
}

pub fn split_pool(pool: i128, points: &[i128], out: &mut [i128]) -> Result<(), SplitError> {
    if points.len() != out.len() || points.is_empty() || points.len() > MAX_SHARES {
        return Err(SplitError::Length);
    }
    if pool < 0 {
        return Err(SplitError::Negative);
    }

    for share in out.iter_mut() {
        *share = 0;
    }

    let mut total: i128 = 0;
    for points_i in points {
        if *points_i < 0 {
            return Err(SplitError::Negative);
        }
        total = total.checked_add(*points_i).ok_or(SplitError::Overflow)?;
    }
    if pool == 0 {
        return Ok(());
    }
    if total == 0 {
        return Err(SplitError::NoPoints);
    }

    let mut order = [0usize; MAX_SHARES];
    let mut remainders = [0i128; MAX_SHARES];
    let mut positive = 0usize;
    let mut allocated: i128 = 0;

    for (index, points_i) in points.iter().enumerate() {
        if *points_i == 0 {
            continue;
        }
        let product = pool.checked_mul(*points_i).ok_or(SplitError::Overflow)?;
        let share = product / total;
        out[index] = share;
        allocated = allocated.checked_add(share).ok_or(SplitError::Overflow)?;
        order[positive] = index;
        remainders[positive] = product % total;
        positive += 1;
    }

    let mut leftover = pool - allocated;
    let mut start = 1usize;
    while start < positive {
        let mut cursor = start;
        while cursor > 0 {
            let larger_remainder = remainders[cursor] > remainders[cursor - 1];
            let earlier_tie =
                remainders[cursor] == remainders[cursor - 1] && order[cursor] < order[cursor - 1];
            if !larger_remainder && !earlier_tie {
                break;
            }
            remainders.swap(cursor, cursor - 1);
            order.swap(cursor, cursor - 1);
            cursor -= 1;
        }
        start += 1;
    }

    let mut placed = 0usize;
    while leftover > 0 {
        if placed >= positive {
            return Err(SplitError::Overflow);
        }
        let index = order[placed];
        out[index] = out[index].checked_add(1).ok_or(SplitError::Overflow)?;
        leftover -= 1;
        placed += 1;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    extern crate std;

    use super::*;
    use std::vec::Vec;

    fn shares(pool: i128, points: &[i128]) -> Vec<i128> {
        let mut out = std::vec![0i128; points.len()];
        split_pool(pool, points, &mut out).unwrap();
        out
    }

    #[test]
    fn documented_cases() {
        let cases: &[(&str, i128, &[i128], &[i128])] = &[
            ("three-way hundred", 100, &[1, 1, 1], &[34, 33, 33]),
            ("three-way ten", 10, &[1, 1, 1], &[4, 3, 3]),
            ("weights 1 2 3", 5, &[1, 2, 3], &[1, 2, 2]),
            ("one unit", 1, &[1, 1, 1], &[1, 0, 0]),
            ("zeros in the middle", 8, &[0, 1, 0, 1], &[0, 4, 0, 4]),
            ("leading zero", 7, &[0, 1, 3], &[0, 2, 5]),
            ("single", 42, &[1], &[42]),
            ("tie goes to the earlier index", 5, &[2, 0, 2], &[3, 0, 2]),
            ("four way two leftover", 6, &[1, 1, 1, 1], &[2, 2, 1, 1]),
            (
                "ten dollars three ways",
                100_000_000,
                &[1, 1, 1],
                &[33_333_334, 33_333_333, 33_333_333],
            ),
            (
                "weighted restaurant shift",
                165_000_000,
                &[6000, 3300, 7000, 2000],
                &[54_098_361, 29_754_098, 63_114_754, 18_032_787],
            ),
            ("zero pool", 0, &[1, 2, 3], &[0, 0, 0]),
            ("zero points among workers", 9, &[0, 0, 3], &[0, 0, 9]),
        ];

        for (name, pool, points, expected) in cases {
            assert_eq!(shares(*pool, points), *expected, "{name}");
            assert_eq!(expected.iter().sum::<i128>(), *pool, "{name} sum");
        }
    }

    #[test]
    fn shares_sum_to_the_pool_and_differ_from_the_floor_by_at_most_one() {
        let pools = [0, 1, 2, 3, 7, 10, 99, 100, 1_000, 100_000_000];
        for pool in pools {
            for a in 0..6 {
                for b in 0..6 {
                    for c in 0..5 {
                        let points = [a, b, c];
                        if a + b + c == 0 {
                            let result = split_pool(pool, &points, &mut [0, 0, 0]);
                            if pool == 0 {
                                assert_eq!(result, Ok(()));
                            } else {
                                assert_eq!(result, Err(SplitError::NoPoints));
                            }
                            continue;
                        }
                        let got = shares(pool, &points);
                        assert_eq!(got.iter().sum::<i128>(), pool);
                        let total = a + b + c;
                        let mut extras = 0;
                        for (index, points_i) in points.iter().enumerate() {
                            if *points_i == 0 {
                                assert_eq!(got[index], 0);
                                continue;
                            }
                            let floor = pool * points_i / total;
                            let extra = got[index] - floor;
                            assert!(extra == 0 || extra == 1);
                            extras += extra;
                        }
                        let mut floor_sum = 0;
                        for points_i in points {
                            if points_i > 0 {
                                floor_sum += pool * points_i / total;
                            }
                        }
                        assert_eq!(extras, pool - floor_sum);
                    }
                }
            }
        }
    }

    #[test]
    fn rejects_bad_inputs() {
        assert_eq!(split_pool(1, &[], &mut []), Err(SplitError::Length));
        assert_eq!(split_pool(1, &[1, 1], &mut [0]), Err(SplitError::Length));
        assert_eq!(split_pool(-1, &[1], &mut [0]), Err(SplitError::Negative));
        assert_eq!(split_pool(1, &[-1], &mut [0]), Err(SplitError::Negative));
        assert_eq!(
            split_pool(i128::MAX, &[2], &mut [0]),
            Err(SplitError::Overflow)
        );
        let too_many = [1i128; MAX_SHARES + 1];
        let mut out = [0i128; MAX_SHARES + 1];
        assert_eq!(split_pool(1, &too_many, &mut out), Err(SplitError::Length));
    }
}
