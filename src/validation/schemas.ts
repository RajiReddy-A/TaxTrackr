import { z } from 'zod';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date (YYYY-MM-DD)');

const nonNegativeNumber = z.coerce
  .number({ invalid_type_error: 'Enter a valid number' })
  .min(0, 'Value cannot be negative')
  .finite();

export const capitalGainEntrySchema = z.object({
  realisationDate: isoDate,
  purchaseDate: z.union([isoDate, z.literal(''), z.undefined()]),
  assetCategory: z.enum([
    'listed_equity',
    'equity_mf',
    'equity_etf',
    'debt_mf',
    'gold_other',
    'other_capital_asset',
  ]),
  assetName: z.string().trim().min(1, 'Asset / security name is required').max(120),
  brokerAccount: z.string().trim().max(80).optional(),
  term: z.enum(['stcg', 'ltcg']),
  realisedGainLoss: z.coerce
    .number({ invalid_type_error: 'Enter profit or loss amount' })
    .finite(),
  purchaseValue: z.coerce.number().min(0).finite().optional(),
  saleValue: z.coerce.number().min(0).finite().optional(),
  sttPaid: z.boolean(),
  chargesMode: z.enum(['net_of_charges', 'before_charges']),
  notes: z.string().trim().max(400).optional(),
});

export const intradayEntrySchema = z.object({
  date: isoDate,
  brokerAccount: z.string().trim().max(80).optional(),
  realisedProfitLoss: z.coerce.number().finite(),
  turnover: z.coerce.number().min(0).finite().optional(),
  expenses: nonNegativeNumber.default(0),
  chargesMode: z.enum(['net_of_charges', 'before_charges']),
  notes: z.string().trim().max(400).optional(),
});

export const tradingChargesSchema = z.object({
  date: isoDate,
  appliesTo: z.enum(['capital_gains', 'intraday']),
  brokerAccount: z.string().trim().max(80).optional(),
  brokerage: nonNegativeNumber.default(0),
  stt: nonNegativeNumber.default(0),
  exchangeCharges: nonNegativeNumber.default(0),
  gst: nonNegativeNumber.default(0),
  sebiCharges: nonNegativeNumber.default(0),
  stampDuty: nonNegativeNumber.default(0),
  otherCharges: nonNegativeNumber.default(0),
  otherCreditsDebits: z.coerce.number().finite().default(0),
  notes: z.string().trim().max(400).optional(),
});

export const dividendEntrySchema = z.object({
  dateReceived: isoDate,
  companyName: z.string().trim().max(120).default('Dividend'),
  amount: z.coerce.number().positive('Dividend amount must be greater than zero').finite(),
  tdsDeducted: nonNegativeNumber.default(0),
  isDeemedDividendLoan: z.boolean().optional(),
  notes: z.string().trim().max(400).optional(),
});

export const savingsInterestEntrySchema = z.object({
  bankName: z.string().trim().min(1, 'Bank name is required').max(120),
  periodDate: isoDate,
  amount: z.coerce.number().positive('Interest must be greater than zero').finite(),
  tdsDeducted: nonNegativeNumber.default(0),
  notes: z.string().trim().max(400).optional(),
});

export const fdInterestEntrySchema = z
  .object({
    bankName: z.string().trim().min(1, 'Bank name is required').max(120),
    depositDetails: z.string().trim().max(160).optional(),
    principalAmount: z.coerce.number().min(0).finite().optional(),
    interestRate: z.coerce.number().min(0).max(50).finite().optional(),
    interestDate: isoDate,
    recognitionMode: z.enum(['accrued', 'received']),
    interestAmount: z.coerce.number().positive('Interest must be greater than zero').finite(),
    previouslyReportedAccrued: nonNegativeNumber.default(0),
    tdsDeducted: nonNegativeNumber.default(0),
    notes: z.string().trim().max(400).optional(),
  })
  .refine((data) => data.previouslyReportedAccrued <= data.interestAmount, {
    message: 'Previously reported accrued interest cannot exceed total interest amount',
    path: ['previouslyReportedAccrued'],
  });

export const otherIncomeEntrySchema = z.object({
  kind: z.enum(['bond_ncd_interest', 'mf_distribution', 'rental_income', 'other_taxable']),
  description: z.string().trim().min(1, 'Description is required').max(160),
  date: isoDate,
  amount: z.coerce.number().positive('Amount must be greater than zero').finite(),
  taxTreatment: z.enum([
    'slab_rate',
    'special_111a_196',
    'special_112a_198',
    'special_112_197',
    'exempt',
  ]),
  tdsDeducted: nonNegativeNumber.default(0),
  notes: z.string().trim().max(400).optional(),
});

export const advanceTaxPaymentSchema = z.object({
  instalmentCode: z.enum(['jun', 'sep', 'dec', 'mar']),
  amount: z.coerce.number().positive('Payment amount must be greater than zero').finite(),
  paymentDate: isoDate,
  challanNumber: z.string().trim().max(60).optional(),
  bsrCode: z.string().trim().max(20).optional(),
  paymentReference: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(400).optional(),
  isHistoricalEntry: z.boolean().optional(),
});

export const taxProfileSchema = z.object({
  regime: z.enum(['new', 'old']),
  slabCalculationMode: z.enum(['marginal_rate', 'full_slabs']),
  marginalSlabRate: z.coerce.number().min(0).max(0.4),
  salaryTdsCredit: nonNegativeNumber.default(0),
  otherTdsCredits: nonNegativeNumber.default(0),
  otherTaxCredits: nonNegativeNumber.default(0),
  residentialStatus: z.enum(['resident', 'non_resident', 'rnor']),
  ageCategory: z.enum(['below_60', 'senior_60_79', 'super_senior_80_plus']),
  eligibleDeductions: nonNegativeNumber.default(0),
  hasBusinessIncome: z.boolean().default(false),
  defaultChargesMode: z.enum(['net_of_charges', 'before_charges']).default('net_of_charges'),
});

export const backupEnvelopeSchema = z.object({
  app: z.literal('TaxTrackr'),
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  data: z.object({
    taxYears: z.array(z.any()),
    taxProfiles: z.array(z.any()),
    capitalGains: z.array(z.any()),
    intradayEntries: z.array(z.any()),
    tradingCharges: z.array(z.any()),
    dividends: z.array(z.any()),
    savingsInterest: z.array(z.any()),
    fdInterest: z.array(z.any()),
    otherIncome: z.array(z.any()),
    payments: z.array(z.any()),
    paymentAuditLogs: z.array(z.any()).default([]),
    snapshots: z.array(z.any()).default([]),
  }),
});
