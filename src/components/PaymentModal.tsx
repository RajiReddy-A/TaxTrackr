import React, { useEffect, useState } from 'react';
import { Button, Input, Label, Modal, Select, Textarea } from '@/components/ui/primitives';
import { todayISO } from '@/tax/engine/indianFY';
import { advanceTaxPaymentSchema } from '@/validation/schemas';
import type { AdvanceTaxPayment, InstalmentCode } from '@/types/tax';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  financialYear: string;
  defaultInstalment: InstalmentCode;
  defaultAmount: number;
  isHistoricalDefault?: boolean;
  editingPayment?: AdvanceTaxPayment | null;
  onSave: (payload: {
    instalmentCode: InstalmentCode;
    amount: number;
    paymentDate: string;
    challanNumber?: string;
    bsrCode?: string;
    paymentReference?: string;
    notes?: string;
    isHistoricalEntry?: boolean;
    reason?: string;
  }) => Promise<void>;
}

export function PaymentModal({
  open,
  onClose,
  financialYear,
  defaultInstalment,
  defaultAmount,
  isHistoricalDefault = false,
  editingPayment,
  onSave,
}: PaymentModalProps) {
  const [instalmentCode, setInstalmentCode] = useState<InstalmentCode>(defaultInstalment);
  const [amount, setAmount] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(todayISO());
  const [challanNumber, setChallanNumber] = useState('');
  const [bsrCode, setBsrCode] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [isHistoricalEntry, setIsHistoricalEntry] = useState(isHistoricalDefault);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingPayment) {
      setInstalmentCode(editingPayment.instalmentCode);
      setAmount(String(editingPayment.amount));
      setPaymentDate(editingPayment.paymentDate);
      setChallanNumber(editingPayment.challanNumber ?? '');
      setBsrCode(editingPayment.bsrCode ?? '');
      setPaymentReference(editingPayment.paymentReference ?? '');
      setNotes(editingPayment.notes ?? '');
      setIsHistoricalEntry(Boolean(editingPayment.isHistoricalEntry));
      setReason('');
    } else {
      setInstalmentCode(defaultInstalment);
      setAmount(defaultAmount > 0 ? String(Math.round(defaultAmount)) : '');
      setPaymentDate(todayISO());
      setChallanNumber('');
      setBsrCode('');
      setPaymentReference('');
      setNotes('');
      setIsHistoricalEntry(isHistoricalDefault);
      setReason('');
    }
    setError(null);
  }, [open, editingPayment, defaultInstalment, defaultAmount, isHistoricalDefault]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = advanceTaxPaymentSchema.safeParse({
      instalmentCode,
      amount: Number(amount),
      paymentDate,
      challanNumber: challanNumber || undefined,
      bsrCode: bsrCode || undefined,
      paymentReference: paymentReference || undefined,
      notes: notes || undefined,
      isHistoricalEntry,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid payment details');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...parsed.data,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPayment ? 'Edit Advance Tax Payment' : 'Record Advance Tax Payment'}
      description={`FY ${financialYear} — Saved persistently in local IndexedDB with audit trail.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="pay-inst">Instalment</Label>
            <Select
              id="pay-inst"
              value={instalmentCode}
              onChange={(e) => setInstalmentCode(e.target.value as InstalmentCode)}
            >
              <option value="jun">June 15 (15%)</option>
              <option value="sep">September 15 (45% cum.)</option>
              <option value="dec">December 15 (75% cum.)</option>
              <option value="mar">March 15 (100% cum.)</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="pay-amount">Amount Paid (₹)</Label>
            <Input
              id="pay-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 14000"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="pay-date">Actual Payment Date</Label>
            <Input
              id="pay-date"
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="pay-challan">Challan Number (optional)</Label>
            <Input
              id="pay-challan"
              value={challanNumber}
              onChange={(e) => setChallanNumber(e.target.value)}
              placeholder="e.g. 26091401189"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="pay-bsr">BSR Code (optional)</Label>
            <Input
              id="pay-bsr"
              value={bsrCode}
              onChange={(e) => setBsrCode(e.target.value)}
              placeholder="e.g. 0240018"
            />
          </div>
          <div>
            <Label htmlFor="pay-ref">Payment Reference (optional)</Label>
            <Input
              id="pay-ref"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="e.g. UPI / NetBanking ref"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="pay-notes">Notes (optional)</Label>
          <Textarea
            id="pay-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any notes about this payment"
          />
        </div>

        {editingPayment && (
          <div>
            <Label htmlFor="pay-reason">Reason for edit (recorded in audit log)</Label>
            <Input
              id="pay-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Corrected challan amount"
            />
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={isHistoricalEntry}
            onChange={(e) => setIsHistoricalEntry(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          This is a historical payment made earlier (auto-subtracted from future instalments)
        </label>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="emerald" disabled={saving}>
            {saving ? 'Saving...' : editingPayment ? 'Save Changes' : 'Confirm Payment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
