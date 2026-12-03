// Authoritative Prastuti Quantity, Crate & Cross-Project Conflict Engine
// Enforces confirmed Experimind Labs business invariants:
// 1. Science and Mathematics are independently selectable per school.
// 2. Science Common Crates = 1 per grade-specific Science set (0 for Math).
// 3. Universal Crates = 1 per explicitly confirmed complete Grades 8-10 Science set
//    (0 for Grade 8-only or Math-only; unequal grade counts capped at min(G8, G9, G10) only when confirmed).
// 4. Shared pouch/activity materials are never double-counted within a set.

export interface MaterialItem {
  sku: string;
  name: string;
  qty: number;
  unit?: string;
}

export interface ActivityTemplate {
  id: string;
  name: string;
  materials: MaterialItem[];
}

export interface GradeTemplate {
  id: string;
  activities: ActivityTemplate[];
  commonCrateMaterials: MaterialItem[];
}

export interface PrastutiTemplate {
  scienceGrades: Record<'g8' | 'g9' | 'g10', GradeTemplate>;
  mathGrades: Record<'g8' | 'g9' | 'g10', GradeTemplate>;
  universalCrateMaterials: MaterialItem[];
}

export interface SchoolOrder {
  id: string;
  name: string;
  science: { g8: number; g9: number; g10: number };
  math: { g8: number; g9: number; g10: number };
  universalConfirmed: boolean;
}

export interface ProjectDemandResult {
  totalScienceCommonCrates: number;
  totalUniversalCrates: number;
  warnings: string[];
  materials: Record<string, { sku: string; name: string; requiredQty: number }>;
}

export function computePrastutiDemand(schools: SchoolOrder[], template: PrastutiTemplate): ProjectDemandResult {
  const materials: Record<string, { sku: string; name: string; requiredQty: number }> = {};
  let totalScienceCommonCrates = 0;
  let totalUniversalCrates = 0;
  const warnings: string[] = [];

  const addMat = (sku: string, name: string, qty: number) => {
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

    // Science Common Crates: 1 per grade-specific Science set (0 for Math)
    const sciSets = g8s + g9s + g10s;
    totalScienceCommonCrates += sciSets;

    // Universal Crates: only for complete Grades 8-10 Science sets with explicit confirmation
    const fullTriples = Math.min(g8s, g9s, g10s);
    if (fullTriples > 0) {
      if (g8s !== g9s || g9s !== g10s) {
        warnings.push(`${sc.name}: Unequal Science grade counts (${g8s}/${g9s}/${g10s}) — Universal Crates capped at ${fullTriples} only when confirmed.`);
      }
      if (sc.universalConfirmed) {
        totalUniversalCrates += fullTriples;
        for (const m of template.universalCrateMaterials) {
          addMat(m.sku, m.name, m.qty * fullTriples);
        }
      } else {
        warnings.push(`${sc.name}: Eligible for ${fullTriples} Universal Crate(s), awaiting explicit confirmation.`);
      }
    }

    // Aggregate grade materials without double-counting shared pouch items within a grade set
    const applyGrade = (grade: GradeTemplate | undefined, count: number, includeCommon: boolean) => {
      if (!grade || count <= 0) return;
      const uniquePerSet: Record<string, { name: string; maxQty: number }> = {};
      for (const act of grade.activities) {
        for (const m of act.materials) {
          if (!uniquePerSet[m.sku]) uniquePerSet[m.sku] = { name: m.name, maxQty: m.qty };
          else uniquePerSet[m.sku].maxQty = Math.max(uniquePerSet[m.sku].maxQty, m.qty);
        }
      }
      for (const [sku, info] of Object.entries(uniquePerSet)) {
        addMat(sku, info.name, info.maxQty * count);
      }
      if (includeCommon) {
        for (const m of grade.commonCrateMaterials) {
          addMat(m.sku, m.name, m.qty * count);
        }
      }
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

export interface ConflictItem {
  sku: string;
  name: string;
  totalRequired: number;
  availableOnHand: number;
  shortage: number;
  projects: Array<{ projectCode: string; qty: number }>;
}

export function detectCrossProjectConflicts(
  projectDemands: Array<{ projectCode: string; materials: Record<string, { sku: string; name: string; requiredQty: number }> }>,
  inventoryStock: Record<string, { onHand: number | null; stockVerified: boolean }>
): ConflictItem[] {
  const combined: Record<string, { sku: string; name: string; totalRequired: number; projects: Array<{ projectCode: string; qty: number }> }> = {};
  for (const pd of projectDemands) {
    for (const m of Object.values(pd.materials)) {
      if (!combined[m.sku]) combined[m.sku] = { sku: m.sku, name: m.name, totalRequired: 0, projects: [] };
      combined[m.sku].totalRequired += m.requiredQty;
      combined[m.sku].projects.push({ projectCode: pd.projectCode, qty: m.requiredQty });
    }
  }
  const conflicts: ConflictItem[] = [];
  for (const entry of Object.values(combined)) {
    const inv = inventoryStock[entry.sku];
    const avail = inv && inv.stockVerified && inv.onHand != null ? inv.onHand : 0;
    if (entry.projects.length >= 2 && entry.totalRequired > avail) {
      conflicts.push({
        sku: entry.sku,
        name: entry.name,
        totalRequired: entry.totalRequired,
        availableOnHand: avail,
        shortage: entry.totalRequired - avail,
        projects: entry.projects
      });
    }
  }
  return conflicts.sort((a, b) => b.shortage - a.shortage);
}
