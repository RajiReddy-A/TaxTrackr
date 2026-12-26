import { describe, expect, it } from 'vitest';
import { computeAdvanceTaxInterest } from '../interest';
import { fy2026_27Rules } from '../../rules/fy2026-27';

describe('Section 425(4) mixed income edge case', () => {
  it('relieves only the post-June capital gain portion while charging interest on unpaid regular income shortfall', () => {
    // Savings interest tax (incl cess): 31,200 (15% Jun target = 4,680)
    // Post-June STCG tax (incl cess): 20,800 (15% Jun target = 3,120)
    // Total annual tax: 52,000 (15% Jun target = 7,800)
    // Paid 0 in June; paid 52,000 in September
    const res = computeAdvanceTaxInterest({
      financialYear: '2026-27',
      netTaxLiability: 52_000,
      isAdvanceTaxRequired: true,
      payments: [
        {
          id: 'p-sep',
          userId: 'local',
          financialYear: '2026-27',
          instalmentCode: 'sep',
          amount: 52_000,
          paymentDate: '2026-09-14',
          createdAt: '',
          updatedAt: '',
        },
      ],
      rules: fy2026_27Rules,
      deferrableEvents: [{ date: '2026-08-15', taxWithCess: 20_800, kind: 'capital_gain' }],
      asOfDate: '2027-03-31',
    });

    const jun = res.defermentInstalments.find((i) => i.code === 'jun')!;
    expect(jun.rawShortfall).toBe(7_800);
    expect(jun.reliefAmount).toBe(3_120);
    expect(jun.taxableShortfall).toBe(4_680);
    expect(jun.roundedShortfall).toBe(4_600);
    expect(jun.interest).toBe(138); // 4,600 * 3%
  });
});
