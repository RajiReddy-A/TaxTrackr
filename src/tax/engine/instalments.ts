import { getFYBounds, getInstalmentDueDates } from './indianFY';
import type {
  AdvanceTaxPayment,
  InstalmentScheduleItem,
  InstalmentStatus,
  TaxLawRuleConfig,
} from '@/types/tax';

export function computeInstalmentSchedule(params: {
  financialYear: string;
  netTaxLiability: number;
  isAdvanceTaxRequired: boolean;
  payments: AdvanceTaxPayment[];
  rules: TaxLawRuleConfig;
  asOfDate: string;
}): InstalmentScheduleItem[] {
  const { financialYear, netTaxLiability, isAdvanceTaxRequired, rules, asOfDate } = params;
  const dueDates = getInstalmentDueDates(financialYear);
  const { endDate } = getFYBounds(financialYear);
  const fyPayments = params.payments
    .filter((p) => p.financialYear === financialYear && p.amount > 0)
    .sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

  const effectiveLiability = isAdvanceTaxRequired ? Math.max(0, netTaxLiability) : 0;

  let currentAssigned = false;

  return rules.advanceTax.instalments.map((inst) => {
    const dueDate = dueDates[inst.code];
    const requiredCumulative = effectiveLiability * inst.cumulativePct;

    // Payments counted for cumulative calculation:
    // All FY payments made on or before the due date OR explicitly tagged to this/earlier instalment
    const order = ['jun', 'sep', 'dec', 'mar'] as const;
    const instIdx = order.indexOf(inst.code);
    const paymentsForInstalment = fyPayments.filter((p) => p.instalmentCode === inst.code);
    const paidUpToDueDate = fyPayments
      .filter((p) => p.paymentDate <= dueDate)
      .reduce((sum, p) => sum + p.amount, 0);
    const paidTotalAllocated = fyPayments
      .filter((p) => p.paymentDate <= dueDate || order.indexOf(p.instalmentCode) <= instIdx)
      .reduce((sum, p) => sum + p.amount, 0);

    const additionalRequired = Math.max(0, requiredCumulative - paidTotalAllocated);
    const latestPaymentDate =
      paymentsForInstalment.length > 0
        ? paymentsForInstalment[paymentsForInstalment.length - 1]!.paymentDate
        : undefined;

    const isPastDue = asOfDate > dueDate;
    const isCurrent = !currentAssigned && asOfDate <= dueDate && asOfDate <= endDate;
    if (isCurrent) currentAssigned = true;

    let status: InstalmentStatus;
    if (!isAdvanceTaxRequired || requiredCumulative <= 0) {
      status = paidTotalAllocated > 0 ? 'paid' : 'upcoming';
    } else if (paidTotalAllocated >= requiredCumulative - 0.01) {
      status = 'paid';
    } else if (paidTotalAllocated > 0 && paymentsForInstalment.length > 0) {
      status = 'partially_paid';
    } else if (paidTotalAllocated > 0 && isPastDue) {
      status = 'partially_paid';
    } else if (isPastDue) {
      status = paymentsForInstalment.length === 0 ? 'payment_not_recorded' : 'overdue';
    } else if (isCurrent) {
      status = 'due';
    } else {
      status = 'upcoming';
    }

    return {
      code: inst.code,
      label: inst.label,
      dueDate,
      cumulativePct: inst.cumulativePct,
      safeHarbourPct: inst.safeHarbourPct,
      requiredCumulative,
      paidUpToDueDate,
      paidTotalAllocated,
      additionalRequired,
      status,
      paymentsForInstalment,
      latestPaymentDate,
      isCurrent: isCurrent || (!currentAssigned && inst.code === 'mar' && asOfDate > dueDate && asOfDate <= endDate),
    };
  });
}
