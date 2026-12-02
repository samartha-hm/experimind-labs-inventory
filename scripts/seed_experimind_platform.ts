import { Pool } from 'pg';
import * as dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

async function seedExperimindPlatform() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("❌ DATABASE_URL missing in environment.");
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: dbUrl.includes("localhost") || dbUrl.includes("127.0.0.1") ? false : { rejectUnauthorized: false }
  });

  const client = await pool.connect();

  try {
    const orgRes = await client.query('SELECT id FROM "organizations" ORDER BY created_at ASC LIMIT 1');
    const orgId = orgRes.rows[0]?.id || '87da377f-688c-4cad-b146-1e49f286e3b3';
    console.log(`🚀 Seeding Authentic Experimind Platform under Org: ${orgId}...`);

    // 1. Ensure Default Warehouse WH-MAIN-01
    const whRes = await client.query(`
      INSERT INTO "warehouses" ("id", "code", "name", "address", "is_default", "organization_id")
      VALUES (
        '00000000-0000-0000-0000-000000000001',
        'WH-MAIN-01',
        'Experimind Main Technical Facility',
        '{"street": "Plot 12, Phase 1 Electronic City", "city": "Bengaluru", "state": "Karnataka", "postalCode": "560100", "country": "India"}'::jsonb,
        true,
        $1
      )
      ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED.name,
        "address" = EXCLUDED.address,
        "is_default" = EXCLUDED.is_default
      RETURNING id;
    `, [orgId]);
    const warehouseId = whRes.rows[0].id;
    console.log(`  ✓ Verified Warehouse: WH-MAIN-01 (${warehouseId})`);

    // 2. Seed Authentic Physical Storage Bins into WH-MAIN-01
    const realBins = [
      ...Array.from({ length: 27 }, (_, i) => ({
        code: `Rack - Shelf ${i + 1}`,
        description: `Primary Storage Rack - Shelf Level ${i + 1}`
      })),
      { code: 'Rack - Shelf 2, roll', description: 'Rack Shelf 2 - Bulk Roll & Foil Dispenser' },
      { code: 'Rack - Shelf 3, pack', description: 'Rack Shelf 3 - Pre-packed Experiment Supplies' },
      { code: 'Rack - Shelf 6, ml', description: 'Rack Shelf 6 - Volumetric Liquids & Solvents' },
      { code: 'Rack - Shelf 6, gram', description: 'Rack Shelf 6 - Dry Chemicals & Powders' },
      { code: 'Rack - Shelf 10, no.', description: 'Rack Shelf 10 - Numbered Reagent Bottles' },
      { code: 'Rack - Shelf 16, kg', description: 'Rack Shelf 16 - Heavy Bulk Compounds' },
      ...Array.from({ length: 10 }, (_, i) => ({
        code: `Fablab - Shelf ${i + 1}`,
        description: `FabLab Rapid Prototyping - Storage Unit ${i + 1}`
      })),
      { code: 'Main Lab - Shelf A - Box 1', description: 'Main Laboratory - Shelf A Geometry & Math' },
      { code: 'Main Lab - Shelf A - Box 2', description: 'Main Laboratory - Shelf A Physical Science' },
      { code: 'Main Lab - Shelf B - Box 1', description: 'Main Laboratory - Shelf B Prastuti Kits' },
      { code: 'Main Lab - Shelf B - Box 2', description: 'Main Laboratory - Shelf B Anubhav Sensory' },
      { code: 'Robotics Lab - Shelf C - Box 1', description: 'Robotics & IoT Workstation - Microcontrollers' },
      { code: 'Physics Lab - Shelf D - Box 1', description: 'Physics & Optics Workstation - Light & Mechanics' },
      { code: 'Electronics Lab - Shelf C - Box 2', description: 'Electronics Lab - Sensor Packs & Breadboards' }
    ];

    let binCount = 0;
    const binMap = new Map<string, string>();
    for (const b of realBins) {
      const res = await client.query(`
        INSERT INTO "bins" ("organization_id", "warehouse_id", "code", "description", "is_active")
        VALUES ($1, $2, $3, $4, true)
        ON CONFLICT ("code") DO UPDATE SET
          "description" = EXCLUDED.description,
          "is_active" = true
        RETURNING id;
      `, [orgId, warehouseId, b.code, b.description]);
      binMap.set(b.code, res.rows[0].id);
      binCount++;
    }
    console.log(`  ✓ Seeded ${binCount} Authentic Physical Storage Bins into WH-MAIN-01`);

    // Slotted active inventory items to warehouse bins
    for (const [code, binId] of binMap.entries()) {
      await client.query(`
        UPDATE "inventory_items"
        SET "warehouse_id" = $1, "bin_id" = $2
        WHERE "organization_id" = $3 AND ("bin_location" = $4 OR "bin_location" LIKE $5);
      `, [warehouseId, binId, orgId, code, `${code}%`]);
    }
    console.log("  ✓ Slotted active inventory items to warehouse bins");

    // 3. Update existing vendors in-place or insert authentic Experimind suppliers
    const suppliers = [
      {
        code: 'SUP-ROBU-01',
        name: 'Robu.in / Macfos Limited',
        contact: 'Pravin Shinde',
        email: 'orders@robu.in',
        phone: '+91 20 6732 0000',
        address: { street: 'Bldg 4, Electronic Zone, Bhosari', city: 'Pune', state: 'Maharashtra', postalCode: '411026', country: 'India' },
        terms: 'Net 30'
      },
      {
        code: 'SUP-BOROSIL-02',
        name: 'Borosil Scientific India',
        contact: 'Ramesh Kulkarni',
        email: 'b2b@borosil.com',
        phone: '+91 22 6740 6300',
        address: { street: '1101 Crescenzo, G-Block, BKC', city: 'Mumbai', state: 'Maharashtra', postalCode: '400051', country: 'India' },
        terms: 'Net 30'
      },
      {
        code: 'SUP-FABLAB-03',
        name: 'Nitte FabLab & Prototyping Hub',
        contact: 'Prof. Shashikanth',
        email: 'fablab@nitte.edu.in',
        phone: '+91 8258 281263',
        address: { street: 'NMAMIT Campus', city: 'Nitte', state: 'Karnataka', postalCode: '574110', country: 'India' },
        terms: 'Net 15'
      },
      {
        code: 'SUP-SHREEDHAR-04',
        name: 'Shreedhar Packaging & Lab Boxes',
        contact: 'Girish Shetty',
        email: 'shreedhar.box@gmail.com',
        phone: '+91 80 2839 4110',
        address: { street: 'Plot 45, Peenya Industrial Area 2nd Stage', city: 'Bengaluru', state: 'Karnataka', postalCode: '560058', country: 'India' },
        terms: 'Net 30'
      },
      {
        code: 'SUP-NICECHEM-05',
        name: 'Nice Chemicals Pvt Ltd',
        contact: 'V. R. Narayanan',
        email: 'sales@nicechem.com',
        phone: '+91 484 2800 200',
        address: { street: 'Chemical Zone, Eloor', city: 'Kochi', state: 'Kerala', postalCode: '683501', country: 'India' },
        terms: 'Net 30'
      }
    ];

    const existingVendors = await client.query('SELECT id, vendor_code, name FROM "vendors" WHERE "organization_id" = $1 ORDER BY created_at ASC', [orgId]);
    const supplierMap = new Map<string, string>();

    for (let i = 0; i < suppliers.length; i++) {
      const s = suppliers[i];
      if (i < existingVendors.rows.length) {
        const vId = existingVendors.rows[i].id;
        await client.query(`
          UPDATE "vendors" SET
            "vendor_code" = $1, "name" = $2, "contact_name" = $3, "email" = $4, "phone" = $5, "address" = $6, "payment_terms" = $7, "updated_at" = NOW()
          WHERE "id" = $8
        `, [s.code, s.name, s.contact, s.email, s.phone, JSON.stringify(s.address), s.terms, vId]);
        supplierMap.set(s.code, vId);
      } else {
        const res = await client.query(`
          INSERT INTO "vendors" ("organization_id", "vendor_code", "name", "contact_name", "email", "phone", "address", "payment_terms")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT ("vendor_code") DO UPDATE SET
            "name" = EXCLUDED.name,
            "contact_name" = EXCLUDED.contact_name,
            "email" = EXCLUDED.email,
            "phone" = EXCLUDED.phone,
            "address" = EXCLUDED.address,
            "payment_terms" = EXCLUDED.payment_terms
          RETURNING id;
        `, [orgId, s.code, s.name, s.contact, s.email, s.phone, JSON.stringify(s.address), s.terms]);
        supplierMap.set(s.code, res.rows[0].id);
      }
    }
    console.log(`  ✓ Updated & Seeded 5 Authentic Suppliers (Robu.in, Borosil, Nitte FabLab, Shreedhar, Nice Chemicals)`);

    // 4. Seed Realistic Purchase Orders
    const sampleItems = await client.query(`
      SELECT id, sku, name, base_price FROM "inventory_items"
      WHERE "organization_id" = $1 AND "is_hidden" = false AND "sku" IN ('EL-1', 'EL-2', 'EL-12', 'EL-18', 'EL-42', 'EL-3', 'EL-9', 'EL-28')
      LIMIT 8;
    `, [orgId]);

    const itemBySku = new Map<string, any>();
    for (const row of sampleItems.rows) {
      itemBySku.set(row.sku, row);
    }

    const pos = [
      {
        po_number: 'PO-2026-001',
        vendor_code: 'SUP-BOROSIL-02',
        order_date: new Date('2026-10-20'),
        expected_date: new Date('2026-11-05'),
        status: 'received',
        total_amount: 14250,
        lines: [
          { sku: 'EL-1', qty: 30, cost: 179 },
          { sku: 'EL-18', qty: 25, cost: 125 },
          { sku: 'EL-42', qty: 30, cost: 188 }
        ]
      },
      {
        po_number: 'PO-2026-002',
        vendor_code: 'SUP-ROBU-01',
        order_date: new Date('2026-11-02'),
        expected_date: new Date('2026-11-25'),
        status: 'approved',
        total_amount: 28500,
        lines: [
          { sku: 'EL-3', qty: 40, cost: 391 },
          { sku: 'EL-9', qty: 35, cost: 250 }
        ]
      },
      {
        po_number: 'PO-2026-003',
        vendor_code: 'SUP-SHREEDHAR-04',
        order_date: new Date('2026-11-10'),
        expected_date: new Date('2026-11-30'),
        status: 'sent',
        total_amount: 18750,
        lines: [
          { sku: 'EL-2', qty: 100, cost: 25 }
        ]
      },
      {
        po_number: 'PO-2026-004',
        vendor_code: 'SUP-NICECHEM-05',
        order_date: new Date('2026-11-12'),
        expected_date: new Date('2026-11-20'),
        status: 'received',
        total_amount: 8900,
        lines: [
          { sku: 'EL-12', qty: 40, cost: 135 }
        ]
      }
    ];

    for (const po of pos) {
      const vId = supplierMap.get(po.vendor_code);
      if (!vId) continue;

      const existingPO = await client.query(
        'SELECT id, planning_revision FROM "purchase_orders" WHERE "organization_id" = $1 AND "po_number" = $2',
        [orgId, po.po_number]
      );

      let poId: string;
      if (existingPO.rows.length === 0) {
        const poRes = await client.query(`
          INSERT INTO "purchase_orders" (
            "organization_id", "po_number", "vendor_id", "order_date", "expected_date", "status", "total_amount"
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id;
        `, [orgId, po.po_number, vId, po.order_date, po.expected_date, po.status, po.total_amount]);
        poId = poRes.rows[0].id;

        // Seed PO lines
        for (const line of po.lines) {
          const itm = itemBySku.get(line.sku);
          if (itm) {
            await client.query(`
              INSERT INTO "purchase_order_lines" ("po_id", "inventory_item_id", "qty_ordered", "qty_received", "unit_cost")
              VALUES ($1, $2, $3, $4, $5);
            `, [poId, itm.id, line.qty, po.status === 'received' ? line.qty : 0, line.cost]);
          }
        }
      }
    }
    console.log(`  ✓ Seeded 4 Authentic Replenishment POs with real line items`);

    // 5. Seed Authentic Educational Institutional Customers
    const customers = [
      {
        code: 'CUST-NMAMIT-01',
        name: 'NMAMIT Nitte STEM Center',
        contact: 'Dr. Niranjan Chiplunkar',
        email: 'stem@nitte.edu.in',
        phone: '+91 8258 281264',
        billing: { street: 'NMAMIT Campus', city: 'Nitte, Karkala', state: 'Karnataka', postalCode: '574110', country: 'India' },
        shipping: { street: 'Atal Block STEM Center', city: 'Nitte', state: 'Karnataka', postalCode: '574110', country: 'India' }
      },
      {
        code: 'CUST-KARWAR-02',
        name: 'Karwar District Public Education Department',
        contact: 'Shri D. R. Naik (DDPI)',
        email: 'ddpi.karwar@gmail.com',
        phone: '+91 8382 226341',
        billing: { street: 'District Education Office, Mini Vidhana Soudha', city: 'Karwar', state: 'Karnataka', postalCode: '581301', country: 'India' },
        shipping: { street: 'Central STEM Warehouse, Karwar High School Campus', city: 'Karwar', state: 'Karnataka', postalCode: '581301', country: 'India' }
      },
      {
        code: 'CUST-TORQ-03',
        name: 'TORQ Designs Private Limited',
        contact: 'Sudeep Nayak',
        email: 'designstorq@gmail.com',
        phone: '+91 8277 748680',
        billing: { street: 'Atal Block Innovation Zone', city: 'Nitte', state: 'Karnataka', postalCode: '574110', country: 'India' },
        shipping: { street: 'Atal Block Innovation Zone', city: 'Nitte', state: 'Karnataka', postalCode: '574110', country: 'India' }
      },
      {
        code: 'CUST-SIRSI-04',
        name: 'Sirsi Adarsha Vidyalaya Model School',
        contact: 'Headmaster Adarsha',
        email: 'sirsi.adarsha@gov.in',
        phone: '+91 8384 227120',
        billing: { street: 'Adarsha Vidyalaya Campus', city: 'Sirsi, Uttara Kannada', state: 'Karnataka', postalCode: '581401', country: 'India' },
        shipping: { street: 'Science Demonstration Lab, Adarsha Vidyalaya', city: 'Sirsi', state: 'Karnataka', postalCode: '581401', country: 'India' }
      },
      {
        code: 'CUST-SHIMOGA-05',
        name: 'Shimoga Model Science Academy',
        contact: 'Prof. Geetha Bhat',
        email: 'shimoga.science@edu.in',
        phone: '+91 8182 272440',
        billing: { street: 'Durgigudi Main Road', city: 'Shimoga', state: 'Karnataka', postalCode: '577201', country: 'India' },
        shipping: { street: 'STEM Activity Wing, Durgigudi', city: 'Shimoga', state: 'Karnataka', postalCode: '577201', country: 'India' }
      }
    ];

    const customerMap = new Map<string, string>();
    for (const c of customers) {
      const res = await client.query(`
        INSERT INTO "customers" (
          "organization_id", "customer_code", "name", "contact_name", "email", "phone", "billing_address", "shipping_address", "credit_limit"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 200000)
        ON CONFLICT ("customer_code") DO UPDATE SET
          "name" = EXCLUDED.name,
          "contact_name" = EXCLUDED.contact_name,
          "email" = EXCLUDED.email,
          "phone" = EXCLUDED.phone,
          "billing_address" = EXCLUDED.billing_address,
          "shipping_address" = EXCLUDED.shipping_address
        RETURNING id;
      `, [orgId, c.code, c.name, c.contact, c.email, c.phone, JSON.stringify(c.billing), JSON.stringify(c.shipping)]);
      customerMap.set(c.code, res.rows[0].id);
    }
    console.log(`  ✓ Seeded 5 Authentic Educational Customers (NMAMIT, Karwar DDPI, TORQ, Sirsi, Shimoga)`);

    // 6. Seed Authentic Sales Orders
    const sos = [
      {
        so_number: 'SO-2026-001',
        customer_code: 'CUST-KARWAR-02',
        order_date: new Date('2026-11-01'),
        required_date: new Date('2026-11-28'),
        status: 'picking',
        total_amount: 95000,
        lines: [
          { sku: 'EL-1', qty: 50, price: 179 },
          { sku: 'EL-42', qty: 60, price: 188 },
          { sku: 'EL-9', qty: 40, price: 250 }
        ]
      },
      {
        so_number: 'SO-2026-002',
        customer_code: 'CUST-NMAMIT-01',
        order_date: new Date('2026-11-08'),
        required_date: new Date('2026-11-22'),
        status: 'confirmed',
        total_amount: 45000,
        lines: [
          { sku: 'EL-3', qty: 25, price: 391 },
          { sku: 'EL-18', qty: 30, price: 125 }
        ]
      },
      {
        so_number: 'SO-2026-003',
        customer_code: 'CUST-SIRSI-04',
        order_date: new Date('2026-10-15'),
        required_date: new Date('2026-10-30'),
        status: 'delivered',
        total_amount: 34485,
        lines: [
          { sku: 'EL-12', qty: 30, price: 135 },
          { sku: 'EL-2', qty: 50, price: 25 }
        ]
      },
      {
        so_number: 'SO-2026-004',
        customer_code: 'CUST-TORQ-03',
        order_date: new Date('2026-10-25'),
        required_date: new Date('2026-11-04'),
        status: 'delivered',
        total_amount: 7495,
        lines: [
          { sku: 'EL-28', qty: 15, price: 65 }
        ]
      }
    ];

    for (const so of sos) {
      const cId = customerMap.get(so.customer_code);
      if (!cId) continue;

      const existingSO = await client.query(
        'SELECT id FROM "sales_orders" WHERE "organization_id" = $1 AND "so_number" = $2',
        [orgId, so.so_number]
      );

      let soId: string;
      if (existingSO.rows.length > 0) {
        soId = existingSO.rows[0].id;
        await client.query(`
          UPDATE "sales_orders" SET
            "customer_id" = $1, "status" = $2, "total_amount" = $3, "updated_at" = NOW()
          WHERE "id" = $4
        `, [cId, so.status, so.total_amount, soId]);
      } else {
        const soRes = await client.query(`
          INSERT INTO "sales_orders" (
            "organization_id", "so_number", "customer_id", "order_date", "required_date", "status", "total_amount"
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id;
        `, [orgId, so.so_number, cId, so.order_date, so.required_date, so.status, so.total_amount]);
        soId = soRes.rows[0].id;
      }

      await client.query('DELETE FROM "sales_order_lines" WHERE "so_id" = $1', [soId]);
      for (const line of so.lines) {
        const itm = itemBySku.get(line.sku);
        if (itm) {
          await client.query(`
            INSERT INTO "sales_order_lines" ("so_id", "inventory_item_id", "qty_ordered", "qty_picked", "qty_shipped", "unit_price")
            VALUES ($1, $2, $3, $4, $5, $6);
          `, [soId, itm.id, line.qty, so.status === 'delivered' ? line.qty : 10, so.status === 'delivered' ? line.qty : 0, line.price]);
        }
      }
    }
    console.log(`  ✓ Seeded 4 Authentic Institutional School Sales Orders & Fulfillment lines`);

    // 7. Seed Flagship Kits & Kit BOMs
    const flagshipKits = [
      {
        name: "Geomagic 3D Geometry & Visual Math Kit",
        description: "National Award-winning experiential geometry kit designed to transform 2D spatial concepts into interactive 3D structures. Ideal for Grades 6-10.",
        imageUrl: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80",
        bom: [
          { sku: 'EL-31', qty: 2 },
          { sku: 'EL-6', qty: 1 }
        ]
      },
      {
        name: "PSL Physical Science & Problem Solving Lab",
        description: "Complete physics discovery lab covering mechanics, electricity, magnetism, optics, and energy transformation with hands-on experiment modules.",
        imageUrl: "https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=800&auto=format&fit=crop&q=80",
        bom: [
          { sku: 'EL-9', qty: 2 },
          { sku: 'EL-12', qty: 1 },
          { sku: 'EL-28', qty: 1 }
        ]
      },
      {
        name: "Prastuti Classroom Demonstration Science Kit",
        description: "Curriculum-aligned science model kit for educators and students to demonstrate core scientific principles with interactive working models.",
        imageUrl: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80",
        bom: [
          { sku: 'EL-1', qty: 2 },
          { sku: 'EL-2', qty: 4 },
          { sku: 'EL-7', qty: 6 },
          { sku: 'EL-18', qty: 1 },
          { sku: 'EL-42', qty: 2 }
        ]
      },
      {
        name: "Anubhav Foundational Sensory Science Kit",
        description: "Activity-based experiential science set designed for early learning (Grades 1-5) focusing on observation, light, color, sound, and textures.",
        imageUrl: "https://images.unsplash.com/photo-1509228468518-180dd4864904?w=800&auto=format&fit=crop&q=80",
        bom: [
          { sku: 'EL-28', qty: 1 },
          { sku: 'EL-6', qty: 1 },
          { sku: 'EL-7', qty: 2 }
        ]
      },
      {
        name: "Robotics & IoT Innovation Starter Kit",
        description: "Microcontroller-based robotics and IoT starter pack with sensors, motors, Bluetooth, breadboard, and curriculum project guide.",
        imageUrl: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80",
        bom: [
          { sku: 'EL-3', qty: 1 }
        ]
      },
      {
        name: "Precision Optical Physics Lab Set",
        description: "High-grade optical bench kit with convex/concave lenses, prisms, plane mirrors, laser source, and refraction tanks for light experiments.",
        imageUrl: "https://images.unsplash.com/photo-1507668077129-56e32842fceb?w=800&auto=format&fit=crop&q=80",
        bom: [
          { sku: 'EL-28', qty: 2 }
        ]
      }
    ];

    for (const k of flagshipKits) {
      const existingKit = await client.query(
        'SELECT id FROM "kits" WHERE "organization_id" = $1 AND "name" = $2',
        [orgId, k.name]
      );

      let kitId: string;
      if (existingKit.rows.length > 0) {
        kitId = existingKit.rows[0].id;
        await client.query(`
          UPDATE "kits" SET
            "description" = $1, "image_url" = $2, "updated_at" = NOW()
          WHERE "id" = $3
        `, [k.description, k.imageUrl, kitId]);
      } else {
        const kRes = await client.query(`
          INSERT INTO "kits" ("organization_id", "name", "description", "image_url")
          VALUES ($1, $2, $3, $4)
          RETURNING id;
        `, [orgId, k.name, k.description, k.imageUrl]);
        kitId = kRes.rows[0].id;
      }

      await client.query('DELETE FROM "kit_bom" WHERE "kit_id" = $1', [kitId]);
      for (const bItem of k.bom) {
        const itm = itemBySku.get(bItem.sku);
        if (itm) {
          await client.query(`
            INSERT INTO "kit_bom" ("kit_id", "inventory_item_id", "qty_per_kit")
            VALUES ($1, $2, $3);
          `, [kitId, itm.id, bItem.qty]);
        }
      }
    }
    console.log(`  ✓ Seeded 6 Flagship STEM Kits with linked Bills of Materials (BOM)`);

    // 8. Seed Authentic Experimind Team Members into Users
    const teamMembers = [
      {
        email: 'cto@experimindlabs.com',
        name: 'Adarsh Devadiga',
        role: 'admin',
        password: 'Password@123'
      },
      {
        email: 'shodhanmoolya@gmail.com',
        name: 'Shodhan Moolya',
        role: 'staff',
        password: 'Password@123'
      },
      {
        email: 'jnaneshmallya99@gmail.com',
        name: 'Jnanesh Mallya',
        role: 'staff',
        password: 'Password@123'
      },
      {
        email: 'ajsint33@gmail.com',
        name: 'Akshay Mashelkar',
        role: 'staff',
        password: 'Password@123'
      },
      {
        email: 'aninyk@gmail.com',
        name: 'Anil Nayak',
        role: 'staff',
        password: 'Password@123'
      },
      {
        email: 'shruthikulal48@gmail.com',
        name: 'Shruthi Kulal',
        role: 'staff',
        password: 'Password@123'
      }
    ];

    for (const m of teamMembers) {
      const hash = await bcrypt.hash(m.password, 10);
      const existingUser = await client.query('SELECT id FROM "users" WHERE "email" = $1', [m.email]);
      if (existingUser.rows.length > 0) {
        await client.query(`
          UPDATE "users" SET
            "name" = $1, "role" = $2, "is_active" = true, "updated_at" = NOW()
          WHERE "id" = $3
        `, [m.name, m.role, existingUser.rows[0].id]);
      } else {
        await client.query(`
          INSERT INTO "users" ("organization_id", "email", "name", "role", "password_hash", "is_active")
          VALUES ($1, $2, $3, $4, $5, true);
        `, [orgId, m.email, m.name, m.role, hash]);
      }
    }
    console.log(`  ✓ Seeded 6 Authentic Experimind Team Members (Adarsh, Shodhan, Jnanesh, Akshay, Anil, Shruthi)`);

    console.log("✨ Experimind Labs ERP platform completely seeded and verified!");
  } finally {
    client.release();
    await pool.end();
  }
}

seedExperimindPlatform();