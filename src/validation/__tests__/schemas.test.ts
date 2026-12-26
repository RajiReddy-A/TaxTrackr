import { describe, expect, it } from 'vitest';
import {
  advanceTaxPaymentSchema,
  capitalGainEntrySchema,
  fdInterestEntrySchema,
} from '../schemas';

describe('Zod validation schemas', () => {
  it('validates positive advance tax payment amounts and ISO dates', () => {
    expect(
      advanceTaxPaymentSchema.safeParse({
        instalmentCode: 'jun',
        amount: 0,
        paymentDate: '2026-06-14',
      }).success
    ).toBe(false);

    expect(
      advanceTaxPaymentSchema.safeParse({
        instalmentCode: 'jun',
        amount: 6_000,
        paymentDate: '2026-06-14',
      }).success
    ).toBe(true);
  });

  it('allows negative realised gain/loss for capital gains losses', () => {
    expect(
      capitalGainEntrySchema.safeParse({
        realisationDate: '2026-07-01',
        assetCategory: 'listed_equity',
        assetName: 'ZOMATO',
        term: 'stcg',
        realisedGainLoss: -12_500,
        sttPaid: true,
        chargesMode: 'net_of_charges',
      }).success
    ).toBe(true);
  });

  it('rejects previouslyReportedAccrued exceeding interestAmount for FD entries', () => {
    expect(
      fdInterestEntrySchema.safeParse({
        bankName: 'SBI',
        interestDate: '2026-07-01',
        recognitionMode: 'received',
        interestAmount: 10_000,
        previouslyReportedAccrued: 12_000,
        tdsDeducted: 0,
      }).success
    ).toBe(false);
  });
});
