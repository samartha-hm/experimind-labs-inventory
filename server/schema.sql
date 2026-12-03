-- Experimind Labs Platform v3 — PostgreSQL 17 Schema
-- Strictly 3 Modules: Inventory Management, Project Management, Customer Storefront

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ADMIN',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id SERIAL PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  unit TEXT NOT NULL DEFAULT 'pcs',
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  rack TEXT DEFAULT '',
  shelf TEXT DEFAULT '',
  box TEXT DEFAULT '',
  stock_verified BOOLEAN NOT NULL DEFAULT FALSE,
  on_hand INTEGER,
  reserved_qty INTEGER NOT NULL DEFAULT 0,
  reorder_point INTEGER NOT NULL DEFAULT 5,
  unit_price_inr NUMERIC(12,2),
  storefront_visible BOOLEAN NOT NULL DEFAULT FALSE,
  storefront_price_inr NUMERIC(12,2),
  storefront_slug TEXT,
  is_kit BOOLEAN NOT NULL DEFAULT FALSE,
  kit_template_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_non_negative_stock CHECK (on_hand IS NULL OR on_hand >= 0),
  CONSTRAINT chk_non_negative_reserved CHECK (reserved_qty >= 0)
);

CREATE TABLE IF NOT EXISTS stock_ledger (
  id BIGSERIAL PRIMARY KEY,
  sku TEXT NOT NULL REFERENCES inventory_items(sku) ON UPDATE CASCADE,
  movement_type TEXT NOT NULL,
  delta INTEGER NOT NULL,
  balance_before INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_code TEXT DEFAULT '',
  note TEXT DEFAULT '',
  actor TEXT NOT NULL DEFAULT 'Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS serial_numbers (
  id SERIAL PRIMARY KEY,
  serial_code TEXT UNIQUE NOT NULL,
  sku TEXT NOT NULL REFERENCES inventory_items(sku) ON UPDATE CASCADE,
  status TEXT NOT NULL DEFAULT 'In Stock',
  assigned_to TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kit_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'STEM Kit',
  grade_band TEXT DEFAULT '',
  subject TEXT DEFAULT '',
  crate_type TEXT DEFAULT 'Standard',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  client TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'Customer',
  stage TEXT NOT NULL DEFAULT 'Lead',
  target_date DATE,
  budget_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  revenue_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  schools JSONB NOT NULL DEFAULT '[]'::jsonb,
  surveys JSONB NOT NULL DEFAULT '[]'::jsonb,
  tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  loans JSONB NOT NULL DEFAULT '[]'::jsonb,
  reservations JSONB NOT NULL DEFAULT '{}'::jsonb,
  sourcing_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  expenses JSONB NOT NULL DEFAULT '[]'::jsonb,
  printed_stickers JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_orders (
  id TEXT PRIMARY KEY,
  order_code TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT DEFAULT '',
  customer_phone TEXT DEFAULT '',
  organization TEXT DEFAULT '',
  shipping_address TEXT DEFAULT '',
  order_type TEXT NOT NULL DEFAULT 'Direct Order',
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  upi_utr TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending Review',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_sku ON stock_ledger(sku, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_serials_sku ON serial_numbers(sku);
CREATE INDEX IF NOT EXISTS idx_store_visible ON inventory_items(storefront_visible) WHERE storefront_visible = TRUE;
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

-- v4 Extensions: Electronics Specs, Purchase Requests & In-House Prep Orders
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS assigned_kit_name TEXT DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS mpn TEXT DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS manufacturer TEXT DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS package_footprint TEXT DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS mounting_type TEXT DEFAULT 'THT';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS datasheet_url TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS purchase_requests (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL REFERENCES inventory_items(sku) ON UPDATE CASCADE,
  qty INTEGER NOT NULL CHECK (qty > 0),
  mode TEXT NOT NULL DEFAULT 'Project-Specific',
  purpose TEXT DEFAULT '',
  supplier TEXT DEFAULT '',
  est_cost_inr NUMERIC(12,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending Approval',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prep_orders (
  id TEXT PRIMARY KEY,
  process TEXT NOT NULL,
  input_sku TEXT NOT NULL REFERENCES inventory_items(sku) ON UPDATE CASCADE,
  input_qty INTEGER NOT NULL CHECK (input_qty > 0),
  output_sku TEXT NOT NULL REFERENCES inventory_items(sku) ON UPDATE CASCADE,
  output_qty INTEGER NOT NULL CHECK (output_qty > 0),
  project_ref TEXT DEFAULT 'Internal Stock Prep',
  status TEXT NOT NULL DEFAULT 'Planned',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
