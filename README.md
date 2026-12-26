# TaxTrackr — Indian Advance Tax Calculator & Tax-Year Tracker

A local-first web application for calculating, tracking, and archiving personal advance tax payments in India across financial years, built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Dexie.js (IndexedDB)**, **Recharts**, **Zod**, and **`date-fns`**.

> **Privacy:** All financial data is stored locally in your browser's IndexedDB. No accounts, no backend, no analytics, and no external data transmission. Use **Tax History → Backup** to export JSON or AES-GCM encrypted backups regularly, since clearing browser data removes local storage.

---

## Setup & Execution

```bash
npm install
npm test        # Run all Vitest unit & IndexedDB persistence tests
npm run build   # Type-check with TypeScript and build production bundle
npm run dev     # Start local Vite dev server
```

Click **Load Sample Data** on the Dashboard or Settings page to explore a pre-filled FY 2026-27 portfolio (STCG ₹2,50,000, LTCG ₹85,000, Dividends ₹20,000, Savings ₹25,000, FD ₹5,000, Q1/Q2 payments) alongside an archived FY 2025-26 snapshot.

---

## Architecture

```text
src/
├── types/tax.ts               # Domain types (future multi-user ready via userId)
├── tax/
│   ├── rules/                 # Version-controlled, effective-dated tax law configs
│   │   ├── fy2025-26.ts       # Income-tax Act, 1961 (Finance Act, 2025)
│   │   ├── fy2026-27.ts       # Income-tax Act, 2025 (effective Apr 1, 2026)
│   │   └── fy2027-28.ts       # Provisional baseline (subject to Finance Act, 2027)
│   └── engine/                # Pure TypeScript calculation engine (zero React)
│       ├── indianFY.ts        # Indian FY (Apr 1 – Mar 31) & due-date helpers
│       ├── capitalGains.ts    # Classification, STT rule, loss set-off, ₹1.25L exemption
│       ├── slabTax.ts         # New/Old slabs, Sec 156/87A rebate, surcharge + relief
│       ├── instalments.ts     # 15/45/75/100% cumulative targets & statuses
│       ├── interest.ts        # Sec 424/234B & Sec 425/234C + Sec 425(4) relief
│       └── computeTax.ts      # Orchestrated calculation + expandable breakdown
├── validation/schemas.ts      # Zod form & backup import validation
├── db/
│   ├── database.ts            # Dexie.js schema (working layer + immutable snapshots)
│   └── repository.ts          # CRUD, payment audit logs, archive/reopen, backup import
├── lib/
│   ├── crypto.ts              # Web Crypto PBKDF2 + AES-GCM encrypted backups
│   └── format.ts              # INR formatting, CSV generator, download helpers
├── data/sampleData.ts         # Optional sample FY 2026-27 & FY 2025-26 seed data
├── components/                # Reusable UI primitives, Layout, PaymentModal
└── pages/                     # Dashboard, Income, Capital Gains, Calculator, Payments, History, Settings
```

---

## Tax Calculation Methodology

Salary income is **intentionally excluded** (already subject to employer TDS). Instead, TaxTrackr models incremental non-salary income using either:
- **Marginal Slab Rate mode (default: 30%):** applies the selected marginal slab rate directly to slab-taxed non-salary income (dividends, savings interest, FD interest, intraday speculative profit, debt MF post-April 2023, short-term gold/other).
- **Full Slab mode:** applies New or Old regime slabs with Section 156/87A rebate (never applied to special capital gains), surcharge tiers (capped at 15% on equity capital gains & dividends), marginal relief, and 4% Health & Education Cess.

### Sequence
1. **Trading charges:** In `net_of_charges` mode, charges are not deducted twice. In `before_charges` mode, eligible transfer expenses are deducted from capital gains while **STT is excluded** from capital gains transfer expenses. Intraday charges (including STT) remain deductible as speculative business expenses.
2. **Capital gains classification:** Asset-category driven (`listed_equity`, `equity_mf`, `equity_etf`, `debt_mf` with pre/post Apr 1, 2023 rule, `gold_other`, `other_capital_asset`).
3. **Set-off rules:** STCL offsets STCG first (highest tax rate first), then LTCG; LTCL offsets LTCG only (never STCG). Unabsorbed losses are surfaced for carry-forward.
4. **Annual ₹1.25L equity LTCG exemption:** Applied once across aggregate qualifying Section 198/112A gains for the entire FY — never per transaction and never to gold, debt funds, or property.
5. **FD interest & intraday trading:** Subtracts `previouslyReportedAccrued` to prevent double counting; intraday turnover is informational only and never taxed as profit.
6. **Cess, surcharge & TDS credits:** Surcharge (15% cap on equity CG & dividends) and 4% cess are computed, then TDS/TCS/salary TDS/other credits are deducted **exactly once**.
7. **Section 404 / 208 threshold & senior exemption:** Advance tax is mandatory when net liability ≥ ₹10,000 (exempt for resident senior citizens 60+ without business income).
8. **Cumulative instalments (Section 408 / 211):** June 15 (15%), Sept 15 (45%), Dec 15 (75%), Mar 15 (100%). Additional payable is always `max(0, requiredCumulative - paidEarlier)`.
9. **Statutory interest (Sections 424 & 425 / 234B & 234C):**
   - **Section 425 / 234C (deferment):** 1%/month on ₹100-floored shortfall for 3 months (Jun/Sep/Dec) and 1 month (Mar), with 12% (Jun) and 36% (Sep) safe-harbour tolerances.
   - **Section 425(4) timing relief:** Shortfalls attributable to capital gains or non-deemed dividends realised *after* an instalment due date are relieved when caught up in subsequent instalments or by March 31.
   - **Section 424 / 234B (default):** 1%/month from April 1 following the FY when advance tax paid by March 31 is < 90% of assessed tax.

---

## Tax-Law Assumptions & Source References

### Official Sources
1. Income Tax Department — Advance Tax instalments (Section 408): https://wmstatic-prd.incometaxindia.gov.in/web/guest/w/section-408-6
2. Income Tax Department — Tax Payments FAQ: https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tax-payments-faq
3. Income Tax Department — Computation of Tax for Individuals: https://wm.incometaxindia.gov.in/w/computation-of-tax-for-individual-1
4. Income-tax Act, 2025 (effective April 1, 2026) — Sections 156, 196, 197, 198, 404, 405, 408, 424, 425.

### Known Assumptions & Edge Cases
- **Marginal slab vs full return:** Because salary income is intentionally omitted, surcharge thresholds (₹50L / ₹1Cr / ₹2Cr / ₹5Cr) and Section 156/87A rebates in `full_slabs` mode reflect only entered non-salary income. An incremental estimate is not a substitute for filing a complete ITR.
- **Unexhausted basic exemption limit:** When total regular income is below the basic exemption limit, adjustment against special-rate equity CG is not auto-split in `marginal_rate` mode.
- **FY 2027-28:** Uses FY 2026-27 rules as a provisional baseline pending enactment of Finance Act, 2027.
- **Deferment relief rounding & mixed income:** Relief removes `postDueDateTax * cumulativePct` attributable to post-due-date capital gains / non-deemed dividends when subsequent catch-up payments satisfy the statutory condition by March 31. Complex intra-year loss-then-gain sequencing should be cross-checked with your CA before ITR filing.
- **Refunds:** Excess advance tax paid is shown as an estimated refund only; actual refunds depend on ITR filing and CPC processing.
