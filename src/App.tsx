import React, { lazy, Suspense, useState, useMemo, useEffect } from 'react';
import { Settings, DatabaseZap, LayoutDashboard } from 'lucide-react';
import { analyzeKitting } from './utils/kitting';
import { useData, DataProvider } from './DataContext';
import { useAuth } from './AuthContext';
import { apiFetch } from './utils/api';
import { BOMRequirement } from './types';

import UndoRedoWidget from '@/src/components/UndoRedoWidget';
import { useUndoRedo } from '@/src/contexts/UndoRedoContext';
import Sidebar from '@/src/shared/components/Sidebar';
import Header from '@/src/shared/components/Header';
import OperationsWorkspace from '@/src/features/core/OperationsWorkspace';
import BOMCustomizerModal from '@/src/features/kitting/components/BOMCustomizerModal';
import CreateKitModal from '@/src/features/kitting/components/CreateKitModal';
import StockTransferTab from '@/src/features/warehouse/components/StockTransferTab';
import CycleCountsTab from '@/src/features/warehouse/components/CycleCountsTab';
import CommandPaletteModal from '@/src/shared/components/CommandPaletteModal';
import BarcodeStudioModal from '@/src/shared/components/BarcodeStudioModal';
import BarcodeScannerModal from '@/src/shared/components/BarcodeScannerModal';
import OfflineStatusBar from '@/src/shared/components/OfflineStatusBar';
import { TenantProvider } from '@/src/contexts/TenantContext';
import { ToastProvider } from '@/src/contexts/ToastContext';
import { ApprovalProvider } from '@/src/contexts/ApprovalContext';
import { LedgerAuditPanel } from './features/compliance/components/LedgerAuditPanel';
import { UserDirectoryTab } from '@/src/features/compliance/components/UserDirectoryTab';
import { PackingPackageLookup } from "./features/packing/PackingLabelsPanel";
import TrustedPackingPanel from './features/packing/TrustedPackingPanel';
import TrustedDeliveryPanel from './features/delivery/TrustedDeliveryPanel';
import { PackingWorkspaceEntry } from './features/packing/PackingWorkspace';
import { ProjectsWorkspaceEntry } from './features/projects/ProjectsWorkspace';
import ToastContainer from '@/src/components/ToastContainer';
import MobileBottomNav from '@/src/shared/components/MobileBottomNav';
import { canAccessTab, getDefaultWorkspaceTab } from '@/src/features/core/workspacePolicy';

const ProjectPlanningTab = lazy(() => import('@/src/features/projects/ProjectPlanningTab'));
const ProjectPortfolioManagerTab = lazy(() => import('@/src/features/projects/ProjectPortfolioManagerTab'));
const InventoryTab = lazy(() => import('@/src/features/inventory/components/InventoryTab'));
const ProductLibrary = lazy(() => import('@/src/features/kit-builder/ProductLibrary'));
const SalesOrdersTab = lazy(() => import('@/src/features/sales/components/SalesOrdersTab'));
const StorefrontManagerTab = lazy(() => import('@/src/features/storefront/components/StorefrontManagerTab'));
const StickerMonitoringHubTab = lazy(() => import('@/src/features/stickers/StickerMonitoringHubTab'));
const KittingTab = lazy(() => import('@/src/features/kitting/components/KittingTab'));
const WarehousesTab = lazy(() => import('@/src/features/warehouse/components/WarehousesTab'));
const PredictiveAnalyticsTab = lazy(() => import('@/src/features/analytics/PredictiveAnalyticsTab'));
const PartnersTab = lazy(() => import('@/src/features/partners/components/PartnersTab'));
const PurchaseOrdersTab = lazy(() => import('@/src/features/procurement/components/PurchaseOrdersTab'));
const SupplyPlanningPanel = lazy(() => import('@/src/features/procurement/components/SupplyPlanningPanel'));
const ProductionPlanningPanel = lazy(() => import("./features/production/ProductionPlanningPanel"));
const ProductionCommandCenterTab = lazy(() => import('@/src/features/production/ProductionCommandCenterTab'));

