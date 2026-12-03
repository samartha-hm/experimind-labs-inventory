import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import dotenv from 'dotenv';
import { hashPassword } from './auth';

dotenv.config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      out.push(cur.trim()); cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

async function seed() {
  // 1. Default Admin user (idempotent)
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@experimindlabs.com';
  const adminPass = process.env.ADMIN_PASSWORD || 'changeme-experimind-2026';
  await pool.query(
    `INSERT INTO users (email, name, role, password_hash)
     VALUES ($1, 'Samartha Admin', 'ADMIN', $2)
     ON CONFLICT (email) DO NOTHING`,
    [adminEmail, hashPassword(adminPass)]
  );

  // 2. Seed all 322 real items from data/Assets.csv (default Pending Stocktake: on_hand=NULL, stock_verified=FALSE)
  const csvPath = path.join(process.cwd(), 'data/Assets.csv');
  const lines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter(Boolean);
  const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
  const col = (row: string[], ...names: string[]) => {
    for (const n of names) {
      const idx = headers.findIndex(h => h.includes(n));
      if (idx !== -1 && row[idx]) return row[idx];
    }
    return '';
  };

  let count = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const sku = col(cols, 'asset id', 'sku') || `EL-${i}`;
    const name = col(cols, 'asset name', 'name') || `Item ${sku}`;
    const category = col(cols, 'category') || 'General';
    const description = col(cols, 'description');
    const imageUrl = col(cols, 'image', 'photo', 'url');
    const rack = col(cols, 'rack');
    const shelf = col(cols, 'shelf');
    const box = col(cols, 'box');
    await pool.query(
      `INSERT INTO inventory_items (sku, name, category, description, image_url, rack, shelf, box, stock_verified, on_hand)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE,NULL)
       ON CONFLICT (sku) DO UPDATE SET
         name = EXCLUDED.name, category = EXCLUDED.category, description = EXCLUDED.description,
         image_url = COALESCE(NULLIF(EXCLUDED.image_url, ''), inventory_items.image_url),
         rack = EXCLUDED.rack, shelf = EXCLUDED.shelf, box = EXCLUDED.box`,
      [sku, name, category, description, imageUrl, rack, shelf, box]
    );
    count++;
  }
  console.log(`Seeded admin (${adminEmail}) + ${count} real Experimind Labs items (Pending Stocktake).`);
  await pool.end();
}

seed().catch(err => { console.error(err); process.exit(1); });
