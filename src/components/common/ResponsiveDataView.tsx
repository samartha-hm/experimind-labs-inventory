import React from 'react';
import {
  ShieldAlert,
  MapPin,
  Minus,
  Plus,
  Edit2,
  Trash2,
  ZoomIn,
  Box,
  Infinity as InfinityIcon,
  Layers
} from 'lucide-react';
import ItemImage from '@/src/shared/components/ItemImage';

export interface ComponentItem {
  id: string;
  ipn: string;
  name: string;
  category?: string;
  footprint?: string;
  totalQuantity: number;
  reservedQuantity: number;
  unitCostMac?: number | null;
  locationPath?: string;
  isEsdSafe?: boolean;
  imageUrl?: string;
  unit?: string;
  threshold?: number;
  isCommon?: boolean;
  mpn?: string;
  description?: string;
  step?: number;
  onUpdateStock?: (id: string, newQty: number) => void;
  onSetStep?: (id: string, step: number) => void;
  onEdit?: (item: ComponentItem) => void;
  onDelete?: (id: string) => void;
  onRelocate?: (item: ComponentItem) => void;
  onZoom?: (item: ComponentItem) => void;
}

export function formatUnitCost(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value)
    : 'Unverified';
}

export interface ResponsiveDataViewProps {
  items: ComponentItem[];
  onSelectItem?: (item: ComponentItem) => void;
}

