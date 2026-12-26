import type { TaxLawRuleConfig } from '@/types/tax';
import { fy2026_27Rules } from './fy2026-27';

export const fy2027_28Rules: TaxLawRuleConfig = {
  ...fy2026_27Rules,
  id: 'fy-2027-28',
  financialYear: '2027-28',
  assessmentYear: '2028-29',
  taxYearLabel: 'FY 2027-28 (Provisional — subject to Finance Act, 2027)',
  actName: 'Income-tax Act, 2025 (Provisional)',
  effectiveFrom: '2027-04-01',
  effectiveTo: '2028-03-31',
  lastVerified: '2026-12-20',
};
