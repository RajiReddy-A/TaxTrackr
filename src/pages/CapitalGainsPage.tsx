import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives';
import { cn, formatDateDisplay, formatINR } from '@/lib/format';
import { todayISO } from '@/tax/engine/indianFY';
import { classifyCapitalGain } from '@/tax/engine/capitalGains';
import { getTaxRulesForFY } from '@/tax/rules';
import {
  capitalGainEntrySchema,
  intradayEntrySchema,
  tradingChargesSchema,
} from '@/validation/schemas';
import type { TaxRepository } from '@/db/repository';
import type {
  CapitalGainCategory,
  CapitalGainEntry,
  ChargesMode,
  GainTerm,
  IntradayTradingEntry,
  TaxCalculationResult,
  TaxYearDataBundle,
  TradingChargesEntry,
} from '@/types/tax';

const CATEGORY_LABELS: Record<CapitalGainCategory, string> = {
  listed_equity: 'Listed equity shares',
  equity_mf: 'Equity-oriented mutual fund',
  equity_etf: 'Equity ETF',
  debt_mf: 'Debt mutual fund',
  gold_other: 'Gold / other assets',
  other_capital_asset: 'Other capital asset',
};

interface CapitalGainsPageProps {
  bundle: TaxYearDataBundle;
  calc: TaxCalculationResult;
  repo: TaxRepository;
  onChanged: (note?: string) => Promise<void>;
}

