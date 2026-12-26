import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatCard,
} from '@/components/ui/primitives';
import { cn, formatDateDisplay, formatINR } from '@/lib/format';
import type { NavPage } from '@/components/Layout';
import type {
  InstalmentScheduleItem,
  InstalmentStatus,
  TaxCalculationResult,
  TaxYearDataBundle,
} from '@/types/tax';

interface DashboardPageProps {
  bundle: TaxYearDataBundle;
  calc: TaxCalculationResult;
  asOfDate: string;
  onNavigate: (page: NavPage) => void;
  onMarkPaid: (inst: InstalmentScheduleItem) => void;
  onLoadSample: () => Promise<void>;
}

const STATUS_META: Record<
  InstalmentStatus,
  { label: string; tone: 'slate' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' }
> = {
  upcoming: { label: 'Upcoming', tone: 'slate' },
  due: { label: 'Due', tone: 'indigo' },
  paid: { label: 'Paid', tone: 'emerald' },
  partially_paid: { label: 'Partially Paid', tone: 'amber' },
  overdue: { label: 'Overdue', tone: 'rose' },
  payment_not_recorded: { label: 'Payment not recorded', tone: 'amber' },
};

const CHART_COLORS = ['#4f46e5', '#059669', '#0284c7', '#d97706', '#7c3aed', '#64748b'];

export function DashboardPage({
  bundle,
  calc,
  asOfDate,
  onNavigate,
  onMarkPaid,
  onLoadSample,
}: DashboardPageProps) {
  const isEmpty =
    bundle.capitalGains.length === 0 &&
    bundle.dividends.length === 0 &&
    bundle.savingsInterest.length === 0 &&
    bundle.fdInterest.length === 0 &&
    bundle.intradayEntries.length === 0 &&
    bundle.otherIncome.length === 0 &&
    bundle.payments.length === 0;

  const incomeChartData = [
    { name: 'Equity STCG', value: calc.capitalGains.equityStcgNet },
    { name: 'Equity LTCG', value: calc.capitalGains.equityLtcgAfterSetOff },
    { name: 'Other LTCG/CG', value: calc.capitalGains.generalLtcgAfterSetOff + calc.capitalGains.slabStcgAfterSetOff },
    { name: 'Intraday', value: calc.intradayNetBusinessIncome },
    { name: 'Dividends', value: calc.dividendTotal },
    { name: 'Interest', value: calc.savingsInterestTotal + calc.fdInterestTaxableTotal },
    { name: 'Other', value: calc.otherIncomeSlabTotal },
  ].filter((d) => d.value > 0);

  const taxBreakdownData = calc.lines
    .filter((l) => l.taxAmount > 0)
    .map((l) => ({ name: l.label.replace(/\s*\(.*?\)/g, ''), value: Math.round(l.taxAmount) }));

  const nextDue = calc.instalments.find((i) => i.isCurrent) ?? calc.instalments[calc.instalments.length - 1];
  const progressPct =
    calc.netAdvanceTaxLiability > 0
      ? Math.min(100, (calc.totalAdvanceTaxPaid / calc.netAdvanceTaxLiability) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {bundle.taxYear.label} Dashboard
            </h1>
            <Badge tone="indigo">{calc.actName}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Estimated non-salary tax position as of {formatDateDisplay(asOfDate)} •{' '}
            {bundle.profile.regime === 'new' ? 'New Regime' : 'Old Regime'} •{' '}
            {bundle.profile.slabCalculationMode === 'marginal_rate'
              ? `${(bundle.profile.marginalSlabRate * 100).toFixed(0)}% marginal slab assumption`
              : 'Full slab calculation'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEmpty && (
            <Button variant="outline" size="sm" onClick={onLoadSample}>
              <Sparkles className="h-3.5 w-3.5" />
              Load Sample Data
            </Button>
          )}
          <Button size="sm" onClick={() => onNavigate('capital-gains')}>
            Add Capital Gain
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('income')}>
            Add Income
          </Button>
        </div>
      </div>

      {/* Empty State Banner */}
      {isEmpty && (
        <Alert tone="indigo" title="Welcome to TaxTrackr">
          No income or payments are recorded for {bundle.taxYear.label} yet. Add your capital gains, dividends, and interest — or click{' '}
          <strong>Load Sample Data</strong> above to explore a realistic FY 2026-27 portfolio with historical FY 2025-26 records.
        </Alert>
      )}

      {/* Warnings / Exemptions */}
      {calc.isSeniorCitizenExempt && (
        <Alert tone="emerald" title="Senior citizen advance tax exemption">
          Resident individuals aged 60+ with no business/profession income are exempt from paying advance tax. You can still track final tax liability here.
        </Alert>
      )}
      {!calc.isSeniorCitizenExempt && calc.netAdvanceTaxLiability > 0 && !calc.isAdvanceTaxRequired && (
        <Alert tone="emerald" title="Below ₹10,000 advance tax threshold">
          Your estimated net tax liability ({formatINR(calc.netAdvanceTaxLiability)}) is below ₹10,000, so advance tax instalments are not mandatory.
        </Alert>
      )}
      {calc.estimatedRefund > 0 && (
        <Alert tone="emerald" title={`Estimated excess tax paid: ${formatINR(calc.estimatedRefund)}`}>
          Advance tax paid exceeds current estimated liability. Actual refund depends on the filed Income Tax Return and processing by the Income Tax Department.
        </Alert>
      )}
      {calc.warnings.length > 0 && (
        <Alert tone="amber" title="Tax notices">
          <ul className="list-disc pl-4 space-y-0.5">
            {calc.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Taxable Non-Salary Income"
          value={formatINR(calc.totalEstimatedTaxableIncome)}
          subtext={`Slab: ${formatINR(calc.totalSlabIncome)} · Special: ${formatINR(calc.totalSpecialIncome)}`}
          accent="slate"
        />
        <StatCard
          label="Estimated Tax Liability"
          value={formatINR(calc.totalTaxLiability)}
          subtext={`Tax: ${formatINR(calc.taxAfterRebate + calc.surcharge)} · Cess: ${formatINR(calc.cess)}`}
          accent="indigo"
        />
        <StatCard
          label="Total TDS & Credits"
          value={formatINR(calc.totalTdsAndCredits)}
          subtext={`Req. Adv. Tax: ${formatINR(calc.advanceTaxRequiredAmount)}`}
          accent="amber"
        />
        <StatCard
          label="Advance Tax Paid"
          value={formatINR(calc.totalAdvanceTaxPaid)}
          subtext={`${progressPct.toFixed(0)}% of net liability (${formatINR(calc.netAdvanceTaxLiability)})`}
          accent="emerald"
        />
        <StatCard
          label={calc.estimatedRefund > 0 ? 'Estimated Refund' : 'Remaining Payable'}
          value={formatINR(calc.estimatedRefund > 0 ? calc.estimatedRefund : calc.remainingTaxPayable)}
          subtext={
            calc.interest.totalInterest > 0
              ? `Est. interest: ${formatINR(calc.interest.totalInterest)}`
              : 'No est. deferment interest'
          }
          accent={calc.estimatedRefund > 0 ? 'emerald' : calc.remainingTaxPayable > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Overall progress bar */}
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">Annual Advance Tax Progress</span>
              <span className="tabular-nums font-semibold text-slate-900">
                {formatINR(calc.totalAdvanceTaxPaid)} / {formatINR(calc.netAdvanceTaxLiability)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          {nextDue && (
            <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0 sm:pl-6">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              <span>
                Current window: <strong className="text-slate-900">{nextDue.label}</strong> ({formatDateDisplay(nextDue.dueDate)})
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Four Instalment Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Advance Tax Instalments (Cumulative Schedule)
          </h2>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('payments')}>
            Manage payments <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {calc.instalments.map((inst) => {
            const meta = STATUS_META[inst.status];
            const pct =
              inst.requiredCumulative > 0
                ? Math.min(100, (inst.paidTotalAllocated / inst.requiredCumulative) * 100)
                : 0;

            return (
              <Card
                key={inst.code}
                className={cn(
                  'flex flex-col transition-shadow',
                  inst.isCurrent && 'ring-2 ring-indigo-500/80 shadow-sm'
                )}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">{inst.label}</CardTitle>
                      <CardDescription className="text-xs">
                        {(inst.cumulativePct * 100).toFixed(0)}% cumulative · Due {formatDateDisplay(inst.dueDate)}
                      </CardDescription>
                    </div>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </div>
                </CardHeader>

                <CardContent className="flex-1 flex flex-col justify-between space-y-3 pt-1">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Required cumulative</span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {formatINR(inst.requiredCumulative)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Already paid</span>
                      <span className="font-medium text-emerald-700 tabular-nums">
                        {formatINR(inst.paidTotalAllocated)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 pt-1.5">
                      <span className="font-medium text-slate-700">Additional required</span>
                      <span
                        className={cn(
                          'font-bold tabular-nums',
                          inst.additionalRequired > 0 ? 'text-rose-600' : 'text-emerald-700'
                        )}
                      >
                        {formatINR(inst.additionalRequired)}
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        inst.status === 'paid'
                          ? 'bg-emerald-500'
                          : inst.status === 'overdue' || inst.status === 'payment_not_recorded'
                          ? 'bg-amber-500'
                          : 'bg-indigo-500'
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {inst.latestPaymentDate ? (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Last paid {formatDateDisplay(inst.latestPaymentDate)}</span>
                    </div>
                  ) : inst.status === 'payment_not_recorded' ? (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>No payment recorded yet</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>No payment tagged to this slot</span>
                    </div>
                  )}

                  <Button
                    size="sm"
                    variant={
                      inst.status === 'payment_not_recorded'
                        ? 'outline'
                        : inst.additionalRequired > 0
                        ? 'primary'
                        : 'secondary'
                    }
                    className="w-full"
                    onClick={() => onMarkPaid(inst)}
                  >
                    {inst.status === 'payment_not_recorded'
                      ? 'Record Historical Payment'
                      : inst.additionalRequired > 0
                      ? 'Mark as Paid'
                      : 'Add Payment'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Bottom Charts & Recent Payments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Income Breakdown</CardTitle>
            <CardDescription>Taxable non-salary income sources</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {incomeChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Add income entries to visualize breakdown
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={incomeChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {incomeChartData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tax Breakdown</CardTitle>
            <CardDescription>Estimated tax before cess by source</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {taxBreakdownData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No estimated tax yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={taxBreakdownData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                  <Bar dataKey="value" fill="#4f46e5" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Payments</CardTitle>
            <CardDescription>Stored in IndexedDB for {bundle.taxYear.label}</CardDescription>
          </CardHeader>
          <CardContent>
            {bundle.payments.length === 0 ? (
              <div className="flex h-52 flex-col items-center justify-center text-center text-xs text-slate-400 gap-2">
                <p>No advance tax payments recorded yet.</p>
                {nextDue && (
                  <Button size="sm" variant="outline" onClick={() => onMarkPaid(nextDue)}>
                    Record first payment
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {bundle.payments.slice(-5).reverse().map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-900 capitalize">
                        {p.instalmentCode.toUpperCase()} instalment
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDateDisplay(p.paymentDate)}
                        {p.challanNumber ? ` · #${p.challanNumber}` : ''}
                      </p>
                    </div>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatINR(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
