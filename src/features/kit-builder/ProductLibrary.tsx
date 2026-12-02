import React, { useEffect, useMemo, useRef, useState } from "react";
import { studioSave } from './studioSave';
import { StudioReadError } from './studioRead';
import { ArrowLeft, ArrowDown, ArrowUp, Plus, Search, Archive, Package, Trash2, Sparkles, BookOpen, FileSpreadsheet, Layers, ExternalLink, Check, X, Boxes } from "lucide-react";
import { useAuth } from "../../AuthContext";
import { ApiError, apiFetch } from "../../utils/api";
import EmptyState from "../../shared/components/EmptyState";
import { SkeletonCard } from "../../shared/components/SkeletonLoader";
import { MaterialSearch, type InventoryPick } from "./MaterialSearch";
import { PackingEditor } from "./PackingEditor";
import { RevisionHistory } from "./RevisionHistory";
import { CrateEditor } from "./CrateEditor";
import { QuantityPreview } from "./QuantityPreview";
import type { KitMaterial, KitActivity, KitGrade, KitSubject, KitPackingUnit } from "../../entity/ProductTemplateVersion";
import { downloadStandardPrastutiTemplateXlsx } from '../../utils/prastutiTemplateEngine';
import { PRASTUTI_PROJECTS_DATA, PrastutiProjectKit } from '../../data/prastutiKitsData';
import { ProjectManagementService } from '../../services/ProjectManagementService';
import { buildPrastutiGradeClass, buildCommonCrateClass, buildUniversalCrateClass } from '../../data/projectsDataset';
import { useToast } from '../../contexts/ToastContext';

export interface DraftKit {
  id: string; template_id: string; name: string; description: string; category: string;
  version_number: number; revision: number; updated_at: string; subjects?: KitSubject[];
}
const writers = new Set(["admin", "super_admin", "staff", "manager", "editor", "inventory_staff", "project_staff"]);
const inputClass = "w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500";
const buttonClass = "min-h-11 px-4 py-3 rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed";
const iconButtonClass = "min-h-11 min-w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed";
function newId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function countActivities(kit: DraftKit): number {
  return (kit.subjects ?? []).reduce((total, subject) => total + subject.grades.reduce((count, grade) => count + (grade.activities?.length ?? 0), 0), 0);
}
function activitySuffix(kit: DraftKit): string {
  const count = countActivities(kit);
  return count ? ` · ${count} activit${count === 1 ? "y" : "ies"}` : "";
}
// Kits saved before activities existed have grades without an activities list.
function withActivities(subjects: KitSubject[]): KitSubject[] {
  return subjects.map(subject => ({ ...subject, grades: (subject.grades ?? []).map(grade => ({ ...grade, activities: grade.activities ?? [] })) }));
}

