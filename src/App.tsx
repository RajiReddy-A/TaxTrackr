import { useCallback, useEffect, useMemo, useState } from 'react';
import { Layout, type NavPage } from '@/components/Layout';
import { PaymentModal } from '@/components/PaymentModal';
import { Alert } from '@/components/ui/primitives';
import { loadSampleData } from '@/data/sampleData';
import { taxRepository } from '@/db/repository';
import { computeTaxLiability } from '@/tax/engine/computeTax';
import { getCurrentFinancialYear, todayISO } from '@/tax/engine/indianFY';
import { getTaxRulesForFY } from '@/tax/rules';
import { CapitalGainsPage } from '@/pages/CapitalGainsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { IncomePage } from '@/pages/IncomePage';
import { PaymentsPage } from '@/pages/PaymentsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { TaxCalculatorPage } from '@/pages/TaxCalculatorPage';
import { TaxHistoryPage } from '@/pages/TaxHistoryPage';
import type {
  AdvanceTaxPayment,
  InstalmentCode,
  InstalmentScheduleItem,
  PaymentAuditLog,
  TaxYearDataBundle,
  TaxYearRecord,
  YearEndSnapshot,
} from '@/types/tax';

export function App() {
  const asOfDate = useMemo(() => todayISO(), []);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedFY, setSelectedFY] = useState<string>(() => getCurrentFinancialYear());
  const [taxYears, setTaxYears] = useState<TaxYearRecord[]>([]);
  const [bundle, setBundle] = useState<TaxYearDataBundle | null>(null);
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>([]);
  const [snapshots, setSnapshots] = useState<YearEndSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Payment modal state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [modalInstalment, setModalInstalment] = useState<InstalmentCode>('jun');
  const [modalAmount, setModalAmount] = useState(0);
  const [modalHistorical, setModalHistorical] = useState(false);
  const [editingPayment, setEditingPayment] = useState<AdvanceTaxPayment | null>(null);

  const showNotice = useCallback((msg?: string) => {
    if (!msg) return;
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 5000);
  }, []);

  const refreshAll = useCallback(
    async (fy = selectedFY, notice?: string) => {
      // Ensure standard financial years exist on first launch
      await taxRepository.ensureTaxYear('2025-26');
      await taxRepository.ensureTaxYear('2026-27');
      await taxRepository.ensureTaxYear('2027-28');
      await taxRepository.ensureTaxYear(fy);

      const [years, data, logs, snaps] = await Promise.all([
        taxRepository.listTaxYears(),
        taxRepository.getTaxYearBundle(fy),
        taxRepository.getPaymentAuditLogs(fy),
        taxRepository.getSnapshots(),
      ]);

      setTaxYears(years);
      setBundle(data);
      setAuditLogs(logs);
      setSnapshots(snaps);
      setLoading(false);
      showNotice(notice);
    },
    [selectedFY, showNotice]
  );

  useEffect(() => {
    void refreshAll(selectedFY);
  }, [selectedFY, refreshAll]);

  const rules = useMemo(() => getTaxRulesForFY(selectedFY), [selectedFY]);
  const calc = useMemo(() => {
    if (!bundle) return null;
    return computeTaxLiability(bundle, rules, asOfDate);
  }, [bundle, rules, asOfDate]);

  const openMarkPaid = (inst?: InstalmentScheduleItem) => {
    setEditingPayment(null);
    if (inst) {
      setModalInstalment(inst.code);
      setModalAmount(inst.additionalRequired);
      setModalHistorical(inst.status === 'payment_not_recorded');
    } else {
      const current = calc?.instalments.find((i) => i.isCurrent) ?? calc?.instalments[0];
      setModalInstalment(current?.code ?? 'jun');
      setModalAmount(current?.additionalRequired ?? 0);
      setModalHistorical(false);
    }
    setPaymentModalOpen(true);
  };

  const openEditPayment = (payment: AdvanceTaxPayment) => {
    setEditingPayment(payment);
    setModalInstalment(payment.instalmentCode);
    setModalAmount(payment.amount);
    setModalHistorical(Boolean(payment.isHistoricalEntry));
    setPaymentModalOpen(true);
  };

  const handleSavePayment = async (payload: {
    instalmentCode: InstalmentCode;
    amount: number;
    paymentDate: string;
    challanNumber?: string;
    bsrCode?: string;
    paymentReference?: string;
    notes?: string;
    isHistoricalEntry?: boolean;
    reason?: string;
  }) => {
    if (editingPayment) {
      await taxRepository.updatePayment(
        editingPayment.id,
        {
          instalmentCode: payload.instalmentCode,
          amount: payload.amount,
          paymentDate: payload.paymentDate,
          challanNumber: payload.challanNumber,
          bsrCode: payload.bsrCode,
          paymentReference: payload.paymentReference,
          notes: payload.notes,
          isHistoricalEntry: payload.isHistoricalEntry,
        },
        payload.reason
      );
      await refreshAll(selectedFY, 'Payment updated and recorded in audit trail.');
    } else {
      await taxRepository.recordPayment({
        financialYear: selectedFY,
        instalmentCode: payload.instalmentCode,
        amount: payload.amount,
        paymentDate: payload.paymentDate,
        challanNumber: payload.challanNumber,
        bsrCode: payload.bsrCode,
        paymentReference: payload.paymentReference,
        notes: payload.notes,
        isHistoricalEntry: payload.isHistoricalEntry,
      });
      await refreshAll(selectedFY, 'Advance tax payment saved to IndexedDB. Remaining balance recalculated.');
    }
  };

  const handleLoadSample = async () => {
    await loadSampleData(taxRepository);
    await refreshAll('2026-27', 'Sample FY 2026-27 data and archived FY 2025-26 snapshot loaded.');
    setSelectedFY('2026-27');
  };

  if (loading || !bundle || !calc) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading TaxTrackr local database...
      </div>
    );
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      taxYears={taxYears}
      selectedFY={selectedFY}
      onSelectFY={setSelectedFY}
      onCreateFY={async (fy) => {
        await taxRepository.ensureTaxYear(fy);
        await refreshAll(fy, `Created FY ${fy}.`);
      }}
      asOfDate={asOfDate}
    >
      {toast && (
        <div className="no-print mb-4">
          <Alert tone="indigo">{toast}</Alert>
        </div>
      )}

      {activePage === 'dashboard' && (
        <DashboardPage
          bundle={bundle}
          calc={calc}
          asOfDate={asOfDate}
          onNavigate={setActivePage}
          onMarkPaid={openMarkPaid}
          onLoadSample={handleLoadSample}
        />
      )}

      {activePage === 'capital-gains' && (
        <CapitalGainsPage
          bundle={bundle}
          calc={calc}
          repo={taxRepository}
          onChanged={(note) => refreshAll(selectedFY, note)}
        />
      )}

      {activePage === 'income' && (
        <IncomePage
          bundle={bundle}
          repo={taxRepository}
          onChanged={(note) => refreshAll(selectedFY, note)}
        />
      )}

      {activePage === 'calculator' && (
        <TaxCalculatorPage bundle={bundle} calc={calc} />
      )}

      {activePage === 'payments' && (
        <PaymentsPage
          bundle={bundle}
          calc={calc}
          auditLogs={auditLogs}
          repo={taxRepository}
          onAddPayment={openMarkPaid}
          onEditPayment={openEditPayment}
          onChanged={(note) => refreshAll(selectedFY, note)}
        />
      )}

      {activePage === 'history' && (
        <TaxHistoryPage
          bundle={bundle}
          calc={calc}
          taxYears={taxYears}
          snapshots={snapshots}
          repo={taxRepository}
          onSelectFY={(fy) => {
            setSelectedFY(fy);
            setActivePage('dashboard');
          }}
          onChanged={(note) => refreshAll(selectedFY, note)}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          bundle={bundle}
          repo={taxRepository}
          onChanged={(note) => refreshAll(selectedFY, note)}
          onLoadSample={handleLoadSample}
        />
      )}

      <PaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        financialYear={selectedFY}
        defaultInstalment={modalInstalment}
        defaultAmount={modalAmount}
        isHistoricalDefault={modalHistorical}
        editingPayment={editingPayment}
        onSave={handleSavePayment}
      />
    </Layout>
  );
}

export default App;
