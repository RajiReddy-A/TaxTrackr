import { format, isValid, parseISO } from 'date-fns';
import type { InstalmentCode } from '@/types/tax';

export function getCurrentFinancialYear(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

export function getFYStartYear(financialYear: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(financialYear.trim());
  if (!match) {
    throw new Error(`Invalid financial year format: "${financialYear}". Expected YYYY-YY.`);
  }
  return Number.parseInt(match[1], 10);
}

export function getFYBounds(financialYear: string): { startDate: string; endDate: string } {
  const startYear = getFYStartYear(financialYear);
  return {
    startDate: `${startYear}-04-01`,
    endDate: `${startYear + 1}-03-31`,
  };
}

export function getInstalmentDueDates(financialYear: string): Record<InstalmentCode, string> {
  const startYear = getFYStartYear(financialYear);
  return {
    jun: `${startYear}-06-15`,
    sep: `${startYear}-09-15`,
    dec: `${startYear}-12-15`,
    mar: `${startYear + 1}-03-15`,
  };
}

export function getNextFinancialYear(financialYear: string): string {
  const startYear = getFYStartYear(financialYear) + 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function getPreviousFinancialYear(financialYear: string): string {
  const startYear = getFYStartYear(financialYear) - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function isDateInFY(isoDate: string, financialYear: string): boolean {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return false;
  const normalized = format(parsed, 'yyyy-MM-dd');
  const { startDate, endDate } = getFYBounds(financialYear);
  return normalized >= startDate && normalized <= endDate;
}

export function formatFYLabel(financialYear: string): string {
  return `FY ${financialYear}`;
}

export function todayISO(date: Date = new Date()): string {
  return format(date, 'yyyy-MM-dd');
}
