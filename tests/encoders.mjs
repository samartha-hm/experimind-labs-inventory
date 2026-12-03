// Pure JS ISO/IEC 15417 Code128-B & ISO/IEC 18004 QR Code Model 2 (ECC-M, Versions 1-10)
// Zero external dependencies.

// ==================== ISO/IEC 15417 CODE 128-B ====================
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112'
];

export function encodeCode128B(rawText) {
  const text = String(rawText || 'EL-000').replace(/[^\x20-\x7E]/g, '-');
  const codes = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < text.length; i++) {
    const val = text.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  const checkVal = checksum % 103;
  codes.push(checkVal);
  codes.push(106); // Stop pattern (13 modules)

  const bars = [];
  const quiet = 10;
  let x = quiet;
  for (const code of codes) {
    const pat = CODE128_PATTERNS[code];
    for (let j = 0; j < pat.length; j++) {
      const w = Number(pat[j]);
      if (j % 2 === 0) bars.push({ x, w });
      x += w;
    }
  }
  const totalModules = x + quiet;
  return { text, codes, checkVal, bars, totalModules };
}

export function makeBarcode1DSvg(code, width = 200, height = 46) {
  const { text, bars, totalModules } = encodeCode128B(code);
  const barH = Math.max(18, height - 14);
  const rects = bars.map(b => `<rect x="${b.x}" y="2" width="${b.w}" height="${barH}" fill="#0F172A"/>`).join('');
  const safeText = text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" class="bg-white border border-slate-200 rounded"><rect width="${totalModules}" height="${height}" fill="#FFFFFF"/>${rects}<text x="${totalModules / 2}" y="${height - 2}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" fill="#0F172A">${safeText}</text></svg>`;
}

// ==================== ISO/IEC 18004 QR CODE MODEL 2 (ECC-M, V1-V10) ====================
// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11D;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (const b of data) {
    const factor = b ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let i = 0; i < ecCount; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return Array.from(rem);
}

// Version specs for ECC Level M (Versions 1..10): [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters]
const QR_M_SPECS = [
  null,
  [26,  10, 1, 16, 0, 0,  []],
  [44,  16, 1, 28, 0, 0,  [6, 18]],
  [70,  26, 1, 44, 0, 0,  [6, 22]],
  [100, 18, 2, 32, 0, 0,  [6, 26]],
  [134, 24, 2, 43, 0, 0,  [6, 30]],
  [172, 16, 4, 27, 0, 0,  [6, 34]],
  [196, 18, 4, 31, 0, 0,  [6, 22, 38]],
  [242, 22, 2, 38, 2, 39, [6, 24, 42]],
  [292, 22, 3, 36, 2, 37, [6, 26, 46]],
  [346, 26, 4, 43, 1, 44, [6, 28, 50]]
];

// Precomputed 15-bit format strings for ECC Level M (bits 00) and masks 0..7 (with XOR mask 0x5412)
const QR_FORMAT_M = [
  0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0
];

// Precomputed 18-bit version info for Versions 7..10
const QR_VERSION_INFO = {
  7: 0x07C94, 8: 0x085BC, 9: 0x09A99, 10: 0x0A4D3
};

