import type { StaffRole } from '../db/schema.ts';

export type PermissionKey =
  | 'dashboard.view'
  | 'orders.view'
  | 'orders.manage'
  | 'orders.discount'
  | 'orders.refund'
  | 'kitchen.view'
  | 'kitchen.update'
  | 'reservations.view'
  | 'reservations.manage'
  | 'tables.manage'
  | 'employees.view'
  | 'employees.manage'
  | 'attendance.self'
  | 'attendance.manage'
  | 'shifts.view'
  | 'shifts.manage'
  | 'salaries.manage'
  | 'menu.view'
  | 'menu.manage'
  | 'menu.publish'
  | 'inventory.view'
  | 'inventory.manage'
  | 'customers.view'
  | 'customers.manage'
  | 'feedback.view'
  | 'feedback.manage'
  | 'support.view'
  | 'support.manage'
  | 'payments.view'
  | 'payments.record'
  | 'expenses.manage'
  | 'finance.reports'
  | 'cms.manage'
  | 'notifications.view'
  | 'notifications.manage'
  | 'audit.view'
  | 'settings.manage';

export const ALL_PERMISSIONS: Array<{ key: PermissionKey; label: string; group: string }> = [
  { key: 'dashboard.view', label: 'View dashboard overview', group: 'Overview' },
  { key: 'orders.view', label: 'View live orders', group: 'Orders' },
  { key: 'orders.manage', label: 'Create & update orders', group: 'Orders' },
  { key: 'orders.discount', label: 'Apply order discounts', group: 'Orders' },
  { key: 'orders.refund', label: 'Process order refunds', group: 'Orders' },
  { key: 'kitchen.view', label: 'View kitchen display', group: 'Kitchen' },
  { key: 'kitchen.update', label: 'Update kitchen prep status', group: 'Kitchen' },
  { key: 'reservations.view', label: 'View reservations', group: 'Floor' },
  { key: 'reservations.manage', label: 'Manage reservations & holds', group: 'Floor' },
  { key: 'tables.manage', label: 'Manage floor plan & table status', group: 'Floor' },
  { key: 'employees.view', label: 'View employee directory', group: 'Team' },
  { key: 'employees.manage', label: 'Invite, edit & suspend staff', group: 'Team' },
  { key: 'attendance.self', label: 'Clock in / out self', group: 'Team' },
  { key: 'attendance.manage', label: 'Manage all attendance logs', group: 'Team' },
  { key: 'shifts.view', label: 'View shift schedule', group: 'Team' },
  { key: 'shifts.manage', label: 'Assign & edit shifts', group: 'Team' },
  { key: 'salaries.manage', label: 'Record salaries & payroll', group: 'Team' },
  { key: 'menu.view', label: 'View menu & specials', group: 'Menu' },
  { key: 'menu.manage', label: 'Edit dishes & availability', group: 'Menu' },
  { key: 'menu.publish', label: 'Publish menu to website', group: 'Menu' },
  { key: 'inventory.view', label: 'View stock & suppliers', group: 'Stock' },
  { key: 'inventory.manage', label: 'Update stock, waste & recipes', group: 'Stock' },
  { key: 'customers.view', label: 'View customer directory', group: 'Guests' },
  { key: 'customers.manage', label: 'Edit customer records', group: 'Guests' },
  { key: 'feedback.view', label: 'View guest reviews', group: 'Guests' },
  { key: 'feedback.manage', label: 'Moderate guest reviews', group: 'Guests' },
  { key: 'support.view', label: 'View complaints & inquiries', group: 'Guests' },
  { key: 'support.manage', label: 'Respond & resolve tickets', group: 'Guests' },
  { key: 'payments.view', label: 'View payments ledger', group: 'Finance' },
  { key: 'payments.record', label: 'Record guest payments', group: 'Finance' },
  { key: 'expenses.manage', label: 'Log restaurant expenses', group: 'Finance' },
  { key: 'finance.reports', label: 'View revenue & profit reports', group: 'Finance' },
  { key: 'cms.manage', label: 'Edit & publish website content', group: 'Website' },
  { key: 'notifications.view', label: 'View live notifications', group: 'System' },
  { key: 'notifications.manage', label: 'Edit SMS/WA/Email templates', group: 'System' },
  { key: 'audit.view', label: 'View activity & audit logs', group: 'System' },
  { key: 'settings.manage', label: 'Manage restaurant settings', group: 'System' },
];