function MainApp() {
  const { inventory, kits, transactions, loading, addInventoryItem, updateInventoryItem, deleteInventoryItem, updateKitBOM, addKitBOM, deleteKitBOM, logTransaction, salesOrders = [] } = useData();
  const { user, role, signOut } = useAuth();
  const { addAction, isProcessing } = useUndoRedo();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && canAccessTab(role, tabParam)) return tabParam;
    }
    return getDefaultWorkspaceTab(role);
  });
  const [selectedKitId, setSelectedKitId] = useState<string>('all');
  const [isBOMModalOpen, setIsBOMModalOpen] = useState(false);
  const [isCreateKitModalOpen, setIsCreateKitModalOpen] = useState(false);
  const [isBarcodeStudioOpen, setIsBarcodeStudioOpen] = useState(false);
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [projectNavParams, setProjectNavParams] = useState<{ projectId?: string; grade?: string }>({});

  const kittingAnalysis = useMemo(() => {
    const targetKitId = selectedKitId === 'all' ? (kits[0]?.id || '') : selectedKitId;
    const targetKit = kits.find(k => k.id === targetKitId) || kits[0];
    if (!targetKit) return { maxKitsPossible: 0, bottlenecks: [], missingComponents: [] };
    return analyzeKitting(inventory, targetKit);
  }, [inventory, kits, selectedKitId]);

  const activeKit = useMemo(() => {
    const targetKitId = selectedKitId === 'all' ? (kits[0]?.id || '') : selectedKitId;
    return kits.find(k => k.id === targetKitId) || kits[0];
  }, [kits, selectedKitId]);

  const handleUpdateStock = async (id: string, targetQtyOrDelta: number, isDelta = false) => {
    const item = inventory.find(i => i.id === id);
    if (!item) return;
    const oldQty = item.stockQty;
    const newQty = isDelta ? Math.max(0, oldQty + targetQtyOrDelta) : Math.max(0, targetQtyOrDelta);
    const delta = newQty - oldQty;
    if (delta === 0) return;
    
    await updateInventoryItem(id, { stockQty: newQty });
    
    await logTransaction({
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: delta > 0 ? 'add_stock' : 'adjust',
      description: `Stock change for ${item.name}`,
      items: [{ componentId: id, componentName: item.name, qtyDiff: delta }],
      diffs: [{ field: 'stockQty', oldValue: oldQty, newValue: newQty }],
    });

    addAction({
      id: `act_${Date.now()}`,
      name: `Stock Adjust: ${item.name}`,
      undo: async () => { await updateInventoryItem(id, { stockQty: oldQty }); },
      redo: async () => { await updateInventoryItem(id, { stockQty: newQty }); },
    });
  };

  const handleUpdateThreshold = async (id: string, newThreshold: number) => {
    const item = inventory.find(i => i.id === id);
    if (!item) return;
    const oldThresh = item.threshold;
    await updateInventoryItem(id, { threshold: newThreshold });
    
    addAction({
      id: `act_${Date.now()}`,
      name: `Threshold Change: ${item.name}`,
      undo: async () => { await updateInventoryItem(id, { threshold: oldThresh }); },
      redo: async () => { await updateInventoryItem(id, { threshold: newThreshold }); },
    });
  };

  const handleAddComponent = async (newItem: Omit<import('./types').InventoryItem, 'id'>) => {
    if (!['admin', 'staff'].includes(role || '')) return alert("Permission denied.");
    const id = await addInventoryItem(newItem);
    if (!id) return;
    
    await logTransaction({
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'add_stock',
      description: `Created catalog item "${newItem.name}"`,
      items: [{ componentId: id, componentName: newItem.name, qtyDiff: newItem.stockQty }],
      diffs: [{ field: 'name', oldValue: null, newValue: newItem.name }],
    });

    addAction({
      id: `act_${Date.now()}`,
      name: `Add Item: ${newItem.name}`,
      undo: async () => { await deleteInventoryItem(id); },
      redo: async () => { await addInventoryItem({ ...newItem, id } as any); },
    });
  };

  const handleUpdateComponent = async (id: string, updates: Partial<import('./types').InventoryItem>) => {
    if (!['admin', 'staff'].includes(role || '')) return alert("Permission denied.");
    const item = inventory.find(i => i.id === id);
    if (!item) return;
    const oldItem = { ...item };
    
    await updateInventoryItem(id, updates);
    
    const diffs = Object.keys(updates).map(k => ({
      field: k,
      oldValue: (oldItem as any)[k],
      newValue: (updates as any)[k],
    }));

    await logTransaction({
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'adjust',
      description: `Updated properties for "${item.name}"`,
      items: [{ componentId: id, componentName: item.name, qtyDiff: 0 }],
      diffs,
    });

    addAction({
      id: `act_${Date.now()}`,
      name: `Update ${item.name}`,
      undo: async () => { await updateInventoryItem(id, oldItem); },
      redo: async () => { await updateInventoryItem(id, updates); },
    });
  };

  const handleDeleteComponent = async (id: string) => {
    if (role !== 'admin') return alert("Only Admins can delete components.");
    const item = inventory.find(i => i.id === id);
    if (!item) return;
    
    await deleteInventoryItem(id);

    addAction({
      id: `act_${Date.now()}`,
      name: `Delete Item: ${item.name}`,
      undo: async () => { await addInventoryItem(item); },
      redo: async () => { await deleteInventoryItem(id); },
    });
  };

  const handlePackKits = async (kitId: string, count: number) => {
    if (!['admin', 'staff'].includes(role || '')) return alert("Permission denied.");
    const kit = kits.find(k => k.id === kitId);
    if (!kit) return;

    // Concurrent optimistic item updates
    const updates = kit.items.map(async (req) => {
      const item = inventory.find(i => i.id === req.componentId);
      if (item && !item.isCommon) {
        await updateInventoryItem(item.id, { stockQty: Math.max(0, item.stockQty - (req.qty * count)) });
      }
    });
    await Promise.all(updates);

    await logTransaction({
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'pack',
      kitName: kit.name,
      kitQty: count,
      description: `Packed ${count} set(s) of "${kit.name}"`,
      items: kit.items.map(req => {
        const item = inventory.find(i => i.id === req.componentId);
        return {
          componentId: req.componentId,
          componentName: item?.name || req.componentId,
          qtyDiff: -(req.qty * count),
        };
      }),
    });
  };

  const handleUnpackKits = async (kitId: string, count: number) => {
    if (!['admin', 'staff'].includes(role || '')) return alert("Permission denied.");
    const kit = kits.find(k => k.id === kitId);
    if (!kit) return;

    // Concurrent optimistic item updates
    const updates = kit.items.map(async (req) => {
      const item = inventory.find(i => i.id === req.componentId);
      if (item && !item.isCommon) {
        await updateInventoryItem(item.id, { stockQty: item.stockQty + (req.qty * count) });
      }
    });
    await Promise.all(updates);

    await logTransaction({
      id: `tx_${Date.now()}`,
      timestamp: new Date().toISOString(),
      type: 'unpack',
      kitName: kit.name,
      kitQty: count,
      description: `Unpacked ${count} set(s) of "${kit.name}" back into inventory`,
      items: kit.items.map(req => {
        const item = inventory.find(i => i.id === req.componentId);
        return {
          componentId: req.componentId,
          componentName: item?.name || req.componentId,
          qtyDiff: (req.qty * count),
        };
      }),
    });
  };

  const handleCreateKit = async (kit: Omit<import('./types').KitBOM, 'id'>) => {
    if (!['admin', 'staff'].includes(role || '')) return alert("Permission denied.");
    const newId = await addKitBOM(kit);
    if (newId) {
      setSelectedKitId(newId);
    }
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsBarcodeScannerOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
    </div>;
  }

  const handleNavigateTab = (tab: string) => {
    if (!window.dispatchEvent(new Event('projects-workspace-leave', { cancelable: true }))) return;
    if (!canAccessTab(role, tab)) {
      return;
    }
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="h-dvh w-full overflow-hidden bg-slate-50 dark:bg-slate-950 flex font-sans antialiased text-slate-800 dark:text-slate-100 transition-colors pb-[env(safe-area-inset-bottom,0px)]">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-indigo-700 focus:p-3 focus:text-white">Skip to main content</a>
      <UndoRedoWidget />
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={handleNavigateTab} 
        role={role} 
        onSignOut={signOut}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <Header
          inventory={inventory}
          maxKitsPossible={kittingAnalysis.maxKitsPossible}
          kits={kits}
          selectedKitId={selectedKitId}
          setSelectedKitId={setSelectedKitId}
          onNavigateTab={handleNavigateTab}
          onOpenCreateKitModal={() => setIsCreateKitModalOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        />

        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
          <div className="p-3 sm:p-6 md:p-8 max-w-7xl mx-auto pb-24 md:pb-8">
            <main id="main-content" tabIndex={-1}>
              <Suspense fallback={<p role="status" className="p-4 text-sm text-slate-400">Loading workspace…</p>}>
              <PackingPackageLookup />
              {import.meta.env.VITE_TRUSTED_PACKING_ENABLED==='true'&&new URLSearchParams(window.location.search).has('trusted_packing_package')&&<TrustedPackingPanel/>}
              {import.meta.env.VITE_TRUSTED_DELIVERY_ENABLED==='true'&&new URLSearchParams(window.location.search).has('trusted_packing_package')&&<TrustedDeliveryPanel/>}
              {new URLSearchParams(window.location.search).get('packing_workspace') === '1' && <PackingWorkspaceEntry direct />}
              {new URLSearchParams(window.location.search).get('projects_workspace') === '1' && <ProjectsWorkspaceEntry direct />}
              {activeTab === 'product_library' && (
                <ProductLibrary
                  onNavigateToTab={(tabId, params) => {
                    if (params) setProjectNavParams(params);
                    handleNavigateTab(tabId);
                  }}
                />
              )}
              {activeTab === 'overview' && (
                <OperationsWorkspace
                  role={role}
                  inventory={inventory}
                  kits={kits}
                  onNavigate={handleNavigateTab}
                  onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
                />
              )}

              {activeTab === 'shop' && (
                <StorefrontManagerTab role={role} />
              )}

              {activeTab === 'inventory' && (
                <div className="space-y-6">
                  {/* Primary ERP Inventory & Item Catalog */}
                  <InventoryTab
                    inventory={inventory}
                    kits={kits}
                    onUpdateStock={handleUpdateStock}
                    onUpdateThreshold={handleUpdateThreshold}
                    onAddComponent={handleAddComponent}
                    onUpdateComponent={handleUpdateComponent}
                    onDeleteComponent={handleDeleteComponent}
                    onResetInventory={() => {}}
                    onOpenBarcodeStudio={() => setIsBarcodeStudioOpen(true)}
                    onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
                  />
                </div>
              )}

              {activeTab === 'projects_hub' && (
                <ProjectPortfolioManagerTab
                  onNavigateToTab={(tabId, params) => {
                    if (params) setProjectNavParams(params);
                    handleNavigateTab(tabId);
                  }}
                />
              )}

              {activeTab === 'production_command' && (
                <ProductionCommandCenterTab />
              )}

              {activeTab === 'sticker_hub' && (
                <StickerMonitoringHubTab
                  onNavigateToTab={(tabId, params) => {
                    if (params) setProjectNavParams(params);
                    handleNavigateTab(tabId);
                  }}
                />
              )}

              {activeTab === 'kitting' && (
                <KittingTab
                  inventory={inventory}
                  kits={kits}
                  selectedKitId={selectedKitId === 'all' ? (kits[0]?.id || '') : selectedKitId}
                  setSelectedKitId={setSelectedKitId}
                  onPackKits={handlePackKits}
                  onUnpackKits={handleUnpackKits}
                  transactions={transactions}
                  onCreateKitClick={() => setIsCreateKitModalOpen(true)}
                  onConfigureKitClick={() => setIsBOMModalOpen(true)}
                  onDeleteKit={(kitId) => deleteKitBOM(kitId)}
                  onUpdateKitBOM={(kitId, reqs, meta) => updateKitBOM(kitId, reqs, meta)}
                />
              )}

              {activeTab === 'analytics' && (
                <PredictiveAnalyticsTab />
              )}

              {activeTab === 'ledger_audit' && <LedgerAuditPanel key={`${user?.organization_id}:${user?.id}`} />}

              {activeTab === 'user_directory' && (
                <UserDirectoryTab />
              )}

              {activeTab === 'purchase_orders' && (
                <PurchaseOrdersTab role={role} />
              )}

              {activeTab === 'sales_orders' && (
                <SalesOrdersTab role={role} />
              )}

              {activeTab === 'vendors' && (
                <PartnersTab role={role} />
              )}

              {activeTab === 'warehouses' && (
                <WarehousesTab role={role} />
              )}

              {activeTab === 'stock_transfer' && (
                <StockTransferTab />
              )}

              {activeTab === 'cycle_counts' && (
                <CycleCountsTab role={role} />
              )}
              </Suspense>
            </main>
          </div>
        </div>
      </div>

      {activeKit && (
        <BOMCustomizerModal
          isOpen={isBOMModalOpen}
          onClose={() => setIsBOMModalOpen(false)}
          kit={activeKit}
          inventory={inventory}
          onSaveBOM={async (kitId, updatedReqs, updatedMeta) => {
            await updateKitBOM(kitId, updatedReqs, updatedMeta);
            setIsBOMModalOpen(false);
          }}
        />
      )}

      <CreateKitModal
        isOpen={isCreateKitModalOpen}
        onClose={() => setIsCreateKitModalOpen(false)}
        onCreateKit={handleCreateKit}
      />

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        inventory={inventory}
        kits={kits}
        onNavigateTab={handleNavigateTab}
      />

      <BarcodeStudioModal
        isOpen={isBarcodeStudioOpen}
        onClose={() => setIsBarcodeStudioOpen(false)}
        inventory={inventory}
      />

      <BarcodeScannerModal
        isOpen={isBarcodeScannerOpen}
        onClose={() => setIsBarcodeScannerOpen(false)}
      />

      {/* Mobile Contextual Bottom Navigation */}
      <MobileBottomNav
        activeTab={activeTab}
        onNavigateTab={handleNavigateTab}
        onOpenScanner={() => setIsBarcodeScannerOpen(true)}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        openSoCount={salesOrders.filter((so: any) => so.status === 'PENDING' || so.status === 'PROCESSING').length}
      />
    </div>
  );
}

