# NEXAINVENTORY ERP — 100/100 ENTERPRISE UI/UX SPECIFICATION

## Strict Global UI Rules (MANDATORY)
1. **BANNED UNSTYLED ELEMENTS:** Never use raw `<details>`, `<summary>`, `<fieldset>`, `<legend>`, or classless `<button>`, `<input>`, `<select>`, or `<table>` elements.
2. **Design System & Palette:** Match the existing NexaInventory dark-slate glassmorphism aesthetic (`bg-slate-900/80`, `border-slate-800`, `text-slate-100`, `text-slate-400` muted text, `indigo-600` / `emerald-600` / `amber-500` / `rose-600` accents, `rounded-xl` / `rounded-2xl` cards, `lucide-react` icons).
3. **Auto-Load Data on Mount:** Every panel and queue MUST fetch its data automatically in `useEffect` on mount (with loading state and manual Refresh button)—never hide primary workflows inside collapsed `<details>` tags.
4. **Preserve Test Selectors & Accessibility:** Keep all existing button labels, `aria-label`s, `role="alert"`, `role="status"`, and form field `name` attributes intact so all 755 Vitest tests continue to pass.

---

## Component 1: `src/features/projects/LabLoans.tsx` (R&D FabLab Custody Desk)
Replace the 36-line `<details>` block with a full-featured **R&D FabLab Tool & Prototype Custody Desk** card suite:
1. **Header & 4 KPI Summary Cards:**
   - Title with `Wrench` / `Cpu` icon ("R&D FabLab Tool & Prototype Custody"), subtitle, and "Refresh" button.
   - 4 KPI Cards: **Active Loans**, **Overdue Returns** (rose highlight if > 0), **Awaiting Inspection Clearance** (`DAMAGED` / `CALIBRATION_REQUIRED` count, amber highlight), **Returned in Good Condition**.
2. **Styled Check-Out Form Bar (`bg-slate-900/90 border border-slate-800 rounded-xl p-4`):**
   - Responsive grid with styled labels and dark inputs (`bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-indigo-500`):
     - Catalog Item (`select[name="itemId"]`, `aria-label="Catalog item"`)
     - Asset Tag (`input[name="assetTag"]`, placeholder `e.g. FAB-OSC-01`)
     - Borrower (`input[name="borrower"]`, placeholder `Intern / Engineer name`)
     - Department (`input[name="department"]`, placeholder `Robotics / Electronics / Mechanical`)
     - Due Date (`input[type="date"][name="dueDate"]`)
     - Primary Indigo Submit Button (`Check out` with `PlusCircle` icon).
3. **Search & Filter Bar:**
   - Filter pills (`All`, `Active`, `Overdue`, `Needs Clearance`, `Returned`) + text search by asset tag, borrower, or tool name.
4. **Custody Table / Cards:**
   - Styled table/list showing Asset Tag badge (`font-mono bg-slate-800 px-2.5 py-1 rounded`), Tool Name, Borrower & Department, Checked Out Date & Due Date, Status Badge (`Overdue` in pulsing rose badge, `Active` in indigo, `GOOD` in emerald, `DAMAGED` in rose, `CALIBRATION_REQUIRED` in amber).
   - Styled inline Check-In controls (`select[name="condition"][aria-label="Return condition"]` + emerald `Check in` button) and amber `Clear after inspection` button for managers/admins.

---

## Component 2: `src/features/sales/components/StorefrontQueue.tsx` (WMS Fulfillment Pipeline)
Replace the 31-line `<details>` block with an auto-loading **Storefront Pick, Pack & Dispatch Pipeline**:
1. **Auto-Load on Mount:** Call `refresh()` inside `useEffect(() => { void refresh(); }, [])`.
2. **Header & Stage Summary Counters:**
   - Header ("Storefront Order Fulfillment Queue") with live order count badge and styled `Refresh queue` button (`RefreshCw` icon).
   - 3 Stage Counter Pills: **1. Ready to Pick (`confirmed`)**, **2. Picking in Progress (`picking`)**, **3. Packed & Ready for Dispatch (`packed`)**.
