import React, { useEffect, useState } from 'react';
import { ExternalLink, Save, Sparkles } from 'lucide-react';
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
import { getTaxRulesForFY } from '@/tax/rules';
import { taxProfileSchema } from '@/validation/schemas';
import type { TaxRepository } from '@/db/repository';
import type {
  AgeCategory,
  ChargesMode,
  ResidentialStatus,
  SlabCalculationMode,
  TaxRegime,
  TaxYearDataBundle,
} from '@/types/tax';

interface SettingsPageProps {
  bundle: TaxYearDataBundle;
  repo: TaxRepository;
  onChanged: (note?: string) => Promise<void>;
  onLoadSample: () => Promise<void>;
}

export function SettingsPage({ bundle, repo, onChanged, onLoadSample }: SettingsPageProps) {
  const { profile } = bundle;
  const rules = getTaxRulesForFY(bundle.taxYear.id);

  const [regime, setRegime] = useState<TaxRegime>(profile.regime);
  const [slabMode, setSlabMode] = useState<SlabCalculationMode>(profile.slabCalculationMode);
  const [marginalRate, setMarginalRate] = useState<number>(profile.marginalSlabRate);
  const [salaryTdsCredit, setSalaryTdsCredit] = useState(String(profile.salaryTdsCredit));
  const [otherTdsCredits, setOtherTdsCredits] = useState(String(profile.otherTdsCredits));
  const [otherTaxCredits, setOtherTaxCredits] = useState(String(profile.otherTaxCredits));
  const [residentialStatus, setResidentialStatus] = useState<ResidentialStatus>(profile.residentialStatus);
  const [ageCategory, setAgeCategory] = useState<AgeCategory>(profile.ageCategory);
  const [eligibleDeductions, setEligibleDeductions] = useState(String(profile.eligibleDeductions));
  const [hasBusinessIncome, setHasBusinessIncome] = useState(profile.hasBusinessIncome);
  const [defaultChargesMode, setDefaultChargesMode] = useState<ChargesMode>(profile.defaultChargesMode);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRegime(profile.regime);
    setSlabMode(profile.slabCalculationMode);
    setMarginalRate(profile.marginalSlabRate);
    setSalaryTdsCredit(String(profile.salaryTdsCredit));
    setOtherTdsCredits(String(profile.otherTdsCredits));
    setOtherTaxCredits(String(profile.otherTaxCredits));
    setResidentialStatus(profile.residentialStatus);
    setAgeCategory(profile.ageCategory);
    setEligibleDeductions(String(profile.eligibleDeductions));
    setHasBusinessIncome(profile.hasBusinessIncome);
    setDefaultChargesMode(profile.defaultChargesMode);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    const parsed = taxProfileSchema.safeParse({
      regime,
      slabCalculationMode: slabMode,
      marginalSlabRate: Number(marginalRate),
      salaryTdsCredit: Number(salaryTdsCredit || 0),
      otherTdsCredits: Number(otherTdsCredits || 0),
      otherTaxCredits: Number(otherTaxCredits || 0),
      residentialStatus,
      ageCategory,
      eligibleDeductions: Number(eligibleDeductions || 0),
      hasBusinessIncome,
      defaultChargesMode,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid settings');
      return;
    }
    await repo.updateTaxProfile(bundle.taxYear.id, parsed.data);
    setSavedMsg('Tax profile saved and calculations updated.');
    await onChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tax Profile & Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configured independently for {bundle.taxYear.label}. Salary income is never requested.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={onLoadSample}>
          <Sparkles className="h-3.5 w-3.5" />
          Load Sample Data
        </Button>
      </div>

      <Alert tone="amber" title="Accuracy disclosure">
        An incremental non-salary income calculator is not a substitute for a complete income tax return. Your marginal slab assumption and optional salary TDS credit affect the accuracy of the estimate.
      </Alert>

      {error && <Alert tone="rose">{error}</Alert>}
      {savedMsg && <Alert tone="emerald">{savedMsg}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>Taxpayer Assumptions ({bundle.taxYear.label})</CardTitle>
          <CardDescription>Default is the New Tax Regime with a 30% marginal slab assumption on incremental non-salary income.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <Label htmlFor="set-regime">Tax Regime</Label>
                <Select id="set-regime" value={regime} onChange={(e) => setRegime(e.target.value as TaxRegime)}>
                  <option value="new">New Tax Regime (Default)</option>
                  <option value="old">Old Tax Regime</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="set-mode">Slab Calculation Mode</Label>
                <Select id="set-mode" value={slabMode} onChange={(e) => setSlabMode(e.target.value as SlabCalculationMode)}>
                  <option value="marginal_rate">Marginal Slab Rate (Incremental)</option>
                  <option value="full_slabs">Full Slab Rates + Rebate</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="set-rate">Applicable Marginal Slab Rate</Label>
                <Select
                  id="set-rate"
                  value={String(marginalRate)}
                  onChange={(e) => setMarginalRate(Number(e.target.value))}
                  disabled={slabMode === 'full_slabs'}
                >
                  {rules.marginalRateOptions.map((r) => (
                    <option key={r} value={String(r)}>{(r * 100).toFixed(0)}%</option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <Label htmlFor="set-res">Residential Status</Label>
                <Select id="set-res" value={residentialStatus} onChange={(e) => setResidentialStatus(e.target.value as ResidentialStatus)}>
                  <option value="resident">Resident</option>
                  <option value="rnor">RNOR</option>
                  <option value="non_resident">Non-Resident</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="set-age">Age Category</Label>
                <Select id="set-age" value={ageCategory} onChange={(e) => setAgeCategory(e.target.value as AgeCategory)}>
                  <option value="below_60">Below 60 years</option>
                  <option value="senior_60_79">Senior Citizen (60–79)</option>
                  <option value="super_senior_80_plus">Super Senior (80+)</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="set-chg">Default Broker P&L Mode</Label>
                <Select id="set-chg" value={defaultChargesMode} onChange={(e) => setDefaultChargesMode(e.target.value as ChargesMode)}>
                  <option value="net_of_charges">Already net of charges</option>
                  <option value="before_charges">Before charges</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4 border-t border-slate-100 pt-4">
              <div>
                <Label htmlFor="set-sal-tds">Salary TDS Credit (opt., ₹)</Label>
                <Input id="set-sal-tds" type="number" min="0" step="0.01" value={salaryTdsCredit} onChange={(e) => setSalaryTdsCredit(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="set-oth-tds">Other TDS Credits (₹)</Label>
                <Input id="set-oth-tds" type="number" min="0" step="0.01" value={otherTdsCredits} onChange={(e) => setOtherTdsCredits(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="set-oth-cr">Other Tax Credits (₹)</Label>
                <Input id="set-oth-cr" type="number" min="0" step="0.01" value={otherTaxCredits} onChange={(e) => setOtherTaxCredits(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="set-ded">Eligible Deductions (80TTA/TTB, ₹)</Label>
                <Input id="set-ded" type="number" min="0" step="0.01" value={eligibleDeductions} onChange={(e) => setEligibleDeductions(e.target.value)} />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hasBusinessIncome}
                onChange={(e) => setHasBusinessIncome(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              I have business / profession income (disables senior citizen advance tax exemption)
            </label>

            <div className="flex justify-end">
              <Button type="submit">
                <Save className="h-4 w-4" />
                Save Settings
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Active Tax Law Configuration */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Active Tax Law Configuration</CardTitle>
              <CardDescription>Version-controlled rules locked to {bundle.taxYear.label}.</CardDescription>
            </div>
            <Badge tone="indigo">{rules.actName}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Effective From:</span> <strong className="ml-1">{rules.effectiveFrom}</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Last Verified:</span> <strong className="ml-1">{rules.lastVerified}</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Threshold:</span> <strong className="ml-1">{rules.sections.advanceTaxThreshold} (₹10,000)</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Computation:</span> <strong className="ml-1">{rules.sections.advanceTaxComputation}</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Instalments:</span> <strong className="ml-1">{rules.sections.advanceTaxInstalments}</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Interest:</span> <strong className="ml-1">{rules.sections.defaultInterest} / {rules.sections.defermentInterest}</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">STCG Equity:</span> <strong className="ml-1">{rules.sections.equityStcg} — 20%</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">LTCG Equity:</span> <strong className="ml-1">{rules.sections.equityLtcg} — 12.5% (&gt; ₹1.25L)</strong></div>
            <div className="rounded-lg bg-slate-50 p-2.5"><span className="text-slate-500">Timing Relief:</span> <strong className="ml-1">{rules.sections.defermentRelief}</strong></div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="font-medium text-slate-700 mb-1.5">Official Source References</p>
            <ul className="space-y-1">
              {rules.sourceUrls.map((url) => (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline break-all"
                  >
                    {url}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
