import { describe, expect, it } from 'vitest';
import { computeTaxLiability } from '../computeTax';
import { fy2026_27Rules } from '../../rules/fy2026-27';
import type { TaxProfile, TaxYearDataBundle } from '@/types/tax';

function makeProfile(overrides: Partial<TaxProfile> = {}): TaxProfile {
  return {
    id: 'prof-2026-27',
    userId: 'local',
    financialYear: '2026-27',
    regime: 'new',
    slabCalculationMode: 'marginal_rate',
    marginalSlabRate: 0.3,
    salaryTdsCredit: 0,
    otherTdsCredits: 0,
    otherTaxCredits: 0,
    residentialStatus: 'resident',
    ageCategory: 'below_60',
    eligibleDeductions: 0,
    hasBusinessIncome: false,
    defaultChargesMode: 'net_of_charges',
    updatedAt: '2026-12-20T00:00:00Z',
    ...overrides,
  };
}

function makeBundle(overrides: Partial<TaxYearDataBundle> = {}): TaxYearDataBundle {
  return {
    taxYear: {
      id: '2026-27',
      userId: 'local',
      label: 'FY 2026-27',
      startDate: '2026-04-01',
      endDate: '2027-03-31',
      status: 'active',
      ruleConfigId: 'fy-2026-27',
      createdAt: '2026-04-01T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
    },
    profile: makeProfile(),
    capitalGains: [],
    intradayEntries: [],
    tradingCharges: [],
    dividends: [],
    savingsInterest: [],
    fdInterest: [],
    otherIncome: [],
    payments: [],
    ...overrides,
  };
}

