import { computeCapitalGains, summarizeTradingCharges } from './capitalGains';
import { computeInstalmentSchedule } from './instalments';
import { computeAdvanceTaxInterest, type DeferrableIncomeEvent } from './interest';
import { computeRebate, computeSlabTax, computeSurchargeWithRelief } from './slabTax';
import type {
  TaxCalculationLine,
  TaxCalculationResult,
  TaxLawRuleConfig,
  TaxYearDataBundle,
} from '@/types/tax';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeTaxLiability(
  bundle: TaxYearDataBundle,
  rules: TaxLawRuleConfig,
  asOfDate: string
): TaxCalculationResult {
  const { profile } = bundle;
  const fy = bundle.taxYear.id;
  const warnings: string[] = [];
  const disclosures: string[] = [
    `Calculated using ${rules.actName} (${rules.taxYearLabel}, effective ${rules.effectiveFrom}).`,
    'This incremental non-salary income estimate is not a substitute for a complete income tax return. Salary TDS credit and marginal slab assumptions affect overall accuracy.',
    'Statutory interest (Sections 424/425 or 234B/234C) is compensatory interest on deferment/default, not a penalty.',
  ];

  // 1. Trading charges (prevent double deduction & exclude STT for capital gains)
  const cgMode = bundle.capitalGains.some((c) => c.chargesMode === 'before_charges')
    ? 'before_charges'
    : profile.defaultChargesMode;
  const intradayMode = bundle.intradayEntries.some((i) => i.chargesMode === 'before_charges')
    ? 'before_charges'
    : profile.defaultChargesMode;

  const tradingCharges = summarizeTradingCharges(bundle.tradingCharges, cgMode, intradayMode);

  // 2. Capital gains & losses
  const cg = computeCapitalGains(
    bundle.capitalGains,
    tradingCharges.eligibleCapitalGainsTransferExpense,
    rules
  );
  warnings.push(...cg.warnings);
  if (cg.unabsorbedStcl > 0) {
    warnings.push(
      `Unabsorbed STCL of ₹${Math.round(cg.unabsorbedStcl).toLocaleString('en-IN')} can be carried forward for up to 8 assessment years if ITR is filed on time.`
    );
  }
  if (cg.unabsorbedLtcl > 0) {
    warnings.push(
      `Unabsorbed LTCL of ₹${Math.round(cg.unabsorbedLtcl).toLocaleString('en-IN')} can only offset future LTCG (up to 8 years).`
    );
  }

  // 3. Intraday trading (speculative business income — NOT turnover)
  const intradayRawNet = bundle.intradayEntries.reduce(
    (sum, e) => sum + e.realisedProfitLoss - (e.chargesMode === 'before_charges' ? e.expenses : 0),
    0
  );
  const intradayNetBusinessIncome = Math.max(
    0,
    intradayRawNet - tradingCharges.eligibleIntradayBusinessExpense
  );
  if (intradayRawNet < 0) {
    warnings.push(
      `Speculative intraday loss of ₹${Math.round(Math.abs(intradayRawNet)).toLocaleString('en-IN')} can only be set off against speculative business profit (carry-forward up to 4 years).`
    );
  }

  // 4. Dividends
  const dividendTotal = bundle.dividends.reduce((sum, d) => sum + Math.max(0, d.amount), 0);
  const dividendTds = bundle.dividends.reduce((sum, d) => sum + Math.max(0, d.tdsDeducted), 0);

  // 5. Savings account interest
  const savingsInterestTotal = bundle.savingsInterest.reduce(
    (sum, s) => sum + Math.max(0, s.amount),
    0
  );
  const savingsTds = bundle.savingsInterest.reduce(
    (sum, s) => sum + Math.max(0, s.tdsDeducted),
    0
  );

  // 6. FD interest (prevent double counting previously reported accrued interest)
  const fdInterestTaxableTotal = bundle.fdInterest.reduce(
    (sum, f) => sum + Math.max(0, f.interestAmount - Math.max(0, f.previouslyReportedAccrued)),
    0
  );
  const fdTds = bundle.fdInterest.reduce((sum, f) => sum + Math.max(0, f.tdsDeducted), 0);

  // 7. Other income
  let otherIncomeSlabTotal = 0;
  let otherIncomeSpecial111a = 0;
  let otherIncomeSpecial112a = 0;
  let otherIncomeSpecial112 = 0;
  const otherTds = bundle.otherIncome.reduce((sum, o) => sum + Math.max(0, o.tdsDeducted), 0);

  for (const o of bundle.otherIncome) {
    if (o.taxTreatment === 'exempt') continue;
    if (o.taxTreatment === 'special_111a_196') otherIncomeSpecial111a += o.amount;
    else if (o.taxTreatment === 'special_112a_198') otherIncomeSpecial112a += o.amount;
    else if (o.taxTreatment === 'special_112_197') otherIncomeSpecial112 += o.amount;
    else otherIncomeSlabTotal += o.amount;
  }

  // Total slab income before deductions
  const grossSlabIncome =
    cg.slabStcgAfterSetOff +
    intradayNetBusinessIncome +
    dividendTotal +
    savingsInterestTotal +
    fdInterestTaxableTotal +
    otherIncomeSlabTotal;

  const eligibleDeductions = Math.min(grossSlabIncome, Math.max(0, profile.eligibleDeductions));
  const totalSlabIncome = Math.max(0, grossSlabIncome - eligibleDeductions);

  const extraStcgTax = otherIncomeSpecial111a * rules.capitalGains.equityStcgRate;
  const extraLtcgTax = otherIncomeSpecial112a * rules.capitalGains.equityLtcgRate;
  const extraGenLtcgTax = otherIncomeSpecial112 * rules.capitalGains.generalLtcgRate;

  const equityStcgTax = cg.equityStcgTax + extraStcgTax;
  const equityLtcgTax = cg.equityLtcgTax + extraLtcgTax;
  const generalLtcgTax = cg.generalLtcgTax + extraGenLtcgTax;
  const totalSpecialCgTax = equityStcgTax + equityLtcgTax + generalLtcgTax;

  // Slab tax calculation: marginal assumption vs full slabs
  const ratePct = (r: number) => `${(r * 100).toFixed(r * 100 % 1 === 0 ? 0 : 1)}%`;
  const marginalRate = profile.marginalSlabRate;
  const slabIncomeTax =
    profile.slabCalculationMode === 'marginal_rate'
      ? totalSlabIncome * marginalRate
      : computeSlabTax(totalSlabIncome, profile.regime, profile.ageCategory, rules);

  const effectiveSlabRateLabel =
    profile.slabCalculationMode === 'marginal_rate'
      ? `${ratePct(marginalRate)} (marginal)`
      : totalSlabIncome > 0
      ? `${((slabIncomeTax / totalSlabIncome) * 100).toFixed(1)}% (eff. slab)`
      : '0%';

  const totalSpecialIncome =
    cg.equityStcgNet +
    cg.equityLtcgTaxable +
    cg.generalLtcgAfterSetOff +
    otherIncomeSpecial111a +
    otherIncomeSpecial112a +
    otherIncomeSpecial112;
  const totalEstimatedTaxableIncome = totalSlabIncome + totalSpecialIncome;

  // Rebate (Section 156 / 87A) only applies in full_slabs mode (marginal mode assumes user already has salary income above rebate limit)
  const rebateAmount =
    profile.slabCalculationMode === 'full_slabs'
      ? computeRebate({
          totalTaxableIncome: totalEstimatedTaxableIncome,
          slabIncomeTax,
          specialCgTax: totalSpecialCgTax,
          regime: profile.regime,
          residentialStatus: profile.residentialStatus,
          rules,
        })
      : 0;

  const grossTaxBeforeRebate = slabIncomeTax + totalSpecialCgTax;
  const taxAfterRebate = Math.max(0, grossTaxBeforeRebate - rebateAmount);

  // Surcharge (15% cap on equity CG + dividends)
  const dividendTaxShare =
    totalSlabIncome > 0 && grossSlabIncome > 0
      ? slabIncomeTax * (dividendTotal / grossSlabIncome)
      : 0;
  const slabTaxAfterRebate = Math.max(0, slabIncomeTax - rebateAmount);
  const cappedDividendTaxShare = Math.min(slabTaxAfterRebate, dividendTaxShare);
  const surchargeRes = computeSurchargeWithRelief({
    totalIncome: totalEstimatedTaxableIncome,
    taxOnNormalIncome: Math.max(0, slabTaxAfterRebate - cappedDividendTaxShare),
    taxOnCappedIncome: equityStcgTax + equityLtcgTax + generalLtcgTax + cappedDividendTaxShare,
    regime: profile.regime,
    rules,
  });

  const taxPlusSurcharge = taxAfterRebate + surchargeRes.surcharge;
  const cess = taxPlusSurcharge * rules.cessRate;
  const totalTaxLiability = taxPlusSurcharge + cess;

  // TDS & Tax credits (deducted ONCE)
  const totalTdsAndCredits =
    dividendTds +
    savingsTds +
    fdTds +
    otherTds +
    Math.max(0, profile.salaryTdsCredit) +
    Math.max(0, profile.otherTdsCredits) +
    Math.max(0, profile.otherTaxCredits);

  const netAdvanceTaxLiability = Math.max(0, totalTaxLiability - totalTdsAndCredits);

  // Senior citizen exemption (resident 60+ without business/profession income)
  const hasAnyBusinessIncome = profile.hasBusinessIncome || bundle.intradayEntries.length > 0;
  const isSeniorCitizenExempt =
    profile.residentialStatus === 'resident' &&
    (profile.ageCategory === 'senior_60_79' || profile.ageCategory === 'super_senior_80_plus') &&
    !hasAnyBusinessIncome;

  const isAdvanceTaxRequired =
    !isSeniorCitizenExempt &&
    netAdvanceTaxLiability >= rules.advanceTax.liabilityThreshold;

  const advanceTaxRequiredAmount = isAdvanceTaxRequired ? netAdvanceTaxLiability : 0;

  // Advance tax payments strictly scoped to this financial year
  const fyPayments = bundle.payments.filter((p) => p.financialYear === fy && p.amount > 0);
  const totalAdvanceTaxPaid = fyPayments.reduce((sum, p) => sum + p.amount, 0);
  const remainingTaxPayable = Math.max(0, netAdvanceTaxLiability - totalAdvanceTaxPaid);
  const estimatedRefund = Math.max(0, totalAdvanceTaxPaid - netAdvanceTaxLiability);

  if (estimatedRefund > 0) {
    disclosures.push(
      'Estimated refund reflects advance tax paid above calculated net liability. Actual refund depends on your filed Income Tax Return and processing by CPC / Income Tax Department.'
    );
  }

  // Instalments
  const instalments = computeInstalmentSchedule({
    financialYear: fy,
    netTaxLiability: netAdvanceTaxLiability,
    isAdvanceTaxRequired,
    payments: fyPayments,
    rules,
    asOfDate,
  });

  // Deferrable events for Section 425(4) relief (capital gains & non-deemed dividends)
  const cessMultiplier = 1 + rules.cessRate;
  const deferrableEvents: DeferrableIncomeEvent[] = [
    ...cg.events.map((ev) => ({
      date: ev.date,
      taxWithCess: ev.taxAmountBeforeCess * cessMultiplier,
      kind: 'capital_gain' as const,
    })),
    ...bundle.dividends
      .filter((d) => !d.isDeemedDividendLoan && d.amount > 0)
      .map((d) => {
        const effRate =
          profile.slabCalculationMode === 'marginal_rate'
            ? marginalRate
            : totalSlabIncome > 0
            ? slabIncomeTax / totalSlabIncome
            : 0;
        return {
          date: d.dateReceived,
          taxWithCess: d.amount * effRate * cessMultiplier,
          kind: 'dividend' as const,
        };
      }),
  ];

  const interest = computeAdvanceTaxInterest({
    financialYear: fy,
    netTaxLiability: netAdvanceTaxLiability,
    isAdvanceTaxRequired,
    payments: fyPayments,
    rules,
    deferrableEvents,
    asOfDate,
  });

  // Build detailed explanation lines
  const slabLineTax = (amt: number) =>
    profile.slabCalculationMode === 'marginal_rate'
      ? amt * marginalRate
      : totalSlabIncome > 0
      ? (amt / totalSlabIncome) * slabIncomeTax
      : 0;

  const lines: TaxCalculationLine[] = [
    {
      key: 'equity_stcg',
      label: 'Equity STCG',
      section: rules.sections.equityStcg,
      grossAmount: cg.equityStcgNet,
      adjustments: tradingCharges.eligibleCapitalGainsTransferExpense,
      exemption: 0,
      taxableAmount: cg.equityStcgNet,
      rateLabel:
        cg.equityStcg15Net > 0 && cg.equityStcg20Net > 0
          ? '15% / 20%'
          : cg.equityStcg15Net > 0
          ? '15%'
          : `${(rules.capitalGains.equityStcgRate * 100).toFixed(0)}%`,
      taxAmount: round2(cg.equityStcgTax),
      explanation: `STT-paid listed equity / equity MF / ETF short-term gains after loss set-off: ₹${cg.equityStcgNet.toLocaleString('en-IN')} taxed under ${rules.sections.equityStcg}.`,
    },
    {
      key: 'equity_ltcg',
      label: 'Equity LTCG',
      section: rules.sections.equityLtcg,
      grossAmount: cg.equityLtcgAfterSetOff,
      adjustments: 0,
      exemption: cg.equityLtcgExemptionApplied,
      taxableAmount: cg.equityLtcgTaxable,
      rateLabel: `${(rules.capitalGains.equityLtcgRate * 100).toFixed(1)}%`,
      taxAmount: round2(cg.equityLtcgTax),
      explanation: `Aggregate eligible LTCG ₹${cg.equityLtcgAfterSetOff.toLocaleString('en-IN')} minus annual ₹${rules.capitalGains.equityLtcgExemption.toLocaleString('en-IN')} exemption (applied: ₹${cg.equityLtcgExemptionApplied.toLocaleString('en-IN')}) = ₹${cg.equityLtcgTaxable.toLocaleString('en-IN')} taxable.`,
    },
    ...(cg.generalLtcgAfterSetOff > 0
      ? [
          {
            key: 'general_ltcg',
            label: 'Other LTCG (Gold / Legacy Debt MF)',
            section: rules.sections.generalLtcg,
            grossAmount: cg.generalLtcgAfterSetOff,
            adjustments: 0,
            exemption: 0,
            taxableAmount: cg.generalLtcgAfterSetOff,
            rateLabel: `${(rules.capitalGains.generalLtcgRate * 100).toFixed(1)}%`,
            taxAmount: round2(cg.generalLtcgTax),
            explanation: `Non-equity long-term gains do not receive the ₹1.25L equity exemption and are taxed at ${(rules.capitalGains.generalLtcgRate * 100).toFixed(1)}% without indexation.`,
          },
        ]
      : []),
    ...(cg.slabStcgAfterSetOff > 0
      ? [
          {
            key: 'slab_stcg',
            label: 'Slab-Rate Capital Gains (Debt MF / Gold STCG)',
            section: 'Slab Rate',
            grossAmount: cg.slabStcgAfterSetOff,
            adjustments: 0,
            exemption: 0,
            taxableAmount: cg.slabStcgAfterSetOff,
            rateLabel: effectiveSlabRateLabel,
            taxAmount: round2(slabLineTax(cg.slabStcgAfterSetOff)),
            explanation: 'Post-April 2023 debt mutual funds and short-term non-equity gains are taxed at applicable slab rates.',
          },
        ]
      : []),
    ...(intradayNetBusinessIncome > 0
      ? [
          {
            key: 'intraday',
            label: 'Intraday Trading (Speculative Business)',
            section: 'Business Income',
            grossAmount: intradayRawNet,
            adjustments: tradingCharges.eligibleIntradayBusinessExpense,
            exemption: 0,
            taxableAmount: intradayNetBusinessIncome,
            rateLabel: effectiveSlabRateLabel,
            taxAmount: round2(slabLineTax(intradayNetBusinessIncome)),
            explanation: 'Intraday equity profit (never turnover) is treated as speculative business income at slab rate.',
          },
        ]
      : []),
    {
      key: 'dividends',
      label: 'Dividends',
      section: 'Slab Rate',
      grossAmount: dividendTotal,
      adjustments: 0,
      exemption: 0,
      taxableAmount: dividendTotal,
      rateLabel: effectiveSlabRateLabel,
      taxAmount: round2(slabLineTax(dividendTotal)),
      explanation: `Dividend income ₹${dividendTotal.toLocaleString('en-IN')} is taxed at your applicable marginal slab rate.`,
    },
    {
      key: 'savings_interest',
      label: 'Savings Interest',
      section: 'Slab Rate',
      grossAmount: savingsInterestTotal,
      adjustments: 0,
      exemption: 0,
      taxableAmount: savingsInterestTotal,
      rateLabel: effectiveSlabRateLabel,
      taxAmount: round2(slabLineTax(savingsInterestTotal)),
      explanation: `Savings bank interest ₹${savingsInterestTotal.toLocaleString('en-IN')} taxed at slab rate (enter any 80TTA/80TTB deduction in Settings).`,
    },
    {
      key: 'fd_interest',
      label: 'FD Interest',
      section: 'Slab Rate',
      grossAmount: bundle.fdInterest.reduce((sum, f) => sum + f.interestAmount, 0),
      adjustments: bundle.fdInterest.reduce((sum, f) => sum + f.previouslyReportedAccrued, 0),
      exemption: 0,
      taxableAmount: fdInterestTaxableTotal,
      rateLabel: effectiveSlabRateLabel,
      taxAmount: round2(slabLineTax(fdInterestTaxableTotal)),
      explanation: 'Net FD interest after subtracting any previously reported accrued interest to prevent double counting.',
    },
    ...(otherIncomeSlabTotal > 0
      ? [
          {
            key: 'other_income',
            label: 'Other Income (Bonds / Rental / Misc)',
            section: 'Slab Rate',
            grossAmount: otherIncomeSlabTotal,
            adjustments: 0,
            exemption: 0,
            taxableAmount: otherIncomeSlabTotal,
            rateLabel: effectiveSlabRateLabel,
            taxAmount: round2(slabLineTax(otherIncomeSlabTotal)),
            explanation: 'Additional taxable income taxed at applicable slab rate.',
          },
        ]
      : []),
  ];

  return {
    financialYear: fy,
    ruleConfigId: rules.id,
    actName: rules.actName,
    lines,
    capitalGains: {
      equityStcgNet: cg.equityStcgNet,
      equityStcgTax: round2(equityStcgTax),
      equityLtcgGross: cg.equityLtcgGross,
      equityLtcgAfterSetOff: cg.equityLtcgAfterSetOff,
      equityLtcgExemptionApplied: cg.equityLtcgExemptionApplied,
      equityLtcgTaxable: cg.equityLtcgTaxable,
      equityLtcgTax: round2(equityLtcgTax),
      generalLtcgAfterSetOff: cg.generalLtcgAfterSetOff,
      generalLtcgTax: round2(generalLtcgTax),
      slabStcgAfterSetOff: cg.slabStcgAfterSetOff,
      slabStcgTax: round2(slabLineTax(cg.slabStcgAfterSetOff)),
      unabsorbedStcl: cg.unabsorbedStcl,
      unabsorbedLtcl: cg.unabsorbedLtcl,
      totalSetOffApplied: cg.totalSetOffApplied,
      warnings: cg.warnings,
    },
    tradingCharges,
    intradayNetBusinessIncome: round2(intradayNetBusinessIncome),
    dividendTotal: round2(dividendTotal),
    savingsInterestTotal: round2(savingsInterestTotal),
    fdInterestTaxableTotal: round2(fdInterestTaxableTotal),
    otherIncomeSlabTotal: round2(otherIncomeSlabTotal),
    totalSlabIncome: round2(totalSlabIncome),
    totalSpecialIncome: round2(totalSpecialIncome),
    totalEstimatedTaxableIncome: round2(totalEstimatedTaxableIncome),
    grossTaxBeforeRebate: round2(grossTaxBeforeRebate),
    rebateAmount: round2(rebateAmount),
    taxAfterRebate: round2(taxAfterRebate),
    surchargeBeforeRelief: round2(surchargeRes.surchargeBeforeRelief),
    marginalRelief: round2(surchargeRes.marginalRelief),
    surcharge: round2(surchargeRes.surcharge),
    cess: round2(cess),
    totalTaxLiability: round2(totalTaxLiability),
    tdsFromEntries: {
      dividends: round2(dividendTds),
      savings: round2(savingsTds),
      fd: round2(fdTds),
      other: round2(otherTds),
    },
    salaryTdsCredit: round2(Math.max(0, profile.salaryTdsCredit)),
    otherTdsCredits: round2(Math.max(0, profile.otherTdsCredits)),
    otherTaxCredits: round2(Math.max(0, profile.otherTaxCredits)),
    totalTdsAndCredits: round2(totalTdsAndCredits),
    netAdvanceTaxLiability: round2(netAdvanceTaxLiability),
    isAdvanceTaxRequired,
    advanceTaxRequiredAmount: round2(advanceTaxRequiredAmount),
    totalAdvanceTaxPaid: round2(totalAdvanceTaxPaid),
    remainingTaxPayable: round2(remainingTaxPayable),
    estimatedRefund: round2(estimatedRefund),
    isSeniorCitizenExempt,
    warnings,
    disclosures,
    instalments,
    interest,
  };
}
