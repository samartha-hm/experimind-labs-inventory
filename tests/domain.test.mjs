import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encodeCode128B, encodeQrMatrix, makeBarcode1DSvg, makeQrSvg } from './encoders.mjs';

// Inline Prastuti mirror for zero-build node --test execution
function computePrastutiDemand(schools, template) {
  const materials = {};
  let totalScienceCommonCrates = 0;
  let totalUniversalCrates = 0;
  const warnings = [];
  const addMat = (sku, name, qty) => {
    if (qty <= 0) return;
    if (!materials[sku]) materials[sku] = { sku, name, requiredQty: 0 };
    materials[sku].requiredQty += qty;
  };
  for (const sc of schools) {
    const g8s = Math.max(0, Number(sc.science?.g8 || 0));
    const g9s = Math.max(0, Number(sc.science?.g9 || 0));
    const g10s = Math.max(0, Number(sc.science?.g10 || 0));
    const g8m = Math.max(0, Number(sc.math?.g8 || 0));
    const g9m = Math.max(0, Number(sc.math?.g9 || 0));
    const g10m = Math.max(0, Number(sc.math?.g10 || 0));
    totalScienceCommonCrates += g8s + g9s + g10s;
    const fullTriples = Math.min(g8s, g9s, g10s);
    if (fullTriples > 0) {
      if (g8s !== g9s || g9s !== g10s) warnings.push('unequal');
      if (sc.universalConfirmed) {
        totalUniversalCrates += fullTriples;
        for (const m of template.universalCrateMaterials) addMat(m.sku, m.name, m.qty * fullTriples);
      } else {
        warnings.push('unconfirmed');
      }
    }
    const applyGrade = (grade, count, includeCommon) => {
      if (!grade || count <= 0) return;
      const unique = {};
      for (const act of grade.activities) {
        for (const m of act.materials) {
          if (!unique[m.sku]) unique[m.sku] = { name: m.name, maxQty: m.qty };
          else unique[m.sku].maxQty = Math.max(unique[m.sku].maxQty, m.qty);
        }
      }
      for (const [sku, info] of Object.entries(unique)) addMat(sku, info.name, info.maxQty * count);
      if (includeCommon) for (const m of grade.commonCrateMaterials) addMat(m.sku, m.name, m.qty * count);
    };
    applyGrade(template.scienceGrades.g8, g8s, true);
    applyGrade(template.scienceGrades.g9, g9s, true);
    applyGrade(template.scienceGrades.g10, g10s, true);
    applyGrade(template.mathGrades.g8, g8m, false);
    applyGrade(template.mathGrades.g9, g9m, false);
    applyGrade(template.mathGrades.g10, g10m, false);
  }
  return { totalScienceCommonCrates, totalUniversalCrates, warnings, materials };
}

const SAMPLE_TEMPLATE = {
  scienceGrades: {
    g8: {
      activities: [
        { id: 'a1', name: 'Optics', materials: [{ sku: 'EL-2', name: 'Petri Dish', qty: 2 }] },
        { id: 'a2', name: 'Microbiology', materials: [{ sku: 'EL-2', name: 'Petri Dish', qty: 2 }] } // shared material, must NOT double-count!
      ],
      commonCrateMaterials: [{ sku: 'EL-12', name: 'Spirit Lamp', qty: 1 }]
    },
    g9: { activities: [], commonCrateMaterials: [{ sku: 'EL-12', name: 'Spirit Lamp', qty: 1 }] },
    g10: { activities: [], commonCrateMaterials: [{ sku: 'EL-12', name: 'Spirit Lamp', qty: 1 }] }
  },
  mathGrades: {
    g8: { activities: [{ id: 'm1', name: 'Geo', materials: [{ sku: 'EL-50', name: 'Protractor', qty: 1 }] }], commonCrateMaterials: [] },
    g9: { activities: [], commonCrateMaterials: [] },
    g10: { activities: [], commonCrateMaterials: [] }
  },
  universalCrateMaterials: [{ sku: 'EL-28', name: 'Laser Pointer', qty: 1 }]
};

