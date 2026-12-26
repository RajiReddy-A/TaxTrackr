import { describe, expect, it } from 'vitest';
import { classifyCapitalGain, computeCapitalGains, summarizeTradingCharges } from '../capitalGains';
import { fy2026_27Rules } from '../../rules/fy2026-27';
import type { CapitalGainEntry, TradingChargesEntry } from '@/types/tax';

function makeCG(overrides: Partial<CapitalGainEntry>): CapitalGainEntry {
  return {
    id: overrides.id ?? 'cg-1',
    userId: 'local',
    financialYear: '2026-27',
    realisationDate: '2026-07-10',
    assetCategory: 'listed_equity',
    assetName: 'INFY',
    term: 'stcg',
    realisedGainLoss: 0,
    sttPaid: true,
    chargesMode: 'net_of_charges',
    createdAt: '2026-07-10T00:00:00Z',
    updatedAt: '2026-07-10T00:00:00Z',
    ...overrides,
  };
}

function makeCharges(overrides: Partial<TradingChargesEntry>): TradingChargesEntry {
  return {
    id: overrides.id ?? 'ch-1',
    userId: 'local',
    financialYear: '2026-27',
    date: '2026-07-10',
    appliesTo: 'capital_gains',
    brokerage: 0,
    stt: 0,
    exchangeCharges: 0,
    gst: 0,
    sebiCharges: 0,
    stampDuty: 0,
    otherCharges: 0,
    otherCreditsDebits: 0,
    createdAt: '2026-07-10T00:00:00Z',
    updatedAt: '2026-07-10T00:00:00Z',
    ...overrides,
  };
}

describe('classifyCapitalGain', () => {
  it('classifies STT-paid listed equity, equity MF, and equity ETFs as special equity rates', () => {
    expect(classifyCapitalGain(makeCG({ assetCategory: 'listed_equity', term: 'stcg', sttPaid: true }), fy2026_27Rules)).toBe('special_111a_196');
    expect(classifyCapitalGain(makeCG({ assetCategory: 'equity_mf', term: 'ltcg', sttPaid: true }), fy2026_27Rules)).toBe('special_112a_198');
    expect(classifyCapitalGain(makeCG({ assetCategory: 'equity_etf', term: 'ltcg', sttPaid: true }), fy2026_27Rules)).toBe('special_112a_198');
  });

  it('classifies equity without STT as slab (STCG) or general LTCG (12.5%, no ₹1.25L exemption)', () => {
    expect(classifyCapitalGain(makeCG({ assetCategory: 'listed_equity', term: 'stcg', sttPaid: false }), fy2026_27Rules)).toBe('slab_rate');
    expect(classifyCapitalGain(makeCG({ assetCategory: 'listed_equity', term: 'ltcg', sttPaid: false }), fy2026_27Rules)).toBe('special_112_197');
  });

  it('classifies debt mutual funds bought on/after 2023-04-01 as slab rate even when marked LTCG', () => {
    expect(
      classifyCapitalGain(
        makeCG({ assetCategory: 'debt_mf', term: 'ltcg', purchaseDate: '2023-04-01', sttPaid: false }),
        fy2026_27Rules
      )
    ).toBe('slab_rate');
    expect(
      classifyCapitalGain(
        makeCG({ assetCategory: 'debt_mf', term: 'ltcg', purchaseDate: '2023-03-31', sttPaid: false }),
        fy2026_27Rules
      )
    ).toBe('special_112_197');
  });

  it('classifies gold/other assets as slab for STCG and general LTCG (12.5%) for LTCG', () => {
    expect(classifyCapitalGain(makeCG({ assetCategory: 'gold_other', term: 'stcg', sttPaid: false }), fy2026_27Rules)).toBe('slab_rate');
    expect(classifyCapitalGain(makeCG({ assetCategory: 'gold_other', term: 'ltcg', sttPaid: false }), fy2026_27Rules)).toBe('special_112_197');
  });
});

