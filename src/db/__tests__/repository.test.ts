import { beforeEach, describe, expect, it } from 'vitest';
import { TaxTrackrDB } from '../database';
import { TaxRepository } from '../repository';

describe('TaxRepository (IndexedDB persistence via Dexie)', () => {
  let dbName: string;

  beforeEach(() => {
    dbName = `taxtrackr-test-${crypto.randomUUID()}`;
  });

  it('Scenario 4: persists June payment across closing and reopening database', async () => {
    const db1 = new TaxTrackrDB(dbName);
    const repo1 = new TaxRepository(db1, 'local');
    await repo1.ensureTaxYear('2026-27');

    await repo1.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'jun',
      amount: 6_000,
      paymentDate: '2026-06-14',
      challanNumber: 'CH-12345',
      bsrCode: '0240001',
      paymentReference: 'UPI-REF-1',
      notes: 'Q1 advance tax',
    });

    db1.close();

    // Simulate browser close & reopen with a brand new Dexie instance
    const db2 = new TaxTrackrDB(dbName);
    const repo2 = new TaxRepository(db2, 'local');
    const bundle = await repo2.getTaxYearBundle('2026-27');

    expect(bundle.payments).toHaveLength(1);
    expect(bundle.payments[0]!.amount).toBe(6_000);
    expect(bundle.payments[0]!.challanNumber).toBe('CH-12345');
    expect(bundle.payments[0]!.instalmentCode).toBe('jun');

    db2.close();
  });

  it('supports multiple partial payments and records full audit trail on update and delete', async () => {
    const db = new TaxTrackrDB(dbName);
    const repo = new TaxRepository(db, 'local');
    await repo.ensureTaxYear('2026-27');

    const p1 = await repo.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'jun',
      amount: 4_000,
      paymentDate: '2026-06-10',
    });
    const p2 = await repo.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'jun',
      amount: 2_000,
      paymentDate: '2026-06-14',
    });

    await repo.updatePayment(p2.id, { amount: 2_500 }, 'Corrected challan amount');
    await repo.deletePayment(p1.id, 'Duplicate entry');

    const bundle = await repo.getTaxYearBundle('2026-27');
    expect(bundle.payments).toHaveLength(1);
    expect(bundle.payments[0]!.amount).toBe(2_500);

    const logs = await repo.getPaymentAuditLogs('2026-27');
    expect(logs.map((l) => l.action)).toEqual(['created', 'created', 'updated', 'deleted']);
    expect(logs[2]!.previousValue?.amount).toBe(2_000);
    expect(logs[2]!.newValue?.amount).toBe(2_500);
    expect(logs[3]!.reason).toBe('Duplicate entry');

    db.close();
  });

  it('isolates income and payments strictly by financial year (rollover safety)', async () => {
    const db = new TaxTrackrDB(dbName);
    const repo = new TaxRepository(db, 'local');
    await repo.ensureTaxYear('2026-27');
    await repo.ensureTaxYear('2027-28');

    await repo.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'mar',
      amount: 50_000,
      paymentDate: '2027-03-14',
    });

    const fy27 = await repo.getTaxYearBundle('2027-28');
    expect(fy27.payments).toHaveLength(0);

    db.close();
  });

  it('closes a financial year with an immutable snapshot and preserves it when reopened', async () => {
    const db = new TaxTrackrDB(dbName);
    const repo = new TaxRepository(db, 'local');
    await repo.ensureTaxYear('2026-27');

    await repo.upsertCapitalGain({
      financialYear: '2026-27',
      realisationDate: '2026-07-01',
      assetCategory: 'listed_equity',
      assetName: 'TCS',
      term: 'stcg',
      realisedGainLoss: 100_000,
      sttPaid: true,
      chargesMode: 'net_of_charges',
    });

    const snap1 = await repo.closeFinancialYear('2026-27', '2027-03-31');
    expect(snap1.version).toBe(1);
    expect(snap1.calculationSummary.totalTaxLiability).toBe(20_800);

    const closedYear = (await repo.getTaxYearBundle('2026-27')).taxYear;
    expect(closedYear.status).toBe('archived');

    await repo.reopenFinancialYear('2026-27', 'Updated dividend entry');
    await repo.upsertDividend({
      financialYear: '2026-27',
      dateReceived: '2026-08-01',
      companyName: 'INFY',
      amount: 10_000,
      tdsDeducted: 0,
    });

    const snap2 = await repo.closeFinancialYear('2026-27', '2027-04-05');
    expect(snap2.version).toBe(2);

    const snapshots = await repo.getSnapshots('2026-27');
    expect(snapshots).toHaveLength(2);
    expect(snapshots[0]!.calculationSummary.totalTaxLiability).toBe(20_800);
    expect(snapshots[0]!.reopenReason).toBe('Updated dividend entry');
    expect(snapshots[1]!.calculationSummary.totalTaxLiability).toBe(23_920); // 20,000 + 3,000 + 4% cess

    db.close();
  });

  it('exports JSON backup and prevents duplicate payments on re-import', async () => {
    const db = new TaxTrackrDB(dbName);
    const repo = new TaxRepository(db, 'local');
    await repo.ensureTaxYear('2026-27');
    await repo.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'jun',
      amount: 6_000,
      paymentDate: '2026-06-14',
      challanNumber: 'CH-999',
    });

    const backupJson = await repo.exportAllDataJSON();

    // Import back into same DB -> should NOT duplicate payment
    const importResult = await repo.importAllDataJSON(backupJson);
    expect(importResult.skippedDuplicatePayments).toBe(1);

    const bundle = await repo.getTaxYearBundle('2026-27');
    expect(bundle.payments).toHaveLength(1);

    // Import into fresh DB -> restores cleanly
    const dbFresh = new TaxTrackrDB(`taxtrackr-fresh-${crypto.randomUUID()}`);
    const repoFresh = new TaxRepository(dbFresh, 'local');
    const freshResult = await repoFresh.importAllDataJSON(backupJson);
    expect(freshResult.importedPayments).toBe(1);
    const restored = await repoFresh.getTaxYearBundle('2026-27');
    expect(restored.payments).toHaveLength(1);
    expect(restored.payments[0]!.amount).toBe(6_000);

    db.close();
    dbFresh.close();
  });
});