interface StudioEditorOptions {
  draft: DraftKit;
  onClose: () => void;
}
export default function ProductLibrary({
  studio,
  onNavigateToTab
}: {
  studio?: StudioEditorOptions;
  onNavigateToTab?: (tabId: string, params?: any) => void;
} = {}) {
  const { role } = useAuth();
  const { showToast } = useToast();
  const canWrite = writers.has(role ?? "");
  const [kits, setKits] = useState<DraftKit[]>([]);
  const [loading, setLoading] = useState(!studio);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [activeCatalogView, setActiveCatalogView] = useState<'standard' | 'custom'>('standard');
  const [deployModalKit, setDeployModalKit] = useState<PrastutiProjectKit | null>(null);
  const [deployTargetProjectId, setDeployTargetProjectId] = useState<string>('');
  const [deployMultiplier, setDeployMultiplier] = useState<number>(25);
  const [inspectModalKit, setInspectModalKit] = useState<PrastutiProjectKit | null>(null);

  const standardKitsList = useMemo<PrastutiProjectKit[]>(() => [
    ...PRASTUTI_PROJECTS_DATA,
    {
      id: 'common-crate',
      grade: '8th' as const,
      sku: 'EXP-COMMON-CRATE',
      name: 'Common Laboratory Crate',
      badge: 'Grades 8–10 Shared Lab Equipment',
      description: 'Universal shared lab apparatus: Vernier calipers, screw gauges, multi-meters, spring balances, optical benches, prisms, lenses and demonstration setups.',
      targetStudents: 'Multi-grade / Whole Lab Section',
      experimentsCount: 24,
      totalComponentsCount: 22,
      items: []
    },
    {
      id: 'universal-crate',
      grade: '10th' as const,
      sku: 'EXP-UNIVERSAL-CRATE',
      name: 'Universal Demonstration Crate',
      badge: 'Institution Shared Equipment',
      description: 'Facility-wide heavy apparatus, digital inspection microscope, magnetic hotplates with stirrers, laboratory PPE safety gear and chemical stock buffer reserve.',
      targetStudents: 'Campus-wide / Demonstration Hall',
      experimentsCount: 15,
      totalComponentsCount: 15,
      items: []
    }
  ], []);

  const filteredStandardKits = useMemo(() => {
    if (!search.trim()) return standardKitsList;
    const q = search.toLowerCase().trim();
    return standardKitsList.filter(k =>
      k.name.toLowerCase().includes(q) ||
      k.badge.toLowerCase().includes(q) ||
      k.description.toLowerCase().includes(q) ||
      k.sku.toLowerCase().includes(q)
    );
  }, [standardKitsList, search]);

  const handleDeployKitToProject = () => {
    if (!deployModalKit) return;
    const allProjects = ProjectManagementService.getAllProjects();
    const targetProject = allProjects.find(p => p.id === deployTargetProjectId) || allProjects[0];
    if (!targetProject) {
      showToast('No active project found. Please create a school project first.', 'error');
      return;
    }

    let newClass;
    if (deployModalKit.id === 'common-crate') {
      newClass = buildCommonCrateClass(deployMultiplier);
    } else if (deployModalKit.id === 'universal-crate') {
      newClass = buildUniversalCrateClass(deployMultiplier);
    } else {
      newClass = buildPrastutiGradeClass(deployModalKit.id, deployMultiplier);
    }

    ProjectManagementService.addClassToProject(targetProject.id, newClass);
    showToast(`Successfully deployed ${deployModalKit.name} (${deployMultiplier}x sets) to "${targetProject.name}"!`, 'success');
    setDeployModalKit(null);

    if (onNavigateToTab) {
      onNavigateToTab('projects_hub');
    }
  };

  const [editing, setEditing] = useState<DraftKit | "new" | null>(studio?.draft ?? null);
  const [content, setContent] = useState(studio ? { name: studio.draft.name, description: studio.draft.description, category: studio.draft.category } : { name: "", description: "", category: "" });
  const [subjects, setSubjects] = useState<KitSubject[]>(() => withActivities(studio?.draft.subjects ?? []));
  const [conflict, setConflict] = useState<'conflict' | 'uncertain' | null>(null);
  const [approvalBlocked, setApprovalBlocked] = useState(false);
  const [archiveBlocked, setArchiveBlocked] = useState(false);
  const editorRoot = useRef<HTMLElement>(null);
  const Inspector = studio ? 'details' : 'div';
  const Title = studio ? 'h2' : 'h1';
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmApproval, setConfirmApproval] = useState(false);
  const [listAttempt, setListAttempt] = useState(0);
  const [listError, setListError] = useState("");
  const approvalDialog = useRef<HTMLDialogElement>(null);
  const approvalTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmApproval) approvalDialog.current?.showModal();
    else approvalDialog.current?.close();
  }, [confirmApproval]);
  function closeApproval() {
    approvalDialog.current?.close();
    setConfirmApproval(false);
    approvalTrigger.current?.focus();
  }
  const dirty = editing === "new" || (!!editing && (content.name !== editing.name || content.description !== editing.description || content.category !== editing.category || JSON.stringify(subjects) !== JSON.stringify(withActivities(editing.subjects ?? []))));
  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  useEffect(() => {
    if (!studio || (!dirty && !busy)) return;
    // Includes shell workspace buttons and links outside the editor; browser back/reload
    // is guarded by beforeunload. No local state is silently discarded.
    const guard = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || editorRoot.current?.contains(target) || !target.closest('a,button,[role="tab"]')) return;
      if (busy || !window.confirm('Discard unsaved draft changes and leave editing?')) {
        event.preventDefault(); event.stopImmediatePropagation();
      }
    };
    document.addEventListener('click', guard, true);
    return () => document.removeEventListener('click', guard, true);
  }, [studio, dirty, busy]);

  useEffect(() => {
    if (studio) return;
    let mounted = true;
    setLoading(true);
    setListError("");
    apiFetch("/api/v1/product-templates").then((data: DraftKit[]) => { if (mounted) setKits(data); })
      .catch((e: unknown) => { if (mounted) setListError(e instanceof Error ? e.message : "Unable to load draft kits"); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [listAttempt]);
  function create() { setContent({ name: "", description: "", category: "" }); setSubjects([]); setEditing("new"); setConflict(null); setApprovalBlocked(false); setArchiveBlocked(false); setConfirmArchive(false); setError(""); setMessage(""); }
  async function approve() {
    if (!confirmApproval || busy || conflict || approvalBlocked || archiveBlocked || !canWrite || !editing || editing === "new" || dirty) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const version: { version_number: number } = await apiFetch(`/api/v1/product-templates/${editing.template_id}/approve`, { method: "POST", body: JSON.stringify({ revision: editing.revision }) });
      setMessage(`Approved immutable version ${version.version_number}. Select it in Project requirement planning.`);
    } catch (error) {
      setApprovalBlocked(true);
      setError(error instanceof Error ? error.message : "Unable to confirm approval");
    }
    finally { setBusy(false); closeApproval(); }
  }
  async function open(kit: DraftKit) {
    setBusy(true); setError(""); setMessage("");
    try {
      const fresh: DraftKit = await apiFetch(`/api/v1/product-templates/${kit.template_id}`);
      setEditing(fresh); setContent({ name: fresh.name, description: fresh.description, category: fresh.category });
      setSubjects(withActivities(fresh.subjects ?? []));
      setConflict(null);
      setApprovalBlocked(false);
      setArchiveBlocked(false);
      setConfirmArchive(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to open kit"); }
    finally { setBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!editing || busy || conflict || archiveBlocked || !canWrite) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const isNew = editing === "new";
      const payload = { ...content, subjects, ...(isNew ? {} : { revision: editing.revision }) };
      const saved: DraftKit = studio ? await studioSave(studio.draft.template_id, payload) : await apiFetch(`/api/v1/product-templates${isNew ? "" : `/${editing.template_id}`}`, {
        method: isNew ? "POST" : "PUT", body: JSON.stringify({ ...content, subjects, ...(isNew ? {} : { revision: editing.revision }) }),
      });
      setEditing(saved); setContent({ name: saved.name, description: saved.description, category: saved.category });
      setSubjects(withActivities(saved.subjects ?? []));
      setKits(previous => [saved, ...previous.filter(kit => kit.template_id !== saved.template_id)]);
      setMessage(`Draft saved · Revision ${saved.revision}. Reopen to verify persisted content.`);
    } catch (e) {
      const status = e instanceof StudioReadError || e instanceof ApiError ? e.status : undefined;
      if (status === 409) setConflict('conflict');
      else if (status === undefined || status >= 500) setConflict('uncertain');
      setError(status === undefined || status >= 500 ? "Save outcome could not be confirmed. Your local changes remain open." : e instanceof Error ? e.message : "Unable to save draft");
    }
    finally { setBusy(false); }
  }
  async function archive() {
    if (!editing || editing === "new" || busy || !canWrite || conflict || archiveBlocked) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await apiFetch(`/api/v1/product-templates/${editing.template_id}/archive`, { method: "POST", body: JSON.stringify({ revision: editing.revision }) });
      setKits(previous => previous.filter(kit => kit.template_id !== editing.template_id));
      setActiveCatalogView('custom'); setEditing(null); setConfirmArchive(false); setMessage("Kit archived.");
    } catch (e) {
      setArchiveBlocked(true);
      setError(e instanceof Error ? e.message : "Unable to confirm archive");
    }
    finally { setBusy(false); }
  }
  function updateSubject(id: string, patch: Partial<KitSubject>) {
    setSubjects(previous => previous.map(subject => subject.id === id ? { ...subject, ...patch } : subject));
  }
  function moveSubject(id: string, delta: number) {
    if (!canWrite || busy) return;
    setSubjects(previous => {
      const index = previous.findIndex(subject => subject.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  function removeSubject(id: string) {
    const subject = subjects.find(entry => entry.id === id);
    if (subject?.grades.length && !window.confirm("Remove this subject and all its grades, activities and packing assignments?")) return;
    setSubjects(previous => previous.filter(subject => subject.id !== id));
  }
  function addSubject() { setSubjects(previous => [...previous, { id: newId(), name: "", grades: [] }]); }
  function updateGrade(subjectId: string, gradeId: string, patch: Partial<KitGrade>) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id === gradeId ? { ...grade, ...patch } : grade) }));
  }
  function moveGrade(subjectId: string, gradeId: string, delta: number) {
    if (!canWrite || busy) return;
    setSubjects(previous => previous.map(subject => {
      if (subject.id !== subjectId) return subject;
      const index = subject.grades.findIndex(grade => grade.id === gradeId);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= subject.grades.length) return subject;
      const grades = [...subject.grades];
      [grades[index], grades[target]] = [grades[target], grades[index]];
      return { ...subject, grades };
    }));
  }
  function removeGrade(subjectId: string, gradeId: string) {
    const grade = subjects.find(subject => subject.id === subjectId)?.grades.find(entry => entry.id === gradeId);
    if ((grade?.activities.length || grade?.packing?.length) && !window.confirm("Remove this grade and all its activities and packing assignments?")) return;
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.filter(grade => grade.id !== gradeId) }));
  }
  function addGrade(subjectId: string) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: [...subject.grades, { id: newId(), name: "", activities: [] }] }));
  }
  function updateActivity(subjectId: string, gradeId: string, activityId: string, patch: Partial<KitActivity>) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id !== gradeId ? grade
        : { ...grade, activities: grade.activities.map(activity => activity.id === activityId ? { ...activity, ...patch } : activity) }) }));
  }
  function moveActivity(subjectId: string, gradeId: string, activityId: string, delta: number) {
    if (!canWrite || busy) return;
    setSubjects(previous => previous.map(subject => {
      if (subject.id !== subjectId) return subject;
      return { ...subject, grades: subject.grades.map(grade => {
        if (grade.id !== gradeId) return grade;
        const index = grade.activities.findIndex(activity => activity.id === activityId);
        const target = index + delta;
        if (index < 0 || target < 0 || target >= grade.activities.length) return grade;
        const activities = [...grade.activities];
        [activities[index], activities[target]] = [activities[target], activities[index]];
        return { ...grade, activities };
      }) };
    }));
  }
  function removeActivity(subjectId: string, gradeId: string, activityId: string) {
    const grade = subjects.find(subject => subject.id === subjectId)?.grades.find(entry => entry.id === gradeId);
    const assigned = (units: KitPackingUnit[]): boolean => units.some(unit => unit.activity_ids.includes(activityId) || assigned(unit.children));
    if (assigned(grade?.packing ?? [])) { setError("Unassign this activity from its pouches before removing it."); return; }
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id !== gradeId ? grade
        : { ...grade, activities: grade.activities.filter(activity => activity.id !== activityId) }) }));
  }
  function addActivity(subjectId: string, gradeId: string) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id !== gradeId ? grade
        : { ...grade, activities: [...grade.activities, { id: newId(), name: "", materials: [] }] }) }));
  }
  function updateMaterial(subjectId: string, gradeId: string, activityId: string, materialId: string, patch: Partial<KitMaterial>) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id !== gradeId ? grade
        : { ...grade, activities: grade.activities.map(activity => activity.id !== activityId ? activity
          : { ...activity, materials: activity.materials.map(material => material.id === materialId ? { ...material, ...patch, ...(patch.quantity !== undefined ? { complete: patch.quantity > 0 } : {}) } : material) }) }) }));
  }
  function removeMaterial(subjectId: string, gradeId: string, activityId: string, materialId: string) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id !== gradeId ? grade
        : { ...grade, activities: grade.activities.map(activity => activity.id !== activityId ? activity
          : { ...activity, materials: activity.materials.filter(material => material.id !== materialId) }) }) }));
  }
  function addMaterial(subjectId: string, gradeId: string, activityId: string, item: InventoryPick) {
    setSubjects(previous => previous.map(subject => subject.id !== subjectId ? subject
      : { ...subject, grades: subject.grades.map(grade => grade.id !== gradeId ? grade
        : { ...grade, activities: grade.activities.map(activity => activity.id !== activityId ? activity
          : { ...activity, materials: [...activity.materials, { id: newId(), inventory_item_id: item.id, item_name: item.name, quantity: 0, unit: item.unit || "pcs" }] }) }) }));
  }
  const blankName = subjects.some(subject => !subject.name.trim() || subject.grades.some(grade => !grade.name.trim() || grade.activities.some(activity => !activity.name.trim())));
  const filtered = kits.filter(kit => `${kit.name} ${kit.description} ${kit.category}`.toLowerCase().includes(search.toLowerCase()));
  return <section ref={editorRoot} className={studio ? "studio-editor space-y-6" : "space-y-6"} aria-labelledby="library-title">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
          ExperiMind STEM Curriculum Standards · Master Blueprints
        </p>
        <Title id="library-title" className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          {studio ? 'Editing draft · ' : ''}{editing === "new" ? "Create Kit Blueprint" : editing ? editing.name : "Prastuti & Kit Blueprints"}
        </Title>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {editing
            ? "Define activities and materials, arrange boxes, partitions and pouches, then save the draft."
            : "Official experiential STEM curriculum kits (Grade 8, Grade 9, Grade 10, Common Crates) and custom blueprints for school deployment."}
        </p>
      </div>

      {!editing && (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              downloadStandardPrastutiTemplateXlsx();
              showToast('Downloaded Standard 6-Column Prastuti Excel Template (8th, 9th, 10th)!', 'success');
            }}
            className="min-h-11 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-2 shadow-sm transition cursor-pointer"
            title="Download standardized Excel curriculum template for 8th, 9th, and 10th grades"
          >
            <FileSpreadsheet size={16} className="text-emerald-500" />
            Download Standard Template (.xlsx)
          </button>

          {canWrite && (
            <button
              onClick={create}
              className={`${buttonClass} bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-2 shadow-md shadow-indigo-600/25 cursor-pointer`}
              disabled={busy}
            >
              <Plus size={18} />
              Create Custom Blueprint
            </button>
          )}
        </div>
      )}
    </div>
    {error && <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 p-4 text-red-700 dark:text-red-300">{error}</div>}
    {approvalBlocked && <p role="alert">Reopen the draft to check approval status before trying again. Choose “Back to Product Library” and open the saved kit. Approval remains blocked until the draft reloads successfully.</p>}
    {archiveBlocked && <p role="alert">Archive outcome needs reconciliation. Your local content remains open. Copy any needed values, then reload the Product Library to check whether this kit is still active. If it remains active, reopen it before making changes. Saving, approval and archive are blocked until a draft reloads successfully.</p>}
    {conflict && <p role="alert">{conflict === 'conflict' ? 'Another editor changed this draft.' : 'The save may have reached the server.'} Your changes are retained here for comparison. Copy any needed values before leaving. {editing === 'new' ? 'Reload the Product Library and check whether this kit was created before creating another.' : `Choose “${studio ? 'Close editor' : 'Back to Product Library'}” and reopen the latest revision to check the saved content.`} Saving and approval are blocked until reconciliation.</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-950 p-4 text-emerald-700 dark:text-emerald-300">{message}</p>}
    {editing ? <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8">
      <button type="button" disabled={busy} onClick={() => { if (dirty && !window.confirm("Discard unsaved changes?")) return; if (studio) { studio.onClose(); return; } setActiveCatalogView('custom'); setEditing(null); setConfirmArchive(false); setError(""); }} className={`${buttonClass} mb-6 flex items-center gap-2 text-slate-600 dark:text-slate-300`}><ArrowLeft size={18} />{studio ? 'Close editor' : 'Back to Product Library'}</button>
      <form onSubmit={save} className="max-w-2xl space-y-5">
        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Kit name<input autoFocus required maxLength={200} disabled={!canWrite || busy} className={`${inputClass} mt-2`} value={content.name} onChange={e => setContent({ ...content, name: e.target.value })} /></label>
        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Category <span className="font-normal text-slate-500">(optional)</span><input maxLength={100} disabled={!canWrite || busy} className={`${inputClass} mt-2`} value={content.category} onChange={e => setContent({ ...content, category: e.target.value })} placeholder="For example, Science or Robotics" /></label>
        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Description <span className="font-normal text-slate-500">(optional)</span><textarea rows={5} maxLength={5000} disabled={!canWrite || busy} className={`${inputClass} mt-2`} value={content.description} onChange={e => setContent({ ...content, description: e.target.value })} /></label>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-slate-700 dark:text-slate-200">Subjects and grades</legend>
          <p className="text-sm text-slate-500 dark:text-slate-400">Add each subject, then its grades and activities. Use the arrows to reorder; changes are saved with the draft.</p>
          {subjects.map((subject, index) => <div key={subject.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label={`Subject ${index + 1} name`} placeholder="Subject name, for example Science" maxLength={100} disabled={!canWrite || busy} className={`${inputClass} flex-1 min-w-0 basis-48`} value={subject.name} onChange={e => updateSubject(subject.id, { name: e.target.value })} />
              <button type="button" aria-label={`Move ${subject.name || "subject"} up`} disabled={!canWrite || busy || index === 0} onClick={() => moveSubject(subject.id, -1)} className={iconButtonClass}><ArrowUp size={16} /></button>
              <button type="button" aria-label={`Move ${subject.name || "subject"} down`} disabled={!canWrite || busy || index === subjects.length - 1} onClick={() => moveSubject(subject.id, 1)} className={iconButtonClass}><ArrowDown size={16} /></button>
              {canWrite && <button type="button" aria-label={`Remove ${subject.name || "subject"}`} disabled={busy} onClick={() => removeSubject(subject.id)} className={`${iconButtonClass} text-red-600 dark:text-red-400`}><Trash2 size={16} /></button>}
            </div>
            <CrateEditor crates={subject.crates ?? []} subjects={subjects} disabled={!canWrite || busy} onChange={crates => updateSubject(subject.id, { crates })} />
            {subject.grades.map((grade, gradeIndex) => <Inspector key={grade.id} className="space-y-2 sm:pl-8" {...(studio ? { open: true } : {})}>
              {studio && <summary>{grade.name || 'New grade'} · Education and packing inspector</summary>}
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label={`${subject.name || "Subject"} grade ${gradeIndex + 1} name`} placeholder="Grade name, for example Grade 8" maxLength={100} disabled={!canWrite || busy} className={`${inputClass} flex-1 min-w-0 basis-48`} value={grade.name} onChange={e => updateGrade(subject.id, grade.id, { name: e.target.value })} />
                <button type="button" aria-label={`Move ${grade.name || "grade"} up`} disabled={!canWrite || busy || gradeIndex === 0} onClick={() => moveGrade(subject.id, grade.id, -1)} className={iconButtonClass}><ArrowUp size={16} /></button>
                <button type="button" aria-label={`Move ${grade.name || "grade"} down`} disabled={!canWrite || busy || gradeIndex === subject.grades.length - 1} onClick={() => moveGrade(subject.id, grade.id, 1)} className={iconButtonClass}><ArrowDown size={16} /></button>
                {canWrite && <button type="button" aria-label={`Remove ${grade.name || "grade"} from ${subject.name || "subject"}`} disabled={busy} onClick={() => removeGrade(subject.id, grade.id)} className={`${iconButtonClass} text-red-600 dark:text-red-400`}><Trash2 size={16} /></button>}
              </div>
              {grade.activities.map((activity, activityIndex) => <Inspector key={activity.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3" {...(studio ? { open: true } : {})}>
                {studio && <summary>{activity.code ? `${activity.code} · ` : ''}{activity.name || 'New activity'} · {activity.materials.length} materials</summary>}
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label={`${activity.name || "Activity"} ${activityIndex + 1} code`} placeholder="Code, e.g. 8.4.1" maxLength={50} disabled={!canWrite || busy} className={`${inputClass} w-36`} value={activity.code ?? ""} onChange={e => updateActivity(subject.id, grade.id, activity.id, { code: e.target.value })} />
                  <input aria-label={`${subject.name || "Subject"} ${grade.name || "grade"} activity ${activityIndex + 1} name`} placeholder="Activity name" maxLength={100} disabled={!canWrite || busy} className={`${inputClass} flex-1 min-w-0 basis-48`} value={activity.name} onChange={e => updateActivity(subject.id, grade.id, activity.id, { name: e.target.value })} />
                  <label className="flex min-h-11 items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300"><input type="checkbox" disabled={!canWrite || busy} checked={activity.optional === true} onChange={e => updateActivity(subject.id, grade.id, activity.id, { optional: e.target.checked })} />Optional</label>
                  <button type="button" aria-label={`Move ${activity.name || "activity"} up`} disabled={!canWrite || busy || activityIndex === 0} onClick={() => moveActivity(subject.id, grade.id, activity.id, -1)} className={iconButtonClass}><ArrowUp size={16} /></button>
                  <button type="button" aria-label={`Move ${activity.name || "activity"} down`} disabled={!canWrite || busy || activityIndex === grade.activities.length - 1} onClick={() => moveActivity(subject.id, grade.id, activity.id, 1)} className={iconButtonClass}><ArrowDown size={16} /></button>
                  {canWrite && <button type="button" aria-label={`Remove ${activity.name || "activity"}`} disabled={busy} onClick={() => removeActivity(subject.id, grade.id, activity.id)} className={`${iconButtonClass} text-red-600 dark:text-red-400`}><Trash2 size={16} /></button>}
                </div>
                <textarea rows={2} aria-label={`${activity.name || "Activity"} description`} placeholder="Description (optional)" maxLength={2000} disabled={!canWrite || busy} className={inputClass} value={activity.description ?? ""} onChange={e => updateActivity(subject.id, grade.id, activity.id, { description: e.target.value })} />
                <textarea rows={2} aria-label={`${activity.name || "Activity"} instructions`} placeholder="Instructions or notes (optional)" maxLength={5000} disabled={!canWrite || busy} className={inputClass} value={activity.instructions ?? ""} onChange={e => updateActivity(subject.id, grade.id, activity.id, { instructions: e.target.value })} />
                <input aria-label={`${activity.name || "Activity"} reference link`} placeholder="Reference link (optional)" maxLength={500} disabled={!canWrite || busy} className={inputClass} value={activity.reference_url ?? ""} onChange={e => updateActivity(subject.id, grade.id, activity.id, { reference_url: e.target.value })} />
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Materials</p>
                  {activity.materials.map(material => <div key={material.id} className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-white break-words max-w-48">{material.item_name}</span>
                    {!material.complete && <span className="text-xs rounded-full px-2 py-1 bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300">Incomplete</span>}
                    <input type="number" min={0} step="any" aria-label={`${material.item_name} required quantity`} placeholder="Qty" disabled={!canWrite || busy} className={`${inputClass} w-24`} value={material.quantity || ""} onChange={e => updateMaterial(subject.id, grade.id, activity.id, material.id, { quantity: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value) || 0) })} />
                    <input aria-label={`${material.item_name} unit`} placeholder="Unit" maxLength={20} disabled={!canWrite || busy} className={`${inputClass} w-24`} value={material.unit} onChange={e => updateMaterial(subject.id, grade.id, activity.id, material.id, { unit: e.target.value })} />
                    <input aria-label={`${material.item_name} notes`} placeholder="Notes (optional)" maxLength={500} disabled={!canWrite || busy} className={`${inputClass} flex-1 min-w-0 basis-40`} value={material.notes ?? ""} onChange={e => updateMaterial(subject.id, grade.id, activity.id, material.id, { notes: e.target.value })} />
                    <label className="flex min-h-11 items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300"><input type="checkbox" disabled={!canWrite || busy} checked={material.optional === true} onChange={e => updateMaterial(subject.id, grade.id, activity.id, material.id, { optional: e.target.checked })} />Optional</label>
                    <label className="flex min-h-11 items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300"><input type="checkbox" disabled={!canWrite || busy} checked={material.reusable === true} onChange={e => updateMaterial(subject.id, grade.id, activity.id, material.id, { reusable: e.target.checked })} />Reusable</label>
                    {canWrite && <button type="button" aria-label={`Remove ${material.item_name}`} disabled={busy} onClick={() => removeMaterial(subject.id, grade.id, activity.id, material.id)} className={`${iconButtonClass} text-red-600 dark:text-red-400`}><Trash2 size={16} /></button>}
                  </div>)}
                  {canWrite && <MaterialSearch disabled={!canWrite || busy || activity.materials.length >= 100} onPick={item => addMaterial(subject.id, grade.id, activity.id, item)} />}
                </div>
              </Inspector>)}
              {canWrite && <button type="button" disabled={busy || grade.activities.length >= 100} onClick={() => addActivity(subject.id, grade.id)} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed"><Plus size={14} />Add activity</button>}
              <fieldset className="space-y-3 pt-3"><legend className="text-sm font-semibold">Physical packing · {grade.name}</legend>
                <p className="text-xs text-slate-500">Boxes contain partitions and pouches. Activities can share pouches; material assignments describe locations without adding demand or changing stock.</p>
                <PackingEditor units={grade.packing ?? []} activities={grade.activities} disabled={!canWrite || busy} onChange={packing => updateGrade(subject.id, grade.id, { packing })} />
              </fieldset>
            </Inspector>)}
            {canWrite && <button type="button" disabled={busy || subject.grades.length >= 100} onClick={() => addGrade(subject.id)} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed"><Plus size={14} />Add grade</button>}
          </div>)}
          {canWrite && <button type="button" disabled={busy || subjects.length >= 100} onClick={addSubject} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed"><Plus size={16} />Add subject</button>}
          {blankName && <p className="text-sm text-amber-700 dark:text-amber-300">Every subject, grade and activity needs a name before saving.</p>}
        </fieldset>
        <QuantityPreview subjects={subjects} templateId={editing === "new" ? undefined : editing.template_id} revision={editing === "new" ? undefined : editing.revision} dirty={dirty} disabled={busy} />
        {!studio && canWrite && editing !== "new" && <button ref={approvalTrigger} type="button" className={buttonClass} disabled={busy || dirty || !!conflict || approvalBlocked || archiveBlocked} onClick={() => { if (!busy && !dirty && !conflict && !approvalBlocked && !archiveBlocked && canWrite) setConfirmApproval(true); }}>Approve immutable version for planning</button>}
        <p aria-live="polite" className="text-sm text-slate-500">{busy ? "Saving…" : dirty ? "Unsaved changes" : "Saved"} · Draft{editing !== "new" && ` · Version ${editing.version_number} · Revision ${editing.revision}`}</p>
        {canWrite && <div className="studio-savebar flex flex-wrap gap-3"><button type="submit" disabled={busy || !!conflict || archiveBlocked || (Boolean(studio) && !dirty) || !content.name.trim() || blankName} className={`${buttonClass} bg-indigo-600 text-white`}>{busy ? "Saving…" : "Save draft"}</button>
          {!studio && editing !== "new" && <button type="button" disabled={busy || !!conflict || archiveBlocked} className={`${buttonClass} text-slate-600 dark:text-slate-300 flex items-center gap-2`} onClick={() => setConfirmArchive(true)}><Archive size={18} />Archive kit</button>}</div>}
      </form>
      {!studio && confirmApproval && <dialog ref={approvalDialog} aria-labelledby="library-approval-title" aria-describedby="library-approval-consequences" onCancel={event => { event.preventDefault(); if (!busy) closeApproval(); }} className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-slate-900 dark:text-slate-100 shadow-xl backdrop:bg-slate-950/60">
        <h2 id="library-approval-title" className="text-xl font-bold break-words">Approve {content.name}?</h2>
        <p id="library-approval-consequences" className="my-4">Saved revision {editing !== "new" && editing.revision} becomes an immutable version for project planning. The draft remains editable. Approval does not reserve, purchase, dispatch or change stock.</p>
        <div className="flex flex-wrap gap-3"><button type="button" autoFocus disabled={busy} onClick={closeApproval} className={buttonClass}>Cancel approval</button><button type="button" disabled={busy || !canWrite || dirty || !!conflict || approvalBlocked || archiveBlocked} onClick={approve} className={`${buttonClass} bg-indigo-600 text-white`}>{busy ? "Approving…" : "Confirm immutable approval"}</button></div>
      </dialog>}
      {editing !== "new" && <RevisionHistory templateId={editing.template_id} revision={editing.revision} />}
      {confirmArchive && canWrite && <div role="alert" className="mt-6 rounded-xl border border-amber-200 p-4 text-slate-700 dark:text-slate-200"><p>Archive this kit? It will be removed from the active library. Its saved records will be retained.</p><div className="mt-3 flex flex-wrap gap-3"><button disabled={busy || !!conflict || archiveBlocked} onClick={archive} className={`${buttonClass} bg-amber-600 text-white`}>Confirm archive</button><button disabled={busy} onClick={() => setConfirmArchive(false)} className={buttonClass}>Cancel</button></div></div>}
    </div> : <>
      {/* Catalog View Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveCatalogView('standard')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeCatalogView === 'standard'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen size={16} /> Prastuti Curriculum Standard Kits ({standardKitsList.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveCatalogView('custom')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeCatalogView === 'custom'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Boxes size={16} /> Custom Studio Blueprints & Drafts ({kits.length})
        </button>
      </div>

      <label className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 focus-within:ring-2 focus-within:ring-indigo-500">
        <Search size={18} className="text-slate-400" />
        <input
          aria-label="Search kits"
          className="w-full min-h-11 py-3 bg-transparent outline-none text-slate-900 dark:text-white text-xs"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search curriculum kits by name, grade, or topic..."
        />
      </label>

      {/* STANDARD PRASTUTI CURRICULUM KITS VIEW */}
      {activeCatalogView === 'standard' && (
        <div className="space-y-4">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredStandardKits.map(kit => (
              <div
                key={kit.id}
                className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between hover:border-indigo-500/50 transition-all shadow-sm group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50">
                      {kit.badge}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 font-semibold">{kit.sku}</span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-400 transition-colors">
                      {kit.name}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {kit.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/40">
                      <span className="text-[10px] text-slate-400 font-semibold block uppercase">Experiments</span>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200 font-mono">
                        {kit.experimentsCount} Activities
                      </span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/40">
                      <span className="text-[10px] text-slate-400 font-semibold block uppercase">Components</span>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200 font-mono">
                        {kit.totalComponentsCount} Standard Items
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-5 mt-4 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between gap-2">
                  {kit.items && kit.items.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setInspectModalKit(kit)}
                      className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Inspect Activities
                    </button>
                  ) : <span />}

                  <button
                    type="button"
                    onClick={() => {
                      setDeployModalKit(kit);
                      const projects = ProjectManagementService.getAllProjects();
                      if (projects.length > 0) setDeployTargetProjectId(projects[0].id);
                    }}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                  >
                    <Sparkles size={14} className="text-amber-300" />
                    Deploy to Project
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CUSTOM STUDIO DRAFTS VIEW */}
      {activeCatalogView === 'custom' && (
        <>
          {loading ? (
            <div role="status" className="space-y-3">
              <span className="sr-only">Loading draft kits</span>
              {[1, 2, 3].map(id => <div key={id}><SkeletonCard /></div>)}
            </div>
          ) : listError ? (
            <div role="alert" className="rounded-xl border border-red-200 dark:border-red-800 p-4 text-red-700 dark:text-red-300">
              <h2 className="font-semibold">Custom Blueprints could not load</h2>
              <p className="mt-2">{listError}</p>
              <button type="button" className={`${buttonClass} mt-3 border border-current`} onClick={() => { setLoading(true); setListError(""); setListAttempt(attempt => attempt + 1); }}>Retry loading kits</button>
            </div>
          ) : !filtered.length ? (
            <EmptyState preset="items" title={kits.length ? "No matching custom kits" : "No custom blueprints created yet"} description="Use Create Custom Blueprint above to design a kit with custom subjects, activities, and packing pouches." actionLabel={canWrite ? "Create Custom Blueprint" : undefined} onAction={create} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map(kit => (
                <button key={kit.id} disabled={busy} onClick={() => open(kit)} className="text-left p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                  <Package className="text-indigo-500 mb-4" />
                  <span className="text-xs rounded-full px-2 py-1 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300">Draft · v{kit.version_number}</span>
                  <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white break-words">{kit.name}</h2>
                  <p className="mt-2 text-sm text-slate-500 line-clamp-2">{kit.description || "No description yet"}</p>
                  <p className="mt-4 text-xs text-slate-500">{kit.category || "Uncategorized"}{kit.subjects?.length ? ` · ${kit.subjects.length} subject${kit.subjects.length === 1 ? "" : "s"}` : ""}{activitySuffix(kit)} · Updated {new Date(kit.updated_at).toLocaleDateString()}</p>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {/* DEPLOY BLUEPRINT TO PROJECT MODAL */}
      {deployModalKit && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">Deploy Kit Blueprint to Project</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeployModalKit(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950/80 p-3.5 rounded-2xl border border-slate-800/80 space-y-1">
              <span className="text-xs font-bold text-white">{deployModalKit.name}</span>
              <p className="text-[11px] text-slate-400">{deployModalKit.badge} · {deployModalKit.experimentsCount} Experiments</p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-bold block mb-1">Select Destination School Project *</label>
                <select
                  value={deployTargetProjectId}
                  onChange={e => setDeployTargetProjectId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {ProjectManagementService.getAllProjects().map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.code}) — {p.clientName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300 font-bold">Target Quantity (Batch Multiplier):</label>
                  <div className="flex items-center gap-1">
                    {[1, 5, 10, 25, 50, 100].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDeployMultiplier(m)}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                          deployMultiplier === m
                            ? 'bg-indigo-600 text-white font-black'
                            : 'bg-slate-950 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {m}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="1"
                    required
                    value={deployMultiplier}
                    onChange={e => setDeployMultiplier(Math.max(1, Number(e.target.value) || 1))}
                    className="w-24 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold text-center focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <span className="text-xs text-slate-400">
                    Sets for this project deployment
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeployModalKit(null)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeployKitToProject}
                  className="px-5 py-2 rounded-xl text-white font-bold bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/30 cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles size={14} className="text-amber-300" /> Confirm Deployment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT EXPERIMENTS & BOM MODAL */}
      {inspectModalKit && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">{inspectModalKit.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectModalKit(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">{inspectModalKit.description}</p>

            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {inspectModalKit.items.map((item, idx) => (
                <div key={item.id || idx} className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white truncate">{item.materialName}</span>
                      <span className="text-[10px] font-mono text-slate-500">({item.sku})</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Activity: {item.activityName}</p>
                    <span className="text-[10px] text-indigo-400/80">{item.category}</span>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono font-bold text-white block">
                      {item.qtyPerKit} {item.unit}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400 uppercase font-semibold">
                      {item.channel.replace('_', ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setInspectModalKit(null)}
                className="px-5 py-2 rounded-xl text-white font-bold bg-indigo-600 hover:bg-indigo-500 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>}
  </section>;
}
