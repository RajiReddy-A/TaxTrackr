export type TaxRegime = 'new' | 'old';
export type ResidentialStatus = 'resident' | 'non_resident' | 'rnor';
export type AgeCategory = 'below_60' | 'senior_60_79' | 'super_senior_80_plus';
export type TaxYearStatus = 'active' | 'archived';

export type CapitalGainCategory =
  | 'listed_equity'
  | 'equity_mf'
  | 'equity_etf'
  | 'debt_mf'
  | 'gold_other'
  | 'other_capital_asset';

export type GainTerm = 'stcg' | 'ltcg';

export type TaxTreatment =
  | 'slab_rate'
  | 'special_111a_196'
  | 'special_112a_198'
  | 'special_112_197'
  | 'exempt';

export type InstalmentCode = 'jun' | 'sep' | 'dec' | 'mar';

export type InstalmentStatus =
  | 'upcoming'
  | 'due'
  | 'paid'
  | 'partially_paid'
  | 'overdue'
  | 'payment_not_recorded';

export type ChargesMode = 'net_of_charges' | 'before_charges';

export type SlabCalculationMode = 'marginal_rate' | 'full_slabs';

export type FDTaxRecognitionMode = 'accrued' | 'received';

export type OtherIncomeKind =
  | 'bond_ncd_interest'
  | 'mf_distribution'
  | 'rental_income'
  | 'other_taxable';

export interface SlabBracket {
  upTo: number | null; // null means no upper limit
  rate: number; // e.g. 0.05 for 5%
}

export interface SurchargeTier {
  above: number;
  upTo: number | null;
  rate: number;
}

export interface RebateRule {
  maxTaxableIncome: number;
  maxRebate: number;
  excludeSpecialCapitalGains: boolean;
  marginalRelief: boolean;
  sectionLabel: string;
}

export interface TaxLawRuleConfig {
  id: string; // e.g. "fy-2026-27"
  financialYear: string; // "2026-27"
  assessmentYear: string; // "2027-28"
  taxYearLabel: string; // "FY 2026-27 (TY 2026-27)"
  actName: string; // "Income-tax Act, 2025" or "Income-tax Act, 1961"
  effectiveFrom: string; // ISO date "2026-04-01"
  effectiveTo: string; // ISO date "2027-03-31"
  lastVerified: string; // ISO date
  sourceUrls: string[];
  sections: {
    advanceTaxThreshold: string; // "Section 404" / "Section 208"
    advanceTaxComputation: string; // "Section 405" / "Section 209"
    advanceTaxInstalments: string; // "Section 408" / "Section 211"
    defaultInterest: string; // "Section 424" / "Section 234B"
    defermentInterest: string; // "Section 425" / "Section 234C"
    defermentRelief: string; // "Section 425(4)" / "Proviso to Section 234C(1)"
    equityStcg: string; // "Section 196 (erstwhile 111A)"
    equityLtcg: string; // "Section 198 (erstwhile 112A)"
    generalLtcg: string; // "Section 197 (erstwhile 112)"
    rebate: string; // "Section 156 (erstwhile 87A)"
  };
  advanceTax: {
    liabilityThreshold: number; // 10000
    instalments: Array<{
      code: InstalmentCode;
      label: string;
      monthDay: string; // "06-15"
      cumulativePct: number; // 0.15, 0.45, 0.75, 1.0
      safeHarbourPct: number; // 0.12, 0.36, 0.75, 1.0
      interestMonths: number; // 3, 3, 3, 1
    }>;
    monthlyInterestRate: number; // 0.01
    defaultThresholdPct: number; // 0.9
    roundingMultiple: number; // 100
  };
  capitalGains: {
    equityStcgRate: number; // 0.20 (from July 23, 2024)
    legacyEquityStcgRate?: number; // 0.15 (before July 23, 2024)
    equityStcgRateChangeDate: string; // "2024-07-23"
    equityLtcgRate: number; // 0.125
    equityLtcgExemption: number; // 125000
    generalLtcgRate: number; // 0.125
    debtMfCutoffDate: string; // "2023-04-01"
  };
  cessRate: number; // 0.04
  surchargeTiersNew: SurchargeTier[];
  surchargeTiersOld: SurchargeTier[];
  surchargeCapEquityAndDividend: number; // 0.15
  slabsNew: SlabBracket[];
  slabsOldBelow60: SlabBracket[];
  slabsOldSenior: SlabBracket[];
  slabsOldSuperSenior: SlabBracket[];
  rebateNew: RebateRule;
  rebateOld: RebateRule;
  marginalRateOptions: number[];
}