describe('computeTaxLiability', () => {
  it('Scenario 1: Basic equity gains + dividend + savings interest at 30% marginal rate', () => {
    const bundle = makeBundle({
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-10',
          assetCategory: 'listed_equity', assetName: 'TCS', term: 'stcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
        {
          id: 'cg2', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-20',
          assetCategory: 'equity_mf', assetName: 'Nifty 50 Index', term: 'ltcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
      dividends: [
        {
          id: 'd1', userId: 'local', financialYear: '2026-27', dateReceived: '2026-05-25',
          companyName: 'ITC', amount: 10_000, tdsDeducted: 0, createdAt: '', updatedAt: '',
        },
      ],
      savingsInterest: [
        {
          id: 's1', userId: 'local', financialYear: '2026-27', bankName: 'HDFC',
          periodDate: '2026-06-01', amount: 10_000, tdsDeducted: 0, createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-12-20');
    expect(result.capitalGains.equityStcgTax).toBe(20_000);
    expect(result.capitalGains.equityLtcgTax).toBe(0);
    expect(result.grossTaxBeforeRebate).toBe(26_000);
    expect(result.cess).toBe(1_040);
    expect(result.totalTaxLiability).toBe(27_040);
    expect(result.isAdvanceTaxRequired).toBe(true);
  });

  it('Scenario 2: LTCG above ₹1.25 lakh exemption is taxed at 12.5% only on excess', () => {
    const bundle = makeBundle({
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-10',
          assetCategory: 'listed_equity', assetName: 'HDFCBANK', term: 'ltcg',
          realisedGainLoss: 150_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-12-20');
    expect(result.capitalGains.equityLtcgExemptionApplied).toBe(125_000);
    expect(result.capitalGains.equityLtcgTaxable).toBe(25_000);
    expect(result.capitalGains.equityLtcgTax).toBe(3_125);
    expect(result.cess).toBe(125);
    expect(result.totalTaxLiability).toBe(3_250);
    expect(result.isAdvanceTaxRequired).toBe(false); // below ₹10,000 Section 404 threshold
  });

  it('computes combined equity gains, dividends, savings, and FD interest with 4% cess', () => {
    const bundle = makeBundle({
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-06-01',
          assetCategory: 'listed_equity', assetName: 'Portfolio STCG', term: 'stcg',
          realisedGainLoss: 250_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
        {
          id: 'cg2', userId: 'local', financialYear: '2026-27', realisationDate: '2026-06-01',
          assetCategory: 'equity_mf', assetName: 'Portfolio LTCG', term: 'ltcg',
          realisedGainLoss: 85_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
      dividends: [
        {
          id: 'd1', userId: 'local', financialYear: '2026-27', dateReceived: '2026-06-01',
          companyName: 'Various', amount: 20_000, tdsDeducted: 0, createdAt: '', updatedAt: '',
        },
      ],
      savingsInterest: [
        {
          id: 's1', userId: 'local', financialYear: '2026-27', bankName: 'ICICI',
          periodDate: '2026-06-01', amount: 25_000, tdsDeducted: 0, createdAt: '', updatedAt: '',
        },
      ],
      fdInterest: [
        {
          id: 'f1', userId: 'local', financialYear: '2026-27', bankName: 'SBI',
          interestDate: '2026-06-01', recognitionMode: 'accrued', interestAmount: 5_000,
          previouslyReportedAccrued: 0, tdsDeducted: 0, createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-12-20');
    expect(result.capitalGains.equityStcgTax).toBeCloseTo(50_000, 2);
    expect(result.capitalGains.equityLtcgTax).toBe(0);
    expect(result.grossTaxBeforeRebate).toBeCloseTo(65_000, 2);
    expect(result.cess).toBeCloseTo(2_600, 2);
    expect(result.totalTaxLiability).toBeCloseTo(67_600, 2);
  });

  it('Scenario 8: deducts TDS credits exactly once and separates them from advance tax paid', () => {
    const bundle = makeBundle({
      profile: makeProfile({ salaryTdsCredit: 1_000, otherTdsCredits: 500, otherTaxCredits: 200 }),
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-01',
          assetCategory: 'listed_equity', assetName: 'RELIANCE', term: 'stcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
      dividends: [
        {
          id: 'd1', userId: 'local', financialYear: '2026-27', dateReceived: '2026-05-05',
          companyName: 'INFY', amount: 10_000, tdsDeducted: 1_000, createdAt: '', updatedAt: '',
        },
      ],
      fdInterest: [
        {
          id: 'f1', userId: 'local', financialYear: '2026-27', bankName: 'HDFC',
          interestDate: '2026-05-05', recognitionMode: 'accrued', interestAmount: 10_000,
          previouslyReportedAccrued: 0, tdsDeducted: 1_000, createdAt: '', updatedAt: '',
        },
      ],
      payments: [
        {
          id: 'p1', userId: 'local', financialYear: '2026-27', instalmentCode: 'jun',
          amount: 5_000, paymentDate: '2026-06-14', createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-07-01');
    // Gross tax = 20,000 + 3,000 + 3,000 = 26,000; Cess = 1,040; Total = 27,040
    // TDS + Credits = 1,000 (div) + 1,000 (fd) + 1,000 (salary) + 500 (other TDS) + 200 (other) = 3,700
    expect(result.totalTdsAndCredits).toBe(3_700);
    expect(result.netAdvanceTaxLiability).toBe(23_340);
    expect(result.totalAdvanceTaxPaid).toBe(5_000);
    expect(result.remainingTaxPayable).toBe(18_340);
  });

  it('prevents double counting of previously accrued FD interest and ignores intraday turnover as income', () => {
    const bundle = makeBundle({
      fdInterest: [
        {
          id: 'f1', userId: 'local', financialYear: '2026-27', bankName: 'SBI',
          interestDate: '2026-08-01', recognitionMode: 'received',
          interestAmount: 50_000, previouslyReportedAccrued: 35_000, tdsDeducted: 0,
          createdAt: '', updatedAt: '',
        },
      ],
      intradayEntries: [
        {
          id: 'i1', userId: 'local', financialYear: '2026-27', date: '2026-08-01',
          realisedProfitLoss: 10_000, turnover: 5_000_000, expenses: 2_000,
          chargesMode: 'before_charges', createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-12-20');
    expect(result.fdInterestTaxableTotal).toBe(15_000);
    expect(result.intradayNetBusinessIncome).toBe(8_000);
    expect(result.totalSlabIncome).toBe(23_000);
  });

  it('computes estimated refund when advance tax paid exceeds net tax liability', () => {
    const bundle = makeBundle({
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-01',
          assetCategory: 'listed_equity', assetName: 'TCS', term: 'stcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
      payments: [
        {
          id: 'p1', userId: 'local', financialYear: '2026-27', instalmentCode: 'jun',
          amount: 25_000, paymentDate: '2026-06-14', createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-09-01');
    // Total liability = 20,000 * 1.04 = 20,800; paid = 25,000 -> refund 4,200
    expect(result.remainingTaxPayable).toBe(0);
    expect(result.estimatedRefund).toBe(4_200);
  });

  it('Scenario 10: ignores payments belonging to a different financial year', () => {
    const bundle = makeBundle({
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-01',
          assetCategory: 'listed_equity', assetName: 'TCS', term: 'stcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
      payments: [
        {
          id: 'p-old', userId: 'local', financialYear: '2025-26', instalmentCode: 'mar',
          amount: 50_000, paymentDate: '2026-03-14', createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-09-01');
    expect(result.totalAdvanceTaxPaid).toBe(0);
    expect(result.remainingTaxPayable).toBe(20_800);
  });

  it('exempts resident senior citizen without business income from advance tax', () => {
    const bundle = makeBundle({
      profile: makeProfile({ ageCategory: 'senior_60_79', hasBusinessIncome: false }),
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-01',
          assetCategory: 'listed_equity', assetName: 'TCS', term: 'stcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-09-01');
    expect(result.isSeniorCitizenExempt).toBe(true);
    expect(result.isAdvanceTaxRequired).toBe(false);
  });

  it('excludes Section 156/87A rebate from special capital gains in full_slabs mode', () => {
    const bundle = makeBundle({
      profile: makeProfile({ slabCalculationMode: 'full_slabs', regime: 'new' }),
      capitalGains: [
        {
          id: 'cg1', userId: 'local', financialYear: '2026-27', realisationDate: '2026-05-01',
          assetCategory: 'listed_equity', assetName: 'TCS', term: 'stcg',
          realisedGainLoss: 100_000, sttPaid: true, chargesMode: 'net_of_charges',
          createdAt: '', updatedAt: '',
        },
      ],
      savingsInterest: [
        {
          id: 's1', userId: 'local', financialYear: '2026-27', bankName: 'HDFC',
          periodDate: '2026-05-01', amount: 500_000, tdsDeducted: 0, createdAt: '', updatedAt: '',
        },
      ],
    });

    const result = computeTaxLiability(bundle, fy2026_27Rules, '2026-09-01');
    // Slab tax on 5,00,000 = 5,000 (fully rebated under Section 156)
    // Special STCG tax = 20,000 (NOT rebated)
    expect(result.rebateAmount).toBe(5_000);
    expect(result.taxAfterRebate).toBe(20_000);
    expect(result.totalTaxLiability).toBe(20_800);
  });
});
