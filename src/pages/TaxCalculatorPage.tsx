import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Download, Printer } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/primitives';
import { downloadTextFile, formatDateDisplay, formatINR, generateTaxSummaryCSV } from '@/lib/format';
import type { TaxCalculationResult, TaxYearDataBundle } from '@/types/tax';

interface TaxCalculatorPageProps {
  bundle: TaxYearDataBundle;
  calc: TaxCalculationResult;
}

export function TaxCalculatorPage({ bundle, calc }: TaxCalculatorPageProps) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const toggle = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const currentInst = calc.instalments.find((i) => i.isCurrent);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tax Calculation Breakdown
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {bundle.taxYear.label} · {calc.actName} · Click any row to inspect the statutory calculation step.
          </p>
        </div>

        <div className="no-print flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadTextFile(
                generateTaxSummaryCSV(calc),
                `taxtrackr-${calc.financialYear}-summary.csv`,
                'text/csv'
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </Button>
        </div>
      </div>

      {/* Detailed Calculation Table */}
      <Card>
        <CardHeader>
          <CardTitle>Tax Computation by Income Source</CardTitle>
          <CardDescription>
            Special rates apply to qualifying capital gains; slab rate applies to dividends, interest, and business income.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2.5 pr-3 font-medium">Income Source</th>
                <th className="py-2.5 px-2 font-medium">Section</th>
                <th className="py-2.5 px-2 text-right font-medium">Taxable Amount</th>
                <th className="py-2.5 px-2 text-right font-medium">Tax Rate</th>
                <th className="py-2.5 pl-2 text-right font-medium">Tax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {calc.lines.map((line) => {
                const open = expandedKeys.has(line.key);
                return (
                  <React.Fragment key={line.key}>
                    <tr
                      className="hover:bg-slate-50 cursor-pointer"
                      onClick={() => toggle(line.key)}
                    >
                      <td className="py-3 pr-3 font-medium text-slate-900">
                        <span className="inline-flex items-center gap-1.5">
                          {open ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          {line.label}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-xs text-slate-500">{line.section ?? '—'}</td>
                      <td className="py-3 px-2 text-right tabular-nums text-slate-800">
                        {formatINR(line.taxableAmount, 2)}
                      </td>
                      <td className="py-3 px-2 text-right text-xs text-slate-600 whitespace-nowrap">
                        {line.rateLabel}
                      </td>
                      <td className="py-3 pl-2 text-right font-semibold tabular-nums text-slate-900">
                        {formatINR(line.taxAmount, 2)}
                      </td>
                    </tr>
                    {open && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={5} className="px-8 py-3 text-xs text-slate-600 space-y-1">
                          <p>{line.explanation}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Gross: {formatINR(line.grossAmount, 2)} · Adjustments: {formatINR(line.adjustments, 2)} · Exemption: {formatINR(line.exemption, 2)}
                          </p>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>

          {/* Summary Waterfall */}
          <div className="mt-6 ml-auto max-w-md space-y-2 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Gross tax (before rebate)</span>
              <span className="tabular-nums font-medium">{formatINR(calc.grossTaxBeforeRebate, 2)}</span>
            </div>
            {calc.rebateAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Less: Rebate</span>
                <span className="tabular-nums">-{formatINR(calc.rebateAmount, 2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Surcharge {calc.marginalRelief > 0 ? `(after marginal relief ${formatINR(calc.marginalRelief)})` : ''}</span>
              <span className="tabular-nums font-medium">{formatINR(calc.surcharge, 2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Health & Education Cess (4%)</span>
              <span className="tabular-nums font-medium">{formatINR(calc.cess, 2)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
              <span>Total estimated tax liability</span>
              <span className="tabular-nums">{formatINR(calc.totalTaxLiability, 2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Less: TDS / TCS & other credits</span>
              <span className="tabular-nums">-{formatINR(calc.totalTdsAndCredits, 2)}</span>
            </div>
            <div className="flex justify-between text-slate-800 font-medium">
              <span>Net advance tax liability</span>
              <span className="tabular-nums">{formatINR(calc.netAdvanceTaxLiability, 2)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Less: Advance tax already paid</span>
              <span className="tabular-nums">-{formatINR(calc.totalAdvanceTaxPaid, 2)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
              <span>{calc.estimatedRefund > 0 ? 'Estimated refund' : 'Remaining tax payable'}</span>
              <span className="tabular-nums">
                {formatINR(calc.estimatedRefund > 0 ? calc.estimatedRefund : calc.remainingTaxPayable, 2)}
              </span>
            </div>
            {currentInst && (
              <div className="flex justify-between rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                <span>Current instalment ({currentInst.label} — {(currentInst.cumulativePct * 100).toFixed(0)}%)</span>
                <span className="font-bold tabular-nums">{formatINR(currentInst.additionalRequired)}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Statutory Interest Card (Sections 424 & 425 / 234B & 234C) */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>
                Statutory Interest ({calc.interest.section424Label} & {calc.interest.section425Label})
              </CardTitle>
              <CardDescription>
                Compensatory statutory interest (not a penalty) on deferment/default, with ₹100 shortfall floor rounding and capital gains / dividend timing relief.
              </CardDescription>
            </div>
            <Badge tone={calc.interest.totalInterest > 0 ? 'amber' : 'emerald'}>
              Total Est. Interest: {formatINR(calc.interest.totalInterest)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {calc.interest.reliefSummary.length > 0 && (
            <Alert tone="emerald" title="Capital gains / dividend timing relief applied">
              <ul className="list-disc pl-4 space-y-0.5">
                {calc.interest.reliefSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </Alert>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2 pr-2 font-medium">Instalment</th>
                  <th className="py-2 px-2 text-right font-medium">Target</th>
                  <th className="py-2 px-2 text-right font-medium">Paid by Due Date</th>
                  <th className="py-2 px-2 text-right font-medium">Relief</th>
                  <th className="py-2 px-2 text-right font-medium">Shortfall (₹100 flr)</th>
                  <th className="py-2 px-2 text-right font-medium">Period</th>
                  <th className="py-2 pl-2 text-right font-medium">Interest</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calc.interest.defermentInstalments.map((inst) => (
                  <tr key={inst.code}>
                    <td className="py-2.5 pr-2">
                      <p className="font-medium text-slate-900">{inst.label}</p>
                      <p className="text-[11px] text-slate-500">{inst.reason}</p>
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{formatINR(inst.requiredCumulative)}</td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{formatINR(inst.eligiblePaidByDueDate)}</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-emerald-700">
                      {inst.reliefAmount > 0 ? formatINR(inst.reliefAmount) : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{formatINR(inst.roundedShortfall)}</td>
                    <td className="py-2.5 px-2 text-right text-slate-600">{inst.months} mo @ 1%</td>
                    <td className="py-2.5 pl-2 text-right font-semibold tabular-nums">{formatINR(inst.interest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-slate-200 pt-4 text-xs">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-slate-500">{calc.interest.section425Label} (Deferment)</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatINR(calc.interest.section425TotalInterest)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-slate-500">{calc.interest.section424Label} (Default &lt; 90%)</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatINR(calc.interest.section424Interest)}
              </p>
              <p className="text-[11px] text-slate-500">
                Paid by Mar 31: {formatINR(calc.interest.advanceTaxPaidByMarch31)} / 90% threshold {formatINR(calc.interest.defaultThresholdAmount)}
              </p>
            </div>
            <div className="rounded-lg bg-indigo-50 p-3">
              <p className="text-indigo-700 font-medium">Total Estimated Interest</p>
              <p className="mt-1 text-base font-bold text-indigo-900 tabular-nums">
                {formatINR(calc.interest.totalInterest)}
              </p>
              <p className="text-[11px] text-indigo-700/80">
                Computed as of {formatDateDisplay(bundle.taxYear.endDate)} / current date
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Disclosures */}
      <Alert tone="slate" title="Important methodology disclosures">
        <ul className="list-disc pl-4 space-y-1">
          {calc.disclosures.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </Alert>
    </div>
  );
}
