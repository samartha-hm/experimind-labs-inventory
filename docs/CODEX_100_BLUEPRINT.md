# CODEX 100/100 COMPLETION BLUEPRINT — NEXAINVENTORY ERP

## Objective
Upgrade `experimind-labs-inventory` from 78/100 to 100/100 across Repository Hygiene, Architecture, Domain Completeness, Storefront Integration, Security, and Automated Testing.

## Workstream 1: Repository Hygiene & Duplicate File Resolution (CRITICAL)
1. Inspect all 20 duplicate `* (1)*` files in the repository root:
   - `.cursorignore (1)`, `.gitignore (1)`, `Dockerfile (1)`, `README (1).md`, `bun (1).lock`, `docker-compose (1).yml`, `ecosystem (1).config.cjs`, `eslint (1).config.js`, `index (1).html`, `metadata (1).json`, `nginx-experimind (1).conf`, `package (1).json`, `package-lock (1).json`, `paymentQR (1).jpeg`, `server (1).ts`, `setup (1).bat`, `setup (1).ps1`, `tsconfig (1).json`, `vite (1).config.ts`, `vitest (1).config.ts`.
2. For each pair, compare the canonical file and the `(1)` file. If the `(1)` file contains newer valid code/documentation, merge it into the canonical file.
3. Delete all `* (1)*` files from git tracking.
4. Inspect `old web page/`. Archive any needed reference docs into `docs/legacy/` or remove `old web page/` completely so no dead code remains in the root.
5. Standardize on a single package manager lockfile (keep `package-lock.json` or `bun.lock` consistently across root and `apps/storefront`) and update `.gitignore` to block `*\ (1)*`.

## Workstream 2: Backend Modularization & Security Hardening
1. Refactor `server.ts` so it acts as a clean bootstrap file while moving domain logic into modular files under `src/server/` (e.g., `routes/`, `services/`, `middleware/`, `validators/`).
2. Add startup environment variable validation using Zod (`src/server/config/env.ts`) with safe defaults for development/test.
3. Move `paymentQR.jpeg` out of the repo root into `public/assets/payment-qr.jpeg` and add dynamic UPI payment string generation (`upi://pay?pa=...&pn=Experimind%20Labs&am=...&cu=INR`) for invoices and storefront checkout.
4. Remove hardcoded raw AWS EC2 IP addresses from code/configs and replace with environment variables (`PUBLIC_ERP_URL`, `PUBLIC_SHOP_URL`).

## Workstream 3: Experimind Labs Full Product Portfolio & Lab Asset Loans
1. Expand project and BOM templates beyond Prastuti so the seed data, project readiness monitor, and BOM engine natively support all 5 Experimind Labs flagship lines:
   - **Prastuti** (Grades 8–10 NCERT Science & Math Demonstration Kits — class-wise deliverables)
   - **Portable STEM Lab (PSL)** (Multi-rack modular school STEM lab installation & rack-level BOM)
   - **Anubhav** (Hands-on STEM, AI & Robotics Kits)
   - **Geo-Magic** (Interactive Geometry Kits with QR tutorial verification)
   - **Shiksha 2.0** (Educational Robot with serial number & firmware version tracking)
2. Add/verify **R&D FabLab Equipment Check-Out / Check-In** (`LabLoan` workflow) for interns and engineers borrowing tools, 3D printers, oscilloscopes, and prototype boards, including overdue alerts and return condition inspection (`GOOD`, `DAMAGED`, `CALIBRATION_REQUIRED`).

## Workstream 4: ERP <-> Storefront (`apps/storefront`) Closed-Loop Sync
1. Ensure `apps/storefront` consumes real-time Available-to-Promise (`ATP = OnHand - Reserved - Quarantined`) from the ERP API.
2. Ensure storefront checkout orders automatically create reserved Sales Orders in the ERP, appear in the WMS Pick/Pack/Dispatch queue, and deduct FIFO cost layers upon shipment.

## Workstream 5: Ledger Reconciliation & 100/100 Test Suite
1. Implement `/api/v1/audit/reconcile-ledger` to verify that every SKU's `onHand` quantity equals `SUM(StockLedger.delta)` and that active FIFO cost layers match `onHand`.
2. Expand the Vitest suite (currently 77 tests) to 100+ tests covering:
   - Ledger reconciliation invariance
   - Multi-kit BOM assembly & bottleneck calculation for PSL, Prastuti, Anubhav, Geo-Magic, and Shiksha 2.0
   - R&D Lab equipment loan check-out/return lifecycle
   - Storefront ATP reservation and order-to-dispatch flow
3. Ensure `npm test` (Vitest), type-checking (`tsc --noEmit`), linting, and production builds for both root ERP and `apps/storefront` pass with 0 errors.