import type {
  CapitalGainEntry,
  CapitalGainsSummary,
  ChargesMode,
  TaxLawRuleConfig,
  TaxTreatment,
  TradingChargesEntry,
  TradingChargesSummary,
} from '@/types/tax';

const EQUITY_CATEGORIES = new Set(['listed_equity', 'equity_mf', 'equity_etf']);

export function classifyCapitalGain(
  entry: CapitalGainEntry,
  rules: TaxLawRuleConfig
): TaxTreatment {
  if (EQUITY_CATEGORIES.has(entry.assetCategory)) {
    if (entry.term === 'stcg') {
      return entry.sttPaid ? 'special_111a_196' : 'slab_rate';
    }
    return entry.sttPaid ? 'special_112a_198' : 'special_112_197';
  }

  if (entry.assetCategory === 'debt_mf') {
    const isPostCutoff =
      !entry.purchaseDate || entry.purchaseDate >= rules.capitalGains.debtMfCutoffDate;
    if (isPostCutoff) {
      return 'slab_rate';
    }
    return entry.term === 'ltcg' ? 'special_112_197' : 'slab_rate';
  }

  // Gold / other assets / other capital assets
  return entry.term === 'ltcg' ? 'special_112_197' : 'slab_rate';
}

export function summarizeTradingCharges(
  charges: TradingChargesEntry[],
  cgChargesMode: ChargesMode,
  intradayChargesMode: ChargesMode
): TradingChargesSummary {
  let totalRawCharges = 0;
  let sttExcluded = 0;
  let eligibleCapitalGainsTransferExpense = 0;
  let eligibleIntradayBusinessExpense = 0;
  let skippedDueToNetMode = 0;
  let otherCreditsDebits = 0;
  const explanation: string[] = [];

  for (const row of charges) {
    const nonSttCharges =
      Math.max(0, row.brokerage) +
      Math.max(0, row.exchangeCharges) +
      Math.max(0, row.gst) +
      Math.max(0, row.sebiCharges) +
      Math.max(0, row.stampDuty) +
      Math.max(0, row.otherCharges);
    const stt = Math.max(0, row.stt);
    totalRawCharges += nonSttCharges + stt;
    otherCreditsDebits += row.otherCreditsDebits;

    if (row.appliesTo === 'capital_gains') {
      sttExcluded += stt;
      if (cgChargesMode === 'before_charges') {
        eligibleCapitalGainsTransferExpense += nonSttCharges;
      } else {
        skippedDueToNetMode += nonSttCharges;
      }
    } else {
      // Intraday speculative business income: all business charges including STT are deductible
      const totalIntraday = nonSttCharges + stt;
      if (intradayChargesMode === 'before_charges') {
        eligibleIntradayBusinessExpense += totalIntraday;
      } else {
        skippedDueToNetMode += totalIntraday;
      }
    }
  }

  if (sttExcluded > 0) {
    explanation.push(
      `STT of ₹${sttExcluded.toLocaleString('en-IN')} is excluded from capital gains transfer expenses.`
    );
  }
  if (skippedDueToNetMode > 0) {
    explanation.push(
      `₹${skippedDueToNetMode.toLocaleString('en-IN')} in eligible charges was NOT deducted again because broker P&L is marked as net of charges.`
    );
  }
  if (eligibleCapitalGainsTransferExpense > 0) {
    explanation.push(
      `₹${eligibleCapitalGainsTransferExpense.toLocaleString('en-IN')} deducted as eligible transfer expenses from capital gains.`
    );
  }
  if (eligibleIntradayBusinessExpense > 0) {
    explanation.push(
      `₹${eligibleIntradayBusinessExpense.toLocaleString('en-IN')} deducted as speculative business expenses from intraday P&L.`
    );
  }

  return {
    totalRawCharges,
    sttExcluded,
    eligibleCapitalGainsTransferExpense,
    eligibleIntradayBusinessExpense,
    skippedDueToNetMode,
    otherCreditsDebits,
    explanation,
  };
}

