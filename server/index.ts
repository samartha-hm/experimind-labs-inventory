import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { Pool } from 'pg';
import dotenv from 'dotenv';
import {
  SESSION_COOKIE,
  verifyPassword,
  hashPassword,
  createSession,
  getSessionUser,
  parseCookies,
  requireAdmin
} from './auth';

dotenv.config();

const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const PORT = Number(process.env.PORT || 3100);
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

const adminGuard = requireAdmin(pool);

// ==================== HEALTH & AUTH ====================
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'connected', version: '3.0.0' });
  } catch (err) {
    res.status(503).json({ ok: false, error: String(err) });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const user = await getSessionUser(pool, req);
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [String(email).trim()]);
    const user = rows[0];
    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const { token, expiresAt } = await createSession(pool, user.id);
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Expires=${expiresAt.toUTCString()}`);
    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/auth/change-password', adminGuard, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const userObj = (req as express.Request & { user?: { id: number } }).user;
  const { rows } = await pool.query('SELECT id, password_hash FROM users WHERE id = $1', [userObj?.id]);
  if (!rows.length || !verifyPassword(String(currentPassword), rows[0].password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(String(newPassword)), rows[0].id]);
  res.json({ ok: true });
});

app.post('/api/auth/logout', async (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) await pool.query('DELETE FROM sessions WHERE token = $1', [token]).catch(() => {});
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

// ==================== BOOTSTRAP ====================
const LIFECYCLE_STAGES = [
  'Lead', 'Discovery', 'Site Survey', 'Planning', 'Quotation',
  'Approved', 'Execution', 'Ready', 'Delivered', 'Setup', 'Completed'
];

function parseLocationParts(b: Record<string, unknown>) {
  const rawLoc = typeof b.location === 'string' ? b.location.trim() : '';
  if (b.rack !== undefined || b.shelf !== undefined || b.box !== undefined) {
    return {
      rack: String(b.rack || ''),
      shelf: String(b.shelf || ''),
      box: String(b.box || '')
    };
  }
  if (!rawLoc) return { rack: '', shelf: '', box: '' };
  const parts = rawLoc.split('·').map(s => s.trim()).filter(Boolean);
  return {
    rack: parts[0] || '',
    shelf: parts[1] || '',
    box: parts.slice(2).join(' · ')
  };
}

function formatLocation(r: Record<string, unknown>): string {
  const parts = [r.rack, r.shelf, r.box]
    .map(v => String(v || '').trim())
    .filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Main Store';
}

function mapInvRow(r: Record<string, unknown>) {
  const reorder = Number(r.reorder_point ?? 5);
  const storeVisible = Boolean(r.storefront_visible);
  const storePriceVal = r.storefront_price_inr === null || r.storefront_price_inr === undefined ? null : Number(r.storefront_price_inr);
  return {
    id: `item-${r.id}`,
    sku: r.sku,
    name: r.name,
    category: r.category,
    unit: r.unit,
    description: r.description || '',
    imageUrl: r.image_url || '',
    location: formatLocation(r),
    rack: r.rack || '',
    shelf: r.shelf || '',
    box: r.box || '',
    stockVerified: Boolean(r.stock_verified),
    onHand: r.on_hand === null ? null : Number(r.on_hand),
    reserved: Number(r.reserved_qty || 0),
    minStock: reorder,
    reorderPoint: reorder,
    unitPrice: r.unit_price_inr === null || r.unit_price_inr === undefined ? null : Number(r.unit_price_inr),
    storefrontPublished: storeVisible,
    storefrontVisible: storeVisible,
    storePrice: storePriceVal,
    storefrontPrice: storePriceVal,
    assignedKit: r.assigned_kit_name || '',
    isCommon: Boolean(r.is_common),
    mpn: r.mpn || '',
    manufacturer: r.manufacturer || '',
    footprint: r.package_footprint || '',
    mountingType: r.mounting_type || 'THT',
    datasheetUrl: r.datasheet_url || '',
    isKit: Boolean(r.is_kit),
    kitTemplateId: r.kit_template_id || null
  };
}

function mapOrderRow(r: Record<string, unknown>) {
  const utr = String(r.upi_utr || '').trim();
  return {
    id: String(r.id),
    code: String(r.order_code || r.id),
    date: r.created_at ? new Date(String(r.created_at)).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
    customer: String(r.customer_name || ''),
    contact: String(r.customer_phone || r.customer_email || ''),
    email: String(r.customer_email || ''),
    phone: String(r.customer_phone || ''),
    org: String(r.organization || ''),
    address: String(r.shipping_address || ''),
    type: String(r.order_type || 'Direct Order'),
    paymentMethod: String(r.payment_method || 'UPI'),
    upiUtr: utr,
    paymentStatus: utr ? `UPI Submitted (UTR ${utr})` : 'Awaiting UPI Payment',
    status: String(r.status || 'Pending'),
    items: (r.items as unknown[]) || [],
    total: Number(r.total_inr || 0),
    stockDeducted: Boolean(r.stock_deducted)
  };
}

app.get('/api/bootstrap', async (req, res) => {
  try {
    const user = await getSessionUser(pool, req);
    const invQ = user
      ? await pool.query('SELECT * FROM inventory_items ORDER BY id ASC')
      : await pool.query('SELECT * FROM inventory_items WHERE storefront_visible = TRUE ORDER BY id ASC');
    const inventory = invQ.rows.map(mapInvRow);
    if (!user) {
      return res.json({ mode: 'public_storefront', inventory, stockLedger: [], serials: [], kits: [], projects: [], storeOrders: [], purchaseRequests: [], prepOrders: [] });
    }
    const [ledgerQ, serialQ, kitsQ, projQ, ordersQ, prQ, prepQ] = await Promise.all([
      pool.query(`SELECT l.*, i.name AS item_name FROM stock_ledger l LEFT JOIN inventory_items i ON i.sku = l.sku ORDER BY l.created_at DESC LIMIT 200`),
      pool.query(`SELECT s.*, i.name AS item_name FROM serial_numbers s LEFT JOIN inventory_items i ON i.sku = s.sku ORDER BY s.id DESC`),
      pool.query('SELECT * FROM kit_templates ORDER BY id ASC'),
      pool.query('SELECT * FROM projects ORDER BY updated_at DESC'),
      pool.query('SELECT * FROM store_orders ORDER BY created_at DESC'),
      pool.query(`SELECT pr.*, i.name AS item_name FROM purchase_requests pr LEFT JOIN inventory_items i ON i.sku = pr.sku ORDER BY pr.created_at DESC`),
      pool.query(`SELECT po.*, ii.name AS input_name, oi.name AS output_name FROM prep_orders po LEFT JOIN inventory_items ii ON ii.sku = po.input_sku LEFT JOIN inventory_items oi ON oi.sku = po.output_sku ORDER BY po.created_at DESC`)
    ]);
    res.json({
      mode: 'admin',
      inventory,
      stockLedger: ledgerQ.rows.map(r => ({
        id: `MOV-${r.id}`, ts: new Date(r.created_at).toISOString().slice(0, 16).replace('T', ' '),
        actor: r.actor, type: r.movement_type, sku: r.sku, itemName: r.item_name || r.sku,
        delta: Number(r.delta), before: Number(r.balance_before), after: Number(r.balance_after),
        ref: r.reference_code, note: r.note
      })),
      serials: serialQ.rows.map(r => ({
        id: r.id, serial: r.serial_code, sku: r.sku, itemName: r.item_name || r.sku,
        status: r.status, assignedTo: r.assigned_to, notes: r.notes,
        updatedAt: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : ''
      })),
      kits: kitsQ.rows.map(r => r.payload),
      projects: projQ.rows.map(r => {
        const stageIdx = Math.max(0, LIFECYCLE_STAGES.indexOf(r.stage));
        return {
          id: r.id, code: r.code, name: r.name, client: r.client, origin: r.origin,
          stage: r.stage, stageIndex: stageIdx,
          targetDate: r.target_date ? new Date(r.target_date).toISOString().slice(0, 10) : '',
          budgetINR: Number(r.budget_inr || 0), revenueINR: Number(r.revenue_inr || 0),
          budgetInr: Number(r.budget_inr || 0), revenueInr: Number(r.revenue_inr || 0),
          schools: r.schools || [], surveys: r.surveys || [], tasks: r.tasks || [],
          loans: r.loans || [], reservations: r.reservations || {},
          sourcingOverrides: r.sourcing_overrides || {}, expenses: r.expenses || [],
          printedStickers: Array.isArray(r.printed_stickers) ? {} : (r.printed_stickers || {})
        };
      }),
      storeOrders: ordersQ.rows.map(mapOrderRow),
      purchaseRequests: prQ.rows.map(r => ({
        id: r.id, sku: r.sku, itemName: r.item_name || r.sku, qty: Number(r.qty),
        mode: r.mode, purpose: r.purpose || '', supplier: r.supplier || '',
        estCost: Number(r.est_cost_inr || 0), status: r.status,
        createdAt: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : ''
      })),
      prepOrders: prepQ.rows.map(r => ({
        id: r.id, process: r.process, inputSku: r.input_sku, inputName: r.input_name || r.input_sku,
        inputQty: Number(r.input_qty), outputSku: r.output_sku, outputName: r.output_name || r.output_sku,
        outputQty: Number(r.output_qty), projectRef: r.project_ref || 'Internal Stock Prep',
        status: r.status, createdAt: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : ''
      }))
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ==================== INVENTORY & LOCAL IMAGE UPLOADS ====================
app.get('/api/inventory', adminGuard, async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM inventory_items ORDER BY id ASC');
  res.json(rows.map(mapInvRow));
});

app.post('/api/inventory', adminGuard, async (req, res) => {
  const b = req.body || {};
  const sku = String(b.sku || '').trim();
  const name = String(b.name || '').trim();
  if (!sku || !name) return res.status(400).json({ error: 'SKU and name are required.' });
  const loc = parseLocationParts(b);
  const reorderPoint = Number(b.minStock ?? b.reorderPoint ?? 5);
  const storeVisible = Boolean(b.storefrontPublished ?? b.storefrontVisible);
  const storePrice = b.storePrice ?? b.storefrontPrice ?? null;
  const hasInitialOnHand = b.onHand !== undefined && b.onHand !== null && b.onHand !== '';
  const initialOnHand = hasInitialOnHand ? Math.max(0, Math.floor(Number(b.onHand))) : null;
  const stockVerified = initialOnHand !== null && !Number.isNaN(initialOnHand);
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO inventory_items (
         sku, name, category, unit, description, image_url, rack, shelf, box,
         stock_verified, on_hand, reorder_point, unit_price_inr,
         storefront_visible, storefront_price_inr, assigned_kit_name, is_common,
         mpn, manufacturer, package_footprint, mounting_type, datasheet_url
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING *`,
      [
        sku, name, String(b.category || 'General').trim(), String(b.unit || 'pcs').trim(),
        String(b.description || ''), String(b.imageUrl || ''),
        loc.rack, loc.shelf, loc.box,
        stockVerified, stockVerified ? initialOnHand : null,
        Number.isNaN(reorderPoint) ? 5 : reorderPoint,
        b.unitPrice === '' || b.unitPrice === undefined ? null : b.unitPrice,
        storeVisible, storePrice === '' || storePrice === undefined ? null : storePrice,
        String(b.assignedKit || ''), Boolean(b.isCommon),
        String(b.mpn || ''), String(b.manufacturer || ''), String(b.footprint || ''),
        String(b.mountingType || 'THT'), String(b.datasheetUrl || '')
      ]
    );
    if (stockVerified && initialOnHand !== null) {
      await client.query(
        'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [sku, 'OPENING_STOCKTAKE', initialOnHand, 0, initialOnHand, 'ITEM-CREATE', 'Initial verified stock on item creation', actor]
      );
    }
    await client.query('COMMIT');
    res.status(201).json(mapInvRow(rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.put('/api/inventory/:sku', adminGuard, async (req, res) => {
  const b = req.body || {};
  const hasLoc = b.location !== undefined || b.rack !== undefined || b.shelf !== undefined || b.box !== undefined;
  const loc = parseLocationParts(b);
  const reorderVal = b.minStock ?? b.reorderPoint ?? null;
  const storeVisVal = b.storefrontPublished !== undefined ? b.storefrontPublished : b.storefrontVisible;
  const storePriceProvided = b.storePrice !== undefined || b.storefrontPrice !== undefined;
  const storePriceVal = b.storePrice !== undefined ? b.storePrice : b.storefrontPrice;
  const unitPriceProvided = b.unitPrice !== undefined;

  try {
    const { rows } = await pool.query(
      `UPDATE inventory_items
       SET name = COALESCE($2, name),
           category = COALESCE($3, category),
           unit = COALESCE($4, unit),
           description = COALESCE($5, description),
           image_url = COALESCE($6, image_url),
           rack = CASE WHEN $7::boolean THEN $8 ELSE rack END,
           shelf = CASE WHEN $7::boolean THEN $9 ELSE shelf END,
           box = CASE WHEN $7::boolean THEN $10 ELSE box END,
           reorder_point = COALESCE($11, reorder_point),
           unit_price_inr = CASE WHEN $12::boolean THEN $13::numeric ELSE unit_price_inr END,
           storefront_visible = COALESCE($14, storefront_visible),
           storefront_price_inr = CASE WHEN $15::boolean THEN $16::numeric ELSE storefront_price_inr END,
           assigned_kit_name = COALESCE($17, assigned_kit_name),
           is_common = COALESCE($18, is_common),
           mpn = COALESCE($19, mpn),
           manufacturer = COALESCE($20, manufacturer),
           package_footprint = COALESCE($21, package_footprint),
           mounting_type = COALESCE($22, mounting_type),
           datasheet_url = COALESCE($23, datasheet_url),
           updated_at = NOW()
       WHERE sku = $1 RETURNING *`,
      [
        req.params.sku,
        b.name ?? null, b.category ?? null, b.unit ?? null,
        b.description ?? null, b.imageUrl ?? null,
        hasLoc, loc.rack, loc.shelf, loc.box,
        reorderVal === null ? null : Number(reorderVal),
        unitPriceProvided, unitPriceProvided ? (b.unitPrice === '' ? null : b.unitPrice) : null,
        storeVisVal === undefined ? null : Boolean(storeVisVal),
        storePriceProvided, storePriceProvided ? (storePriceVal === '' ? null : storePriceVal) : null,
        b.assignedKit ?? null,
        b.isCommon === undefined ? null : Boolean(b.isCommon),
        b.mpn ?? null, b.manufacturer ?? null, b.footprint ?? null,
        b.mountingType ?? null, b.datasheetUrl ?? null
      ]
    );
    if (!rows.length) return res.status(404).json({ error: 'SKU not found.' });
    res.json(mapInvRow(rows[0]));
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.delete('/api/inventory/:sku', adminGuard, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM stock_ledger WHERE sku = $1', [req.params.sku]);
    await client.query('DELETE FROM serial_numbers WHERE sku = $1', [req.params.sku]);
    await client.query('DELETE FROM purchase_requests WHERE sku = $1', [req.params.sku]);
    await client.query('DELETE FROM prep_orders WHERE input_sku = $1 OR output_sku = $1', [req.params.sku]);
    const r = await client.query('DELETE FROM inventory_items WHERE sku = $1', [req.params.sku]);
    if (!r.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'SKU not found.' }); }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.post('/api/inventory/import', adminGuard, async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ error: 'Provide an items array.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let imported = 0;
    for (const it of items) {
      if (!it.sku || !it.name) continue;
      const loc = parseLocationParts(it);
      await client.query(
        `INSERT INTO inventory_items (sku, name, category, unit, description, image_url, rack, shelf, box)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (sku) DO UPDATE SET
           name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit,
           description = EXCLUDED.description, image_url = COALESCE(NULLIF(EXCLUDED.image_url, ''), inventory_items.image_url),
           rack = EXCLUDED.rack, shelf = EXCLUDED.shelf, box = EXCLUDED.box, updated_at = NOW()`,
        [it.sku, it.name, it.category || 'General', it.unit || 'pcs', it.description || '', it.imageUrl || '', loc.rack, loc.shelf, loc.box]
      );
      imported++;
    }
    await client.query('COMMIT');
    res.json({ ok: true, imported });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// Atomic row-locked stock movement
app.post('/api/inventory/movements', adminGuard, async (req, res) => {
  const b = req.body || {};
  const sku = b.sku;
  const movementType = b.movementType || b.type || 'ADJUSTMENT';
  const delta = Number(b.delta);
  const referenceCode = b.referenceCode || b.ref || '';
  const note = b.note || '';
  if (!sku || Number.isNaN(delta)) return res.status(400).json({ error: 'Valid SKU and numeric delta are required.' });
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT name, on_hand FROM inventory_items WHERE sku = $1 FOR UPDATE', [sku]);
    if (!cur.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'SKU not found.' }); }
    const before = cur.rows[0].on_hand ?? 0;
    const after = before + delta;
    if (after < 0) { await client.query('ROLLBACK'); return res.status(400).json({ error: `Insufficient stock for movement (have ${before}, requested delta ${delta}).` }); }
    await client.query('UPDATE inventory_items SET on_hand = $1, stock_verified = TRUE, updated_at = NOW() WHERE sku = $2', [after, sku]);
    const mov = await client.query(
      'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [sku, movementType, delta, before, after, referenceCode, note, actor]
    );
    await client.query('COMMIT');
    const r = mov.rows[0];
    res.status(201).json({
      id: `MOV-${r.id}`, ts: new Date(r.created_at).toISOString().slice(0, 16).replace('T', ' '),
      actor: r.actor, type: r.movement_type, sku: r.sku, itemName: cur.rows[0].name || r.sku,
      delta: Number(r.delta), before: Number(r.balance_before), after: Number(r.balance_after),
      ref: r.reference_code, note: r.note, onHand: after
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// ==================== PURCHASE REQUESTS & IN-HOUSE PREP ====================
app.post('/api/purchase-requests', adminGuard, async (req, res) => {
  const b = req.body || {};
  if (!b.sku || !b.qty) return res.status(400).json({ error: 'SKU and quantity are required.' });
  const id = b.id || `PR-${Date.now()}`;
  try {
    const { rows } = await pool.query(
      `INSERT INTO purchase_requests (id, sku, qty, mode, purpose, supplier, est_cost_inr, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [id, b.sku, Number(b.qty), b.mode || 'Project-Specific', b.purpose || '', b.supplier || '', Number(b.estCost || 0), b.status || 'Pending Approval']
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.post('/api/purchase-requests/:id/approve', adminGuard, async (req, res) => {
  const { rows } = await pool.query('UPDATE purchase_requests SET status = $2 WHERE id = $1 RETURNING *', [req.params.id, 'Approved']);
  if (!rows.length) return res.status(404).json({ error: 'Purchase Request not found.' });
  res.json(rows[0]);
});

app.post('/api/purchase-requests/:id/receive', adminGuard, async (req, res) => {
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prQ = await client.query('SELECT * FROM purchase_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!prQ.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Purchase Request not found.' }); }
    const pr = prQ.rows[0];
    if (pr.status === 'Received') { await client.query('ROLLBACK'); return res.json(pr); }
    const invQ = await client.query('SELECT on_hand FROM inventory_items WHERE sku = $1 FOR UPDATE', [pr.sku]);
    if (!invQ.rows.length) throw new Error(`SKU ${pr.sku} not found.`);
    const before = invQ.rows[0].on_hand ?? 0;
    const after = before + Number(pr.qty);
    await client.query('UPDATE inventory_items SET on_hand = $1, stock_verified = TRUE, updated_at = NOW() WHERE sku = $2', [after, pr.sku]);
    await client.query(
      'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [pr.sku, 'GOODS_RECEIPT', Number(pr.qty), before, after, pr.id, `Received from ${pr.supplier || 'Supplier'}`, actor]
    );
    const upd = await client.query('UPDATE purchase_requests SET status = $2 WHERE id = $1 RETURNING *', [pr.id, 'Received']);
    await client.query('COMMIT');
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.post('/api/prep-orders', adminGuard, async (req, res) => {
  const b = req.body || {};
  if (!b.process || !b.inputSku || !b.outputSku) return res.status(400).json({ error: 'Process, input SKU, and output SKU are required.' });
  const id = b.id || `PREP-${Date.now()}`;
  try {
    const { rows } = await pool.query(
      `INSERT INTO prep_orders (id, process, input_sku, input_qty, output_sku, output_qty, project_ref, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [id, b.process, b.inputSku, Number(b.inputQty || 1), b.outputSku, Number(b.outputQty || 1), b.projectRef || 'Internal Stock Prep', b.status || 'Planned']
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.post('/api/prep-orders/:id/complete', adminGuard, async (req, res) => {
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const poQ = await client.query('SELECT * FROM prep_orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!poQ.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Prep order not found.' }); }
    const po = poQ.rows[0];
    if (po.status === 'Completed') { await client.query('ROLLBACK'); return res.json(po); }
    const inQ = await client.query('SELECT on_hand FROM inventory_items WHERE sku = $1 FOR UPDATE', [po.input_sku]);
    if (!inQ.rows.length) throw new Error(`Input SKU ${po.input_sku} not found.`);
    const inBefore = inQ.rows[0].on_hand ?? 0;
    const inAfter = inBefore - Number(po.input_qty);
    if (inAfter < 0) throw new Error(`Insufficient input stock for ${po.input_sku} (have ${inBefore}, need ${po.input_qty}).`);
    await client.query('UPDATE inventory_items SET on_hand = $1, stock_verified = TRUE, updated_at = NOW() WHERE sku = $2', [inAfter, po.input_sku]);
    await client.query(
      'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [po.input_sku, 'PREP_CONSUMPTION', -Number(po.input_qty), inBefore, inAfter, po.id, `${po.process} input consumed`, actor]
    );
    const outQ = await client.query('SELECT on_hand FROM inventory_items WHERE sku = $1 FOR UPDATE', [po.output_sku]);
    if (!outQ.rows.length) throw new Error(`Output SKU ${po.output_sku} not found.`);
    const outBefore = outQ.rows[0].on_hand ?? 0;
    const outAfter = outBefore + Number(po.output_qty);
    await client.query('UPDATE inventory_items SET on_hand = $1, stock_verified = TRUE, updated_at = NOW() WHERE sku = $2', [outAfter, po.output_sku]);
    await client.query(
      'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [po.output_sku, 'PREP_OUTPUT', Number(po.output_qty), outBefore, outAfter, po.id, `${po.process} finished stock added`, actor]
    );
    const upd = await client.query('UPDATE prep_orders SET status = $2 WHERE id = $1 RETURNING *', [po.id, 'Completed']);
    await client.query('COMMIT');
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// Local disk image upload (PNG/JPEG/WebP data URL -> /uploads/<uuid>.<ext>)
app.post('/api/uploads/image', adminGuard, async (req, res) => {
  const { dataUrl } = req.body || {};
  const match = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are supported.' });
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) return res.status(413).json({ error: 'Image exceeds 5 MB limit.' });
  const fileName = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buf);
  res.status(201).json({ url: `/uploads/${fileName}` });
});

// ==================== SERIAL NUMBERS ====================
app.get('/api/serials', adminGuard, async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM serial_numbers ORDER BY id DESC');
  res.json(rows);
});

app.post('/api/serials', adminGuard, async (req, res) => {
  const { serial, sku, status, assignedTo, notes } = req.body || {};
  if (!serial || !sku) return res.status(400).json({ error: 'Serial code and SKU are required.' });
  try {
    const { rows } = await pool.query(
      'INSERT INTO serial_numbers (serial_code, sku, status, assigned_to, notes) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [serial, sku, status || 'In Stock', assignedTo || '', notes || '']
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.patch('/api/serials/:id', adminGuard, async (req, res) => {
  const { status, assignedTo, notes } = req.body || {};
  const { rows } = await pool.query(
    'UPDATE serial_numbers SET status = COALESCE($2, status), assigned_to = COALESCE($3, assigned_to), notes = COALESCE($4, notes) WHERE serial_code = $1 OR CAST(id AS TEXT) = $1 RETURNING *',
    [req.params.id, status, assignedTo, notes]
  );
  if (!rows.length) return res.status(404).json({ error: 'Serial not found.' });
  res.json(rows[0]);
});

// ==================== KITS & PROJECTS ====================
app.get('/api/kits', adminGuard, async (_req, res) => {
  const { rows } = await pool.query('SELECT payload FROM kit_templates ORDER BY id ASC');
  res.json(rows.map(r => r.payload));
});

app.put('/api/kits/:id', adminGuard, async (req, res) => {
  const payload = req.body || {};
  const { rows } = await pool.query(
    `INSERT INTO kit_templates (id, name, category, payload) VALUES ($1,$2,$3,$4)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, payload = EXCLUDED.payload, updated_at = NOW()
     RETURNING payload`,
    [req.params.id, payload.name || req.params.id, payload.category || 'STEM Kit', JSON.stringify(payload)]
  );
  res.json(rows[0].payload);
});

app.get('/api/projects', adminGuard, async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM projects ORDER BY updated_at DESC');
  res.json(rows);
});

app.put('/api/projects/:id', adminGuard, async (req, res) => {
  const b = req.body || {};
  const stageName = b.stage || LIFECYCLE_STAGES[Number(b.stageIndex ?? 0)] || 'Lead';
  const budget = Number(b.budgetINR ?? b.budgetInr ?? 0);
  const revenue = Number(b.revenueINR ?? b.revenueInr ?? 0);
  const { rows } = await pool.query(
    `INSERT INTO projects (id, code, name, client, origin, stage, target_date, budget_inr, revenue_inr, schools, surveys, tasks, loans, reservations, sourcing_overrides, expenses, printed_stickers)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name, client = EXCLUDED.client, origin = EXCLUDED.origin, stage = EXCLUDED.stage,
       target_date = EXCLUDED.target_date, budget_inr = EXCLUDED.budget_inr, revenue_inr = EXCLUDED.revenue_inr,
       schools = EXCLUDED.schools, surveys = EXCLUDED.surveys, tasks = EXCLUDED.tasks,
       loans = EXCLUDED.loans, reservations = EXCLUDED.reservations,
       sourcing_overrides = EXCLUDED.sourcing_overrides, expenses = EXCLUDED.expenses,
       printed_stickers = EXCLUDED.printed_stickers, updated_at = NOW()
     RETURNING *`,
    [
      req.params.id, b.code || req.params.id, b.name || 'Untitled Project', b.client || 'Internal',
      b.origin || 'Customer', stageName, b.targetDate || null,
      budget, revenue,
      JSON.stringify(b.schools || []), JSON.stringify(b.surveys || []), JSON.stringify(b.tasks || []),
      JSON.stringify(b.loans || []), JSON.stringify(b.reservations || {}),
      JSON.stringify(b.sourcingOverrides || {}), JSON.stringify(b.expenses || []),
      JSON.stringify(b.printedStickers || {})
    ]
  );
  res.json(rows[0]);
});

// ==================== PUBLIC STOREFRONT & ADMIN QUEUE ====================
app.get('/api/store/catalog', async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM inventory_items WHERE storefront_visible = TRUE ORDER BY id ASC');
  res.json(rows.map(mapInvRow));
});

app.get('/api/store/orders', adminGuard, async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM store_orders ORDER BY created_at DESC');
  res.json(rows.map(mapOrderRow));
});

app.get('/api/store/orders/track', async (req, res) => {
  const code = String(req.query.code || '').trim();
  if (!code) return res.status(400).json({ error: 'Order code is required.' });
  const { rows } = await pool.query(
    'SELECT id, order_code, status, upi_utr, total_inr, created_at FROM store_orders WHERE UPPER(order_code) = UPPER($1) OR UPPER(id) = UPPER($1) LIMIT 1',
    [code]
  );
  if (!rows.length) return res.status(404).json({ error: 'Order not found.' });
  const r = rows[0];
  res.json({
    id: r.order_code || r.id,
    status: r.status,
    total: Number(r.total_inr || 0),
    paymentStatus: r.upi_utr ? `UPI Submitted (UTR ${r.upi_utr})` : 'Awaiting UPI Payment'
  });
});

// Public checkout / quote submission (no admin login required)
app.post('/api/store/orders', async (req, res) => {
  const b = req.body || {};
  if (!b.customer || !Array.isArray(b.items) || !b.items.length) {
    return res.status(400).json({ error: 'Customer name and at least one item are required.' });
  }
  const id = b.id || `ord-${Date.now()}`;
  const code = b.code || b.id || `ORD-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
  try {
    const { rows } = await pool.query(
      `INSERT INTO store_orders (id, order_code, customer_name, customer_email, customer_phone, organization, shipping_address, order_type, payment_method, upi_utr, status, items, total_inr)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [
        id, code, b.customer, b.email || '', b.phone || b.contact || '', b.org || '', b.address || '',
        b.type || 'Direct Order', b.paymentMethod || 'UPI', b.upiUtr || '',
        b.status || 'Pending', JSON.stringify(b.items), Number(b.total || 0)
      ]
    );
    res.status(201).json(mapOrderRow(rows[0]));
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.post('/api/store/orders/:id/utr', async (req, res) => {
  const utr = String(req.body?.utr || '').trim();
  if (!utr) return res.status(400).json({ error: 'UTR reference is required.' });
  const { rows } = await pool.query(
    'UPDATE store_orders SET upi_utr = $2, updated_at = NOW() WHERE id = $1 OR order_code = $1 RETURNING *',
    [req.params.id, utr]
  );
  if (!rows.length) return res.status(404).json({ error: 'Order not found.' });
  res.json(mapOrderRow(rows[0]));
});

// Admin order status transition with atomic stock deduction on Dispatch
app.post('/api/store/orders/:id/status', adminGuard, async (req, res) => {
  const { status } = req.body || {};
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ordQ = await client.query('SELECT * FROM store_orders WHERE id = $1 OR order_code = $1 FOR UPDATE', [req.params.id]);
    if (!ordQ.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Order not found.' }); }
    const ord = ordQ.rows[0];
    let deducted = Boolean(ord.stock_deducted);
    if (status === 'Dispatched' && !deducted) {
      const items: Array<{ sku: string; qty: number }> = ord.items || [];
      for (const line of items) {
        const cur = await client.query('SELECT on_hand FROM inventory_items WHERE sku = $1 FOR UPDATE', [line.sku]);
        if (!cur.rows.length) throw new Error(`SKU ${line.sku} not found.`);
        const before = cur.rows[0].on_hand ?? 0;
        const after = before - Number(line.qty);
        if (after < 0) throw new Error(`Insufficient stock for ${line.sku} (have ${before}, need ${line.qty}).`);
        await client.query('UPDATE inventory_items SET on_hand = $1, stock_verified = TRUE, updated_at = NOW() WHERE sku = $2', [after, line.sku]);
        await client.query(
          'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [line.sku, 'STORE_DISPATCH', -Number(line.qty), before, after, ord.order_code, `Storefront order ${ord.order_code} dispatched`, actor]
        );
      }
      deducted = true;
    }
    const upd = await client.query(
      'UPDATE store_orders SET status = $2, stock_deducted = $3, updated_at = NOW() WHERE id = $1 RETURNING *',
      [ord.id, status, deducted]
    );
    await client.query('COMMIT');
    res.json(mapOrderRow(upd.rows[0]));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// Serve Frontend SPA (never cache HTML shell so UI updates apply immediately)
app.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/' || req.path.endsWith('.html'))) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
  next();
});
app.use(express.static(path.join(process.cwd(), 'public')));
app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(process.cwd(), 'public/index.html'));
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Experimind Labs Platform v3 running at http://127.0.0.1:${PORT}`);
});