const getCategoryStyle = (category?: string) => {
  switch (category) {
    case 'Prastuti Science':
      return { bg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800', dot: 'bg-emerald-500' };
    case 'Electronics':
      return { bg: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800', dot: 'bg-indigo-500' };
    case 'Stationary':
      return { bg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800', dot: 'bg-amber-500' };
    case 'Chemicals':
      return { bg: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800', dot: 'bg-rose-500' };
    case 'Box':
      return { bg: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800', dot: 'bg-blue-500' };
    case 'Prastuti Maths':
      return { bg: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800', dot: 'bg-sky-500' };
    case 'Anubhav':
      return { bg: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800', dot: 'bg-purple-500' };
    case 'STEM Kits':
    case 'kits':
      return { bg: 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800', dot: 'bg-teal-500' };
    case 'Robotics & IoT':
      return { bg: 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-200/80 dark:border-cyan-800', dot: 'bg-cyan-500' };
    case 'Physics & Mechanics':
      return { bg: 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-800', dot: 'bg-violet-500' };
    default:
      return { bg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700', dot: 'bg-slate-400' };
  }
};

/**
 * ResponsiveDataView
 * Touch-friendly cards below md breakpoint; full-feature enterprise data table on larger screens.
 */
export function ResponsiveDataView({
  items,
  onSelectItem = () => {},
}: ResponsiveDataViewProps) {
  if (!items || items.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800">
        No components found matching current filters.
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Mobile Card Adapter (screens < 768px) */}
      <div className="flex flex-col gap-3 md:hidden">
        {items.map((item) => {
          const available = item.totalQuantity - item.reservedQuantity;
          const threshold = item.threshold ?? 10;
          const isZero = available === 0 && !item.isCommon;
          const isLow = available < threshold && !item.isCommon && !isZero;
          const catStyle = getCategoryStyle(item.category);
          const stepSize = item.step || 1;

          return (
            <div
              key={item.id}
              className={`p-4 bg-white dark:bg-slate-900 border rounded-2xl shadow-xs transition-all ${
                isZero
                  ? 'border-rose-300 dark:border-rose-800/80'
                  : isLow
                  ? 'border-amber-300 dark:border-amber-800/80'
                  : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {/* Row 1: Image, Title, Category Badge */}
              <div className="flex items-start gap-3">
                <div
                  className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 relative flex items-center justify-center cursor-pointer group/thumb"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.onZoom) item.onZoom(item);
                  }}
                  title="Click to zoom image"
                >
                  <ItemImage
                    src={item.imageUrl}
                    alt={item.name}
                    category={item.category}
                    className="w-full h-full object-contain p-1"
                  />
                  <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
                    <ZoomIn className="w-4 h-4 text-white" />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${catStyle.bg}`}>
                      {item.category || 'General'}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 truncate">
                      {item.ipn}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="block text-left text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-2 transition-colors cursor-pointer"
                  >
                    {item.name}
                  </button>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                    {item.footprint && item.footprint !== 'N/A' && (
                      <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded text-slate-600 dark:text-slate-300">
                        {item.footprint}
                      </span>
                    )}
                    {item.isEsdSafe && (
                      <span className="p-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold flex items-center gap-0.5">
                        <ShieldAlert className="w-3 h-3" /> ESD
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 2: Location, Stock Status, Stock Quantity */}
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                {item.onRelocate ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.onRelocate!(item);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 px-2 py-0.5 rounded-lg border border-amber-200/80 dark:border-amber-800"
                    title="Click to relocate bin"
                  >
                    <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                    <span className="truncate max-w-[130px]">{item.locationPath || 'Unassigned'}</span>
                  </button>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-[130px]">
                    📍 {item.locationPath || 'Unassigned'}
                  </span>
                )}

                <div className="flex items-center gap-2">
                  {isZero ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      Out of Stock
                    </span>
                  ) : isLow ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      Low Stock
                    </span>
                  ) : item.isCommon ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Unlimited
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      In Stock
                    </span>
                  )}

                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {available} <span className="font-sans font-normal text-slate-400 text-[10px]">{item.unit || 'pcs'}</span>
                  </span>
                </div>
              </div>

              {/* Row 3: Unit Cost & Stock Adjuster Actions */}
              <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">Unit Cost</span>
                  <span className="text-sm font-black text-slate-900 dark:text-white font-mono">
                    {formatUnitCost(item.unitCostMac)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {item.onUpdateStock && (
                    <div className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800/60 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                      <button
                        onClick={() => item.onUpdateStock!(item.id, Math.max(0, item.totalQuantity - stepSize))}
                        className="p-1 rounded-lg bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer"
                        title={`Deduct ${stepSize} ${item.unit || 'pcs'}`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={stepSize}
                        onChange={(e) => {
                          if (item.onSetStep) item.onSetStep(item.id, parseInt(e.target.value, 10) || 1);
                        }}
                        className="w-8 text-center py-0.5 px-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-xs font-bold text-slate-800 dark:text-slate-100"
                        title="Step size"
                      />
                      <button
                        onClick={() => item.onUpdateStock!(item.id, item.totalQuantity + stepSize)}
                        className="p-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-xs"
                        title={`Add ${stepSize} ${item.unit || 'pcs'}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {item.onEdit && (
                    <button
                      onClick={() => item.onEdit!(item)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                      title="Edit Item"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}

                  {item.onDelete && (
                    <button
                      onClick={() => item.onDelete!(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                      title="Delete Item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop & Tablet Table View (screens >= 768px) */}
      <div className="hidden md:block overflow-x-auto rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-bold text-[10px] tracking-wider sticky top-0 backdrop-blur-md">
            <tr>
              <th className="py-3 px-3 text-center w-14">Photo</th>
              <th className="py-3 px-4">Item &amp; Specifications</th>
              <th className="py-3 px-3">Category</th>
              <th className="py-3 px-3">SKU / Barcode</th>
              <th className="py-3 px-3">Storage Bin</th>
              <th className="py-3 px-3 text-center">Status</th>
              <th className="py-3 px-3 text-center">Available stock</th>
              <th className="py-3 px-3 text-right">Unit Cost</th>
              <th className="py-3 px-3 text-center">Adjust Stock</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {items.map((item) => {
              const available = item.totalQuantity - item.reservedQuantity;
              const threshold = item.threshold ?? 10;
              const isZero = available === 0 && !item.isCommon;
              const isLow = available < threshold && !item.isCommon && !isZero;
              const catStyle = getCategoryStyle(item.category);
              const progressPct = Math.min(100, (available / (threshold * 2 || 1)) * 100);
              const stepSize = item.step || 1;

              return (
                <tr
                  key={item.id}
                  onClick={() => onSelectItem(item)}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors group"
                >
                  {/* 1. Thumbnail Image with Click-to-Zoom */}
                  <td
                    className="py-2.5 px-3 text-center"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.onZoom) item.onZoom(item);
                    }}
                  >
                    <div
                      className="relative w-11 h-11 mx-auto rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center group/thumb hover:ring-2 hover:ring-indigo-500/50 transition-all"
                      title="Click to preview & inspect image"
                    >
                      <ItemImage
                        src={item.imageUrl}
                        alt={item.name}
                        category={item.category}
                        className="w-full h-full object-contain p-0.5 group-hover/thumb:scale-110 transition-transform duration-200"
                      />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
                        <ZoomIn className="w-3.5 h-3.5 text-white" />
                      </div>
                    </div>
                  </td>

                  {/* 2. Item Name & Specifications */}
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="font-bold text-left text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors text-xs leading-snug cursor-pointer block"
                    >
                      {item.name}
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      {item.mpn && (
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          MPN: {item.mpn}
                        </span>
                      )}
                      {item.footprint && item.footprint !== 'N/A' && (
                        <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50">
                          {item.footprint}
                        </span>
                      )}
                      {item.isEsdSafe && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                          <ShieldAlert className="w-3 h-3" /> ESD
                        </span>
                      )}
                      {item.description && (
                        <span className="text-[10px] text-slate-400 truncate max-w-xs hidden xl:inline">
                          {item.description}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* 3. Category */}
                  <td className="py-2.5 px-3">
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-lg border whitespace-nowrap ${catStyle.bg}`}>
                      {item.category || 'General'}
                    </span>
                  </td>

                  {/* 4. SKU / Barcode */}
                  <td className="py-2.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400 text-[11px] whitespace-nowrap">
                    {item.ipn}
                  </td>

                  {/* 5. Storage Bin Location */}
                  <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                    {item.onRelocate ? (
                      <button
                        type="button"
                        onClick={() => item.onRelocate!(item)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200/80 dark:border-amber-800/80 px-2.5 py-1 rounded-xl cursor-pointer transition-colors whitespace-nowrap"
                        title="Click to relocate bin"
                      >
                        <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>{item.locationPath || 'Unassigned'}</span>
                      </button>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-400 text-xs">
                        {item.locationPath || 'Unassigned'}
                      </span>
                    )}
                  </td>

                  {/* 6. Stock Status */}
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    {isZero ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
                        Out of Stock
                      </span>
                    ) : isLow ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Low Stock
                      </span>
                    ) : item.isCommon ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        Unlimited
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        In Stock
                      </span>
                    )}
                  </td>

                  {/* 7. Stock Level & Threshold */}
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <div className="font-mono font-bold text-slate-900 dark:text-white text-xs tabular-nums">
                      {available} <span className="font-sans font-medium text-slate-400 text-[10px]">{item.unit || 'pcs'}</span>
                    </div>
                    {!item.isCommon && (
                      <div className="flex items-center justify-center gap-1 mt-0.5">
                        <div className="w-12 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isZero ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.max(0, progressPct)}%` }}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-slate-400" title={`Safety threshold: ${threshold} ${item.unit || 'pcs'}`}>
                          /{threshold}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* 8. Unit Cost (MAC) */}
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100 text-xs whitespace-nowrap tabular-nums">
                    {formatUnitCost(item.unitCostMac)}
                  </td>

                  {/* 9. Inline Stock Stepper Adjuster */}
                  <td className="py-2.5 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    {item.onUpdateStock ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => item.onUpdateStock!(item.id, Math.max(0, item.totalQuantity - stepSize))}
                          className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                          title={`Deduct ${stepSize} ${item.unit || 'pcs'}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={stepSize}
                          onChange={(e) => {
                            if (item.onSetStep) item.onSetStep(item.id, parseInt(e.target.value, 10) || 1);
                          }}
                          className="w-8 text-center py-0.5 px-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          title="Step size"
                        />
                        <button
                          onClick={() => item.onUpdateStock!(item.id, item.totalQuantity + stepSize)}
                          className="p-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer transition-colors shadow-xs"
                          title={`Add ${stepSize} ${item.unit || 'pcs'}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-[10px]">—</span>
                    )}
                  </td>

                  {/* 10. Actions */}
                  <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      {item.onEdit && (
                        <button
                          onClick={() => item.onEdit!(item)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                          title="Edit Item Details"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {item.onDelete && (
                        <button
                          onClick={() => item.onDelete!(item.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                          title="Delete Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ResponsiveDataView;