export interface CapitalGainBucketTaxEvent {
  date: string;
  taxAmountBeforeCess: number;
  kind: 'capital_gain';
}

export interface ComputeCapitalGainsDetailedResult extends CapitalGainsSummary {
  events: CapitalGainBucketTaxEvent[];
  equityStcg20Net: number;
  equityStcg15Net: number;
}

export function computeCapitalGains(
  entries: CapitalGainEntry[],
  eligibleTransferExpense: number,
  rules: TaxLawRuleConfig
): ComputeCapitalGainsDetailedResult {
  const warnings: string[] = [];

  let slabStcgGain = 0;
  let slabStcgLoss = 0;
  let eqStcg20Gain = 0;
  let eqStcg20Loss = 0;
  let eqStcg15Gain = 0;
  let eqStcg15Loss = 0;
  let generalLtcgGain = 0;
  let generalLtcgLoss = 0;
  let equityLtcgGain = 0;
  let equityLtcgLoss = 0;

  const datedEqStcg20: Array<{ date: string; amount: number }> = [];
  const datedEqStcg15: Array<{ date: string; amount: number }> = [];
  const datedGeneralLtcg: Array<{ date: string; amount: number }> = [];
  const datedEquityLtcg: Array<{ date: string; amount: number }> = [];

  for (const entry of entries) {
    const treatment = classifyCapitalGain(entry, rules);
    if (
      entry.assetCategory === 'debt_mf' &&
      entry.term === 'ltcg' &&
      treatment === 'slab_rate'
    ) {
      warnings.push(
        `Debt mutual fund "${entry.assetName}" is taxed at slab rate because units purchased on/after ${rules.capitalGains.debtMfCutoffDate} do not qualify for LTCG rate.`
      );
    }

    const amt = entry.realisedGainLoss;
    if (treatment === 'slab_rate') {
      if (amt >= 0) slabStcgGain += amt;
      else slabStcgLoss += Math.abs(amt);
    } else if (treatment === 'special_111a_196') {
      const isLegacy =
        Boolean(rules.capitalGains.legacyEquityStcgRate) &&
        entry.realisationDate < rules.capitalGains.equityStcgRateChangeDate;
      if (isLegacy) {
        if (amt >= 0) {
          eqStcg15Gain += amt;
          datedEqStcg15.push({ date: entry.realisationDate, amount: amt });
        } else {
          eqStcg15Loss += Math.abs(amt);
        }
      } else {
        if (amt >= 0) {
          eqStcg20Gain += amt;
          datedEqStcg20.push({ date: entry.realisationDate, amount: amt });
        } else {
          eqStcg20Loss += Math.abs(amt);
        }
      }
    } else if (treatment === 'special_112_197') {
      if (amt >= 0) {
        generalLtcgGain += amt;
        datedGeneralLtcg.push({ date: entry.realisationDate, amount: amt });
      } else {
        generalLtcgLoss += Math.abs(amt);
      }
    } else if (treatment === 'special_112a_198') {
      if (amt >= 0) {
        equityLtcgGain += amt;
        datedEquityLtcg.push({ date: entry.realisationDate, amount: amt });
      } else {
        equityLtcgLoss += Math.abs(amt);
      }
    }
  }

  // Step 1: Apply eligible transfer expenses to positive gains (highest tax rate first)
  let remainingExpense = Math.max(0, eligibleTransferExpense);
  const consumeExpense = (gain: number): number => {
    const used = Math.min(gain, remainingExpense);
    remainingExpense -= used;
    return gain - used;
  };
  let slabStcgAfter = consumeExpense(slabStcgGain);
  let eqStcg20After = consumeExpense(eqStcg20Gain);
  let eqStcg15After = consumeExpense(eqStcg15Gain);
  let generalLtcgAfter = consumeExpense(generalLtcgGain);
  let equityLtcgAfter = consumeExpense(equityLtcgGain);

  // Step 2: Set off STCL against STCG first, then LTCG (highest rate first)
  let stclPool = slabStcgLoss + eqStcg20Loss + eqStcg15Loss;
  let ltclPool = generalLtcgLoss + equityLtcgLoss;
  let totalSetOffApplied = 0;

  const applyLoss = (pool: 'stcl' | 'ltcl', gain: number): number => {
    const available = pool === 'stcl' ? stclPool : ltclPool;
    const used = Math.min(gain, available);
    if (pool === 'stcl') stclPool -= used;
    else ltclPool -= used;
    totalSetOffApplied += used;
    return gain - used;
  };

  slabStcgAfter = applyLoss('stcl', slabStcgAfter);
  eqStcg20After = applyLoss('stcl', eqStcg20After);
  eqStcg15After = applyLoss('stcl', eqStcg15After);

  // LTCL offsets LTCG ONLY (never STCG)
  generalLtcgAfter = applyLoss('ltcl', generalLtcgAfter);
  equityLtcgAfter = applyLoss('ltcl', equityLtcgAfter);

  // Remaining STCL can offset LTCG
  generalLtcgAfter = applyLoss('stcl', generalLtcgAfter);
  equityLtcgAfter = applyLoss('stcl', equityLtcgAfter);

  // Step 3: Aggregate Section 112A / 198 ₹1.25 lakh exemption ONLY on eligible equity LTCG
  const equityLtcgExemptionApplied = Math.min(
    equityLtcgAfter,
    rules.capitalGains.equityLtcgExemption
  );
  const equityLtcgTaxable = Math.max(0, equityLtcgAfter - equityLtcgExemptionApplied);

  const eqStcg20Tax = eqStcg20After * rules.capitalGains.equityStcgRate;
  const legacyRate = rules.capitalGains.legacyEquityStcgRate ?? rules.capitalGains.equityStcgRate;
  const eqStcg15Tax = eqStcg15After * legacyRate;
  const equityStcgTax = eqStcg20Tax + eqStcg15Tax;
  const equityLtcgTax = equityLtcgTaxable * rules.capitalGains.equityLtcgRate;
  const generalLtcgTax = generalLtcgAfter * rules.capitalGains.generalLtcgRate;

  // Build proportional dated tax events for Section 425(4) timing relief
  const events: CapitalGainBucketTaxEvent[] = [];
  const allocateDatedEvents = (
    items: Array<{ date: string; amount: number }>,
    grossTotal: number,
    bucketTax: number
  ) => {
    if (grossTotal <= 0 || bucketTax <= 0) return;
    for (const item of items) {
      events.push({
        date: item.date,
        taxAmountBeforeCess: (item.amount / grossTotal) * bucketTax,
        kind: 'capital_gain',
      });
    }
  };
  allocateDatedEvents(datedEqStcg20, eqStcg20Gain, eqStcg20Tax);
  allocateDatedEvents(datedEqStcg15, eqStcg15Gain, eqStcg15Tax);
  allocateDatedEvents(datedGeneralLtcg, generalLtcgGain, generalLtcgTax);
  allocateDatedEvents(datedEquityLtcg, equityLtcgGain, equityLtcgTax);

  return {
    equityStcgNet: eqStcg20After + eqStcg15After,
    equityStcg20Net: eqStcg20After,
    equityStcg15Net: eqStcg15After,
    equityStcgTax,
    equityLtcgGross: equityLtcgGain,
    equityLtcgAfterSetOff: equityLtcgAfter,
    equityLtcgExemptionApplied,
    equityLtcgTaxable,
    equityLtcgTax,
    generalLtcgAfterSetOff: generalLtcgAfter,
    generalLtcgTax,
    slabStcgAfterSetOff: slabStcgAfter,
    slabStcgTax: 0, // computed with slab income in computeTax
    unabsorbedStcl: stclPool,
    unabsorbedLtcl: ltclPool,
    totalSetOffApplied,
    warnings,
    events,
  };
}
