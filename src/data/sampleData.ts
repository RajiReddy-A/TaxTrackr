import type { TaxRepository } from '@/db/repository';

export async function loadSampleData(repo: TaxRepository): Promise<void> {
  await repo.ensureTaxYear('2025-26');
  await repo.ensureTaxYear('2026-27');
  await repo.ensureTaxYear('2027-28');

  // Avoid duplicating if sample already exists
  const fy26 = await repo.getTaxYearBundle('2026-27');
  if (fy26.capitalGains.length === 0 && fy26.dividends.length === 0) {
    await repo.upsertCapitalGain({
      financialYear: '2026-27',
      realisationDate: '2026-05-18',
      assetCategory: 'listed_equity',
      assetName: 'TCS / INFY Swing Trades',
      brokerAccount: 'Zerodha',
      term: 'stcg',
      realisedGainLoss: 150_000,
      purchaseValue: 500_000,
      saleValue: 650_000,
      sttPaid: true,
      chargesMode: 'net_of_charges',
      notes: 'Q1 realised short-term equity gain',
    });

    await repo.upsertCapitalGain({
      financialYear: '2026-27',
      realisationDate: '2026-08-22',
      assetCategory: 'listed_equity',
      assetName: 'HDFCBANK / ICICI Swing',
      brokerAccount: 'Zerodha',
      term: 'stcg',
      realisedGainLoss: 100_000,
      purchaseValue: 400_000,
      saleValue: 500_000,
      sttPaid: true,
      chargesMode: 'net_of_charges',
      notes: 'Realised after June 15 — eligible for Section 425(4) relief check',
    });

    await repo.upsertCapitalGain({
      financialYear: '2026-27',
      realisationDate: '2026-07-12',
      assetCategory: 'equity_mf',
      assetName: 'Nifty 50 Index Fund (Direct)',
      brokerAccount: 'Kuvera',
      term: 'ltcg',
      realisedGainLoss: 85_000,
      purchaseValue: 300_000,
      saleValue: 385_000,
      sttPaid: true,
      chargesMode: 'net_of_charges',
      notes: 'Within ₹1.25L annual Section 198/112A exemption',
    });

    await repo.upsertDividend({
      financialYear: '2026-27',
      dateReceived: '2026-06-28',
      companyName: 'ITC Ltd',
      amount: 12_000,
      tdsDeducted: 1_200,
      notes: 'Final dividend FY 2025-26',
    });

    await repo.upsertDividend({
      financialYear: '2026-27',
      dateReceived: '2026-11-10',
      companyName: 'Infosys Ltd',
      amount: 8_000,
      tdsDeducted: 800,
      notes: 'Interim dividend',
    });

    await repo.upsertSavingsInterest({
      financialYear: '2026-27',
      bankName: 'HDFC Bank',
      periodDate: '2026-09-30',
      amount: 15_000,
      tdsDeducted: 0,
      notes: 'H1 savings interest',
    });

    await repo.upsertSavingsInterest({
      financialYear: '2026-27',
      bankName: 'ICICI Bank',
      periodDate: '2026-12-01',
      amount: 10_000,
      tdsDeducted: 0,
    });

    await repo.upsertFDInterest({
      financialYear: '2026-27',
      bankName: 'SBI',
      depositDetails: 'FD #DEMO-101 (7.0% p.a.)',
      principalAmount: 100_000,
      interestRate: 7.0,
      interestDate: '2026-10-15',
      recognitionMode: 'accrued',
      interestAmount: 5_000,
      previouslyReportedAccrued: 0,
      tdsDeducted: 0,
    });

    await repo.upsertTradingCharges({
      financialYear: '2026-27',
      date: '2026-09-30',
      appliesTo: 'capital_gains',
      brokerAccount: 'Zerodha',
      brokerage: 1_450,
      stt: 3_200,
      exchangeCharges: 280,
      gst: 311,
      sebiCharges: 25,
      stampDuty: 190,
      otherCharges: 0,
      otherCreditsDebits: 0,
      notes: 'Broker P&L is already net of charges — shown for transparency without double deduction',
    });

    await repo.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'jun',
      amount: 8_000,
      paymentDate: '2026-06-14',
      challanNumber: 'DEMO-JUN-001',
      bsrCode: '0000001',
      paymentReference: 'DEMO-REF-JUN',
      notes: 'Q1 advance tax',
    });

    await repo.recordPayment({
      financialYear: '2026-27',
      instalmentCode: 'sep',
      amount: 24_000,
      paymentDate: '2026-09-14',
      challanNumber: 'DEMO-SEP-001',
      bsrCode: '0000001',
      paymentReference: 'DEMO-REF-SEP',
      notes: 'Q2 advance tax catch-up incl. August STCG',
    });
  }

  // Seed historical FY 2025-26 closed record if empty
  const fy25 = await repo.getTaxYearBundle('2025-26');
  if (fy25.capitalGains.length === 0 && fy25.payments.length === 0) {
    await repo.upsertCapitalGain({
      financialYear: '2025-26',
      realisationDate: '2025-11-10',
      assetCategory: 'listed_equity',
      assetName: 'FY 2025-26 Equity STCG',
      brokerAccount: 'Zerodha',
      term: 'stcg',
      realisedGainLoss: 120_000,
      sttPaid: true,
      chargesMode: 'net_of_charges',
    });
    await repo.upsertDividend({
      financialYear: '2025-26',
      dateReceived: '2025-07-15',
      companyName: 'TCS Ltd',
      amount: 14_500,
      tdsDeducted: 1_450,
    });
    await repo.recordPayment({
      financialYear: '2025-26',
      instalmentCode: 'dec',
      amount: 22_000,
      paymentDate: '2025-12-13',
      challanNumber: 'DEMO-DEC-001',
      bsrCode: '0000001',
    });
    await repo.recordPayment({
      financialYear: '2025-26',
      instalmentCode: 'mar',
      amount: 6_034,
      paymentDate: '2026-03-14',
      challanNumber: 'DEMO-MAR-001',
      bsrCode: '0000001',
    });
    await repo.closeFinancialYear('2025-26', '2026-03-31');
  }
}