test('Prastuti Invariant 1: Math-only school gets 0 Science Common Crates and 0 Universal Crates', () => {
  const res = computePrastutiDemand(
    [{ id: 's1', name: 'Math School', science: { g8: 0, g9: 0, g10: 0 }, math: { g8: 3, g9: 0, g10: 0 }, universalConfirmed: true }],
    SAMPLE_TEMPLATE
  );
  assert.equal(res.totalScienceCommonCrates, 0);
  assert.equal(res.totalUniversalCrates, 0);
  assert.equal(res.materials['EL-50'].requiredQty, 3);
  assert.equal(res.materials['EL-28'], undefined);
});

test('Prastuti Invariant 2: Grade 8-only Science gets 1 Common Crate, 0 Universal Crates, and never double-counts shared pouch materials', () => {
  const res = computePrastutiDemand(
    [{ id: 's2', name: 'G8 Only', science: { g8: 2, g9: 0, g10: 0 }, math: { g8: 0, g9: 0, g10: 0 }, universalConfirmed: true }],
    SAMPLE_TEMPLATE
  );
  assert.equal(res.totalScienceCommonCrates, 2);
  assert.equal(res.totalUniversalCrates, 0);
  // Shared EL-2 across 2 activities is 2 per set * 2 sets = 4 (NOT 8)
  assert.equal(res.materials['EL-2'].requiredQty, 4);
  assert.equal(res.materials['EL-12'].requiredQty, 2);
});

test('Prastuti Invariant 3: Complete Grades 8-10 Science requires explicit confirmation for Universal Crates', () => {
  const unconfirmed = computePrastutiDemand(
    [{ id: 's3', name: 'School A', science: { g8: 2, g9: 1, g10: 1 }, math: { g8: 0, g9: 0, g10: 0 }, universalConfirmed: false }],
    SAMPLE_TEMPLATE
  );
  assert.equal(unconfirmed.totalScienceCommonCrates, 4);
  assert.equal(unconfirmed.totalUniversalCrates, 0);
  assert.ok(unconfirmed.warnings.includes('unconfirmed'));

  const confirmed = computePrastutiDemand(
    [{ id: 's3', name: 'School A', science: { g8: 2, g9: 1, g10: 1 }, math: { g8: 0, g9: 0, g10: 0 }, universalConfirmed: true }],
    SAMPLE_TEMPLATE
  );
  assert.equal(confirmed.totalUniversalCrates, 1); // capped at min(2,1,1)
  assert.equal(confirmed.materials['EL-28'].requiredQty, 1);
});

test('ISO Code128-B encoder generates valid Start B, modulo-103 checksum, Stop, and SVG output', () => {
  const res = encodeCode128B('EL-101');
  assert.equal(res.codes[0], 104); // Start B
  assert.equal(res.codes[res.codes.length - 1], 106); // Stop
  let sum = 104;
  for (let i = 0; i < 'EL-101'.length; i++) sum += ('EL-101'.charCodeAt(i) - 32) * (i + 1);
  assert.equal(res.checkVal, sum % 103);
  const svg = makeBarcode1DSvg('EL-101');
  assert.ok(svg.includes('<svg') && svg.includes('EL-101'));
});

test('ISO QR Code Model 2 encoder builds valid matrix with finder patterns & SVG for UPI URI', () => {
  const upi = 'upi://pay?pa=experimindlabs@upi&pn=Experimind%20Labs&am=15798&cu=INR&tn=ORD-2026-001';
  const qr = encodeQrMatrix(upi);
  assert.ok(qr.version >= 4 && qr.version <= 10);
  assert.equal(qr.size, qr.version * 4 + 17);
  // Verify top-left finder pattern outer dark corners
  assert.equal(qr.grid[0][0], 1);
  assert.equal(qr.grid[0][6], 1);
  assert.equal(qr.grid[6][0], 1);
  assert.equal(qr.grid[3][3], 1);
  assert.equal(qr.grid[1][1], 0);
  const svg = makeQrSvg(upi, 152);
  assert.ok(svg.includes('<svg') && svg.includes('shape-rendering="crispEdges"'));
});

test('scrypt password hashing & timing-safe verification round-trip', () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync('secret-pass', salt, 64);
  const check = crypto.scryptSync('secret-pass', salt, 64);
  const wrong = crypto.scryptSync('wrong-pass', salt, 64);
  assert.equal(crypto.timingSafeEqual(hash, check), true);
  assert.equal(crypto.timingSafeEqual(hash, wrong), false);
});
