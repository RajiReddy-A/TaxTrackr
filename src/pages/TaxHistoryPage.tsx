import React, { useRef, useState } from 'react';
import { Archive, Download, Lock, RotateCcw, Upload } from 'lucide-react';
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
  Modal,
} from '@/components/ui/primitives';
import { decryptBackup, encryptBackup } from '@/lib/crypto';
import { downloadTextFile, formatDateDisplay, formatINR, generateTaxSummaryCSV } from '@/lib/format';
import type { TaxRepository } from '@/db/repository';
import type {
  TaxCalculationResult,
  TaxYearDataBundle,
  TaxYearRecord,
  YearEndSnapshot,
} from '@/types/tax';

interface TaxHistoryPageProps {
  bundle: TaxYearDataBundle;
  calc: TaxCalculationResult;
  taxYears: TaxYearRecord[];
  snapshots: YearEndSnapshot[];
  repo: TaxRepository;
  onSelectFY: (fy: string) => void;
  onChanged: (note?: string) => Promise<void>;
}

export function TaxHistoryPage({
  bundle,
  calc,
  taxYears,
  snapshots,
  repo,
  onSelectFY,
  onChanged,
}: TaxHistoryPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [importPassphrase, setImportPassphrase] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'emerald' | 'rose'; text: string } | null>(null);

  const handleCloseYear = async () => {
    await repo.closeFinancialYear(bundle.taxYear.id);
    setCloseOpen(false);
    setFeedback({
      tone: 'emerald',
      text: `${bundle.taxYear.label} archived with an immutable year-end snapshot.`,
    });
    await onChanged();
  };

  const handleReopenYear = async (e: React.FormEvent) => {
    e.preventDefault();
    await repo.reopenFinancialYear(
      bundle.taxYear.id,
      reopenReason.trim() || 'Reopened for corrections'
    );
    setReopenOpen(false);
    setReopenReason('');
    setFeedback({
      tone: 'emerald',
      text: `${bundle.taxYear.label} reopened. Previous snapshot preserved.`,
    });
    await onChanged();
  };

  const handleExportJSON = async () => {
    const json = await repo.exportAllDataJSON();
    downloadTextFile(json, `taxtrackr-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    setFeedback({ tone: 'emerald', text: 'JSON backup downloaded.' });
  };

  const handleExportEncrypted = async () => {
    try {
      const json = await repo.exportAllDataJSON();
      const encrypted = await encryptBackup(json, passphrase);
      downloadTextFile(
        encrypted,
        `taxtrackr-encrypted-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json'
      );
      setPassphrase('');
      setFeedback({ tone: 'emerald', text: 'AES-GCM encrypted backup downloaded.' });
    } catch (err) {
      setFeedback({ tone: 'rose', text: err instanceof Error ? err.message : 'Encryption failed' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let text = await file.text();
      const parsedPeek = JSON.parse(text) as { format?: string };
      if (parsedPeek.format === 'TaxTrackr-Encrypted-v1') {
        if (!importPassphrase) {
          setFeedback({ tone: 'rose', text: 'Enter the backup passphrase below before importing an encrypted file.' });
          return;
        }
        text = await decryptBackup(text, importPassphrase);
      }
      const res = await repo.importAllDataJSON(text);
      setFeedback({
        tone: 'emerald',
        text: `Imported ${res.importedTaxYears} tax year(s) and ${res.importedPayments} payment(s). Skipped ${res.skippedDuplicatePayments} duplicate payment(s).`,
      });
      await onChanged();
    } catch (err) {
      setFeedback({
        tone: 'rose',
        text: err instanceof Error ? `Import failed: ${err.message}` : 'Import failed',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tax History & Backup
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Archive completed financial years as immutable snapshots without overwriting historical records.
          </p>
        </div>

        <div className="flex gap-2">
          {bundle.taxYear.status === 'active' ? (
            <Button variant="primary" size="sm" onClick={() => setCloseOpen(true)}>
              <Archive className="h-3.5 w-3.5" />
              Close {bundle.taxYear.label}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setReopenOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen {bundle.taxYear.label}
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert tone={feedback.tone}>{feedback.text}</Alert>
      )}

      {/* Multi-Year Records */}
      <Card>
        <CardHeader>
          <CardTitle>Financial Years</CardTitle>
          <CardDescription>Click a year to switch context without losing or mixing records.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="py-2 pr-3 font-medium">Financial Year</th>
                <th className="py-2 px-2 font-medium">Period</th>
                <th className="py-2 px-2 font-medium">Status</th>
                <th className="py-2 px-2 font-medium">Snapshots</th>
                <th className="py-2 pl-2 text-right font-medium">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {taxYears.map((ty) => {
                const count = snapshots.filter((s) => s.financialYear === ty.id).length;
                return (
                  <tr key={ty.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{ty.label}</td>
                    <td className="py-2.5 px-2 text-slate-600">
                      {formatDateDisplay(ty.startDate)} – {formatDateDisplay(ty.endDate)}
                    </td>
                    <td className="py-2.5 px-2">
                      <Badge tone={ty.status === 'archived' ? 'slate' : 'emerald'}>{ty.status}</Badge>
                    </td>
                    <td className="py-2.5 px-2 text-slate-600">{count}</td>
                    <td className="py-2.5 pl-2 text-right">
                      <Button size="sm" variant="ghost" onClick={() => onSelectFY(ty.id)}>
                        View
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Immutable Year-End Snapshots */}
      <Card>
        <CardHeader>
          <CardTitle>Archived Year-End Snapshots ({snapshots.length})</CardTitle>
          <CardDescription>Immutable historical snapshots preserved even if a year is later reopened.</CardDescription>
        </CardHeader>
        <CardContent>
          {snapshots.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              No archived snapshots yet. Close a financial year at year-end to preserve its final tax summary.
            </p>
          ) : (
            <div className="space-y-3">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        FY {snap.financialYear} — Snapshot v{snap.version}
                      </p>
                      <Badge tone="slate">{snap.ruleConfig.actName}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Closed {new Date(snap.closedAt).toLocaleString('en-IN')}
                      {snap.reopenReason ? ` · Reopened: ${snap.reopenReason}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs tabular-nums text-slate-700">
                      <span>Tax: <strong>{formatINR(snap.calculationSummary.totalTaxLiability)}</strong></span>
                      <span>TDS: <strong>{formatINR(snap.calculationSummary.totalTdsAndCredits)}</strong></span>
                      <span>Paid: <strong>{formatINR(snap.calculationSummary.totalAdvanceTaxPaid)}</strong></span>
                      <span>
                        {snap.calculationSummary.estimatedRefund > 0 ? 'Refund' : 'Balance'}:{' '}
                        <strong>
                          {formatINR(
                            snap.calculationSummary.estimatedRefund > 0
                              ? snap.calculationSummary.estimatedRefund
                              : snap.calculationSummary.remainingTaxPayable
                          )}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadTextFile(
                        generateTaxSummaryCSV(snap.calculationSummary),
                        `taxtrackr-${snap.financialYear}-v${snap.version}.csv`,
                        'text/csv'
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Backup & Export */}
      <Card>
        <CardHeader>
          <CardTitle>Backup, Restore & Export</CardTitle>
          <CardDescription>
            Clearing browser data removes IndexedDB storage. Export a JSON or encrypted AES-GCM backup regularly.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-800">Export Data</h4>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={handleExportJSON}>
                <Download className="h-3.5 w-3.5" />
                Export All JSON
              </Button>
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
                Export Current FY CSV
              </Button>
            </div>
            <div className="pt-2 space-y-2 border-t border-slate-100">
              <Label htmlFor="enc-pass">Optional AES-GCM Encrypted Backup Passphrase (min 6 chars)</Label>
              <div className="flex gap-2">
                <Input
                  id="enc-pass"
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter passphrase"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={passphrase.length < 6}
                  onClick={handleExportEncrypted}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Encrypt Export
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-800">Restore / Import Backup</h4>
            <p className="text-xs text-slate-500">
              Imports are validated with Zod and automatically skip duplicate payment records.
            </p>
            <div>
              <Label htmlFor="imp-pass">Passphrase (only if importing encrypted backup)</Label>
              <Input
                id="imp-pass"
                type="password"
                value={importPassphrase}
                onChange={(e) => setImportPassphrase(e.target.value)}
                placeholder="Optional passphrase"
              />
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportFile}
            />
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" />
              Import JSON / Encrypted Backup
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Close FY Modal */}
      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title={`Close ${bundle.taxYear.label}`}
        description="Review your final year-end summary before saving an immutable snapshot."
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-lg bg-slate-50 p-3 space-y-1.5">
            <div className="flex justify-between"><span>Income entries (CG / Div / Sav / FD / Other)</span><span className="font-medium">{bundle.capitalGains.length} / {bundle.dividends.length} / {bundle.savingsInterest.length} / {bundle.fdInterest.length} / {bundle.otherIncome.length}</span></div>
            <div className="flex justify-between"><span>Advance tax payments recorded</span><span className="font-medium">{bundle.payments.length} ({formatINR(calc.totalAdvanceTaxPaid)})</span></div>
            <div className="flex justify-between"><span>Total TDS & credits</span><span className="font-medium">{formatINR(calc.totalTdsAndCredits)}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold"><span>Estimated final tax liability</span><span>{formatINR(calc.totalTaxLiability)}</span></div>
            <div className="flex justify-between font-bold text-indigo-700"><span>{calc.estimatedRefund > 0 ? 'Estimated refund' : 'Remaining balance'}</span><span>{formatINR(calc.estimatedRefund > 0 ? calc.estimatedRefund : calc.remainingTaxPayable)}</span></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCloseOpen(false)}>Cancel</Button>
            <Button variant="emerald" onClick={handleCloseYear}>Confirm & Archive Year</Button>
          </div>
        </div>
      </Modal>

      {/* Reopen FY Modal */}
      <Modal
        open={reopenOpen}
        onClose={() => setReopenOpen(false)}
        title={`Reopen ${bundle.taxYear.label}`}
        description="Previous snapshots remain permanently preserved in Tax History."
      >
        <form onSubmit={handleReopenYear} className="space-y-4">
          <div>
            <Label htmlFor="reopen-reason">Reason for reopening</Label>
            <Input
              id="reopen-reason"
              required
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. AIS reconciliation correction"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReopenOpen(false)}>Cancel</Button>
            <Button type="submit">Reopen Year</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
