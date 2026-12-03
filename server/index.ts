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
function mapInvRow(r: Record<string, unknown>) {
  return {
    sku: r.sku,
    name: r.name,
    category: r.category,
    unit: r.unit,
    description: r.description || '',
    imageUrl: r.image_url || '',
    rack: r.rack || '',
    shelf: r.shelf || '',
    box: r.box || '',
    stockVerified: Boolean(r.stock_verified),
    onHand: r.on_hand === null ? null : Number(r.on_hand),
    reserved: Number(r.reserved_qty || 0),
    reorderPoint: Number(r.reorder_point || 5),
    unitPrice: r.unit_price_inr === null ? null : Number(r.unit_price_inr),
    storefrontVisible: Boolean(r.storefront_visible),
    storefrontPrice: r.storefront_price_inr === null ? null : Number(r.storefront_price_inr),
    isKit: Boolean(r.is_kit),
    kitTemplateId: r.kit_template_id || null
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
      return res.json({ mode: 'public_storefront', inventory, stockLedger: [], serials: [], kits: [], projects: [], storeOrders: [] });
    }
    const [ledgerQ, serialQ, kitsQ, projQ, ordersQ] = await Promise.all([
      pool.query(`SELECT l.*, i.name AS item_name FROM stock_ledger l LEFT JOIN inventory_items i ON i.sku = l.sku ORDER BY l.created_at DESC LIMIT 200`),
      pool.query('SELECT * FROM serial_numbers ORDER BY id DESC'),
      pool.query('SELECT * FROM kit_templates ORDER BY id ASC'),
      pool.query('SELECT * FROM projects ORDER BY updated_at DESC'),
      pool.query('SELECT * FROM store_orders ORDER BY created_at DESC')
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
        id: r.id, serial: r.serial_code, sku: r.sku, status: r.status, assignedTo: r.assigned_to, notes: r.notes
      })),
      kits: kitsQ.rows.map(r => r.payload),
      projects: projQ.rows.map(r => ({
        id: r.id, code: r.code, name: r.name, client: r.client, origin: r.origin, stage: r.stage,
        targetDate: r.target_date ? new Date(r.target_date).toISOString().slice(0, 10) : '',
        budgetInr: Number(r.budget_inr || 0), revenueInr: Number(r.revenue_inr || 0),
        schools: r.schools || [], surveys: r.surveys || [], tasks: r.tasks || [],
        loans: r.loans || [], reservations: r.reservations || {},
        sourcingOverrides: r.sourcing_overrides || {}, expenses: r.expenses || [],
        printedStickers: r.printed_stickers || []
      })),
      storeOrders: ordersQ.rows.map(r => ({
        id: r.id, code: r.order_code, customer: r.customer_name, email: r.customer_email,
        phone: r.customer_phone, org: r.organization, address: r.shipping_address,
        type: r.order_type, paymentMethod: r.payment_method, upiUtr: r.upi_utr,
        status: r.status, items: r.items || [], total: Number(r.total_inr || 0),
        stockDeducted: Boolean(r.stock_deducted)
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
  if (!b.sku || !b.name) return res.status(400).json({ error: 'SKU and name are required.' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO inventory_items (sku, name, category, unit, description, image_url, rack, shelf, box, reorder_point, unit_price_inr, storefront_visible, storefront_price_inr)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [b.sku, b.name, b.category || 'General', b.unit || 'pcs', b.description || '', b.imageUrl || '', b.rack || '', b.shelf || '', b.box || '', Number(b.reorderPoint ?? 5), b.unitPrice ?? null, Boolean(b.storefrontVisible), b.storefrontPrice ?? null]
    );
    res.status(201).json(mapInvRow(rows[0]));
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.put('/api/inventory/:sku', adminGuard, async (req, res) => {
  const b = req.body || {};
  try {
    const { rows } = await pool.query(
      `UPDATE inventory_items
       SET name = COALESCE($2, name), category = COALESCE($3, category), unit = COALESCE($4, unit),
           description = COALESCE($5, description), image_url = COALESCE($6, image_url),
           rack = COALESCE($7, rack), shelf = COALESCE($8, shelf), box = COALESCE($9, box),
           reorder_point = COALESCE($10, reorder_point), unit_price_inr = COALESCE($11, unit_price_inr),
           storefront_visible = COALESCE($12, storefront_visible), storefront_price_inr = COALESCE($13, storefront_price_inr),
           updated_at = NOW()
       WHERE sku = $1 RETURNING *`,
      [req.params.sku, b.name, b.category, b.unit, b.description, b.imageUrl, b.rack, b.shelf, b.box, b.reorderPoint, b.unitPrice, b.storefrontVisible, b.storefrontPrice]
    );
    if (!rows.length) return res.status(404).json({ error: 'SKU not found.' });
    res.json(mapInvRow(rows[0]));
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

app.delete('/api/inventory/:sku', adminGuard, async (req, res) => {
  try {
    const r = await pool.query('DELETE FROM inventory_items WHERE sku = $1', [req.params.sku]);
    if (!r.rowCount) return res.status(404).json({ error: 'SKU not found.' });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: String(err) });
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
      await client.query(
        `INSERT INTO inventory_items (sku, name, category, unit, description, image_url, rack, shelf, box)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (sku) DO UPDATE SET
           name = EXCLUDED.name, category = EXCLUDED.category, unit = EXCLUDED.unit,
           description = EXCLUDED.description, image_url = COALESCE(NULLIF(EXCLUDED.image_url, ''), inventory_items.image_url),
           rack = EXCLUDED.rack, shelf = EXCLUDED.shelf, box = EXCLUDED.box, updated_at = NOW()`,
        [it.sku, it.name, it.category || 'General', it.unit || 'pcs', it.description || '', it.imageUrl || '', it.rack || '', it.shelf || '', it.box || '']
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
  const { sku, movementType, delta, referenceCode, note } = req.body || {};
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT on_hand FROM inventory_items WHERE sku = $1 FOR UPDATE', [sku]);
    if (!cur.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'SKU not found.' }); }
    const before = cur.rows[0].on_hand ?? 0;
    const after = before + Number(delta);
    if (after < 0) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Insufficient stock for movement.' }); }
    await client.query('UPDATE inventory_items SET on_hand = $1, stock_verified = TRUE, updated_at = NOW() WHERE sku = $2', [after, sku]);
    const mov = await client.query(
      'INSERT INTO stock_ledger (sku, movement_type, delta, balance_before, balance_after, reference_code, note, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [sku, movementType || 'ADJUSTMENT', Number(delta), before, after, referenceCode || '', note || '', actor]
    );
    await client.query('COMMIT');
    res.status(201).json(mov.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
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
    'UPDATE serial_numbers SET status = COALESCE($2, status), assigned_to = COALESCE($3, assigned_to), notes = COALESCE($4, notes) WHERE id = $1 RETURNING *',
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
      b.origin || 'Customer', b.stage || 'Lead', b.targetDate || null,
      Number(b.budgetInr || 0), Number(b.revenueInr || 0),
      JSON.stringify(b.schools || []), JSON.stringify(b.surveys || []), JSON.stringify(b.tasks || []),
      JSON.stringify(b.loans || []), JSON.stringify(b.reservations || {}),
      JSON.stringify(b.sourcingOverrides || {}), JSON.stringify(b.expenses || []),
      JSON.stringify(b.printedStickers || [])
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
  res.json(rows);
});

// Public checkout / quote submission (no admin login required)
app.post('/api/store/orders', async (req, res) => {
  const b = req.body || {};
  if (!b.customer || !Array.isArray(b.items) || !b.items.length) {
    return res.status(400).json({ error: 'Customer name and at least one item are required.' });
  }
  const id = b.id || `ord-${Date.now()}`;
  const code = b.code || `ORD-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
  try {
    const { rows } = await pool.query(
      `INSERT INTO store_orders (id, order_code, customer_name, customer_email, customer_phone, organization, shipping_address, order_type, payment_method, upi_utr, status, items, total_inr)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [
        id, code, b.customer, b.email || '', b.phone || '', b.org || '', b.address || '',
        b.type || 'Direct Order', b.paymentMethod || 'UPI', b.upiUtr || '',
        b.status || 'Pending Review', JSON.stringify(b.items), Number(b.total || 0)
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});

// Admin order status transition with atomic stock deduction on Dispatch
app.post('/api/store/orders/:id/status', adminGuard, async (req, res) => {
  const { status } = req.body || {};
  const actor = (req as express.Request & { user?: { name: string } }).user?.name || 'Admin';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ordQ = await client.query('SELECT * FROM store_orders WHERE id = $1 FOR UPDATE', [req.params.id]);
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
      [req.params.id, status, deducted]
    );
    await client.query('COMMIT');
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: String(err) });
  } finally {
    client.release();
  }
});

// Serve Frontend SPA
app.use(express.static(path.join(process.cwd(), 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(process.cwd(), 'public/index.html')));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Experimind Labs Platform v3 running at http://127.0.0.1:${PORT}`);
});
