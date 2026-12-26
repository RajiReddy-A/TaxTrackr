import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { getFYBounds, getInstalmentDueDates } from './indianFY';
import type {
  AdvanceTaxPayment,
  DefermentInstalmentInterest,
  InterestCalculationResult,
  TaxLawRuleConfig,
} from '@/types/tax';

export interface DeferrableIncomeEvent {
  date: string; // ISO YYYY-MM-DD
  taxWithCess: number;
  kind: 'capital_gain' | 'dividend';
}

function floorToMultiple(amount: number, multiple: number): number {
  if (amount <= 0) return 0;
  return Math.floor(amount / multiple) * multiple;
}

function computeSection424Months(endDate: string, asOfDate: string): number {
  // Runs from April 1 following the FY until assessment/payment date (or asOfDate).
  // Any part of a month counts as a full month.
  const end = parseISO(endDate);
  const fyEndNextDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1); // Apr 1
  const current = parseISO(asOfDate);
  if (current < fyEndNextDay) return 0;
  const fullMonths = differenceInCalendarMonths(current, fyEndNextDay);
  // If current is on or after the day-of-month of Apr 1 (always 1), that counts as the started month.
  return Math.max(1, fullMonths + 1);
}

export function computeAdvanceTaxInterest(params: {
  financialYear: string;
  netTaxLiability: number;
  isAdvanceTaxRequired: boolean;
  payments: AdvanceTaxPayment[];
  rules: TaxLawRuleConfig;
  deferrableEvents: DeferrableIncomeEvent[];
  asOfDate: string;
}): InterestCalculationResult {
  const {
    financialYear,
    netTaxLiability,
    isAdvanceTaxRequired,
    rules,
    deferrableEvents,
    asOfDate,
  } = params;
  const dueDates = getInstalmentDueDates(financialYear);
  const { endDate } = getFYBounds(financialYear);
  const rounding = rules.advanceTax.roundingMultiple;
  const monthlyRate = rules.advanceTax.monthlyInterestRate;

  const fyPayments = params.payments.filter(
    (p) => p.financialYear === financialYear && p.amount > 0
  );
  const advanceTaxPaidByMarch31 = fyPayments
    .filter((p) => p.paymentDate <= endDate)
    .reduce((sum, p) => sum + p.amount, 0);

  if (!isAdvanceTaxRequired || netTaxLiability <= 0) {
    return {
      section424Label: rules.sections.defaultInterest,
      section425Label: rules.sections.defermentInterest,
      assessedTaxBase: Math.max(0, netTaxLiability),
      advanceTaxPaidByMarch31,
      defaultThresholdAmount: 0,
      section424Applicable: false,
      section424Shortfall: 0,
      section424Months: 0,
      section424Interest: 0,
      defermentInstalments: rules.advanceTax.instalments.map((inst) => ({
        code: inst.code,
        label: inst.label,
        dueDate: dueDates[inst.code],
        requiredCumulative: 0,
        safeHarbourAmount: 0,
        eligiblePaidByDueDate: fyPayments
          .filter((p) => p.paymentDate <= dueDates[inst.code])
          .reduce((sum, p) => sum + p.amount, 0),
        rawShortfall: 0,
        reliefAmount: 0,
        taxableShortfall: 0,
        roundedShortfall: 0,
        months: inst.interestMonths,
        interest: 0,
        reliefApplied: false,
        reason: 'Below advance tax threshold — no interest applicable.',
      })),
      section425TotalInterest: 0,
      totalInterest: 0,
      reliefSummary: [],
    };
  }

  // Section 425 / 234C Deferment Interest
  const reliefSummary: string[] = [];
  const defermentInstalments: DefermentInstalmentInterest[] = rules.advanceTax.instalments.map(
    (inst) => {
      const dueDate = dueDates[inst.code];
      const requiredCumulative = netTaxLiability * inst.cumulativePct;
      const safeHarbourAmount = netTaxLiability * inst.safeHarbourPct;
      const eligiblePaidByDueDate = fyPayments
        .filter((p) => p.paymentDate <= dueDate)
        .reduce((sum, p) => sum + p.amount, 0);

      // Safe harbour check (12% by June 15, 36% by September 15)
      if (eligiblePaidByDueDate >= safeHarbourAmount - 0.01) {
        return {
          code: inst.code,
          label: inst.label,
          dueDate,
          requiredCumulative,
          safeHarbourAmount,
          eligiblePaidByDueDate,
          rawShortfall: 0,
          reliefAmount: 0,
          taxableShortfall: 0,
          roundedShortfall: 0,
          months: inst.interestMonths,
          interest: 0,
          reliefApplied: false,
          reason:
            inst.safeHarbourPct < inst.cumulativePct
              ? `Met ${(inst.safeHarbourPct * 100).toFixed(0)}% safe-harbour tolerance (target ${(inst.cumulativePct * 100).toFixed(0)}%).`
              : `Met ${(inst.cumulativePct * 100).toFixed(0)}% cumulative target.`,
        };
      }

      const rawShortfall = Math.max(0, requiredCumulative - eligiblePaidByDueDate);

      // Section 425(4) relief:
      // Calculate tax (incl. cess) on capital gains & non-deemed dividends arising AFTER dueDate.
      const postDueDateEvents = deferrableEvents.filter(
        (ev) => ev.date > dueDate && ev.date <= endDate && ev.taxWithCess > 0
      );
      const postDueDateTax = postDueDateEvents.reduce((sum, ev) => sum + ev.taxWithCess, 0);

      // Relief condition: tax attributable to post-due-date income must be paid in subsequent instalments or by March 31
      const paidAfterDueDateByMar31 = Math.max(0, advanceTaxPaidByMarch31 - eligiblePaidByDueDate);
      const stillInFinancialYear = asOfDate <= endDate;
      const caughtUpByMarch31 =
        postDueDateTax > 0 &&
        (paidAfterDueDateByMar31 >= Math.min(postDueDateTax, rawShortfall) - 0.01 ||
          (stillInFinancialYear && asOfDate < endDate));

      const reliefAmount = caughtUpByMarch31
        ? Math.min(rawShortfall, postDueDateTax * inst.cumulativePct)
        : 0;
      const reliefApplied = reliefAmount > 0;
      const taxableShortfall = Math.max(0, rawShortfall - reliefAmount);
      const roundedShortfall = floorToMultiple(taxableShortfall, rounding);
      const interest = Math.round(roundedShortfall * monthlyRate * inst.interestMonths * 100) / 100;

      let reason = `Shortfall of ₹${Math.round(taxableShortfall).toLocaleString('en-IN')} × 1% × ${inst.interestMonths} month(s).`;
      if (postDueDateTax > 0 && !caughtUpByMarch31) {
        reason = `${rules.sections.defermentRelief} relief not applied because post-instalment capital gains/dividend tax was not paid by March 31.`;
      } else if (reliefApplied) {
        const msg = `${inst.label}: ₹${Math.round(reliefAmount).toLocaleString('en-IN')} shortfall relieved under ${rules.sections.defermentRelief} (capital gains / dividends realised after ${inst.label}).`;
        reliefSummary.push(msg);
        reason = taxableShortfall <= 0.01
          ? `Full shortfall relieved under ${rules.sections.defermentRelief}.`
          : `Partial relief of ₹${Math.round(reliefAmount).toLocaleString('en-IN')} under ${rules.sections.defermentRelief}; remaining shortfall ₹${Math.round(taxableShortfall).toLocaleString('en-IN')}.`;
      }

      return {
        code: inst.code,
        label: inst.label,
        dueDate,
        requiredCumulative,
        safeHarbourAmount,
        eligiblePaidByDueDate,
        rawShortfall,
        reliefAmount,
        taxableShortfall,
        roundedShortfall,
        months: inst.interestMonths,
        interest,
        reliefApplied,
        reason,
      };
    }
  );

  const section425TotalInterest =
    Math.round(defermentInstalments.reduce((sum, i) => sum + i.interest, 0) * 100) / 100;

  // Section 424 / 234B Default Interest
  const defaultThresholdAmount = netTaxLiability * rules.advanceTax.defaultThresholdPct;
  const section424Applicable =
    advanceTaxPaidByMarch31 < defaultThresholdAmount - 0.01 && asOfDate > endDate;
  const section424RawShortfall = section424Applicable
    ? Math.max(0, netTaxLiability - advanceTaxPaidByMarch31)
    : 0;
  const section424Shortfall = floorToMultiple(section424RawShortfall, rounding);
  const section424Months = section424Applicable ? computeSection424Months(endDate, asOfDate) : 0;
  const section424Interest =
    Math.round(section424Shortfall * monthlyRate * section424Months * 100) / 100;

  return {
    section424Label: rules.sections.defaultInterest,
    section425Label: rules.sections.defermentInterest,
    assessedTaxBase: netTaxLiability,
    advanceTaxPaidByMarch31,
    defaultThresholdAmount,
    section424Applicable,
    section424Shortfall,
    section424Months,
    section424Interest,
    defermentInstalments,
    section425TotalInterest,
    totalInterest: Math.round((section424Interest + section425TotalInterest) * 100) / 100,
    reliefSummary,
  };
}
