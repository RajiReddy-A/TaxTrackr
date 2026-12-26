import Dexie, { type Table } from 'dexie';
import type {
  AdvanceTaxPayment,
  CapitalGainEntry,
  DividendEntry,
  FDInterestEntry,
  IntradayTradingEntry,
  OtherIncomeEntry,
  PaymentAuditLog,
  SavingsInterestEntry,
  TaxProfile,
  TaxYearRecord,
  TradingChargesEntry,
  YearEndSnapshot,
} from '@/types/tax';

export class TaxTrackrDB extends Dexie {
  taxYears!: Table<TaxYearRecord, string>;
  taxProfiles!: Table<TaxProfile, string>;
  capitalGains!: Table<CapitalGainEntry, string>;
  intradayEntries!: Table<IntradayTradingEntry, string>;
  tradingCharges!: Table<TradingChargesEntry, string>;
  dividends!: Table<DividendEntry, string>;
  savingsInterest!: Table<SavingsInterestEntry, string>;
  fdInterest!: Table<FDInterestEntry, string>;
  otherIncome!: Table<OtherIncomeEntry, string>;
  payments!: Table<AdvanceTaxPayment, string>;
  paymentAuditLogs!: Table<PaymentAuditLog, string>;
  snapshots!: Table<YearEndSnapshot, string>;

  constructor(name = 'TaxTrackrDB') {
    super(name);
    this.version(1).stores({
      taxYears: 'id, userId, status',
      taxProfiles: 'id, [userId+financialYear], financialYear',
      capitalGains: 'id, [userId+financialYear], financialYear, realisationDate',
      intradayEntries: 'id, [userId+financialYear], financialYear, date',
      tradingCharges: 'id, [userId+financialYear], financialYear, date',
      dividends: 'id, [userId+financialYear], financialYear, dateReceived',
      savingsInterest: 'id, [userId+financialYear], financialYear, periodDate',
      fdInterest: 'id, [userId+financialYear], financialYear, interestDate',
      otherIncome: 'id, [userId+financialYear], financialYear, date',
      payments: 'id, [userId+financialYear], financialYear, instalmentCode, paymentDate',
      paymentAuditLogs: 'id, [userId+financialYear], paymentId, timestamp',
      snapshots: 'id, [userId+financialYear], financialYear, version',
    });
  }
}

export const defaultDB = new TaxTrackrDB('TaxTrackrDB');
