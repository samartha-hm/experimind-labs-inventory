import React, { useState, useMemo } from 'react';
import {
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  ShieldAlert,
  Search,
  Building2,
  Plus,
  ArrowRight,
  RotateCcw,
  Check,
  Download,
  Filter,
  ArrowLeft,
  Boxes,
  ShieldCheck,
  FileSpreadsheet
} from 'lucide-react';
import { useData } from '@/src/DataContext';
import { useToast } from '@/src/contexts/ToastContext';
import SmartSelect from '@/src/shared/components/SmartSelect';

interface CycleCountsTabProps {
  role?: string | null;
}

export default function CycleCountsTab({ role }: CycleCountsTabProps) {
  const { wmsCycleCounts = [], createWmsCycleCount, submitWmsCycleCount, approveWmsCycleCount, inventory = [] } = useData();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'list' | 'create' | 'count' | 'review'>('list');
  const [selectedAudit, setSelectedAudit] = useState<any | null>(null);

  // New Audit Form
  const [newTitle, setNewTitle] = useState('Quarterly High-Value STEM Parts Audit');
  const [newWarehouse, setNewWarehouse] = useState('WH-MAIN-01');
  const [newZone, setNewZone] = useState('ALL');
  const [isBlind, setIsBlind] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Physical Count Inputs & Search
  const [counts, setCounts] = useState<Record<string, { countedQty: number; reason: string }>>({});
  const [countSearch, setCountSearch] = useState('');
  const [countCategoryFilter, setCountCategoryFilter] = useState('ALL');

  const filteredCountInventory = useMemo(() => {
    return inventory.filter((item) => {
      const matchSearch =
        !countSearch ||
        item.name.toLowerCase().includes(countSearch.toLowerCase()) ||
        (item.sku && item.sku.toLowerCase().includes(countSearch.toLowerCase())) ||
        (item.binLocation && item.binLocation.toLowerCase().includes(countSearch.toLowerCase()));
      const matchCat =
        countCategoryFilter === 'ALL' ||
        (item.category && item.category.toLowerCase() === countCategoryFilter.toLowerCase());
      return matchSearch && matchCat;
    });
  }, [inventory, countSearch, countCategoryFilter]);

  const countCategories = useMemo(() => {
    return ['ALL', ...new Set(inventory.map((i) => i.category).filter(Boolean))];
  }, [inventory]);

  const handleStartNewAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const created = await createWmsCycleCount({
        title: newTitle,
        warehouseCode: newWarehouse,
        targetZoneOrCategory: newZone,
        isBlindCount: isBlind,
      });
      showToast('success', 'Audit Initiated', `Created cycle audit ${created.audit_number || created.id}`);
      setSelectedAudit(created);
      setActiveTab('count');
    } catch (e: any) {
      showToast('error', 'Error', e.message || 'Failed to start audit');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveCounts = async () => {
    if (!selectedAudit) return;
    setIsSubmitting(true);
    try {
      const lines = Object.entries(counts).map(([id, c]: [string, { countedQty: number; reason: string }]) => ({
        id,
        countedQty: c.countedQty,
        varianceReason: c.reason,
      }));
      await submitWmsCycleCount(selectedAudit.id, lines);
      showToast('success', 'Counts Recorded', 'Count sheets updated and submitted for manager approval.');
      setActiveTab('list');
    } catch (e: any) {
      showToast('error', 'Error', e.message || 'Failed to submit count');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApproveVariances = async () => {
    if (!selectedAudit) return;
    setIsSubmitting(true);
    try {
      await approveWmsCycleCount(selectedAudit.id);
      showToast('success', 'Audit Approved', 'Variances posted to Immutable Stock Ledger.');
      setActiveTab('list');
    } catch (e: any) {
      showToast('error', 'Error', e.message || 'Failed to approve variances');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Review variance calculations
  const reviewLines = useMemo(() => {
    if (!selectedAudit) return [];
    if (selectedAudit.lines && selectedAudit.lines.length > 0) {
      return selectedAudit.lines.map((l: any) => {
        const item = inventory.find((i) => i.id === (l.inventory_item_id || l.item_id));
        const systemQty = Number(l.system_qty ?? l.expected_qty ?? item?.stockQty ?? 0);
        const countedQty = Number(l.counted_qty ?? l.physical_qty ?? systemQty);
        const delta = countedQty - systemQty;
        const unitCost = Number(l.unit_cost ?? item?.unitCost ?? item?.basePrice ?? 15);
        return {
          id: l.id || item?.id,
          sku: l.sku || item?.sku || item?.id || 'SKU',
          name: l.item_name || item?.name || 'Item',
          binLocation: l.bin_location || item?.binLocation || 'Rack A',
          systemQty,
          countedQty,
          delta,
          unitCost,
          varianceValue: delta * unitCost,
          reason: l.variance_reason || l.notes || (delta === 0 ? 'Verified 100% matched' : 'Physical discrepancy'),
        };
      });
    }

    // If no stored lines, build from recorded count inputs or sample
    return Object.entries(counts).map(([itemId, c]: [string, { countedQty: number; reason: string }]) => {
      const item = inventory.find((i) => i.id === itemId);
      const systemQty = item?.stockQty ?? 0;
      const countedQty = c.countedQty;
      const delta = countedQty - systemQty;
      const unitCost = item?.unitCost ?? item?.basePrice ?? 15;
      return {
        id: itemId,
        sku: item?.sku || item?.id || 'SKU',
        name: item?.name || 'Item',
        binLocation: item?.binLocation || 'Rack A',
        systemQty,
        countedQty,
        delta,
        unitCost,
        varianceValue: delta * unitCost,
        reason: c.reason || (delta === 0 ? 'Verified 100% matched' : 'Physical discrepancy'),
      };
    });
  }, [selectedAudit, inventory, counts]);

  const varianceMetrics = useMemo(() => {
    const totalLines = reviewLines.length;
    const matchedCount = reviewLines.filter((l) => l.delta === 0).length;
    const discrepancyCount = reviewLines.filter((l) => l.delta !== 0).length;
    const totalNetValue = reviewLines.reduce((sum, l) => sum + l.varianceValue, 0);
    return { totalLines, matchedCount, discrepancyCount, totalNetValue };
  }, [reviewLines]);

  return (
    <div className="space-y-6 w-full animate-fadeIn select-none pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 md:p-8 rounded-3xl border border-slate-800 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/30 text-indigo-300 border border-indigo-400/40 uppercase">
              WMS Physical Audits
            </span>
            <span className="text-xs text-slate-400 font-mono">Blind &amp; Standard Counts</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
            <ClipboardList className="w-6 h-6 text-indigo-400" /> Physical Stock Cycle Counts
          </h1>
          <p className="text-xs text-slate-300 font-medium max-w-2xl">
            Schedule periodic inventory audits, capture blind counts without operator bias, and reconcile variances directly into the ledger.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setActiveTab('create')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-lg shadow-indigo-600/30 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Cycle Count Audit
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-md overflow-hidden">
        {/* Navigation Bar */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <button
              onClick={() => setActiveTab('list')}
              className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
                activeTab === 'list'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Audit Records ({wmsCycleCounts.length})
            </button>
            <button
              onClick={() => setActiveTab('create')}
              className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
                activeTab === 'create'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              + Initiate New Count
            </button>
            {selectedAudit && (
              <button
                onClick={() => setActiveTab('review')}
                className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
                  activeTab === 'review'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Review #{selectedAudit.audit_number || selectedAudit.id.slice(0, 8)}
              </button>
            )}
          </div>
        </div>

        {/* Tab 1: Audit List */}
        {activeTab === 'list' && (
          <div className="p-6 space-y-4">
            {wmsCycleCounts.length === 0 ? (
              <div className="py-12 text-center text-slate-400 space-y-3">
                <ClipboardList className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Cycle Count Audits Active</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Initiate a blind cycle count to verify physical on-hand stocks against system balances.
                </p>
                <button
                  onClick={() => setActiveTab('create')}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Create First Audit
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">Audit #</th>
                      <th className="py-3 px-4">Title &amp; Scope</th>
                      <th className="py-3 px-4">Warehouse</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {wmsCycleCounts.map((audit) => (
                      <tr key={audit.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {audit.audit_number || audit.id.slice(0, 8)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 dark:text-white block">{audit.title}</span>
                          <span className="text-[10px] text-slate-400">{audit.target_zone_or_category || 'All Items'}</span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">{audit.warehouse_code}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[9px] font-bold ${
                              audit.is_blind_count
                                ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {audit.is_blind_count ? 'Blind Count' : 'Standard'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                              audit.status === 'approved'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                                : audit.status === 'submitted'
                                ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {audit.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          {audit.status === 'draft' || audit.status === 'in_progress' ? (
                            <button
                              onClick={() => {
                                setSelectedAudit(audit);
                                setActiveTab('count');
                              }}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                            >
                              Perform Count →
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                setSelectedAudit(audit);
                                setActiveTab('review');
                              }}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                            >
                              Review &amp; Ledger
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Create Form */}
        {activeTab === 'create' && (
          <form onSubmit={handleStartNewAudit} className="p-6 max-w-xl space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Audit Title</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Warehouse Facility</label>
                <SmartSelect
                  value={newWarehouse}
                  onChange={setNewWarehouse}
                  options={[
                    { value: 'WH-MAIN-01', label: 'WH-MAIN-01 (Main Lab & Science Assembly)' },
                    { value: 'WH-CLEAN-02', label: 'WH-CLEAN-02 (Electronics & Sensor Cleanroom)' },
                  ]}
                  placeholder="Select facility..."
                  aria-label="Warehouse Facility"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category / Zone Filter</label>
                <input
                  type="text"
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  placeholder="e.g. ALL, Electronics, Zone A"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-start gap-3">
              <input
                type="checkbox"
                id="blindCheckbox"
                checked={isBlind}
                onChange={(e) => setIsBlind(e.target.checked)}
                className="mt-1 w-4 h-4 text-indigo-600 rounded"
              />
              <label htmlFor="blindCheckbox" className="text-xs cursor-pointer">
                <span className="font-bold text-slate-900 dark:text-white block">Blind Count Mode (Recommended)</span>
                <span className="text-slate-500 dark:text-slate-400">
                  Hides system on-hand quantities from warehouse operators to ensure 100% unbiased physical counts.
                </span>
              </label>
            </div>

            <div className="pt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Starting...' : 'Launch Cycle Count'}
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: Perform Count */}
        {activeTab === 'count' && selectedAudit && (
          <div className="p-6 space-y-4">
            <div className="p-4 bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-indigo-900 dark:text-indigo-200">{selectedAudit.title}</h3>
                <span className="text-xs text-indigo-600 dark:text-indigo-400 font-mono">
                  Audit #{selectedAudit.audit_number || selectedAudit.id.slice(0, 8)} • Warehouse: {selectedAudit.warehouse_code}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('list')}
                  className="px-3 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={handleSaveCounts}
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Physical Counts'}
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search item name, SKU, or storage bin..."
                  value={countSearch}
                  onChange={(e) => setCountSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="w-full sm:w-48">
                <select
                  value={countCategoryFilter}
                  onChange={(e) => setCountCategoryFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                >
                  {countCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                    <th className="py-3 px-4">Item SKU &amp; Name</th>
                    <th className="py-3 px-4">Storage Location</th>
                    {!selectedAudit.is_blind_count && <th className="py-3 px-4">System Qty</th>}
                    <th className="py-3 px-4">Physical Count ({filteredCountInventory[0]?.unit || 'Pcs'})</th>
                    <th className="py-3 px-4">Notes / Discrepancy Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCountInventory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 dark:text-white block">{item.name}</span>
                        <span className="text-[10px] font-mono text-slate-400">{item.sku}</span>
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300">
                        {item.binLocation || 'Rack A'}
                      </td>
                      {!selectedAudit.is_blind_count && (
                        <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                          {item.stockQty} {item.unit || 'pcs'}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          defaultValue={counts[item.id]?.countedQty ?? item.stockQty}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setCounts((prev) => ({
                              ...prev,
                              [item.id]: {
                                countedQty: val,
                                reason: prev[item.id]?.reason || '',
                              },
                            }));
                          }}
                          className="w-24 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          placeholder="e.g. Broken packaging / Verified ok"
                          defaultValue={counts[item.id]?.reason || ''}
                          onChange={(e) => {
                            const txt = e.target.value;
                            setCounts((prev) => ({
                              ...prev,
                              [item.id]: {
                                countedQty: prev[item.id]?.countedQty ?? item.stockQty,
                                reason: txt,
                              },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Review & Ledger Reconciliation */}
        {activeTab === 'review' && selectedAudit && (
          <div className="p-6 space-y-6">
            {/* Review Header Banner */}
            <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl border border-slate-800 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-300 font-mono">
                    AUDIT #{selectedAudit.audit_number || selectedAudit.id.slice(0, 8)}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      selectedAudit.status === 'approved'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : selectedAudit.status === 'submitted'
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {selectedAudit.status}
                  </span>
                </div>
                <h3 className="text-lg font-bold">{selectedAudit.title}</h3>
                <p className="text-xs text-slate-300">
                  Facility: {selectedAudit.warehouse_code} • Target Scope: {selectedAudit.target_zone_or_category || 'All Items'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('list')}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Back to List
                </button>
                {selectedAudit.status !== 'approved' && (
                  <button
                    onClick={handleApproveVariances}
                    disabled={isSubmitting}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isSubmitting ? 'Posting...' : 'Approve & Post to Ledger'}
                  </button>
                )}
                {selectedAudit.status === 'approved' && (
                  <span className="px-3 py-1.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-xl flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" /> Posted to Stock Ledger
                  </span>
                )}
              </div>
            </div>

            {/* Reconciliation KPI Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Audited Lines</span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  {varianceMetrics.totalLines || inventory.length}
                </span>
                <span className="text-[10px] text-slate-400">Physical locations surveyed</span>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">100% Matched</span>
                <span className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                  {varianceMetrics.matchedCount}
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Zero physical variance</span>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Discrepancies</span>
                <span className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 block">
                  {varianceMetrics.discrepancyCount}
                </span>
                <span className="text-[10px] text-amber-600 dark:text-amber-400">Over / Short counts</span>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Net Variance Impact</span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 block">
                  ₹{Math.abs(varianceMetrics.totalNetValue).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] text-slate-400">Ledger balance adjustment</span>
              </div>
            </div>

            {/* Variance Details Table */}
            <div className="space-y-3">
              <h4 className="font-bold text-xs uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                Line-by-Line Reconciliation Ledger
              </h4>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-slate-400 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-3 px-4">Item SKU &amp; Name</th>
                      <th className="py-3 px-4">Location</th>
                      <th className="py-3 px-4">System Qty</th>
                      <th className="py-3 px-4">Physical Count</th>
                      <th className="py-3 px-4">Variance</th>
                      <th className="py-3 px-4">Impact (₹)</th>
                      <th className="py-3 px-4">Audit Note / Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reviewLines.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                          No count variance lines recorded for this audit.
                        </td>
                      </tr>
                    ) : (
                      reviewLines.map((line) => (
                        <tr key={line.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <span className="font-bold text-slate-900 dark:text-white block">{line.name}</span>
                            <span className="text-[10px] font-mono text-slate-400">{line.sku}</span>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">{line.binLocation}</td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">{line.systemQty}</td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">{line.countedQty}</td>
                          <td className="py-3 px-4 font-mono font-bold">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] ${
                                line.delta === 0
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  : line.delta > 0
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {line.delta > 0 ? `+${line.delta}` : line.delta}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300">
                            ₹{line.varianceValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{line.reason}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
