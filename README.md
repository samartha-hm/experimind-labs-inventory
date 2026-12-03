# Experimind Labs Platform (v3.0 — Production Local-First)

Strictly focused 3-module platform for **Experimind Labs**:
1. **Inventory Management** — 322 real items (`data/Assets.csv`), Grid/Table views with photos, local `/uploads` image storage, ISO Code128-B + QR Model 2 printable labels, USB & Camera Barcode/QR scanner, Serial Numbers, Bulk CSV Import/Export, and immutable row-locked PostgreSQL `stock_ledger`.
2. **Project Management** — Dynamic Kit / Prastuti Builder (confirmed Science vs. Math & Universal Crate rules), Multi-School Quantity & Crate Engine, Cross-Project Stock Conflict Detector, Sourcing Matrix, 3-Tier Sticker Print Hub, Versioned Site Surveys, Tasks, 6-Check Packing QC, Delivery/Setup, Workshop Loans, and Budget/Revenue/Expense Tracker.
3. **Customer Storefront & Admin Queue** — Public storefront reading from the exact same Inventory stock truth, UPI QR (`experimindlabs@upi`) + UTR checkout, Bulk Quote requests, and atomic stock deduction on Admin dispatch.

## Quick Start (3 Steps)

### 1. Start PostgreSQL 17
```bash
cp .env.example .env
docker compose up -d
```
*(Or point `DATABASE_URL` in `.env` to your existing local PostgreSQL 17.5 instance and run `npm run db:init`.)*

### 2. Install, Seed 322 Real Items & Default Admin
```bash
npm install
npm run db:seed
```
Default Admin login: `admin@experimindlabs.com` / password from `ADMIN_PASSWORD` in `.env`.

### 3. Run the Platform & Tests
```bash
npm test
npm run dev
```
Open **http://127.0.0.1:3100** — the header status indicator will automatically show **PostgreSQL Live**. Click **Admin Sign In** to unlock Operations write endpoints while keeping Customer Storefront public.