describe('computeCapitalGains', () => {
  it('applies ₹1,25,000 LTCG exemption once on aggregate eligible gains, not per entry', () => {
    const entries = [
      makeCG({ id: '1', assetCategory: 'listed_equity', term: 'ltcg', realisedGainLoss: 80_000 }),
      makeCG({ id: '2', assetCategory: 'equity_mf', term: 'ltcg', realisedGainLoss: 70_000 }),
    ];
    const result = computeCapitalGains(entries, 0, fy2026_27Rules);
    expect(result.equityLtcgGross).toBe(150_000);
    expect(result.equityLtcgExemptionApplied).toBe(125_000);
    expect(result.equityLtcgTaxable).toBe(25_000);
    expect(result.equityLtcgTax).toBe(3_125); // 25,000 * 12.5%
  });

  it('does not apply ₹1,25,000 equity exemption to gold or debt fund LTCG', () => {
    const entries = [
      makeCG({ id: '1', assetCategory: 'gold_other', term: 'ltcg', realisedGainLoss: 100_000, sttPaid: false }),
    ];
    const result = computeCapitalGains(entries, 0, fy2026_27Rules);
    expect(result.equityLtcgExemptionApplied).toBe(0);
    expect(result.generalLtcgAfterSetOff).toBe(100_000);
    expect(result.generalLtcgTax).toBe(12_500);
  });

  it('uses 15% STCG rate for legacy equity transfers before July 23, 2024', () => {
    const entries = [
      makeCG({ id: '1', assetCategory: 'listed_equity', term: 'stcg', realisedGainLoss: 100_000, realisationDate: '2024-07-22' }),
    ];
    const result = computeCapitalGains(entries, 0, fy2026_27Rules);
    expect(result.equityStcgTax).toBe(15_000);
  });

  it('applies statutory loss set-off: STCL offsets STCG then LTCG; LTCL offsets LTCG only', () => {
    const entries = [
      makeCG({ id: '1', assetCategory: 'listed_equity', term: 'stcg', realisedGainLoss: 50_000 }),
      makeCG({ id: '2', assetCategory: 'listed_equity', term: 'stcg', realisedGainLoss: -80_000 }), // net STCL 30,000
      makeCG({ id: '3', assetCategory: 'listed_equity', term: 'ltcg', realisedGainLoss: 200_000 }),
      makeCG({ id: '4', assetCategory: 'gold_other', term: 'ltcg', realisedGainLoss: -20_000, sttPaid: false }),
    ];
    // STCL 30,000 offsets equity STCG 50,000 -> wait: total STCG gain 50,000, loss -80,000 -> net STCL 30,000
    // Remaining STCL 30,000 + LTCL 20,000 offset equity LTCG 200,000 -> 150,000
    // Exemption 125,000 -> taxable 25,000 @ 12.5% = 3,125
    const result = computeCapitalGains(entries, 0, fy2026_27Rules);
    expect(result.equityStcgNet).toBe(0);
    expect(result.equityLtcgAfterSetOff).toBe(150_000);
    expect(result.equityLtcgTaxable).toBe(25_000);
    expect(result.equityLtcgTax).toBe(3_125);
    expect(result.unabsorbedStcl).toBe(0);
    expect(result.unabsorbedLtcl).toBe(0);
  });

  it('prevents LTCL from offsetting STCG and tracks unabsorbed LTCL', () => {
    const entries = [
      makeCG({ id: '1', assetCategory: 'listed_equity', term: 'stcg', realisedGainLoss: 100_000 }),
      makeCG({ id: '2', assetCategory: 'listed_equity', term: 'ltcg', realisedGainLoss: -40_000 }),
    ];
    const result = computeCapitalGains(entries, 0, fy2026_27Rules);
    expect(result.equityStcgNet).toBe(100_000);
    expect(result.equityStcgTax).toBe(20_000);
    expect(result.unabsorbedLtcl).toBe(40_000);
  });
});

describe('summarizeTradingCharges (Scenario 9)', () => {
  it('excludes STT from capital gains transfer expenses and skips double deduction in net_of_charges mode', () => {
    const charges = [
      makeCharges({
        appliesTo: 'capital_gains',
        brokerage: 500,
        stt: 2_000,
        exchangeCharges: 100,
        gst: 108,
        sebiCharges: 12,
        stampDuty: 80,
        otherCharges: 0,
      }),
    ];

    const netMode = summarizeTradingCharges(charges, 'net_of_charges', 'net_of_charges');
    expect(netMode.sttExcluded).toBe(2_000);
    expect(netMode.eligibleCapitalGainsTransferExpense).toBe(0);
    expect(netMode.skippedDueToNetMode).toBe(800);

    const grossMode = summarizeTradingCharges(charges, 'before_charges', 'before_charges');
    expect(grossMode.sttExcluded).toBe(2_000);
    expect(grossMode.eligibleCapitalGainsTransferExpense).toBe(800);
    expect(grossMode.skippedDueToNetMode).toBe(0);
  });

  it('treats intraday STT and charges as eligible business expense only in before_charges mode', () => {
    const charges = [
      makeCharges({
        appliesTo: 'intraday',
        brokerage: 300,
        stt: 400,
        exchangeCharges: 50,
        gst: 63,
        sebiCharges: 5,
        stampDuty: 20,
      }),
    ];
    const grossMode = summarizeTradingCharges(charges, 'net_of_charges', 'before_charges');
    expect(grossMode.eligibleIntradayBusinessExpense).toBe(838);

    const netMode = summarizeTradingCharges(charges, 'net_of_charges', 'net_of_charges');
    expect(netMode.eligibleIntradayBusinessExpense).toBe(0);
  });
});
