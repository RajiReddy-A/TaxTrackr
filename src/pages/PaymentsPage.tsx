import React, { useState } from 'react';
import { History, Pencil, Plus, Trash2 } from 'lucide-react';
import {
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
import { formatDateDisplay, formatINR } from '@/lib/format';
import type { TaxRepository } from '@/db/repository';
import type {
  AdvanceTaxPayment,
  InstalmentScheduleItem,
  PaymentAuditLog,
  TaxCalculationResult,
  TaxYearDataBundle,
} from '@/types/tax';

interface PaymentsPageProps {
  bundle: TaxYearDataBundle;
  calc: TaxCalculationResult;
  auditLogs: PaymentAuditLog[];
  repo: TaxRepository;
  onAddPayment: (inst?: InstalmentScheduleItem) => void;
  onEditPayment: (payment: AdvanceTaxPayment) => void;
  onChanged: (note?: string) => Promise<void>;
}

export function PaymentsPage({
  bundle,
  calc,
  auditLogs,
  repo,
  onAddPayment,
  onEditPayment,
  onChanged,
}: PaymentsPageProps) {
  const [deleting, setDeleting] = useState<AdvanceTaxPayment | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [showAudit, setShowAudit] = useState(false);

  const confirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleting) return;
    await repo.deletePayment(deleting.id, deleteReason.trim() || 'Deleted by user');
    setDeleting(null);
    setDeleteReason('');
    await onChanged('Payment removed and logged in audit trail. Instalments recalculated.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Advance Tax Payments
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {bundle.taxYear.label} · Supports partial payments, multiple challans per instalment, historical entries, and full audit logging.
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowAudit((v) => !v)}>
            <History className="h-3.5 w-3.5" />
            Audit Log ({auditLogs.length})
          </Button>
          <Button size="sm" onClick={() => onAddPayment()}>
            <Plus className="h-3.5 w-3.5" />
            Record Payment
          </Button>
        </div>
      </div>

      {/* Instalment Target Summary */}
      <Card>
        <CardHeader>
          <CardTitle>Cumulative Instalment Position</CardTitle>
          <CardDescription>
            Additional payable = Required cumulative amount minus all eligible advance tax paid earlier.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="py-2 pr-3 font-medium">Instalment</th>
                <th className="py-2 px-2 font-medium">Due Date</th>
                <th className="py-2 px-2 text-right font-medium">Required Cum.</th>
                <th className="py-2 px-2 text-right font-medium">Total Paid</th>
                <th className="py-2 px-2 text-right font-medium">Additional Due</th>
                <th className="py-2 pl-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {calc.instalments.map((inst) => (
                <tr key={inst.code} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {inst.label} ({(inst.cumulativePct * 100).toFixed(0)}%)
                  </td>
                  <td className="py-2.5 px-2 text-slate-600">{formatDateDisplay(inst.dueDate)}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{formatINR(inst.requiredCumulative)}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums text-emerald-700 font-medium">
                    {formatINR(inst.paidTotalAllocated)}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums font-bold text-slate-900">
                    {formatINR(inst.additionalRequired)}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => onAddPayment(inst)}>
                      {inst.status === 'payment_not_recorded' ? 'Add Historical' : 'Mark Paid'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Payment Ledger */}
      <Card>
        <CardHeader>
          <CardTitle>Recorded Payments ({bundle.payments.length})</CardTitle>
          <CardDescription>
            Updating income never modifies or overwrites these actual payment records.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {bundle.payments.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">
              No payments recorded for {bundle.taxYear.label} yet.
            </p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 px-2 font-medium">Instalment</th>
                  <th className="py-2 px-2 font-medium">Challan / BSR / Ref</th>
                  <th className="py-2 px-2 text-right font-medium">Amount</th>
                  <th className="py-2 pl-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bundle.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-700">
                      {formatDateDisplay(p.paymentDate)}
                    </td>
                    <td className="py-2.5 px-2">
                      <Badge tone="indigo">{p.instalmentCode.toUpperCase()}</Badge>
                      {p.isHistoricalEntry && (
                        <Badge tone="slate" className="ml-1">Historical</Badge>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-slate-600">
                      {[p.challanNumber && `Challan: ${p.challanNumber}`, p.bsrCode && `BSR: ${p.bsrCode}`, p.paymentReference]
                        .filter(Boolean)
                        .join(' · ') || p.notes || '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-emerald-700">
                      {formatINR(p.amount)}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditPayment(p)}
                        className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        aria-label="Edit payment"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(p)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Delete payment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Audit Trail */}
      {showAudit && (
        <Card>
          <CardHeader>
            <CardTitle>Payment Audit Trail</CardTitle>
            <CardDescription>Immutable log of every payment creation, edit, and deletion.</CardDescription>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No audit events yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {[...auditLogs].reverse().map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          log.action === 'created'
                            ? 'emerald'
                            : log.action === 'updated'
                            ? 'amber'
                            : 'rose'
                        }
                      >
                        {log.action}
                      </Badge>
                      <span className="text-slate-700">
                        {log.action === 'created' && log.newValue && `Recorded ${formatINR(log.newValue.amount)} (${log.newValue.instalmentCode.toUpperCase()})`}
                        {log.action === 'updated' && log.previousValue && log.newValue && `Changed ${formatINR(log.previousValue.amount)} → ${formatINR(log.newValue.amount)}`}
                        {log.action === 'deleted' && log.previousValue && `Removed ${formatINR(log.previousValue.amount)} (${log.previousValue.instalmentCode.toUpperCase()})`}
                        {log.reason ? ` — ${log.reason}` : ''}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(log.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete Payment Record"
        description="This action removes the payment from active calculations and records the deletion in the audit trail."
      >
        <form onSubmit={confirmDelete} className="space-y-4">
          {deleting && (
            <p className="text-sm text-slate-700">
              Delete payment of <strong>{formatINR(deleting.amount)}</strong> dated{' '}
              <strong>{formatDateDisplay(deleting.paymentDate)}</strong>?
            </p>
          )}
          <div>
            <Label htmlFor="del-reason">Reason (recorded in audit log)</Label>
            <Input
              id="del-reason"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g. Duplicate challan entered by mistake"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm Delete
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
