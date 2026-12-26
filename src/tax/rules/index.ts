import type { TaxLawRuleConfig } from '@/types/tax';
import { fy2025_26Rules } from './fy2025-26';
import { fy2026_27Rules } from './fy2026-27';
import { fy2027_28Rules } from './fy2027-28';

const RULES_BY_FY: Record<string, TaxLawRuleConfig> = {
  '2025-26': fy2025_26Rules,
  '2026-27': fy2026_27Rules,
  '2027-28': fy2027_28Rules,
};

export const ALL_TAX_RULES: TaxLawRuleConfig[] = [
  fy2025_26Rules,
  fy2026_27Rules,
  fy2027_28Rules,
];

export function getTaxRulesForFY(financialYear: string): TaxLawRuleConfig {
  const exact = RULES_BY_FY[financialYear];
  if (exact) return exact;

  const startYear = Number.parseInt(financialYear.split('-')[0] ?? '2026', 10);
  if (startYear < 2026) {
    return {
      ...fy2025_26Rules,
      id: `fy-${financialYear}-fallback`,
      financialYear,
      assessmentYear: `${startYear + 1}-${String((startYear + 2) % 100).padStart(2, '0')}`,
      taxYearLabel: `FY ${financialYear} (Fallback 2025-26 rules)`,
    };
  }

  return {
    ...fy2026_27Rules,
    id: `fy-${financialYear}-provisional`,
    financialYear,
    assessmentYear: `${startYear + 1}-${String((startYear + 2) % 100).padStart(2, '0')}`,
    taxYearLabel: `FY ${financialYear} (Provisional Income-tax Act, 2025)`,
    effectiveFrom: `${startYear}-04-01`,
    effectiveTo: `${startYear + 1}-03-31`,
  };
}

export function getTaxRulesById(ruleConfigId: string): TaxLawRuleConfig {
  return (
    ALL_TAX_RULES.find((r) => r.id === ruleConfigId) ??
    getTaxRulesForFY(ruleConfigId.replace(/^fy-/, '').replace(/-(fallback|provisional)$/, ''))
  );
}