export interface TaxYearRecord {
  id: string; // e.g. "2026-27"
  userId: string;
  label: string; // "FY 2026-27"
  startDate: string; // "2026-04-01"
  endDate: string; // "2027-03-31"
  status: TaxYearStatus;
  ruleConfigId: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}

export interface TaxProfile {
  id: string;
  userId: string;
  financialYear: string;
  regime: TaxRegime;
  slabCalculationMode: SlabCalculationMode;
  marginalSlabRate: number; // 0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30
  salaryTdsCredit: number;
  otherTdsCredits: number;
  otherTaxCredits: number;
  residentialStatus: ResidentialStatus;
  ageCategory: AgeCategory;
  eligibleDeductions: number; // Chapter VI-A / 80TTA / 80TTB etc.
  hasBusinessIncome: boolean;
  defaultChargesMode: ChargesMode;
  updatedAt: string;
}

export interface CapitalGainEntry {
  id: string;
  userId: string;
  financialYear: string;
  realisationDate: string; // ISO YYYY-MM-DD
  purchaseDate?: string; // ISO YYYY-MM-DD (used for debt MF pre/post Apr 1, 2023 rule)
  assetCategory: CapitalGainCategory;
  assetName: string;
  brokerAccount?: string;
  term: GainTerm;
  realisedGainLoss: number; // negative for loss
  purchaseValue?: number;
  saleValue?: number;
  sttPaid: boolean;
  chargesMode: ChargesMode;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntradayTradingEntry {
  id: string;
  userId: string;
  financialYear: string;
  date: string; // ISO YYYY-MM-DD
  brokerAccount?: string;
  realisedProfitLoss: number; // NOT turnover
  turnover?: number;
  expenses: number;
  chargesMode: ChargesMode;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TradingChargesEntry {
  id: string;
  userId: string;
  financialYear: string;
  date: string; // ISO YYYY-MM-DD
  appliesTo: 'capital_gains' | 'intraday';
  brokerAccount?: string;
  brokerage: number;
  stt: number;
  exchangeCharges: number;
  gst: number;
  sebiCharges: number;
  stampDuty: number;
  otherCharges: number;
  otherCreditsDebits: number; // positive = credit/rebate, negative = debit/charge
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DividendEntry {
  id: string;
  userId: string;
  financialYear: string;
  dateReceived: string; // ISO YYYY-MM-DD
  companyName: string;
  amount: number;
  tdsDeducted: number;
  isDeemedDividendLoan?: boolean; // excluded from Section 425(4) relief if true
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsInterestEntry {
  id: string;
  userId: string;
  financialYear: string;
  bankName: string;
  periodDate: string; // ISO YYYY-MM-DD
  amount: number;
  tdsDeducted: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FDInterestEntry {
  id: string;
  userId: string;
  financialYear: string;
  bankName: string;
  depositDetails?: string;
  principalAmount?: number;
  interestRate?: number;
  interestDate: string; // ISO YYYY-MM-DD
  recognitionMode: FDTaxRecognitionMode;
  interestAmount: number;
  previouslyReportedAccrued: number; // prevents double counting
  tdsDeducted: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OtherIncomeEntry {
  id: string;
  userId: string;
  financialYear: string;
  kind: OtherIncomeKind;
  description: string;
  date: string; // ISO YYYY-MM-DD
  amount: number;
  taxTreatment: TaxTreatment;
  tdsDeducted: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdvanceTaxPayment {
  id: string;
  userId: string;
  financialYear: string;
  instalmentCode: InstalmentCode;
  amount: number;
  paymentDate: string; // ISO YYYY-MM-DD
  challanNumber?: string;
  bsrCode?: string;
  paymentReference?: string;
  notes?: string;
  isHistoricalEntry?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAuditLog {
  id: string;
  userId: string;
  financialYear: string;
  paymentId: string;
  action: 'created' | 'updated' | 'deleted';
  previousValue?: AdvanceTaxPayment;
  newValue?: AdvanceTaxPayment;
  timestamp: string;
  reason?: string;
}

export interface YearEndSnapshot {
  id: string;
  userId: string;
  financialYear: string;
  version: number;
  closedAt: string;
  reopenedAt?: string;
  reopenReason?: string;
  ruleConfig: TaxLawRuleConfig;
  profile: TaxProfile;
  capitalGains: CapitalGainEntry[];
  intradayEntries: IntradayTradingEntry[];
  tradingCharges: TradingChargesEntry[];
  dividends: DividendEntry[];
  savingsInterest: SavingsInterestEntry[];
  fdInterest: FDInterestEntry[];
  otherIncome: OtherIncomeEntry[];
  payments: AdvanceTaxPayment[];
  calculationSummary: TaxCalculationResult;
}

export interface TaxYearDataBundle {
  taxYear: TaxYearRecord;
  profile: TaxProfile;
  capitalGains: CapitalGainEntry[];
  intradayEntries: IntradayTradingEntry[];
  tradingCharges: TradingChargesEntry[];
  dividends: DividendEntry[];
  savingsInterest: SavingsInterestEntry[];
  fdInterest: FDInterestEntry[];
  otherIncome: OtherIncomeEntry[];
  payments: AdvanceTaxPayment[];
}

export interface TaxCalculationLine {
  key: string;
  label: string;
  section?: string;
  grossAmount: number;
  adjustments: number;
  exemption: number;
  taxableAmount: number;
  rateLabel: string;
  taxAmount: number;
  explanation: string;
}

export interface TradingChargesSummary {
  totalRawCharges: number;
  sttExcluded: number;
  eligibleCapitalGainsTransferExpense: number;
  eligibleIntradayBusinessExpense: number;
  skippedDueToNetMode: number;
  otherCreditsDebits: number;
  explanation: string[];
}

export interface CapitalGainsSummary {
  equityStcgNet: number; // after STCL set-off
  equityStcgTax: number;
  equityLtcgGross: number;
  equityLtcgAfterSetOff: number;
  equityLtcgExemptionApplied: number;
  equityLtcgTaxable: number;
  equityLtcgTax: number;
  generalLtcgAfterSetOff: number;
  generalLtcgTax: number;
  slabStcgAfterSetOff: number; // e.g., debt MF post-Apr 2023, short-term gold
  slabStcgTax: number;
  unabsorbedStcl: number;
  unabsorbedLtcl: number;
  totalSetOffApplied: number;
  warnings: string[];
}

export interface InstalmentScheduleItem {
  code: InstalmentCode;
  label: string;
  dueDate: string; // ISO YYYY-MM-DD
  cumulativePct: number;
  safeHarbourPct: number;
  requiredCumulative: number;
  paidUpToDueDate: number;
  paidTotalAllocated: number;
  additionalRequired: number;
  status: InstalmentStatus;
  paymentsForInstalment: AdvanceTaxPayment[];
  latestPaymentDate?: string;
  isCurrent: boolean;
}

export interface DefermentInstalmentInterest {
  code: InstalmentCode;
  label: string;
  dueDate: string;
  requiredCumulative: number;
  safeHarbourAmount: number;
  eligiblePaidByDueDate: number;
  rawShortfall: number;
  reliefAmount: number; // Section 425(4) relief for CG/dividends arising after due date
  taxableShortfall: number;
  roundedShortfall: number;
  months: number;
  interest: number;
  reliefApplied: boolean;
  reason: string;
}

export interface InterestCalculationResult {
  section424Label: string;
  section425Label: string;
  assessedTaxBase: number;
  advanceTaxPaidByMarch31: number;
  defaultThresholdAmount: number;
  section424Applicable: boolean;
  section424Shortfall: number;
  section424Months: number;
  section424Interest: number;
  defermentInstalments: DefermentInstalmentInterest[];
  section425TotalInterest: number;
  totalInterest: number;
  reliefSummary: string[];
}

export interface TaxCalculationResult {
  financialYear: string;
  ruleConfigId: string;
  actName: string;
  lines: TaxCalculationLine[];
  capitalGains: CapitalGainsSummary;
  tradingCharges: TradingChargesSummary;
  intradayNetBusinessIncome: number;
  dividendTotal: number;
  savingsInterestTotal: number;
  fdInterestTaxableTotal: number;
  otherIncomeSlabTotal: number;
  totalSlabIncome: number;
  totalSpecialIncome: number;
  totalEstimatedTaxableIncome: number;
  grossTaxBeforeRebate: number;
  rebateAmount: number;
  taxAfterRebate: number;
  surchargeBeforeRelief: number;
  marginalRelief: number;
  surcharge: number;
  cess: number;
  totalTaxLiability: number;
  tdsFromEntries: {
    dividends: number;
    savings: number;
    fd: number;
    other: number;
  };
  salaryTdsCredit: number;
  otherTdsCredits: number;
  otherTaxCredits: number;
  totalTdsAndCredits: number;
  netAdvanceTaxLiability: number; // before rounding to 10/100
  isAdvanceTaxRequired: boolean; // >= 10,000 threshold (and senior citizen rule)
  advanceTaxRequiredAmount: number;
  totalAdvanceTaxPaid: number;
  remainingTaxPayable: number;
  estimatedRefund: number;
  isSeniorCitizenExempt: boolean;
  warnings: string[];
  disclosures: string[];
  instalments: InstalmentScheduleItem[];
  interest: InterestCalculationResult;
}
