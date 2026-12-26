import { clsx, type ClassValue } from 'clsx';
import { format, isValid, parseISO } from 'date-fns';
import { twMerge } from 'tailwind-merge';
import type { TaxCalculationResult } from '@/types/tax';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number, decimals = 0): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return amount < 0 ? `-${formatted}` : formatted;
}

export function formatDateDisplay(isoDate?: string): string {
  if (!isoDate) return '—';
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, 'dd MMM yyyy');
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvCell(val: string | number): string {
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateTaxSummaryCSV(calc: TaxCalculationResult): string {
  const rows: Array<Array<string | number>> = [
    ['TaxTrackr Summary', `FY ${calc.financialYear}`, calc.actName],
    [],
    ['Income Source', 'Section', 'Gross Amount', 'Exemption', 'Taxable Amount', 'Rate', 'Tax'],
    ...calc.lines.map((line) => [
      line.label,
      line.section ?? '',
      line.grossAmount.toFixed(2),
      line.exemption.toFixed(2),
      line.taxableAmount.toFixed(2),
      line.rateLabel,
      line.taxAmount.toFixed(2),
    ]),
    [],
    ['Gross Tax Before Rebate', calc.grossTaxBeforeRebate.toFixed(2)],
    ['Rebate', calc.rebateAmount.toFixed(2)],
    ['Surcharge', calc.surcharge.toFixed(2)],
    ['Health & Education Cess', calc.cess.toFixed(2)],
    ['Total Tax Liability', calc.totalTaxLiability.toFixed(2)],
    ['Total TDS & Credits', calc.totalTdsAndCredits.toFixed(2)],
    ['Net Advance Tax Liability', calc.netAdvanceTaxLiability.toFixed(2)],
    ['Total Advance Tax Paid', calc.totalAdvanceTaxPaid.toFixed(2)],
    ['Remaining Tax Payable', calc.remainingTaxPayable.toFixed(2)],
    ['Estimated Refund', calc.estimatedRefund.toFixed(2)],
    [],
    ['Instalment', 'Due Date', 'Required Cumulative', 'Paid', 'Additional Required', 'Status'],
    ...calc.instalments.map((inst) => [
      inst.label,
      inst.dueDate,
      inst.requiredCumulative.toFixed(2),
      inst.paidTotalAllocated.toFixed(2),
      inst.additionalRequired.toFixed(2),
      inst.status,
    ]),
    [],
    ['Interest Component', 'Amount'],
    [calc.interest.section424Label, calc.interest.section424Interest.toFixed(2)],
    [calc.interest.section425Label, calc.interest.section425TotalInterest.toFixed(2)],
    ['Total Estimated Interest', calc.interest.totalInterest.toFixed(2)],
  ];
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
