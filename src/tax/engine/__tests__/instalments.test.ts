import { describe, expect, it } from 'vitest';
import { computeInstalmentSchedule } from '../instalments';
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
    createdAt: '2026-06-14T00:00:00Z',
    updatedAt: '2026-06-14T00:00:00Z',
    ...overrides,
  };
}

describe('computeInstalmentSchedule', () => {
  it('Scenario 5: September additional payment subtracts June payment from cumulative 45% requirement', () => {
    // Let annual tax = 44,444.44 so 45% = 20,000
    const schedule = computeInstalmentSchedule({
      financialYear: '2026-27',
      netTaxLiability: 20_000 / 0.45,
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', instalmentCode: 'jun', amount: 6_000, paymentDate: '2026-06-14' })],
      rules: fy2026_27Rules,
      asOfDate: '2026-09-10',
    });

    const sep = schedule.find((i) => i.code === 'sep')!;
    expect(Math.round(sep.requiredCumulative)).toBe(20_000);
    expect(sep.additionalRequired).toBe(14_000);
    expect(sep.isCurrent).toBe(true);
  });

  it('Scenario 6: December additional payment subtracts both June and September payments', () => {
    // Let annual tax = 55,000 / 0.75 so 75% = 55,000
    const schedule = computeInstalmentSchedule({
      financialYear: '2026-27',
      netTaxLiability: 55_000 / 0.75,
      isAdvanceTaxRequired: true,
      payments: [
        makePayment({ id: 'p1', instalmentCode: 'jun', amount: 6_000, paymentDate: '2026-06-14' }),
        makePayment({ id: 'p2', instalmentCode: 'sep', amount: 16_000, paymentDate: '2026-09-14' }),
      ],
      rules: fy2026_27Rules,
      asOfDate: '2026-12-10',
    });

    const dec = schedule.find((i) => i.code === 'dec')!;
    expect(Math.round(dec.requiredCumulative)).toBe(55_000);
    expect(dec.additionalRequired).toBe(33_000);
  });

  it('Scenario 7: returns zero additional payment when previous payments exceed cumulative requirement', () => {
    const schedule = computeInstalmentSchedule({
      financialYear: '2026-27',
      netTaxLiability: 8_000 / 0.45,
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', instalmentCode: 'jun', amount: 10_000, paymentDate: '2026-06-14' })],
      rules: fy2026_27Rules,
      asOfDate: '2026-09-10',
    });

    const sep = schedule.find((i) => i.code === 'sep')!;
    expect(sep.additionalRequired).toBe(0);
    expect(sep.status).toBe('paid');
  });

  it('marks past instalment with no recorded payment as payment_not_recorded', () => {
    const schedule = computeInstalmentSchedule({
      financialYear: '2026-27',
      netTaxLiability: 100_000,
      isAdvanceTaxRequired: true,
      payments: [],
      rules: fy2026_27Rules,
      asOfDate: '2026-09-10',
    });

    expect(schedule.find((i) => i.code === 'jun')!.status).toBe('payment_not_recorded');
    expect(schedule.find((i) => i.code === 'sep')!.status).toBe('due');
    expect(schedule.find((i) => i.code === 'dec')!.status).toBe('upcoming');
  });

  it('marks partially paid past instalment as overdue or partially_paid appropriately', () => {
    const schedule = computeInstalmentSchedule({
      financialYear: '2026-27',
      netTaxLiability: 100_000, // Jun req = 15,000
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', instalmentCode: 'jun', amount: 5_000, paymentDate: '2026-06-14' })],
      rules: fy2026_27Rules,
      asOfDate: '2026-09-10',
    });

    expect(schedule.find((i) => i.code === 'jun')!.status).toBe('partially_paid');
    expect(schedule.find((i) => i.code === 'jun')!.additionalRequired).toBe(10_000);
  });

  it('ignores payments from other financial years', () => {
    const schedule = computeInstalmentSchedule({
      financialYear: '2027-28',
      netTaxLiability: 100_000,
      isAdvanceTaxRequired: true,
      payments: [makePayment({ id: 'p1', financialYear: '2026-27', instalmentCode: 'jun', amount: 50_000, paymentDate: '2026-06-14' })],
      rules: fy2026_27Rules,
      asOfDate: '2027-06-10',
    });

    expect(schedule.find((i) => i.code === 'jun')!.paidTotalAllocated).toBe(0);
    expect(schedule.find((i) => i.code === 'jun')!.additionalRequired).toBe(15_000);
  });
});
