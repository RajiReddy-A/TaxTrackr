import { describe, expect, it } from 'vitest';
import { computeSlabTax, computeSurchargeWithRelief } from '../slabTax';
import { fy2026_27Rules } from '../../rules/fy2026-27';

describe('computeSlabTax', () => {
  it('computes FY 2026-27 New Tax Regime slabs accurately', () => {
    // Income 15,00,000:
    // 0-4L: 0, 4-8L: 20,000, 8-12L: 40,000, 12-15L: 45,000 -> total 1,05,000
    expect(computeSlabTax(1_500_000, 'new', 'below_60', fy2026_27Rules)).toBe(105_000);
    // Income 26,00,000:
    // 0-4L:0, 4-8L:20k, 8-12L:40k, 12-16L:60k, 16-20L:80k, 20-24L:100k, 24-26L:60k -> 3,60,000
    expect(computeSlabTax(2_600_000, 'new', 'below_60', fy2026_27Rules)).toBe(360_000);
  });

  it('computes Old Tax Regime slabs for below 60, senior (60-79), and super senior (80+)', () => {
    expect(computeSlabTax(1_200_000, 'old', 'below_60', fy2026_27Rules)).toBe(172_500);
    expect(computeSlabTax(1_200_000, 'old', 'senior_60_79', fy2026_27Rules)).toBe(170_000);
    expect(computeSlabTax(1_200_000, 'old', 'super_senior_80_plus', fy2026_27Rules)).toBe(160_000);
  });
});

describe('computeSurchargeWithRelief', () => {
  it('applies no surcharge up to ₹50 lakh', () => {
    const res = computeSurchargeWithRelief({
      totalIncome: 5_000_000,
      taxOnNormalIncome: 1_000_000,
      taxOnCappedIncome: 200_000,
      regime: 'new',
      rules: fy2026_27Rules,
    });
    expect(res.surcharge).toBe(0);
    expect(res.marginalRelief).toBe(0);
  });

  it('caps surcharge at 15% on equity capital gains and dividends even when total income exceeds ₹2 crore', () => {
    const res = computeSurchargeWithRelief({
      totalIncome: 30_000_000, // 3 Cr -> 25% on normal, capped 15% on equity CG/dividends
      taxOnNormalIncome: 4_000_000,
      taxOnCappedIncome: 1_000_000,
      regime: 'new',
      rules: fy2026_27Rules,
    });
    // 4,000,000 * 25% + 1,000,000 * 15% = 1,000,000 + 150,000 = 1,150,000
    expect(res.surchargeBeforeRelief).toBe(1_150_000);
    expect(res.surcharge).toBe(1_150_000);
  });

  it('applies marginal relief just above ₹50 lakh threshold', () => {
    // At 50,10,000, excess income over 50L is 10,000, while 10% surcharge on tax ~12L is 1,20,000
    const res = computeSurchargeWithRelief({
      totalIncome: 5_010_000,
      taxOnNormalIncome: 1_200_000,
      taxOnCappedIncome: 0,
      regime: 'new',
      rules: fy2026_27Rules,
    });
    expect(res.surchargeBeforeRelief).toBe(120_000);
    expect(res.marginalRelief).toBeGreaterThan(0);
    expect(res.surcharge).toBeLessThan(120_000);
  });
});
