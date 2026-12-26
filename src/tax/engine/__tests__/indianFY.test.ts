import { describe, expect, it } from 'vitest';
import {
  getCurrentFinancialYear,
  getFYBounds,
  getInstalmentDueDates,
  getNextFinancialYear,
  getPreviousFinancialYear,
  isDateInFY,
  formatFYLabel,
} from '../indianFY';

describe('indianFY utilities', () => {
  it('returns current Indian FY correctly around April 1 boundary', () => {
    expect(getCurrentFinancialYear(new Date('2026-03-31T12:00:00Z'))).toBe('2025-26');
    expect(getCurrentFinancialYear(new Date('2026-04-01T12:00:00Z'))).toBe('2026-27');
    expect(getCurrentFinancialYear(new Date('2026-12-20T12:00:00Z'))).toBe('2026-27');
    expect(getCurrentFinancialYear(new Date('2027-01-15T12:00:00Z'))).toBe('2026-27');
    expect(getCurrentFinancialYear(new Date('2027-04-01T12:00:00Z'))).toBe('2027-28');
  });

  it('computes start and end dates for a financial year', () => {
    expect(getFYBounds('2026-27')).toEqual({
      startDate: '2026-04-01',
      endDate: '2027-03-31',
    });
    expect(getFYBounds('2025-26')).toEqual({
      startDate: '2025-04-01',
      endDate: '2026-03-31',
    });
  });

  it('computes June, September, December, and March due dates', () => {
    expect(getInstalmentDueDates('2026-27')).toEqual({
      jun: '2026-06-15',
      sep: '2026-09-15',
      dec: '2026-12-15',
      mar: '2027-03-15',
    });
  });

  it('steps forward and backward between financial years', () => {
    expect(getNextFinancialYear('2026-27')).toBe('2027-28');
    expect(getPreviousFinancialYear('2026-27')).toBe('2025-26');
    expect(getNextFinancialYear('2099-00')).toBe('2100-01');
  });

  it('checks whether a date lies inside a financial year', () => {
    expect(isDateInFY('2026-04-01', '2026-27')).toBe(true);
    expect(isDateInFY('2027-03-31', '2026-27')).toBe(true);
    expect(isDateInFY('2026-03-31', '2026-27')).toBe(false);
    expect(isDateInFY('2027-04-01', '2026-27')).toBe(false);
  });

  it('formats FY label consistently', () => {
    expect(formatFYLabel('2026-27')).toBe('FY 2026-27');
  });
});