export function CapitalGainsPage({ bundle, calc, repo, onChanged }: CapitalGainsPageProps) {
  const fy = bundle.taxYear.id;
  const rules = getTaxRulesForFY(fy);
  const [activeTab, setActiveTab] = useState<'cg' | 'intraday' | 'charges'>('cg');
  const [error, setError] = useState<string | null>(null);

  // Capital gain form state (defaults to listed equity shares + STT paid + net of charges)
  const [editingCgId, setEditingCgId] = useState<string | undefined>();
  const [cgDate, setCgDate] = useState(todayISO());
  const [purchaseDate, setPurchaseDate] = useState('');
  const [assetCategory, setAssetCategory] = useState<CapitalGainCategory>('listed_equity');
  const [assetName, setAssetName] = useState('');
  const [brokerAccount, setBrokerAccount] = useState('');
  const [term, setTerm] = useState<GainTerm>('stcg');
  const [realisedGainLoss, setRealisedGainLoss] = useState('');
  const [purchaseValue, setPurchaseValue] = useState('');
  const [saleValue, setSaleValue] = useState('');
  const [sttPaid, setSttPaid] = useState(true);
  const [chargesMode, setChargesMode] = useState<ChargesMode>(bundle.profile.defaultChargesMode);
  const [cgNotes, setCgNotes] = useState('');

  // Intraday form state
  const [editingIntraId, setEditingIntraId] = useState<string | undefined>();
  const [intraDate, setIntraDate] = useState(todayISO());
  const [intraBroker, setIntraBroker] = useState('');
  const [intraPL, setIntraPL] = useState('');
  const [intraTurnover, setIntraTurnover] = useState('');
  const [intraExpenses, setIntraExpenses] = useState('0');
  const [intraMode, setIntraMode] = useState<ChargesMode>(bundle.profile.defaultChargesMode);

  // Charges form state
  const [editingChgId, setEditingChgId] = useState<string | undefined>();
  const [chgDate, setChgDate] = useState(todayISO());
  const [appliesTo, setAppliesTo] = useState<'capital_gains' | 'intraday'>('capital_gains');
  const [chgBroker, setChgBroker] = useState('');
  const [brokerage, setBrokerage] = useState('0');
  const [stt, setStt] = useState('0');
  const [exchangeCharges, setExchangeCharges] = useState('0');
  const [gst, setGst] = useState('0');
  const [sebiCharges, setSebiCharges] = useState('0');
  const [stampDuty, setStampDuty] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [otherCreditsDebits, setOtherCreditsDebits] = useState('0');

  const resetCgForm = () => {
    setEditingCgId(undefined);
    setCgDate(todayISO());
    setPurchaseDate('');
    setAssetCategory('listed_equity');
    setAssetName('');
    setBrokerAccount('');
    setTerm('stcg');
    setRealisedGainLoss('');
    setPurchaseValue('');
    setSaleValue('');
    setSttPaid(true);
    setChargesMode(bundle.profile.defaultChargesMode);
    setCgNotes('');
  };

  const handleSaveCG = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = capitalGainEntrySchema.safeParse({
      realisationDate: cgDate,
      purchaseDate: purchaseDate || undefined,
      assetCategory,
      assetName,
      brokerAccount: brokerAccount || undefined,
      term,
      realisedGainLoss: Number(realisedGainLoss),
      purchaseValue: purchaseValue ? Number(purchaseValue) : undefined,
      saleValue: saleValue ? Number(saleValue) : undefined,
      sttPaid,
      chargesMode,
      notes: cgNotes || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid capital gain entry');
      return;
    }
    await repo.upsertCapitalGain({
      id: editingCgId,
      financialYear: fy,
      ...parsed.data,
      purchaseDate: parsed.data.purchaseDate || undefined,
    });
    resetCgForm();
    await onChanged('Capital gains updated — instalments recalculated (actual payments preserved).');
  };

  const editCG = (row: CapitalGainEntry) => {
    setActiveTab('cg');
    setEditingCgId(row.id);
    setCgDate(row.realisationDate);
    setPurchaseDate(row.purchaseDate ?? '');
    setAssetCategory(row.assetCategory);
    setAssetName(row.assetName);
    setBrokerAccount(row.brokerAccount ?? '');
    setTerm(row.term);
    setRealisedGainLoss(String(row.realisedGainLoss));
    setPurchaseValue(row.purchaseValue !== undefined ? String(row.purchaseValue) : '');
    setSaleValue(row.saleValue !== undefined ? String(row.saleValue) : '');
    setSttPaid(row.sttPaid);
    setChargesMode(row.chargesMode);
    setCgNotes(row.notes ?? '');
  };

  const handleSaveIntraday = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = intradayEntrySchema.safeParse({
      date: intraDate,
      brokerAccount: intraBroker || undefined,
      realisedProfitLoss: Number(intraPL),
      turnover: intraTurnover ? Number(intraTurnover) : undefined,
      expenses: Number(intraExpenses || 0),
      chargesMode: intraMode,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid intraday entry');
      return;
    }
    await repo.upsertIntraday({ id: editingIntraId, financialYear: fy, ...parsed.data });
    setEditingIntraId(undefined);
    setIntraPL('');
    setIntraTurnover('');
    setIntraExpenses('0');
    await onChanged('Intraday trading entry updated.');
  };

  const editIntraday = (row: IntradayTradingEntry) => {
    setActiveTab('intraday');
    setEditingIntraId(row.id);
    setIntraDate(row.date);
    setIntraBroker(row.brokerAccount ?? '');
    setIntraPL(String(row.realisedProfitLoss));
    setIntraTurnover(row.turnover !== undefined ? String(row.turnover) : '');
    setIntraExpenses(String(row.expenses));
    setIntraMode(row.chargesMode);
  };

  const handleSaveCharges = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = tradingChargesSchema.safeParse({
      date: chgDate,
      appliesTo,
      brokerAccount: chgBroker || undefined,
      brokerage: Number(brokerage || 0),
      stt: Number(stt || 0),
      exchangeCharges: Number(exchangeCharges || 0),
      gst: Number(gst || 0),
      sebiCharges: Number(sebiCharges || 0),
      stampDuty: Number(stampDuty || 0),
      otherCharges: Number(otherCharges || 0),
      otherCreditsDebits: Number(otherCreditsDebits || 0),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid charges entry');
      return;
    }
    await repo.upsertTradingCharges({ id: editingChgId, financialYear: fy, ...parsed.data });
    setEditingChgId(undefined);
    setBrokerage('0');
    setStt('0');
    setExchangeCharges('0');
    setGst('0');
    setSebiCharges('0');
    setStampDuty('0');
    setOtherCharges('0');
    setOtherCreditsDebits('0');
    await onChanged('Trading charges updated — STT excluded from capital gains transfer expenses.');
  };

  const editCharges = (row: TradingChargesEntry) => {
    setActiveTab('charges');
    setEditingChgId(row.id);
    setChgDate(row.date);
    setAppliesTo(row.appliesTo);
    setChgBroker(row.brokerAccount ?? '');
    setBrokerage(String(row.brokerage));
    setStt(String(row.stt));
    setExchangeCharges(String(row.exchangeCharges));
    setGst(String(row.gst));
    setSebiCharges(String(row.sebiCharges));
    setStampDuty(String(row.stampDuty));
    setOtherCharges(String(row.otherCharges));
    setOtherCreditsDebits(String(row.otherCreditsDebits));
  };

  const exemptionPct = Math.min(
    100,
    (calc.capitalGains.equityLtcgExemptionApplied / rules.capitalGains.equityLtcgExemption) * 100
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Capital Gains & Trading
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {bundle.taxYear.label} · {rules.sections.equityStcg} STCG (20%) & {rules.sections.equityLtcg} LTCG (12.5% above ₹1.25L)
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(
            [
              ['cg', 'Capital Gains'],
              ['intraday', 'Intraday Trading'],
              ['charges', 'Trading Charges'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeTab === id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* LTCG Exemption & Loss Set-off Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-slate-600">Annual ₹1.25L Equity LTCG Exemption</span>
              <span className="tabular-nums font-semibold text-slate-900">
                {formatINR(calc.capitalGains.equityLtcgExemptionApplied)} / ₹1,25,000
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 mt-2">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${exemptionPct}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Applied once to aggregate eligible equity LTCG for the entire financial year — never to debt funds or gold.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-600">Net Taxable Equity Gains</p>
            <div className="mt-2 flex items-baseline justify-between text-xs">
              <span className="text-slate-500">STCG (20%)</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatINR(calc.capitalGains.equityStcgNet)} → {formatINR(calc.capitalGains.equityStcgTax)}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between text-xs">
              <span className="text-slate-500">LTCG (12.5%)</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatINR(calc.capitalGains.equityLtcgTaxable)} → {formatINR(calc.capitalGains.equityLtcgTax)}
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-600">Loss Set-Off & Carry Forward</p>
            <div className="mt-2 flex items-baseline justify-between text-xs">
              <span className="text-slate-500">Set-off applied</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {formatINR(calc.capitalGains.totalSetOffApplied)}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between text-xs">
              <span className="text-slate-500">Unabsorbed STCL / LTCL</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatINR(calc.capitalGains.unabsorbedStcl)} / {formatINR(calc.capitalGains.unabsorbedLtcl)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {error && <Alert tone="rose" title="Validation error">{error}</Alert>}

      {/* Tab 1: Capital Gains */}
      {activeTab === 'cg' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>{editingCgId ? 'Edit Capital Gain' : 'Add Capital Gain / Loss'}</CardTitle>
              <CardDescription>Enter negative value for losses. Tax treatment follows asset category & STT rules.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveCG} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="cg-cat">Asset Category</Label>
                    <Select
                      id="cg-cat"
                      value={assetCategory}
                      onChange={(e) => {
                        const cat = e.target.value as CapitalGainCategory;
                        setAssetCategory(cat);
                        if (cat === 'debt_mf' || cat === 'gold_other' || cat === 'other_capital_asset') {
                          setSttPaid(false);
                        } else {
                          setSttPaid(true);
                        }
                      }}
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="cg-term">Holding Term</Label>
                    <Select id="cg-term" value={term} onChange={(e) => setTerm(e.target.value as GainTerm)}>
                      <option value="stcg">Short-term (STCG)</option>
                      <option value="ltcg">Long-term (LTCG)</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="cg-name">Security / Fund Name</Label>
                  <Input
                    id="cg-name"
                    required
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    placeholder="e.g. TCS / Nifty 50 Index Fund"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="cg-date">Realisation Date</Label>
                    <Input id="cg-date" type="date" required value={cgDate} onChange={(e) => setCgDate(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="cg-pl">Realised Profit / Loss (₹)</Label>
                    <Input
                      id="cg-pl"
                      type="number"
                      step="0.01"
                      required
                      value={realisedGainLoss}
                      onChange={(e) => setRealisedGainLoss(e.target.value)}
                      placeholder="Negative for loss"
                    />
                  </div>
                </div>

                {assetCategory === 'debt_mf' && (
                  <div>
                    <Label htmlFor="cg-pdate">Purchase Date (Debt MF Apr 2023 rule)</Label>
                    <Input id="cg-pdate" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
                    <p className="mt-1 text-[11px] text-amber-700">
                      Units purchased on/after Apr 1, 2023 are taxed at slab rate regardless of holding period.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="cg-buy">Purchase Value (opt.)</Label>
                    <Input id="cg-buy" type="number" step="0.01" value={purchaseValue} onChange={(e) => setPurchaseValue(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="cg-sell">Sale Value (opt.)</Label>
                    <Input id="cg-sell" type="number" step="0.01" value={saleValue} onChange={(e) => setSaleValue(e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="cg-broker">Broker Account (opt.)</Label>
                    <Input id="cg-broker" value={brokerAccount} onChange={(e) => setBrokerAccount(e.target.value)} placeholder="e.g. Zerodha" />
                  </div>
                  <div>
                    <Label htmlFor="cg-mode">P&L Charges Mode</Label>
                    <Select id="cg-mode" value={chargesMode} onChange={(e) => setChargesMode(e.target.value as ChargesMode)}>
                      <option value="net_of_charges">Already net of charges</option>
                      <option value="before_charges">Before charges</option>
                    </Select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sttPaid}
                    onChange={(e) => setSttPaid(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  STT paid on transaction (required for {rules.sections.equityStcg} / {rules.sections.equityLtcg})
                </label>

                <div className="flex gap-2 pt-2">
                  <Button type="submit" className="flex-1">
                    <Plus className="h-4 w-4" />
                    {editingCgId ? 'Update Entry' : 'Add Entry'}
                  </Button>
                  {editingCgId && (
                    <Button type="button" variant="outline" onClick={resetCgForm}>Cancel</Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader>
              <CardTitle>Recorded Capital Gains ({bundle.capitalGains.length})</CardTitle>
              <CardDescription>Dates drive Section 425(4) deferment interest relief automatically.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {bundle.capitalGains.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No capital gains recorded yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-3 font-medium">Asset</th>
                      <th className="py-2 px-2 font-medium">Date</th>
                      <th className="py-2 px-2 font-medium">Treatment</th>
                      <th className="py-2 px-2 text-right font-medium">P&L</th>
                      <th className="py-2 pl-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.capitalGains.map((row) => {
                      const treatment = classifyCapitalGain(row, rules);
                      const badgeText =
                        treatment === 'special_111a_196'
                          ? 'STCG 20%'
                          : treatment === 'special_112a_198'
                          ? 'LTCG 12.5% (₹1.25L ex.)'
                          : treatment === 'special_112_197'
                          ? 'LTCG 12.5%'
                          : 'Slab Rate';
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3">
                            <p className="font-medium text-slate-900">{row.assetName}</p>
                            <p className="text-[11px] text-slate-500">
                              {CATEGORY_LABELS[row.assetCategory]}
                              {row.brokerAccount ? ` · ${row.brokerAccount}` : ''}
                            </p>
                          </td>
                          <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">
                            {formatDateDisplay(row.realisationDate)}
                          </td>
                          <td className="py-2.5 px-2">
                            <Badge tone={treatment === 'slab_rate' ? 'amber' : 'indigo'}>{badgeText}</Badge>
                          </td>
                          <td
                            className={cn(
                              'py-2.5 px-2 text-right font-semibold tabular-nums whitespace-nowrap',
                              row.realisedGainLoss >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            )}
                          >
                            {formatINR(row.realisedGainLoss)}
                          </td>
                          <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => editCG(row)}
                              className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                              aria-label="Edit capital gain"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await repo.deleteCapitalGain(row.id);
                                await onChanged('Capital gain entry deleted — liability recalculated.');
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Delete capital gain"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Intraday Trading */}
      {activeTab === 'intraday' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Add Intraday Trading Entry</CardTitle>
              <CardDescription>Treated as speculative business income — NOT capital gains. Turnover is never taxed.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveIntraday} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="in-date">Date</Label>
                    <Input id="in-date" type="date" required value={intraDate} onChange={(e) => setIntraDate(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="in-broker">Broker (opt.)</Label>
                    <Input id="in-broker" value={intraBroker} onChange={(e) => setIntraBroker(e.target.value)} placeholder="Zerodha" />
                  </div>
                </div>
                <div>
                  <Label htmlFor="in-pl">Realised Intraday Profit / Loss (₹)</Label>
                  <Input id="in-pl" type="number" step="0.01" required value={intraPL} onChange={(e) => setIntraPL(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="in-turn">Turnover (info only, ₹)</Label>
                    <Input id="in-turn" type="number" step="0.01" value={intraTurnover} onChange={(e) => setIntraTurnover(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="in-exp">Direct Expenses (₹)</Label>
                    <Input id="in-exp" type="number" step="0.01" value={intraExpenses} onChange={(e) => setIntraExpenses(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="in-mode">Profit Mode</Label>
                  <Select id="in-mode" value={intraMode} onChange={(e) => setIntraMode(e.target.value as ChargesMode)}>
                    <option value="net_of_charges">Already net of charges</option>
                    <option value="before_charges">Before charges</option>
                  </Select>
                </div>
                <Button type="submit" className="w-full">
                  {editingIntraId ? 'Update Intraday Entry' : 'Add Intraday Entry'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader>
              <CardTitle>Intraday Entries ({bundle.intradayEntries.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {bundle.intradayEntries.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No intraday trading entries recorded.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-2 font-medium">Date</th>
                      <th className="py-2 px-2 font-medium">Broker</th>
                      <th className="py-2 px-2 text-right font-medium">Turnover</th>
                      <th className="py-2 px-2 text-right font-medium">Realised P&L</th>
                      <th className="py-2 pl-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.intradayEntries.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-2">{formatDateDisplay(row.date)}</td>
                        <td className="py-2.5 px-2">{row.brokerAccount ?? '—'}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-slate-500">
                          {row.turnover ? formatINR(row.turnover) : '—'}
                        </td>
                        <td className={cn('py-2.5 px-2 text-right font-semibold tabular-nums', row.realisedProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-600')}>
                          {formatINR(row.realisedProfitLoss)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button type="button" onClick={() => editIntraday(row)} className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"><Pencil className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={async () => { await repo.deleteIntraday(row.id); await onChanged(); }} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 3: Trading Charges */}
      {activeTab === 'charges' && (
        <div className="space-y-4">
          {calc.tradingCharges.explanation.length > 0 && (
            <Alert tone="indigo" title="How trading charges were adjusted">
              <ul className="list-disc pl-4 space-y-0.5">
                {calc.tradingCharges.explanation.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </Alert>
          )}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Record Trading Charges</CardTitle>
                <CardDescription>STT is automatically excluded from capital gains transfer expenses.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveCharges} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Date</Label>
                      <Input type="date" required value={chgDate} onChange={(e) => setChgDate(e.target.value)} />
                    </div>
                    <div>
                      <Label>Applies To</Label>
                      <Select value={appliesTo} onChange={(e) => setAppliesTo(e.target.value as 'capital_gains' | 'intraday')}>
                        <option value="capital_gains">Capital Gains</option>
                        <option value="intraday">Intraday (Business)</option>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Brokerage (₹)</Label><Input type="number" step="0.01" value={brokerage} onChange={(e) => setBrokerage(e.target.value)} /></div>
                    <div><Label>STT (₹ — excl. for CG)</Label><Input type="number" step="0.01" value={stt} onChange={(e) => setStt(e.target.value)} /></div>
                    <div><Label>Exchange Charges (₹)</Label><Input type="number" step="0.01" value={exchangeCharges} onChange={(e) => setExchangeCharges(e.target.value)} /></div>
                    <div><Label>GST (₹)</Label><Input type="number" step="0.01" value={gst} onChange={(e) => setGst(e.target.value)} /></div>
                    <div><Label>SEBI Charges (₹)</Label><Input type="number" step="0.01" value={sebiCharges} onChange={(e) => setSebiCharges(e.target.value)} /></div>
                    <div><Label>Stamp Duty (₹)</Label><Input type="number" step="0.01" value={stampDuty} onChange={(e) => setStampDuty(e.target.value)} /></div>
                    <div><Label>Other Charges (₹)</Label><Input type="number" step="0.01" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} /></div>
                    <div><Label>Other Credits/Debits (₹)</Label><Input type="number" step="0.01" value={otherCreditsDebits} onChange={(e) => setOtherCreditsDebits(e.target.value)} /></div>
                  </div>
                  <Button type="submit" className="w-full">{editingChgId ? 'Update Charges' : 'Save Charges'}</Button>
                </form>
              </CardContent>
            </Card>

            <Card className="xl:col-span-3">
              <CardHeader><CardTitle>Charges Log ({bundle.tradingCharges.length})</CardTitle></CardHeader>
              <CardContent>
                {bundle.tradingCharges.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-400">No trading charge summaries recorded.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-slate-500">
                        <th className="py-2 pr-2 font-medium">Date</th>
                        <th className="py-2 px-2 font-medium">Type</th>
                        <th className="py-2 px-2 text-right font-medium">Non-STT</th>
                        <th className="py-2 px-2 text-right font-medium">STT</th>
                        <th className="py-2 pl-2 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bundle.tradingCharges.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-2">{formatDateDisplay(row.date)}</td>
                          <td className="py-2.5 px-2 capitalize">{row.appliesTo.replace('_', ' ')}</td>
                          <td className="py-2.5 px-2 text-right tabular-nums">
                            {formatINR(row.brokerage + row.exchangeCharges + row.gst + row.sebiCharges + row.stampDuty + row.otherCharges)}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-amber-700">{formatINR(row.stt)}</td>
                          <td className="py-2.5 pl-2 text-right">
                            <button type="button" onClick={() => editCharges(row)} className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"><Pencil className="h-3.5 w-3.5" /></button>
                            <button type="button" onClick={async () => { await repo.deleteTradingCharges(row.id); await onChanged(); }} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
