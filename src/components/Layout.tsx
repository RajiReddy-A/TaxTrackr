import React, { useState } from 'react';
import {
  Archive,
  Calculator,
  CalendarClock,
  CreditCard,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { Button, Input, Label, Modal, Select, Badge } from '@/components/ui/primitives';
import { cn, formatDateDisplay } from '@/lib/format';
import { getNextFinancialYear } from '@/tax/engine/indianFY';
import type { TaxYearRecord } from '@/types/tax';

export type NavPage =
  | 'dashboard'
  | 'income'
  | 'capital-gains'
  | 'calculator'
  | 'payments'
  | 'history'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'income', label: 'Income', icon: Wallet },
  { id: 'capital-gains', label: 'Capital Gains', icon: TrendingUp },
  { id: 'calculator', label: 'Tax Calculator', icon: Calculator },
  { id: 'payments', label: 'Advance Tax Payments', icon: CreditCard },
  { id: 'history', label: 'Tax History', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface LayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  taxYears: TaxYearRecord[];
  selectedFY: string;
  onSelectFY: (fy: string) => void;
  onCreateFY: (fy: string) => Promise<void>;
  asOfDate: string;
  children: React.ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  taxYears,
  selectedFY,
  onSelectFY,
  onCreateFY,
  asOfDate,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [addYearOpen, setAddYearOpen] = useState(false);
  const [newFY, setNewFY] = useState(() => {
    const latest = taxYears[0]?.id ?? selectedFY;
    return getNextFinancialYear(latest);
  });
  const [fyError, setFyError] = useState<string | null>(null);

  const currentYearRecord = taxYears.find((t) => t.id === selectedFY);

  const handleAddFY = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(newFY.trim())) {
      setFyError('Use YYYY-YY format, e.g. 2028-29');
      return;
    }
    setFyError(null);
    await onCreateFY(newFY.trim());
    onSelectFY(newFY.trim());
    setAddYearOpen(false);
  };

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-slate-200/80">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <CalendarClock className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold tracking-tight text-slate-900">TaxTrackr</p>
          <p className="text-[11px] text-slate-500">Indian Advance Tax</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-indigo-600' : 'text-slate-400')} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200/80 p-4">
        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Local-only storage
          </div>
          <p className="mt-1 text-[11px] leading-snug text-emerald-700/90">
            Data stays in your browser IndexedDB. Export backups regularly.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <Select
                aria-label="Select Financial Year"
                value={selectedFY}
                onChange={(e) => onSelectFY(e.target.value)}
                className="w-40 py-1.5 text-xs font-semibold"
              >
                {taxYears.map((ty) => (
                  <option key={ty.id} value={ty.id}>
                    {ty.label}{ty.status === 'archived' ? ' (Archived)' : ''}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setNewFY(getNextFinancialYear(taxYears[0]?.id ?? selectedFY));
                  setAddYearOpen(true);
                }}
                title="Add another financial year"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Add FY</span>
              </Button>
              {currentYearRecord?.status === 'archived' && (
                <Badge tone="slate">Archived</Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline">As of {formatDateDisplay(asOfDate)}</span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <Modal
        open={addYearOpen}
        onClose={() => setAddYearOpen(false)}
        title="Add Financial Year"
        description="Each financial year (Apr 1 – Mar 31) maintains completely independent income, rules, and payments."
      >
        <form onSubmit={handleAddFY} className="space-y-4">
          {fyError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
              {fyError}
            </div>
          )}
          <div>
            <Label htmlFor="new-fy">Financial Year (YYYY-YY)</Label>
            <Input
              id="new-fy"
              value={newFY}
              onChange={(e) => setNewFY(e.target.value)}
              placeholder="e.g. 2028-29"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddYearOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Financial Year</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
