import { ArrowRight, Boxes, ClipboardList, FolderKanban, LibraryBig, PackageCheck, ScanLine } from 'lucide-react';
import type { InventoryItem, KitBOM } from '@/src/types';
import { useData } from '@/src/DataContext';
import { buildOperationsQueue } from './operationsQueue';
import { canAccessTab, normalizePlatformRole } from './workspacePolicy';

interface OperationsWorkspaceProps {
  role: string | null;
  inventory: InventoryItem[];
  kits: KitBOM[];
  onNavigate: (tab: string) => void;
  onOpenBarcodeScanner?: () => void;
}

const workflows = [
  { tab: 'projects_hub', title: 'Plan a school project', detail: 'Review school destinations, kit requirements and material shortages.', action: 'Open school projects', icon: FolderKanban },
  { tab: 'inventory', title: 'Check inventory', detail: 'Find an item and review its recorded quantity, location and movement history.', action: 'Find an item', icon: Boxes },
  { tab: 'product_library', title: 'Manage kit blueprints', detail: 'Review kit definitions, draft changes and published versions.', action: 'Open kit library', icon: LibraryBig },
];

export default function OperationsWorkspace({ role, inventory, kits, onNavigate, onOpenBarcodeScanner }: OperationsWorkspaceProps) {
  const { purchaseOrders, salesOrders } = useData();
  const queue = buildOperationsQueue(inventory, purchaseOrders, salesOrders, kits);
  const primaryTab = normalizePlatformRole(role) === 'inventory_staff' ? 'inventory' : 'projects_hub';
  const available = workflows.filter(task => canAccessTab(role, task.tab));
  const primary = available.find(task => task.tab === primaryTab);
  const queues = [
    { tab: 'inventory', title: 'Items below threshold', count: queue.lowStock, icon: Boxes },
    { tab: 'purchase_orders', title: 'Open purchase orders', count: queue.replenishment, icon: ClipboardList },
    { tab: 'sales_orders', title: 'Open sales orders', count: queue.fulfillment, icon: PackageCheck },
  ].filter(item => canAccessTab(role, item.tab));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950 md:text-3xl dark:text-white">Operations overview</h1>
        {onOpenBarcodeScanner && (
          <button type="button" onClick={onOpenBarcodeScanner} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold hover:border-indigo-500 dark:border-slate-700 dark:bg-slate-900">
            <ScanLine size={18} aria-hidden="true" /> Scan an item
          </button>
        )}
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,2fr)]">
        <section aria-label="Workspace tasks" className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          {primary && (
            <div className="bg-indigo-950 p-6 text-white sm:p-8">
              <primary.icon size={32} strokeWidth={1.5} aria-hidden="true" />
              <h2 className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">{primary.title}</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-indigo-100">{primary.detail}</p>
              <button type="button" onClick={() => onNavigate(primary.tab)} className="mt-5 inline-flex min-h-11 items-center gap-3 rounded-lg bg-white px-4 text-sm font-semibold text-indigo-950 hover:bg-indigo-100">
                {primary.action} <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {available.filter(task => task !== primary).map(({ tab, title, detail, icon: Icon }) => (
              <button key={tab} type="button" onClick={() => onNavigate(tab)} className="flex w-full items-center gap-4 px-5 py-5 text-left hover:bg-slate-50 sm:px-8 dark:hover:bg-slate-800">
                <Icon className="shrink-0 text-indigo-600 dark:text-indigo-300" size={21} aria-hidden="true" />
                <span className="flex-1"><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">{detail}</span></span>
                <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="mb-3 text-lg font-semibold tracking-tight">Operational queues</h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {queues.map(({ tab, title, count, icon: Icon }) => (
              <li key={tab}>
                <button type="button" onClick={() => onNavigate(tab)} className="flex min-h-16 w-full items-center gap-3 rounded-md px-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Icon size={18} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span className="flex-1 font-medium">{title}</span>
                  {count > 0 && <span className="rounded-md bg-slate-100 px-2 py-1 font-semibold tabular-nums dark:bg-slate-800">{count}</span>}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
