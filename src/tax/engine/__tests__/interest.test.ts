import { describe, expect, it } from 'vitest';
import { computeAdvanceTaxInterest } from '../interest';
import { fy2026_27Rules } from '../../rules/fy2026-27';
import type { AdvanceTaxPayment } from '@/types/tax';

function makePayment(overrides: Partial<AdvanceTaxPayment>): AdvanceTaxPayment {
  return {
    id: overrides.id ?? 'p-1',
    userId: 'local',
    financialYear: '2026-27',
    instalmentCode: 'jun',
    amount: 0,
    paymentDate: '2026-06-14',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('computeAdvanceTaxInterest (Sections 424 & 425)', () => {
  it('Scenario 3: applies Section 425(4) relief when STCG arises in August and tax is paid in September', () => {
    // ₹1,00,000 STCG in August -> tax + cess = ₹20,800. Zero income by June 15.
    // Paid ₹20,800 on Sep 14.
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 20_800,
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', instalmentCode: 'sep', amount: 20_800, paymentDate: '2026-09-14' })],
      rules: fy2026_27Rules,
      deferrableEvents: [{ date: '2026-08-10', taxWithCess: 20_800, kind: 'capital_gain' }],
      asOfDate: '2027-03-31',
    });

    const jun = res.defermentInstalments.find((i) => i.code === 'jun')!;
    expect(jun.reliefApplied).toBe(true);
    expect(jun.interest).toBe(0);
    expect(res.section425TotalInterest).toBe(0);
    expect(res.section424Interest).toBe(0);
  });

  it('denies Section 425(4) relief if post-June capital gain tax is NOT paid by March 31', () => {
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 20_800,
      isAdvanceTaxRequired: true,
      payments: [], // never caught up
      rules: fy2026_27Rules,
      deferrableEvents: [{ date: '2026-08-10', taxWithCess: 20_800, kind: 'capital_gain' }],
      asOfDate: '2027-04-15',
    });

    const jun = res.defermentInstalments.find((i) => i.code === 'jun')!;
    expect(jun.reliefApplied).toBe(false);
    expect(jun.interest).toBeGreaterThan(0);
    expect(res.section424Applicable).toBe(true);
  });

  it('applies 12% June and 36% September safe-harbour tolerances', () => {
    // Annual liability = 1,00,000. Paid 12,000 by Jun 15 (12%), 36,000 total by Sep 15 (36%), 75,000 by Dec 15, 1,00,000 by Mar 15
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 100_000,
      isAdvanceTaxRequired: true,
      payments: [
        makePayment({ id: 'p1', instalmentCode: 'jun', amount: 12_000, paymentDate: '2026-06-15' }),
        makePayment({ id: 'p2', instalmentCode: 'sep', amount: 24_000, paymentDate: '2026-09-15' }),
        makePayment({ id: 'p3', instalmentCode: 'dec', amount: 39_000, paymentDate: '2026-12-15' }),
        makePayment({ id: 'p4', instalmentCode: 'mar', amount: 25_000, paymentDate: '2027-03-15' }),
      ],
      rules: fy2026_27Rules,
      deferrableEvents: [],
      asOfDate: '2027-03-31',
    });

    expect(res.section425TotalInterest).toBe(0);
    expect(res.section424Interest).toBe(0);
  });

  it('charges 1% per month for 3/3/3/1 months on ₹100-floored shortfalls with no deferrable income', () => {
    // Annual liability = 100,000, zero paid
    // Jun: 15,000 * 3% = 450
    // Sep: 45,000 * 3% = 1,350
    // Dec: 75,000 * 3% = 2,250
    // Mar: 100,000 * 1% = 1,000
    // Total Section 425 = 5,050
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 100_000,
      isAdvanceTaxRequired: true,
      payments: [],
      rules: fy2026_27Rules,
      deferrableEvents: [],
      asOfDate: '2027-06-15', // April, May, June = 3 months for Section 424
    });

    expect(res.defermentInstalments.find((i) => i.code === 'jun')!.interest).toBe(450);
    expect(res.defermentInstalments.find((i) => i.code === 'sep')!.interest).toBe(1_350);
    expect(res.defermentInstalments.find((i) => i.code === 'dec')!.interest).toBe(2_250);
    expect(res.defermentInstalments.find((i) => i.code === 'mar')!.interest).toBe(1_000);
    expect(res.section425TotalInterest).toBe(5_050);
    // Section 424: 100,000 * 1% * 3 months = 3,000
    expect(res.section424Applicable).toBe(true);
    expect(res.section424Interest).toBe(3_000);
  });

  it('does not trigger Section 424 when advance tax paid is at least 90% of assessed tax', () => {
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 100_000,
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', instalmentCode: 'mar', amount: 90_000, paymentDate: '2027-03-31' })],
      rules: fy2026_27Rules,
      deferrableEvents: [],
      asOfDate: '2027-05-10',
    });

    expect(res.section424Applicable).toBe(false);
    expect(res.section424Interest).toBe(0);
  });

  it('floors shortfalls to nearest ₹100 before computing interest', () => {
    // Liability = 10,000 -> Jun 15% = 1,500; Sep 45% = 4,500; Dec 75% = 7,500; Mar = 10,000
    // Paid 1,240 on Jun 14 (below 12% safe harbour = 1,200? wait 1,240 >= 1,200 so safe!)
    // Paid 1,140 on Jun 14 -> shortfall = 1,500 - 1,140 = 360 -> rounded down to 300 -> 300 * 3% = 9
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 10_000,
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', instalmentCode: 'jun', amount: 1_140, paymentDate: '2026-06-14' })],
      rules: fy2026_27Rules,
      deferrableEvents: [],
      asOfDate: '2026-06-20',
    });

    const jun = res.defermentInstalments.find((i) => i.code === 'jun')!;
    expect(jun.taxableShortfall).toBe(360);
    expect(jun.roundedShortfall).toBe(300);
    expect(jun.interest).toBe(9);
  });

  it('applies zero interest when advance tax liability is below ₹10,000 threshold', () => {
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 8_500,
      isAdvanceTaxRequired: false,
      payments: [],
      rules: fy2026_27Rules,
      deferrableEvents: [],
      asOfDate: '2027-06-15',
    });
    expect(res.totalInterest).toBe(0);
  });
});
