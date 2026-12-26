import { computeTaxLiability } from '@/tax/engine/computeTax';
import { getFYBounds, formatFYLabel, todayISO } from '@/tax/engine/indianFY';
import { getTaxRulesForFY } from '@/tax/rules';
import { backupEnvelopeSchema } from '@/validation/schemas';
import { defaultDB, type TaxTrackrDB } from './database';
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
  TaxYearDataBundle,
  TaxYearRecord,
  TradingChargesEntry,
  YearEndSnapshot,
} from '@/types/tax';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export class TaxRepository {
  constructor(
    public readonly db: TaxTrackrDB = defaultDB,
    public readonly userId = 'local'
  ) {}

  async listTaxYears(): Promise<TaxYearRecord[]> {
    const rows = await this.db.taxYears.where('userId').equals(this.userId).toArray();
    return rows.sort((a, b) => b.id.localeCompare(a.id));
  }

  async ensureTaxYear(financialYear: string): Promise<TaxYearRecord> {
    const existing = await this.db.taxYears.get(financialYear);
    if (existing) return existing;

    const { startDate, endDate } = getFYBounds(financialYear);
    const rules = getTaxRulesForFY(financialYear);
    const now = new Date().toISOString();

    const record: TaxYearRecord = {
      id: financialYear,
      userId: this.userId,
      label: formatFYLabel(financialYear),
      startDate,
      endDate,
      status: 'active',
      ruleConfigId: rules.id,
      createdAt: now,
      updatedAt: now,
    };

    const profile: TaxProfile = {
      id: `profile-${this.userId}-${financialYear}`,
      userId: this.userId,
      financialYear,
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
      updatedAt: now,
    };

    await this.db.transaction('rw', this.db.taxYears, this.db.taxProfiles, async () => {
      await this.db.taxYears.put(record);
      const existingProf = await this.db.taxProfiles.get(profile.id);
      if (!existingProf) {
        await this.db.taxProfiles.put(profile);
      }
    });

    return record;
  }

  async getTaxYearBundle(financialYear: string): Promise<TaxYearDataBundle> {
    const taxYear = await this.ensureTaxYear(financialYear);
    const profileId = `profile-${this.userId}-${financialYear}`;
    const [
      profile,
      capitalGains,
      intradayEntries,
      tradingCharges,
      dividends,
      savingsInterest,
      fdInterest,
      otherIncome,
      payments,
    ] = await Promise.all([
      this.db.taxProfiles.get(profileId),
      this.db.capitalGains.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.intradayEntries.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.tradingCharges.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.dividends.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.savingsInterest.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.fdInterest.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.otherIncome.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
      this.db.payments.where('[userId+financialYear]').equals([this.userId, financialYear]).toArray(),
    ]);

    return {
      taxYear,
      profile: profile!,
      capitalGains: capitalGains.sort((a, b) => b.realisationDate.localeCompare(a.realisationDate)),
      intradayEntries: intradayEntries.sort((a, b) => b.date.localeCompare(a.date)),
      tradingCharges: tradingCharges.sort((a, b) => b.date.localeCompare(a.date)),
      dividends: dividends.sort((a, b) => b.dateReceived.localeCompare(a.dateReceived)),
      savingsInterest: savingsInterest.sort((a, b) => b.periodDate.localeCompare(a.periodDate)),
      fdInterest: fdInterest.sort((a, b) => b.interestDate.localeCompare(a.interestDate)),
      otherIncome: otherIncome.sort((a, b) => b.date.localeCompare(a.date)),
      payments: payments.sort((a, b) => a.paymentDate.localeCompare(b.paymentDate)),
    };
  }

  async updateTaxProfile(
    financialYear: string,
    patch: Partial<Omit<TaxProfile, 'id' | 'userId' | 'financialYear' | 'updatedAt'>>
  ): Promise<TaxProfile> {
    await this.ensureTaxYear(financialYear);
    const id = `profile-${this.userId}-${financialYear}`;
    const existing = (await this.db.taxProfiles.get(id))!;
    const updated: TaxProfile = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.db.taxProfiles.put(updated);
    return updated;
  }

  // Capital Gains
  async upsertCapitalGain(
    entry: Omit<CapitalGainEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<CapitalGainEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.capitalGains.get(entry.id) : undefined;
    const row: CapitalGainEntry = {
      ...entry,
      id: entry.id ?? makeId('cg'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.capitalGains.put(row);
    return row;
  }

  async deleteCapitalGain(id: string): Promise<void> {
    await this.db.capitalGains.delete(id);
  }

  // Intraday
  async upsertIntraday(
    entry: Omit<IntradayTradingEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<IntradayTradingEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.intradayEntries.get(entry.id) : undefined;
    const row: IntradayTradingEntry = {
      ...entry,
      id: entry.id ?? makeId('intra'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.intradayEntries.put(row);
    return row;
  }

  async deleteIntraday(id: string): Promise<void> {
    await this.db.intradayEntries.delete(id);
  }

  // Trading Charges
  async upsertTradingCharges(
    entry: Omit<TradingChargesEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<TradingChargesEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.tradingCharges.get(entry.id) : undefined;
    const row: TradingChargesEntry = {
      ...entry,
      id: entry.id ?? makeId('chg'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.tradingCharges.put(row);
    return row;
  }

  async deleteTradingCharges(id: string): Promise<void> {
    await this.db.tradingCharges.delete(id);
  }

  // Dividends
  async upsertDividend(
    entry: Omit<DividendEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DividendEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.dividends.get(entry.id) : undefined;
    const row: DividendEntry = {
      ...entry,
      id: entry.id ?? makeId('div'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.dividends.put(row);
    return row;
  }

  async deleteDividend(id: string): Promise<void> {
    await this.db.dividends.delete(id);
  }

  // Savings Interest
  async upsertSavingsInterest(
    entry: Omit<SavingsInterestEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<SavingsInterestEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.savingsInterest.get(entry.id) : undefined;
    const row: SavingsInterestEntry = {
      ...entry,
      id: entry.id ?? makeId('sav'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.savingsInterest.put(row);
    return row;
  }

  async deleteSavingsInterest(id: string): Promise<void> {
    await this.db.savingsInterest.delete(id);
  }

  // FD Interest
  async upsertFDInterest(
    entry: Omit<FDInterestEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<FDInterestEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.fdInterest.get(entry.id) : undefined;
    const row: FDInterestEntry = {
      ...entry,
      id: entry.id ?? makeId('fd'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.fdInterest.put(row);
    return row;
  }

  async deleteFDInterest(id: string): Promise<void> {
    await this.db.fdInterest.delete(id);
  }

  // Other Income
  async upsertOtherIncome(
    entry: Omit<OtherIncomeEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<OtherIncomeEntry> {
    const now = new Date().toISOString();
    const existing = entry.id ? await this.db.otherIncome.get(entry.id) : undefined;
    const row: OtherIncomeEntry = {
      ...entry,
      id: entry.id ?? makeId('oth'),
      userId: this.userId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.otherIncome.put(row);
    return row;
  }

  async deleteOtherIncome(id: string): Promise<void> {
    await this.db.otherIncome.delete(id);
  }

  // Advance Tax Payments with Audit Trail
  async recordPayment(
    input: Omit<AdvanceTaxPayment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<AdvanceTaxPayment> {
    const now = new Date().toISOString();
    const payment: AdvanceTaxPayment = {
      ...input,
      id: makeId('pay'),
      userId: this.userId,
      createdAt: now,
      updatedAt: now,
    };
    const log: PaymentAuditLog = {
      id: makeId('audit'),
      userId: this.userId,
      financialYear: input.financialYear,
      paymentId: payment.id,
      action: 'created',
      newValue: payment,
      timestamp: now,
    };
    await this.db.transaction('rw', this.db.payments, this.db.paymentAuditLogs, async () => {
      await this.db.payments.put(payment);
      await this.db.paymentAuditLogs.put(log);
    });
    return payment;
  }

  async updatePayment(
    id: string,
    patch: Partial<Omit<AdvanceTaxPayment, 'id' | 'userId' | 'financialYear' | 'createdAt'>>,
    reason?: string
  ): Promise<AdvanceTaxPayment> {
    const existing = await this.db.payments.get(id);
    if (!existing) throw new Error(`Payment not found: ${id}`);
    const now = new Date().toISOString();
    const updated: AdvanceTaxPayment = { ...existing, ...patch, updatedAt: now };
    const log: PaymentAuditLog = {
      id: makeId('audit'),
      userId: this.userId,
      financialYear: existing.financialYear,
      paymentId: id,
      action: 'updated',
      previousValue: existing,
      newValue: updated,
      timestamp: now,
      reason,
    };
    await this.db.transaction('rw', this.db.payments, this.db.paymentAuditLogs, async () => {
      await this.db.payments.put(updated);
      await this.db.paymentAuditLogs.put(log);
    });
    return updated;
  }

  async deletePayment(id: string, reason?: string): Promise<void> {
    const existing = await this.db.payments.get(id);
    if (!existing) return;
    const now = new Date().toISOString();
    const log: PaymentAuditLog = {
      id: makeId('audit'),
      userId: this.userId,
      financialYear: existing.financialYear,
      paymentId: id,
      action: 'deleted',
      previousValue: existing,
      timestamp: now,
      reason,
    };
    await this.db.transaction('rw', this.db.payments, this.db.paymentAuditLogs, async () => {
      await this.db.payments.delete(id);
      await this.db.paymentAuditLogs.put(log);
    });
  }

  async getPaymentAuditLogs(financialYear: string): Promise<PaymentAuditLog[]> {
    const logs = await this.db.paymentAuditLogs
      .where('[userId+financialYear]')
      .equals([this.userId, financialYear])
      .toArray();
    return logs.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  // Year-End Snapshots & Archiving
  async closeFinancialYear(
    financialYear: string,
    asOfDate = todayISO()
  ): Promise<YearEndSnapshot> {
    const bundle = await this.getTaxYearBundle(financialYear);
    const rules = getTaxRulesForFY(financialYear);
    const calculationSummary = computeTaxLiability(bundle, rules, asOfDate);
    const existingSnapshots = await this.getSnapshots(financialYear);
    const nextVersion = existingSnapshots.length + 1;
    const now = new Date().toISOString();

    const snapshot: YearEndSnapshot = {
      id: makeId(`snap-${financialYear}-v${nextVersion}`),
      userId: this.userId,
      financialYear,
      version: nextVersion,
      closedAt: now,
      ruleConfig: rules,
      profile: bundle.profile,
      capitalGains: bundle.capitalGains,
      intradayEntries: bundle.intradayEntries,
      tradingCharges: bundle.tradingCharges,
      dividends: bundle.dividends,
      savingsInterest: bundle.savingsInterest,
      fdInterest: bundle.fdInterest,
      otherIncome: bundle.otherIncome,
      payments: bundle.payments,
      calculationSummary,
    };

    await this.db.transaction('rw', this.db.taxYears, this.db.snapshots, async () => {
      await this.db.snapshots.put(snapshot);
      await this.db.taxYears.put({
        ...bundle.taxYear,
        status: 'archived',
        closedAt: now,
        updatedAt: now,
      });
    });

    return snapshot;
  }

  async reopenFinancialYear(financialYear: string, reason: string): Promise<void> {
    const taxYear = await this.db.taxYears.get(financialYear);
    if (!taxYear) throw new Error(`Tax year not found: ${financialYear}`);
    const now = new Date().toISOString();
    const snapshots = await this.getSnapshots(financialYear);
    const latest = snapshots[snapshots.length - 1];

    await this.db.transaction('rw', this.db.taxYears, this.db.snapshots, async () => {
      if (latest) {
        await this.db.snapshots.put({
          ...latest,
          reopenedAt: now,
          reopenReason: reason,
        });
      }
      await this.db.taxYears.put({
        ...taxYear,
        status: 'active',
        updatedAt: now,
      });
    });
  }

  async getSnapshots(financialYear?: string): Promise<YearEndSnapshot[]> {
    const rows = financialYear
      ? await this.db.snapshots
          .where('[userId+financialYear]')
          .equals([this.userId, financialYear])
          .toArray()
      : await this.db.snapshots.toArray();
    return rows.sort((a, b) => a.version - b.version);
  }

  // Backup Export / Import (duplicate payment prevention)
  async exportAllDataJSON(): Promise<string> {
    const [
      taxYears,
      taxProfiles,
      capitalGains,
      intradayEntries,
      tradingCharges,
      dividends,
      savingsInterest,
      fdInterest,
      otherIncome,
      payments,
      paymentAuditLogs,
      snapshots,
    ] = await Promise.all([
      this.db.taxYears.toArray(),
      this.db.taxProfiles.toArray(),
      this.db.capitalGains.toArray(),
      this.db.intradayEntries.toArray(),
      this.db.tradingCharges.toArray(),
      this.db.dividends.toArray(),
      this.db.savingsInterest.toArray(),
      this.db.fdInterest.toArray(),
      this.db.otherIncome.toArray(),
      this.db.payments.toArray(),
      this.db.paymentAuditLogs.toArray(),
      this.db.snapshots.toArray(),
    ]);

    return JSON.stringify(
      {
        app: 'TaxTrackr',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        data: {
          taxYears,
          taxProfiles,
          capitalGains,
          intradayEntries,
          tradingCharges,
          dividends,
          savingsInterest,
          fdInterest,
          otherIncome,
          payments,
          paymentAuditLogs,
          snapshots,
        },
      },
      null,
      2
    );
  }

  async importAllDataJSON(json: string): Promise<{
    importedPayments: number;
    skippedDuplicatePayments: number;
    importedTaxYears: number;
  }> {
    const parsed = backupEnvelopeSchema.parse(JSON.parse(json));
    const { data } = parsed;

    let importedPayments = 0;
    let skippedDuplicatePayments = 0;

    await this.db.transaction(
      'rw',
      [
        this.db.taxYears,
        this.db.taxProfiles,
        this.db.capitalGains,
        this.db.intradayEntries,
        this.db.tradingCharges,
        this.db.dividends,
        this.db.savingsInterest,
        this.db.fdInterest,
        this.db.otherIncome,
        this.db.payments,
        this.db.paymentAuditLogs,
        this.db.snapshots,
      ],
      async () => {
        await this.db.taxYears.bulkPut(data.taxYears);
        await this.db.taxProfiles.bulkPut(data.taxProfiles);
        await this.db.capitalGains.bulkPut(data.capitalGains);
        await this.db.intradayEntries.bulkPut(data.intradayEntries);
        await this.db.tradingCharges.bulkPut(data.tradingCharges);
        await this.db.dividends.bulkPut(data.dividends);
        await this.db.savingsInterest.bulkPut(data.savingsInterest);
        await this.db.fdInterest.bulkPut(data.fdInterest);
        await this.db.otherIncome.bulkPut(data.otherIncome);
        await this.db.paymentAuditLogs.bulkPut(data.paymentAuditLogs);
        await this.db.snapshots.bulkPut(data.snapshots);

        const existingPayments = await this.db.payments.toArray();
        const existingFingerprints = new Set(
          existingPayments.map(
            (p) =>
              `${p.financialYear}|${p.instalmentCode}|${p.amount}|${p.paymentDate}|${p.challanNumber ?? ''}`
          )
        );
        const existingIds = new Set(existingPayments.map((p) => p.id));

        for (const p of data.payments as AdvanceTaxPayment[]) {
          const fp = `${p.financialYear}|${p.instalmentCode}|${p.amount}|${p.paymentDate}|${p.challanNumber ?? ''}`;
          if (existingIds.has(p.id) || existingFingerprints.has(fp)) {
            skippedDuplicatePayments += 1;
            continue;
          }
          await this.db.payments.put(p);
          existingIds.add(p.id);
          existingFingerprints.add(fp);
          importedPayments += 1;
        }
      }
    );

    return {
      importedPayments,
      skippedDuplicatePayments,
      importedTaxYears: data.taxYears.length,
    };
  }
}

export const taxRepository = new TaxRepository(defaultDB, 'local');
