export type PlatformRole = 'admin' | 'inventory_staff' | 'project_staff';

type LegacyRole = string | null | undefined;

const roleAliases: Record<string, PlatformRole> = {
  admin: 'admin',
  manager: 'admin',
  staff: 'inventory_staff',
  inventory_staff: 'inventory_staff',
  viewer: 'project_staff',
  project_staff: 'project_staff',
};

const sharedTabs = new Set(['overview', 'inventory', 'projects_hub', 'sales_orders', 'product_library']);

const roleTabs: Record<PlatformRole, Set<string>> = {
  admin: new Set([
    ...sharedTabs,
    'purchase_orders',
    'production_command',
    'sticker_hub',
    'kitting',
    'warehouses',
    'stock_transfer',
    'cycle_counts',
    'vendors',
    'ledger_audit',
    'user_directory',
    'analytics',
    'shop',
  ]),
  inventory_staff: new Set([
    ...sharedTabs,
    'purchase_orders',
    'production_command',
    'sticker_hub',
    'warehouses',
    'stock_transfer',
    'cycle_counts',
    'vendors',
    'kitting',
    'analytics',
    'shop',
    'user_directory',
  ]),
  project_staff: new Set([
    ...sharedTabs,
    'production_command',
    'sticker_hub',
    'warehouses',
    'stock_transfer',
    'kitting',
    'analytics',
    'shop',
    'user_directory',
  ]),
};

export function normalizePlatformRole(role: LegacyRole): PlatformRole {
  return roleAliases[role ?? ''] ?? 'inventory_staff';
}

export function canAccessTab(role: LegacyRole, tab: string): boolean {
  if (tab === 'ledger_audit') return role === 'admin' || role === 'super_admin';
  return roleTabs[normalizePlatformRole(role)].has(tab);
}

export function getDefaultWorkspaceTab(role: LegacyRole): string {
  const normalizedRole = normalizePlatformRole(role);
  return normalizedRole === 'project_staff' ? 'projects_hub' : 'overview';
}

export function getVisibleWorkspaceTabs(role: LegacyRole): string[] {
  const tabs = new Set(roleTabs[normalizePlatformRole(role)]);
  if (canAccessTab(role, 'ledger_audit')) tabs.add('ledger_audit');
  return Array.from(tabs).filter(tab => canAccessTab(role, tab));
}