export function encodeQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text || 'EL')));
  let version = 1;
  for (; version <= 10; version++) {
    const [, , g1b, g1d, g2b, g2d] = QR_M_SPECS[version];
    const dataCap = g1b * g1d + g2b * g2d;
    const countBits = version <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + bytes.length * 8;
    if (Math.ceil(neededBits / 8) <= dataCap) break;
  }
  if (version > 10) throw new Error('QR payload exceeds version 10 capacity');

  const [, ecPerBlock, g1b, g1d, g2b, g2d, align] = QR_M_SPECS[version];
  const dataCap = g1b * g1d + g2b * g2d;
  const countBits = version <= 9 ? 8 : 16;

  // Build bit stream: Mode 0100 (Byte), length, bytes, terminator, pad
  const bits = [];
  const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }
  const padBytes = [0xEC, 0x11];
  let pi = 0;
  while (dataBytes.length < dataCap) dataBytes.push(padBytes[pi++ & 1]);

  // Split into blocks and compute Reed-Solomon ECC
  const dataBlocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let i = 0; i < g1b; i++) {
    const blk = dataBytes.slice(offset, offset + g1d);
    offset += g1d;
    dataBlocks.push(blk);
    eccBlocks.push(rsComputeEcc(blk, ecPerBlock));
  }
  for (let i = 0; i < g2b; i++) {
    const blk = dataBytes.slice(offset, offset + g2d);
    offset += g2d;
    dataBlocks.push(blk);
    eccBlocks.push(rsComputeEcc(blk, ecPerBlock));
  }

  // Interleave data codewords + ECC codewords
  const codewords = [];
  const maxDataLen = Math.max(g1d, g2d);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) codewords.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const blk of eccBlocks) codewords.push(blk[i]);
  }

  const size = version * 4 + 17;
  const mat = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      mat[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  // Finder patterns + separators
  const drawFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr, c = tc + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, (i & 1) === 0 ? 1 : 0);
    if (!isFunc[i][6]) setFunc(i, 6, (i & 1) === 0 ? 1 : 0);
  }

  // Alignment patterns
  for (const ar of align) {
    for (const ac of align) {
      if (isFunc[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(ar + dr, ac + dc, dark ? 1 : 0);
        }
      }
    }
  }

  // Dark module + reserve format info areas
  setFunc(size - 8, 8, 1);
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, 0);
    if (!isFunc[i][8]) setFunc(i, 8, 0);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, 0);
    if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, 0);
  }

  // Version info for v7..10
  if (version >= 7) {
    const vbits = QR_VERSION_INFO[version];
    for (let i = 0; i < 18; i++) {
      const bit = (vbits >> i) & 1;
      const a = Math.floor(i / 3), b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data + ECC bits in zigzag columns
  const allBits = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  }
  let bi = 0;
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = up ? (size - 1 - step) : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          mat[r][c] = bi < allBits.length ? allBits[bi++] : 0;
        }
      }
    }
    up = !up;
  }

  // Evaluate 8 standard masks and pick lowest penalty
  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r, c) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  const applyFormat = (grid, maskIdx) => {
    const fmt = QR_FORMAT_M[maskIdx];
    for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >> (14 - i)) & 1;
    grid[8][7] = (fmt >> 8) & 1;
    grid[8][8] = (fmt >> 7) & 1;
    grid[7][8] = (fmt >> 6) & 1;
    for (let i = 9; i < 15; i++) grid[14 - i][8] = (fmt >> (14 - i)) & 1;
    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (fmt >> i) & 1;
    for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fmt >> (14 - i)) & 1;
  };

  let bestMask = 0, bestPenalty = Infinity, bestGrid = null;
  for (let m = 0; m < 8; m++) {
    const grid = mat.map((row, r) => row.map((v, c) => (!isFunc[r][c] && maskFns[m](r, c)) ? (v ^ 1) : v));
    applyFormat(grid, m);
    let pen = 0, darkCount = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) darkCount++;
        if (c > 0) {
          if (grid[r][c] === grid[r][c - 1]) { run++; if (run === 5) pen += 3; else if (run > 5) pen += 1; }
          else run = 1;
        }
        if (r > 0 && c > 0) {
          const v = grid[r][c];
          if (v === grid[r - 1][c] && v === grid[r][c - 1] && v === grid[r - 1][c - 1]) pen += 3;
        }
      }
    }
    const pct = Math.abs((darkCount * 100) / (size * size) - 50);
    pen += Math.floor(pct / 5) * 10;
    if (pen < bestPenalty) { bestPenalty = pen; bestMask = m; bestGrid = grid; }
  }

  return { version, size, mask: bestMask, grid: bestGrid };
}

export function makeQrSvg(text, displaySize = 112) {
  const { size, grid } = encodeQrMatrix(text);
  const quiet = 4;
  const full = size + quiet * 2;
  const rects = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0F172A"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" width="${displaySize}" height="${displaySize}" shape-rendering="crispEdges" class="bg-white border border-slate-200 rounded"><rect width="${full}" height="${full}" fill="#FFFFFF"/>${rects.join('')}</svg>`;
}

// Quick self-check when executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const b = encodeCode128B('EL-101');
  console.log('Code128-B EL-101:', { codes: b.codes, checkVal: b.checkVal, totalModules: b.totalModules });
  const q1 = encodeQrMatrix('EXPERIMIND|ITEM|EL-101');
  const q2 = encodeQrMatrix('upi://pay?pa=experimindlabs@upi&pn=Experimind%20Labs&am=15798&cu=INR&tn=ORD-2026-001');
  console.log('QR Item:', { version: q1.version, size: q1.size, mask: q1.mask });
  console.log('QR UPI:', { version: q2.version, size: q2.size, mask: q2.mask });
}