export default function App() {
  const { user, loading, signInWithEmailPassword, registerWithEmailPassword, signInAsGuest } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [roleSelection, setRoleSelection] = useState('viewer');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans text-white">
        <div className="bg-slate-950 p-8 rounded-3xl shadow-2xl max-w-sm w-full border border-slate-800 space-y-6 animate-fadeIn">
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-black tracking-tight text-white">NexaInventory ERP v2</h1>
            <p className="text-xs text-slate-400 font-medium">Experimind Labs Multi-Tenant SaaS</p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setIsSubmitting(true);
              try {
                if (isRegistering) {
                  await registerWithEmailPassword(email, password, name, roleSelection);
                } else {
                  await signInWithEmailPassword(email, password);
                }
              } catch (err: any) {
                alert(err.message || 'Authentication failed');
              } finally {
                setIsSubmitting(false);
              }
            }}
            className="space-y-4 text-xs"
          >
            {isRegistering && (
              <div>
                <label htmlFor="auth-name" className="block text-slate-300 font-bold mb-1">Full Name</label>
                <input
                  id="auth-name"
                  autoComplete="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-slate-300 font-bold mb-1">Email Address</label>
              <input
                id="auth-email"
                autoComplete="username"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-slate-300 font-bold mb-1">Password</label>
              <input
                id="auth-password"
                autoComplete={isRegistering ? "new-password" : "current-password"}
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl transition-all shadow-md cursor-pointer"
            >
              {isSubmitting ? 'Processing...' : isRegistering ? 'Create SaaS Account' : 'Sign In'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-800 space-y-3 text-center text-xs">
            <button
              type="button"
              onClick={() => setIsRegistering(!isRegistering)}
              className="text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer text-xs transition-colors"
            >
              {isRegistering ? 'Already have an enterprise account? Sign in' : 'Need an account? Register new user'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <TenantProvider>
      <ToastProvider>
        <ApprovalProvider>
          <DataProvider>
            <ToastContainer />
            <OfflineStatusBar />
            <MainApp />
          </DataProvider>
        </ApprovalProvider>
      </ToastProvider>
    </TenantProvider>
  );
}
