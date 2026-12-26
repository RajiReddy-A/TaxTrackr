import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
import {
  dividendEntrySchema,
  fdInterestEntrySchema,
  otherIncomeEntrySchema,
  savingsInterestEntrySchema,
} from '@/validation/schemas';
import type { TaxRepository } from '@/db/repository';
import type {
  FDTaxRecognitionMode,
  OtherIncomeKind,
  TaxTreatment,
  TaxYearDataBundle,
} from '@/types/tax';

interface IncomePageProps {
  bundle: TaxYearDataBundle;
  repo: TaxRepository;
  onChanged: (note?: string) => Promise<void>;
}

export function IncomePage({ bundle, repo, onChanged }: IncomePageProps) {
  const fy = bundle.taxYear.id;
  const [tab, setTab] = useState<'dividends' | 'savings' | 'fd' | 'other'>('dividends');
  const [error, setError] = useState<string | null>(null);

  // Dividend form
  const [divDate, setDivDate] = useState(todayISO());
  const [divCompany, setDivCompany] = useState('');
  const [divAmount, setDivAmount] = useState('');
  const [divTds, setDivTds] = useState('0');
  const [isDeemedLoan, setIsDeemedLoan] = useState(false);

  // Savings form
  const [savBank, setSavBank] = useState('');
  const [savDate, setSavDate] = useState(todayISO());
  const [savAmount, setSavAmount] = useState('');
  const [savTds, setSavTds] = useState('0');

  // FD form
  const [fdBank, setFdBank] = useState('');
  const [fdDetails, setFdDetails] = useState('');
  const [fdPrincipal, setFdPrincipal] = useState('');
  const [fdRate, setFdRate] = useState('');
  const [fdDate, setFdDate] = useState(todayISO());
  const [fdMode, setFdMode] = useState<FDTaxRecognitionMode>('accrued');
  const [fdAmount, setFdAmount] = useState('');
  const [fdPrevAccrued, setFdPrevAccrued] = useState('0');
  const [fdTds, setFdTds] = useState('0');

  // Other income form
  const [othKind, setOthKind] = useState<OtherIncomeKind>('bond_ncd_interest');
  const [othDesc, setOthDesc] = useState('');
  const [othDate, setOthDate] = useState(todayISO());
  const [othAmount, setOthAmount] = useState('');
  const [othTreatment, setOthTreatment] = useState<TaxTreatment>('slab_rate');
  const [othTds, setOthTds] = useState('0');

  const handleAddDividend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = dividendEntrySchema.safeParse({
      dateReceived: divDate,
      companyName: divCompany || 'Dividend',
      amount: Number(divAmount),
      tdsDeducted: Number(divTds || 0),
      isDeemedDividendLoan: isDeemedLoan,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid dividend entry');
      return;
    }
    await repo.upsertDividend({ financialYear: fy, ...parsed.data });
    setDivCompany('');
    setDivAmount('');
    setDivTds('0');
    setIsDeemedLoan(false);
    await onChanged('Dividend recorded — taxed at marginal slab rate with timing relief tracking.');
  };

  const handleAddSavings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = savingsInterestEntrySchema.safeParse({
      bankName: savBank,
      periodDate: savDate,
      amount: Number(savAmount),
      tdsDeducted: Number(savTds || 0),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid savings interest entry');
      return;
    }
    await repo.upsertSavingsInterest({ financialYear: fy, ...parsed.data });
    setSavBank('');
    setSavAmount('');
    setSavTds('0');
    await onChanged('Savings interest added — liability recalculated.');
  };

  const handleAddFD = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = fdInterestEntrySchema.safeParse({
      bankName: fdBank,
      depositDetails: fdDetails || undefined,
      principalAmount: fdPrincipal ? Number(fdPrincipal) : undefined,
      interestRate: fdRate ? Number(fdRate) : undefined,
      interestDate: fdDate,
      recognitionMode: fdMode,
      interestAmount: Number(fdAmount),
      previouslyReportedAccrued: Number(fdPrevAccrued || 0),
      tdsDeducted: Number(fdTds || 0),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid FD interest entry');
      return;
    }
    await repo.upsertFDInterest({ financialYear: fy, ...parsed.data });
    setFdBank('');
    setFdDetails('');
    setFdPrincipal('');
    setFdRate('');
    setFdAmount('');
    setFdPrevAccrued('0');
    setFdTds('0');
    await onChanged('FD interest added — previously reported accrued interest prevented from double counting.');
  };

  const handleAddOther = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = otherIncomeEntrySchema.safeParse({
      kind: othKind,
      description: othDesc,
      date: othDate,
      amount: Number(othAmount),
      taxTreatment: othTreatment,
      tdsDeducted: Number(othTds || 0),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid other income entry');
      return;
    }
    await repo.upsertOtherIncome({ financialYear: fy, ...parsed.data });
    setOthDesc('');
    setOthAmount('');
    setOthTds('0');
    await onChanged('Other income entry added.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Non-Salary Income
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Dividends, savings & FD interest, and other income for {bundle.taxYear.label}. Salary income is intentionally excluded.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 flex-wrap">
          {(
            [
              ['dividends', `Dividends (${bundle.dividends.length})`],
              ['savings', `Savings (${bundle.savingsInterest.length})`],
              ['fd', `FD Interest (${bundle.fdInterest.length})`],
              ['other', `Other (${bundle.otherIncome.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => { setTab(id); setError(null); }}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                tab === id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <Alert tone="rose" title="Validation error">{error}</Alert>}

      {tab === 'dividends' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Add Dividend</CardTitle>
              <CardDescription>Taxed at applicable marginal slab rate. Eligible for Section 425(4) timing relief.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddDividend} className="space-y-3">
                <div><Label>Company / Fund Name</Label><Input value={divCompany} onChange={(e) => setDivCompany(e.target.value)} placeholder="e.g. ITC Ltd" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date Received</Label><Input type="date" required value={divDate} onChange={(e) => setDivDate(e.target.value)} /></div>
                  <div><Label>Gross Dividend (₹)</Label><Input type="number" step="0.01" required value={divAmount} onChange={(e) => setDivAmount(e.target.value)} /></div>
                </div>
                <div><Label>TDS Deducted (₹)</Label><Input type="number" step="0.01" value={divTds} onChange={(e) => setDivTds(e.target.value)} /></div>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={isDeemedLoan} onChange={(e) => setIsDeemedLoan(e.target.checked)} className="rounded border-slate-300 text-indigo-600" />
                  Deemed dividend (loan/advance — excluded from Section 425(4) relief)
                </label>
                <Button type="submit" className="w-full"><Plus className="h-4 w-4" />Add Dividend</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader><CardTitle>Dividend Ledger</CardTitle></CardHeader>
            <CardContent>
              {bundle.dividends.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No dividends recorded yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-2 font-medium">Company</th>
                      <th className="py-2 px-2 font-medium">Date</th>
                      <th className="py-2 px-2 text-right font-medium">Amount</th>
                      <th className="py-2 px-2 text-right font-medium">TDS</th>
                      <th className="py-2 pl-2 text-right font-medium">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.dividends.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2.5 pr-2 font-medium text-slate-900">{d.companyName}</td>
                        <td className="py-2.5 px-2 text-slate-600">{formatDateDisplay(d.dateReceived)}</td>
                        <td className="py-2.5 px-2 text-right font-semibold tabular-nums">{formatINR(d.amount, 2)}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-amber-700">{formatINR(d.tdsDeducted)}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <button type="button" onClick={async () => { await repo.deleteDividend(d.id); await onChanged(); }} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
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

      {tab === 'savings' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Add Savings Interest</CardTitle>
              <CardDescription>Track each bank account separately. Configure 80TTA/80TTB deductions in Settings if applicable.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddSavings} className="space-y-3">
                <div><Label>Bank Name</Label><Input required value={savBank} onChange={(e) => setSavBank(e.target.value)} placeholder="e.g. HDFC Bank" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Period / Date</Label><Input type="date" required value={savDate} onChange={(e) => setSavDate(e.target.value)} /></div>
                  <div><Label>Interest Amount (₹)</Label><Input type="number" step="0.01" required value={savAmount} onChange={(e) => setSavAmount(e.target.value)} /></div>
                </div>
                <div><Label>TDS Deducted (₹)</Label><Input type="number" step="0.01" value={savTds} onChange={(e) => setSavTds(e.target.value)} /></div>
                <Button type="submit" className="w-full"><Plus className="h-4 w-4" />Add Savings Interest</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader><CardTitle>Savings Accounts</CardTitle></CardHeader>
            <CardContent>
              {bundle.savingsInterest.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No savings interest entries yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-2 font-medium">Bank</th>
                      <th className="py-2 px-2 font-medium">Date</th>
                      <th className="py-2 px-2 text-right font-medium">Interest</th>
                      <th className="py-2 px-2 text-right font-medium">TDS</th>
                      <th className="py-2 pl-2 text-right font-medium">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.savingsInterest.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-2 font-medium text-slate-900">{s.bankName}</td>
                        <td className="py-2.5 px-2 text-slate-600">{formatDateDisplay(s.periodDate)}</td>
                        <td className="py-2.5 px-2 text-right font-semibold tabular-nums">{formatINR(s.amount, 2)}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-amber-700">{formatINR(s.tdsDeducted)}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <button type="button" onClick={async () => { await repo.deleteSavingsInterest(s.id); await onChanged(); }} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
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

      {tab === 'fd' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Add Fixed Deposit Interest</CardTitle>
              <CardDescription>Supports accrued or received recognition and subtracts previously reported accrued interest.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddFD} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Bank Name</Label><Input required value={fdBank} onChange={(e) => setFdBank(e.target.value)} placeholder="e.g. SBI" /></div>
                  <div><Label>Deposit Ref (opt.)</Label><Input value={fdDetails} onChange={(e) => setFdDetails(e.target.value)} placeholder="FD #1234" /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Principal (opt., ₹)</Label><Input type="number" value={fdPrincipal} onChange={(e) => setFdPrincipal(e.target.value)} /></div>
                  <div><Label>Rate % p.a. (opt.)</Label><Input type="number" step="0.01" value={fdRate} onChange={(e) => setFdRate(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Recognition Basis</Label><Select value={fdMode} onChange={(e) => setFdMode(e.target.value as FDTaxRecognitionMode)}><option value="accrued">Accrued (Mercantile)</option><option value="received">Received (Cash)</option></Select></div>
                  <div><Label>Interest Date</Label><Input type="date" required value={fdDate} onChange={(e) => setFdDate(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Total Interest (₹)</Label><Input type="number" step="0.01" required value={fdAmount} onChange={(e) => setFdAmount(e.target.value)} /></div>
                  <div><Label>Prev. Reported Accrued (₹)</Label><Input type="number" step="0.01" value={fdPrevAccrued} onChange={(e) => setFdPrevAccrued(e.target.value)} /></div>
                </div>
                <div><Label>TDS Deducted (₹)</Label><Input type="number" step="0.01" value={fdTds} onChange={(e) => setFdTds(e.target.value)} /></div>
                <Button type="submit" className="w-full"><Plus className="h-4 w-4" />Add FD Interest</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader><CardTitle>Fixed Deposits</CardTitle></CardHeader>
            <CardContent>
              {bundle.fdInterest.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No FD interest entries yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-2 font-medium">Bank / FD</th>
                      <th className="py-2 px-2 font-medium">Basis</th>
                      <th className="py-2 px-2 text-right font-medium">Net Taxable</th>
                      <th className="py-2 px-2 text-right font-medium">TDS</th>
                      <th className="py-2 pl-2 text-right font-medium">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.fdInterest.map((f) => (
                      <tr key={f.id}>
                        <td className="py-2.5 pr-2">
                          <p className="font-medium text-slate-900">{f.bankName}</p>
                          <p className="text-[11px] text-slate-500">{f.depositDetails ?? formatDateDisplay(f.interestDate)}</p>
                        </td>
                        <td className="py-2.5 px-2"><Badge tone="slate">{f.recognitionMode}</Badge></td>
                        <td className="py-2.5 px-2 text-right font-semibold tabular-nums">
                          {formatINR(Math.max(0, f.interestAmount - f.previouslyReportedAccrued), 2)}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-amber-700">{formatINR(f.tdsDeducted)}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <button type="button" onClick={async () => { await repo.deleteFDInterest(f.id); await onChanged(); }} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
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

      {tab === 'other' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Add Other Income</CardTitle>
              <CardDescription>Bond/NCD interest, mutual fund distributions, rental income, or other taxable receipts.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddOther} className="space-y-3">
                <div>
                  <Label>Income Kind</Label>
                  <Select value={othKind} onChange={(e) => setOthKind(e.target.value as OtherIncomeKind)}>
                    <option value="bond_ncd_interest">Bond / NCD Interest</option>
                    <option value="mf_distribution">Mutual Fund Distribution</option>
                    <option value="rental_income">Rental Income</option>
                    <option value="other_taxable">Other Taxable Income</option>
                  </Select>
                </div>
                <div><Label>Description</Label><Input required value={othDesc} onChange={(e) => setOthDesc(e.target.value)} placeholder="e.g. RBI Floating Rate Bond" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date</Label><Input type="date" required value={othDate} onChange={(e) => setOthDate(e.target.value)} /></div>
                  <div><Label>Amount (₹)</Label><Input type="number" step="0.01" required value={othAmount} onChange={(e) => setOthAmount(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Tax Treatment</Label>
                    <Select value={othTreatment} onChange={(e) => setOthTreatment(e.target.value as TaxTreatment)}>
                      <option value="slab_rate">Slab Rate</option>
                      <option value="special_111a_196">Equity STCG (20%)</option>
                      <option value="special_112a_198">Equity LTCG (12.5%)</option>
                      <option value="special_112_197">General LTCG (12.5%)</option>
                      <option value="exempt">Exempt</option>
                    </Select>
                  </div>
                  <div><Label>TDS Deducted (₹)</Label><Input type="number" step="0.01" value={othTds} onChange={(e) => setOthTds(e.target.value)} /></div>
                </div>
                <Button type="submit" className="w-full"><Plus className="h-4 w-4" />Add Other Income</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader><CardTitle>Other Income Entries</CardTitle></CardHeader>
            <CardContent>
              {bundle.otherIncome.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No other income recorded yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-2 font-medium">Description</th>
                      <th className="py-2 px-2 font-medium">Treatment</th>
                      <th className="py-2 px-2 text-right font-medium">Amount</th>
                      <th className="py-2 pl-2 text-right font-medium">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.otherIncome.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2.5 pr-2">
                          <p className="font-medium text-slate-900">{o.description}</p>
                          <p className="text-[11px] text-slate-500">{formatDateDisplay(o.date)}</p>
                        </td>
                        <td className="py-2.5 px-2"><Badge tone="slate">{o.taxTreatment.replace(/_/g, ' ')}</Badge></td>
                        <td className="py-2.5 px-2 text-right font-semibold tabular-nums">{formatINR(o.amount, 2)}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <button type="button" onClick={async () => { await repo.deleteOtherIncome(o.id); await onChanged(); }} className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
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
    </div>
  );
}