3. **Order Fulfillment Cards (3-Column Pipeline or Rich Cards):**
   - Each `WEB-*` order card (`bg-slate-900/90 border border-slate-800 rounded-xl p-4`) shows:
     - Order Number (`font-mono text-indigo-400 font-bold`), current stage badge (`confirmed` / `picking` / `packed`), and visual 3-step progress bar.
     - Line items list with SKU badge (`font-mono text-xs bg-slate-800 px-2 py-0.5 rounded`), item name, and remaining quantity badge (`× N`).
     - Styled primary action button:
       - `confirmed` → Indigo button: `Start picking`
       - `picking` → Amber/Blue button: `Confirm packed`
       - `packed` → Emerald button: `Dispatch`

---

## Component 3: `src/features/compliance/components/LedgerAuditPanel.tsx` (Governance & Ledger Integrity Center)
Replace the 29-line bare section with an enterprise **Governance & Double-Entry Ledger Reconciliation Center**:
1. **Hero Control Banner (`bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-slate-800 rounded-2xl p-6`):**
   - Shield/Audit icon, title (`Governance / Audit`), description of the 3-way invariant check (`On-Hand Quantity == SUM(StockLedger) == SUM(Released FIFO Lots) + Paired Warehouse Transfers`), and styled primary button (`Verify Ledger Integrity` / `Checking ledger...`).
2. **4 Invariant KPI Cards (when report is loaded):**
   - **SKUs Audited** (`report.itemsChecked`)
   - **Discrepancies Found** (`report.discrepancies.length` — emerald if 0, rose if > 0)
   - **Double-Entry Status** (`VERIFIED` / `DRIFT DETECTED`)
   - **FIFO Cost Layer Sync** (`100% Matched` / `Action Required`)
3. **Status Banner & Styled Discrepancy Table:**
   - Keep `<p role="status">{report.itemsChecked} items checked. {report.discrepancies.length} discrepancies.</p>` inside a styled emerald (if 0 discrepancies) or rose (if > 0) alert banner.
   - Style the discrepancy table with proper dark card borders, header styling (`bg-slate-950 text-slate-400 text-xs uppercase tracking-wider px-4 py-3`), row hover states, monospace SKU badges, and red highlight pills on mismatched numbers.

---

## Component 4: `src/features/projects/ProjectPortfolioManagerTab.tsx` (Product Line BOM & Readiness UI)
1. **Create Project Modal Styling:**
   - Style the **Product line** (`select`) and **Catalog BOM assembly** (`select`) fields using the exact same dark modal field classes (`w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:border-indigo-500`) and product line badges (`Prastuti`, `Portable STEM Lab (PSL)`, `Anubhav`, `Geo-Magic`, `Shiksha 2.0 Robot`).
2. **Product-Line Readiness Evidence Checklist Card:**
   - Replace the unstyled `<fieldset>` with a styled dark card (`bg-slate-900/90 border border-slate-800 rounded-xl p-4 mb-4`).
   - Show a header with the Product Line badge and completion count (e.g., `3 / 4 Checks Verified`).
   - Render each check in `portfolioChecks[selectedProject.productLine]` as a clean row with a status icon (`CheckCircle2` in emerald when filled, `CircleDashed` in amber when empty), check label, and a styled dark input (`bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500`).

---

## Component 5: `apps/storefront/src/components/UpiPaymentLink.tsx` (Storefront UPI Payment Widget)
Upgrade the plain `<a>Pay by UPI</a>` link into a polished **Instant UPI Payment Badge / Button**:
- Keep the exact `<a>` element with `href={href}` and text `Pay by UPI` (so existing tests/links work), styled as an emerald/indigo button badge (`inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition`) alongside a collapsible/modal QR preview (`/assets/payment-qr.jpeg`) and formatted INR amount.