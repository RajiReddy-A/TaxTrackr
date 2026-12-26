import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import { App } from '@/App';

beforeAll(() => {
  // jsdom lacks ResizeObserver required by Recharts ResponsiveContainer
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('TaxTrackr App end-to-end UI & persistence', () => {
  it('loads sample data, records a December payment, persists across remount, switches FYs, and shows audit & history', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    // 1. Wait for initial empty dashboard
    await screen.findByText(/FY 2026-27 Dashboard/i);

    // 2. Load sample data
    await user.click(screen.getAllByRole('button', { name: /Load Sample Data/i })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/₹67,600/)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/₹32,000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₹2,000/).length).toBeGreaterThan(0);

    // 3. Open December instalment "Mark as Paid" modal and record ₹10,000
    const decHeading = screen.getByText('December 15');
    const decCard = decHeading.closest('div.flex.flex-col.transition-shadow')!;
    const markBtn = within(decCard as HTMLElement).getByRole('button', { name: /Mark as Paid/i });
    await user.click(markBtn);

    const amountInput = await screen.findByLabelText(/Amount Paid/i);
    await user.clear(amountInput);
    await user.type(amountInput, '10000');
    await user.type(screen.getByLabelText(/Challan Number/i), 'TEST-DEC-001');
    await user.click(screen.getByRole('button', { name: /Confirm Payment/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/₹42,000/).length).toBeGreaterThan(0);
    });

    // 4. Unmount & remount to simulate browser reload persistence from IndexedDB
    unmount();
    render(<App />);
    await screen.findByText(/FY 2026-27 Dashboard/i);
    await waitFor(() => {
      expect(screen.getAllByText(/₹42,000/).length).toBeGreaterThan(0);
    });

    // 5. Switch to FY 2025-26 (Archived) and verify isolation
    const fySelect = screen.getByLabelText(/Select Financial Year/i);
    await user.selectOptions(fySelect, '2025-26');
    await screen.findByText(/FY 2025-26 Dashboard/i);
    expect(screen.queryByText(/TEST-DEC-001/)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹42,000/)).not.toBeInTheDocument();

    // Switch back to FY 2026-27
    await user.selectOptions(fySelect, '2026-27');
    await screen.findByText(/FY 2026-27 Dashboard/i);

    // 6. Tax Calculator expandable breakdown + statutory interest
    await user.click(screen.getByRole('button', { name: /^Tax Calculator$/i }));
    await screen.findByText(/Tax Calculation Breakdown/i);
    await user.click(screen.getByText('Equity LTCG'));
    expect(screen.getByText(/minus annual ₹1,25,000 exemption/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Section 424/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Section 425/i).length).toBeGreaterThan(0);

    // 7. Advance Tax Payments & Audit Log
    await user.click(screen.getByRole('button', { name: /^Advance Tax Payments$/i }));
    await screen.findByText(/TEST-DEC-001/);
    await user.click(screen.getByRole('button', { name: /Audit Log/i }));
    expect(screen.getByText(/Payment Audit Trail/i)).toBeInTheDocument();

    // 8. Tax History snapshots
    await user.click(screen.getByRole('button', { name: /^Tax History$/i }));
    await screen.findByText(/FY 2025-26 — Snapshot v1/i);

    // 9. Settings confirms salary income is NOT requested
    await user.click(screen.getByRole('button', { name: /^Settings$/i }));
    await screen.findByText(/Tax Profile & Settings/i);
    expect(screen.queryByLabelText(/^Salary Income/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Salary TDS Credit/i)).toBeInTheDocument();
  });
});
