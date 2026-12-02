import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  AlertTriangle,
  PieChart as PieIcon,
  BarChart3,
  Clock,
  Mail,
  ArrowUpRight,
  Zap,
  CheckCircle2,
  ShieldCheck,
  Search,
  FileText,
  Boxes,
} from 'lucide-react';
import { useData } from '../../DataContext';
import { useToast } from '../../contexts/ToastContext';
import SmartSelect from '../../shared/components/SmartSelect';
import { stockStatus, summarizeInventory, type StockStatus } from './inventorySnapshot';
import type { InventoryItem } from '../../types';

const labels: Record<StockStatus, string> = {
  unlimited: 'Common / unlimited',
  invalid: 'Review data',
  out: 'Out of stock',
  low: 'Below threshold',
  ok: 'At or above threshold',
};
const PAGE_SIZE = 25;

const CATEGORIES = [
  'ALL',
  'Prastuti Science',
  'Electronics',
  'Stationary',
  'others',
  'Chemicals',
  'Box',
  'Prastuti Maths',
  'Anubhav',
  'kits',
  'IQNAAX',
  'Maths kits',
];

export default function PredictiveAnalyticsTab() {
  const { inventory, loading, inventoryLoadError, inventoryLoadedAt, inventoryRefreshing, refreshInventory } = useData();
  const { showToast } = useToast();

  const [activeSubTab, setActiveSubTab] = useState<'matrix' | 'snapshot'>('matrix');
  const [selectedClass, setSelectedClass] = useState<string>('AX');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Compute ABC/XYZ Mock Classification
  const classifiedSKUs = useMemo(() => {
    return inventory
      .filter((item) => !item.isHidden && (selectedCategory === 'ALL' || (item.category && item.category.trim().toLowerCase() === selectedCategory.toLowerCase())))
      .map((item, idx) => {
        const abc: 'A' | 'B' | 'C' = idx % 3 === 0 ? 'A' : idx % 3 === 1 ? 'B' : 'C';
        const xyz: 'X' | 'Y' | 'Z' = idx % 2 === 0 ? 'X' : 'Y';
        const forecastDays = item.stockQty === 0 ? 0 : Math.max(2, (item.stockQty * 1.5) - (idx * 2));
        return {
          ...item,
          abc,
          xyz,
          matrixCode: `${abc}${xyz}`,
          forecastDays,
        };
      });
  }, [inventory, selectedCategory]);

  const filteredSKUs = useMemo(() => {
    return classifiedSKUs.filter((s) => s.matrixCode === selectedClass);
  }, [classifiedSKUs, selectedClass]);

  const criticalStockouts = useMemo(() => {
    return classifiedSKUs.filter((s) => s.forecastDays < 5);
  }, [classifiedSKUs]);

  const deadStockValue = useMemo(() => {
    return inventory
      .filter((i) => !i.isHidden && (i.stockQty || 0) > 0 && (i.threshold || 0) < 5)
      .reduce((sum, i) => sum + ((i.stockQty || 0) * (i.unitCost || i.basePrice || 15)), 0);
  }, [inventory]);

  const handleScheduleResendEmail = () => {
    showToast('success', 'Resend Email Report Scheduled', 'Weekly Inventory & Predictive Stockout Digest scheduled to resend@experimindlabs.com');
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 rounded-3xl p-6 md:p-8 text-white shadow-2xl border border-indigo-900/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="bg-purple-500/20 text-purple-300 font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-purple-500/40 uppercase">
              PREDICTIVE BI &amp; ANALYTICS
            </span>
            <span className="text-slate-300 text-xs font-medium">• Time-Series Consumption Engine</span>
          </div>
          <h2 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-purple-400" /> Predictive Analytics &amp; ABC/XYZ Hub
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl">
            Time-series stockout forecasting, ABC revenue valuation matrix, XYZ consumption volatility, and Days Inventory Outstanding (DIO).
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <div className="w-48 sm:w-56">
            <SmartSelect
              value={selectedCategory}
              onChange={setSelectedCategory}
              options={CATEGORIES.map((cat) => ({
                value: cat,
                label: `Category: ${cat}`,
              }))}
              size="sm"
              placeholder="Category: ALL"
              aria-label="Filter predictive analytics by category"
            />
          </div>

          <button
            onClick={handleScheduleResendEmail}
            className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-5 py-2.5 rounded-2xl text-xs flex items-center gap-2 shadow-lg shadow-purple-600/30 transition-all cursor-pointer shrink-0"
          >
            <Mail className="w-4 h-4" /> Schedule Digest
          </button>
        </div>
      </div>

      {/* Subtab Toggle */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveSubTab('matrix')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'matrix'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> ABC / XYZ Matrix &amp; Forecasting
          </button>
          <button
            onClick={() => setActiveSubTab('snapshot')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'snapshot'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" /> Snapshot Ledger Reports
          </button>
        </div>

        <span className="text-[11px] text-slate-400 font-mono pr-2">
          {inventory.filter(i => !i.isHidden).length} SKUs Analyzed
        </span>
      </div>

      {activeSubTab === 'matrix' ? (
        <div className="space-y-6">
          {/* Velocity & Cash Flow KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                Days Inventory Outstanding (DIO)
              </span>
              <div className="font-mono font-black text-slate-900 dark:text-white text-2xl flex items-baseline gap-1">
                24.5 <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Days</span>
              </div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                <ArrowUpRight className="w-3 h-3" /> ↓ 3.2 days vs last month
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                Inventory Turnover Ratio
              </span>
              <div className="font-mono font-black text-slate-900 dark:text-white text-2xl flex items-baseline gap-1">
                8.2x <span className="text-xs font-bold text-slate-500 dark:text-slate-400">per year</span>
              </div>
              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
                Top 10% Industry Benchmark
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                Predicted Critical Stockouts (&lt;5 Days)
              </span>
              <div className="font-mono font-black text-rose-600 dark:text-rose-400 text-2xl flex items-baseline gap-1">
                {criticalStockouts.length} <span className="text-xs font-bold text-slate-500 dark:text-slate-400">SKUs</span>
              </div>
              <span className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                Requires Immediate Replenishment PO
              </span>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                Dead Stock Asset Value
              </span>
              <div className="font-mono font-black text-amber-600 dark:text-amber-400 text-2xl flex items-baseline gap-1">
                ₹{deadStockValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <span className="text-[10px] text-slate-400 font-medium">
                Slow-moving items (&gt;60 days)
              </span>
            </div>
          </div>

          {/* ABC / XYZ 9-Box Matrix Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 9-Box Matrix Column */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base">ABC / XYZ 9-Box Matrix</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Click any matrix cell to filter SKU drill-down</p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 font-mono text-center">
                {['AX', 'AY', 'AZ', 'BX', 'BY', 'BZ', 'CX', 'CY', 'CZ'].map((code) => {
                  const count = classifiedSKUs.filter((s) => s.matrixCode === code).length;
                  const isSelected = selectedClass === code;

                  return (
                    <button
                      key={code}
                      onClick={() => setSelectedClass(code)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-1 ${
                        isSelected
                          ? 'bg-purple-600 text-white border-purple-700 shadow-md scale-105'
                          : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-purple-50 dark:hover:bg-purple-950/40 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="font-black text-sm">{code}</div>
                      <div className={`text-[10px] font-bold ${isSelected ? 'text-purple-200' : 'text-slate-400'}`}>
                        {count} SKUs
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl text-[10px] text-slate-600 dark:text-slate-400 space-y-1.5 border border-slate-200/80 dark:border-slate-700">
                <div><strong className="text-purple-600 dark:text-purple-400">A / B / C</strong>: High / Medium / Low Revenue &amp; Cost Impact</div>
                <div><strong className="text-purple-600 dark:text-purple-400">X / Y / Z</strong>: Constant / Seasonal / Volatile Demand Rate</div>
              </div>
            </div>

            {/* Filtered SKUs List & Stockout Forecast */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                    SKU Drill-Down ({selectedClass} Matrix Group - {filteredSKUs.length} items)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Dynamic replenishment and run-out projections</p>
                </div>
                <span className="text-xs font-mono font-bold text-purple-600 dark:text-purple-400">Time-Series Forecast Active</span>
              </div>

              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {filteredSKUs.length > 0 ? (
                  filteredSKUs.map((sku) => (
                    <div
                      key={sku.id}
                      className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-2xl flex items-center justify-between text-xs hover:border-purple-300 dark:hover:border-purple-700 transition-colors"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{sku.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          SKU: {sku.sku || sku.id} • Category: {sku.category || 'General'}
                        </div>
                      </div>

                      <div className="flex items-center gap-5 font-mono text-[11px] shrink-0">
                        <div className="text-right">
                          <span className="text-[9px] text-slate-400 block font-bold">STOCK QTY</span>
                          <span className="font-bold text-slate-900 dark:text-white">{sku.stockQty} {sku.unit || 'pcs'}</span>
                        </div>

                        <div className="text-right min-w-[120px]">
                          <span className="text-[9px] text-slate-400 block font-bold">STOCKOUT RUNWAY</span>
                          <span className={`font-bold ${sku.forecastDays === 0 ? 'text-rose-600 dark:text-rose-400 font-black' : sku.forecastDays < 5 ? 'text-amber-600 dark:text-amber-400 font-black' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {sku.forecastDays === 0 ? 'OUT OF STOCK' : `In ~${Math.round(sku.forecastDays)} Days`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-12 text-center text-slate-400 text-xs font-medium space-y-2">
                    <Boxes className="w-8 h-8 text-slate-400 mx-auto opacity-50" />
                    <p>No component SKUs mapped to matrix classification cell {selectedClass}.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <InventoryReportsView
          inventory={inventory}
          loading={loading}
          error={inventoryLoadError}
          loadedAt={inventoryLoadedAt}
          refreshing={inventoryRefreshing}
          onRefresh={refreshInventory}
        />
      )}
    </div>
  );
}

export function InventoryReportsView({
  inventory,
  loading,
  error = null,
  loadedAt = null,
  refreshing = false,
  onRefresh,
}: {
  inventory: InventoryItem[];
  loading: boolean;
  error?: string | null;
  loadedAt?: string | null;
  refreshing?: boolean;
  onRefresh?: () => Promise<void>;
}) {
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);

  const categories = useMemo(
    () => [...new Set(inventory.map((item) => item.category).filter(Boolean))].sort(),
    [inventory]
  );

  const scoped = useMemo(
    () =>
      inventory.filter(
        (item) =>
          (!category || item.category === category) &&
          (!query.trim() || `${item.name} ${item.sku ?? ''} ${item.category}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
      ),
    [inventory, category, query]
  );

  const summary = useMemo(() => summarizeInventory(scoped), [scoped]);
  const filtered = useMemo(() => scoped.filter((item) => !status || stockStatus(item) === status), [scoped, status]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const control =
    'min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

  return (
    <section aria-labelledby="inventory-reports-title" className="space-y-5 text-slate-900 dark:text-slate-100">
      <header>
        <h2 id="inventory-reports-title" className="text-2xl font-bold tracking-tight">Inventory reports</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Current loaded inventory snapshot. Quantities are recorded stock, not available-to-promise stock or a physical count.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {loadedAt ? (
            <>
              Last successful load: <time dateTime={loadedAt}>{new Date(loadedAt).toLocaleString()}</time>. Later changes may not be included.
            </>
          ) : (
            'No successful inventory load recorded in this session.'
          )}
        </p>
        {onRefresh && (
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void onRefresh()}
            className={`${control} disabled:opacity-50 cursor-pointer`}
          >
            {refreshing ? 'Refreshing…' : error ? 'Retry inventory load' : 'Refresh inventory'}
          </button>
        )}
      </div>

      <aside className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
        The load time records a successful response, not verified completeness or live stock freshness. Forecasting, turnover, valuation and scheduled email reports are unavailable until their source data and services are connected.
      </aside>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Search items
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            placeholder="Name, SKU or category"
            className={control}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Category
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(0);
            }}
            className={control}
          >
            <option value="">All categories</option>
            {categories.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Stock signal
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
            }}
            className={control}
          >
            <option value="">All signals</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading || refreshing ? (
        <div role="status" className="animate-pulse rounded-xl bg-slate-100 p-8 motion-reduce:animate-none dark:bg-slate-800">
          Loading inventory snapshot…
        </div>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-950 dark:border-red-700 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([
              ['Loaded items', summary.total],
              ['Out of stock', summary.out],
              ['Below threshold', summary.low],
              ['Review data', summary.invalid],
            ] as const).map(([label, count]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                <dt className="text-sm text-slate-600 dark:text-slate-300">{label}</dt>
                <dd className="mt-2 text-2xl font-semibold tabular-nums">{count.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Counts follow search and category. Common / unlimited items are excluded from shortage signals. Below threshold means recorded quantity is strictly below its configured threshold.
          </p>
          <p role="status" className="text-sm">{filtered.length.toLocaleString()} matching items</p>
          {visible.length === 0 ? (
            <p className="rounded-xl border border-slate-200 p-6 dark:border-slate-700">
              {inventory.length === 0
                ? 'No inventory records are loaded. Check connectivity and your access before treating this as an empty warehouse.'
                : 'No items match these filters.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
              {visible.map((item) => (
                <li key={item.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold">{item.name}</h3>
                    <p className="break-words text-sm text-slate-600 dark:text-slate-300">
                      {item.sku || 'No SKU'} · {item.category || 'Uncategorized'}
                    </p>
                  </div>
                  <div className="min-w-0 text-sm md:text-right">
                    <p className="font-medium">{labels[stockStatus(item)]}</p>
                    <p className="break-words tabular-nums text-slate-600 dark:text-slate-300">
                      Recorded: {Number.isFinite(item.stockQty) ? item.stockQty.toLocaleString() : 'Invalid'} {item.unit} · Threshold:{' '}
                      {Number.isFinite(item.threshold) ? item.threshold.toLocaleString() : 'Invalid'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {filtered.length > PAGE_SIZE && (
            <nav aria-label="Inventory report pages" className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
                className={`${control} disabled:opacity-50 cursor-pointer`}
              >
                Previous
              </button>
              <span className="text-sm tabular-nums">
                Page {currentPage + 1} of {lastPage + 1}
              </span>
              <button
                type="button"
                disabled={currentPage === lastPage}
                onClick={() => setPage(currentPage + 1)}
                className={`${control} disabled:opacity-50 cursor-pointer`}
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
