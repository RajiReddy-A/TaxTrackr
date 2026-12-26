import type {
  AgeCategory,
  SlabBracket,
  SurchargeTier,
  TaxLawRuleConfig,
  TaxRegime,
} from '@/types/tax';

export function getSlabsForProfile(
  regime: TaxRegime,
  ageCategory: AgeCategory,
  rules: TaxLawRuleConfig
): SlabBracket[] {
  if (regime === 'new') return rules.slabsNew;
  if (ageCategory === 'super_senior_80_plus') return rules.slabsOldSuperSenior;
  if (ageCategory === 'senior_60_79') return rules.slabsOldSenior;
  return rules.slabsOldBelow60;
}

export function computeSlabTax(
  taxableIncome: number,
  regime: TaxRegime,
  ageCategory: AgeCategory,
  rules: TaxLawRuleConfig
): number {
  if (taxableIncome <= 0) return 0;
  const slabs = getSlabsForProfile(regime, ageCategory, rules);
  let previousLimit = 0;
  let tax = 0;

  for (const bracket of slabs) {
    const upper = bracket.upTo ?? Number.POSITIVE_INFINITY;
    if (taxableIncome > previousLimit) {
      const slice = Math.min(taxableIncome, upper) - previousLimit;
      tax += slice * bracket.rate;
      previousLimit = upper;
    } else {
      break;
    }
  }

  return tax;
}

export function computeRebate(params: {
  totalTaxableIncome: number;
  slabIncomeTax: number;
  specialCgTax: number;
  regime: TaxRegime;
  residentialStatus: 'resident' | 'non_resident' | 'rnor';
  rules: TaxLawRuleConfig;
}): number {
  if (params.residentialStatus !== 'resident') return 0;
  const rule = params.regime === 'new' ? params.rules.rebateNew : params.rules.rebateOld;
  const eligibleTax = rule.excludeSpecialCapitalGains
    ? params.slabIncomeTax
    : params.slabIncomeTax + params.specialCgTax;

  if (params.totalTaxableIncome <= rule.maxTaxableIncome) {
    return Math.min(eligibleTax, rule.maxRebate);
  }

  // Marginal relief under New Tax Regime for small income just above ₹12L
  if (rule.marginalRelief && rule.excludeSpecialCapitalGains) {
    const excessIncome = params.totalTaxableIncome - rule.maxTaxableIncome;
    if (params.slabIncomeTax > excessIncome) {
      return params.slabIncomeTax - excessIncome;
    }
  }

  return 0;
}

export interface SurchargeResult {
  applicableRate: number;
  surchargeBeforeRelief: number;
  marginalRelief: number;
  surcharge: number;
}

export function computeSurchargeWithRelief(params: {
  totalIncome: number;
  taxOnNormalIncome: number;
  taxOnCappedIncome: number;
  regime: TaxRegime;
  rules: TaxLawRuleConfig;
}): SurchargeResult {
  const tiers: SurchargeTier[] =
    params.regime === 'new' ? params.rules.surchargeTiersNew : params.rules.surchargeTiersOld;
  const matchedTier = tiers.find(
    (t) => params.totalIncome > t.above && (t.upTo === null || params.totalIncome <= t.upTo)
  );

  if (!matchedTier) {
    return { applicableRate: 0, surchargeBeforeRelief: 0, marginalRelief: 0, surcharge: 0 };
  }

  const normalRate = matchedTier.rate;
  const cappedRate = Math.min(normalRate, params.rules.surchargeCapEquityAndDividend);
  const surchargeBeforeRelief =
    params.taxOnNormalIncome * normalRate + params.taxOnCappedIncome * cappedRate;

  const totalBaseTax = params.taxOnNormalIncome + params.taxOnCappedIncome;
  const excessIncome = params.totalIncome - matchedTier.above;

  // Find previous tier rate for threshold tax approximation
  const prevTier = tiers.find((t) => t.upTo === matchedTier.above);
  const prevNormalRate = prevTier ? prevTier.rate : 0;
  const prevCappedRate = Math.min(prevNormalRate, params.rules.surchargeCapEquityAndDividend);

  const scaleFactor =
    params.totalIncome > 0 ? matchedTier.above / params.totalIncome : 1;
  const taxAtThresholdNormal = params.taxOnNormalIncome * scaleFactor;
  const taxAtThresholdCapped = params.taxOnCappedIncome * scaleFactor;
  const thresholdTaxWithSurcharge =
    taxAtThresholdNormal * (1 + prevNormalRate) +
    taxAtThresholdCapped * (1 + prevCappedRate);

  const totalWithSurcharge = totalBaseTax + surchargeBeforeRelief;
  const maxAllowed = thresholdTaxWithSurcharge + excessIncome;
  const marginalRelief =
    totalWithSurcharge > maxAllowed ? totalWithSurcharge - maxAllowed : 0;
  const surcharge = Math.max(0, surchargeBeforeRelief - marginalRelief);

  return {
    applicableRate: normalRate,
    surchargeBeforeRelief,
    marginalRelief,
    surcharge,
  };
}