export const ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'Owner',
  admin: 'Administrator',
  manager: 'Restaurant Manager',
  receptionist: 'Receptionist',
  waiter: 'Waiter',
  chef: 'Chef',
  kitchen_staff: 'Kitchen Staff',
  cashier: 'Cashier',
  inventory_manager: 'Inventory Manager',
  host: 'Receptionist',
  kitchen: 'Kitchen Staff',
};

export const ASSIGNABLE_ROLES: Array<{ id: StaffRole; label: string }> = [
  { id: 'admin', label: 'Administrator' },
  { id: 'manager', label: 'Restaurant Manager' },
  { id: 'receptionist', label: 'Receptionist' },
  { id: 'waiter', label: 'Waiter' },
  { id: 'chef', label: 'Chef' },
  { id: 'kitchen_staff', label: 'Kitchen Staff' },
  { id: 'cashier', label: 'Cashier' },
  { id: 'inventory_manager', label: 'Inventory Manager' },
];

const ALL_KEYS = ALL_PERMISSIONS.map((p) => p.key);

export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRole, PermissionKey[]> = {
  owner: ALL_KEYS,
  admin: ALL_KEYS.filter((k) => k !== 'salaries.manage' || true),
  manager: [
    'dashboard.view',
    'orders.view',
    'orders.manage',
    'orders.discount',
    'orders.refund',
    'kitchen.view',
    'kitchen.update',
    'reservations.view',
    'reservations.manage',
    'tables.manage',
    'employees.view',
    'employees.manage',
    'attendance.self',
    'attendance.manage',
    'shifts.view',
    'shifts.manage',
    'menu.view',
    'menu.manage',
    'menu.publish',
    'inventory.view',
    'inventory.manage',
    'customers.view',
    'customers.manage',
    'feedback.view',
    'feedback.manage',
    'support.view',
    'support.manage',
    'payments.view',
    'payments.record',
    'expenses.manage',
    'finance.reports',
    'notifications.view',
    'notifications.manage',
    'audit.view',
  ],
  receptionist: [
    'dashboard.view',
    'reservations.view',
    'reservations.manage',
    'tables.manage',
    'orders.view',
    'customers.view',
    'feedback.view',
    'support.view',
    'support.manage',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  host: [
    'dashboard.view',
    'reservations.view',
    'reservations.manage',
    'tables.manage',
    'orders.view',
    'customers.view',
    'feedback.view',
    'support.view',
    'support.manage',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  waiter: [
    'dashboard.view',
    'orders.view',
    'orders.manage',
    'tables.manage',
    'reservations.view',
    'menu.view',
    'customers.view',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  chef: [
    'dashboard.view',
    'kitchen.view',
    'kitchen.update',
    'orders.view',
    'menu.view',
    'menu.manage',
    'inventory.view',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  kitchen_staff: [
    'dashboard.view',
    'kitchen.view',
    'kitchen.update',
    'orders.view',
    'menu.view',
    'menu.manage',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  kitchen: [
    'dashboard.view',
    'kitchen.view',
    'kitchen.update',
    'orders.view',
    'menu.view',
    'menu.manage',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  cashier: [
    'dashboard.view',
    'orders.view',
    'orders.manage',
    'orders.discount',
    'payments.view',
    'payments.record',
    'customers.view',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
  inventory_manager: [
    'dashboard.view',
    'inventory.view',
    'inventory.manage',
    'menu.view',
    'expenses.manage',
    'attendance.self',
    'shifts.view',
    'notifications.view',
  ],
};

export function resolvePermissions(
  role: StaffRole,
  isPrimaryOwner: boolean,
  overrides?: Record<string, boolean> | null,
): PermissionKey[] {
  if (isPrimaryOwner || role === 'owner') {
    return [...ALL_KEYS];
  }
  const set = new Set<PermissionKey>(ROLE_DEFAULT_PERMISSIONS[role] ?? []);
  if (overrides && typeof overrides === 'object') {
    for (const [key, allowed] of Object.entries(overrides)) {
      if (ALL_KEYS.includes(key as PermissionKey)) {
        if (allowed) {
          set.add(key as PermissionKey);
        } else {
          set.delete(key as PermissionKey);
        }
      }
    }
  }
  return Array.from(set);
}

export function hasPermission(
  permissions: readonly string[],
  required: PermissionKey,
): boolean {
  return permissions.includes(required);
}
