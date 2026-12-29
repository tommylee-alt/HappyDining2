import type { PermissionKey } from '../../lib/permissions';

export type ConsoleSectionId =
  | 'overview'
  | 'orders'
  | 'reservations'
  | 'tables'
  | 'kitchen'
  | 'employees'
  | 'attendance'
  | 'shifts'
  | 'menu'
  | 'specials'
  | 'inventory'
  | 'customers'
  | 'feedback'
  | 'support'
  | 'payments'
  | 'expenses'
  | 'reports'
  | 'website'
  | 'notifications'
  | 'audit'
  | 'settings'
  | 'profile';

export interface StaffProfile {
  id: number;
  userId: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  isPrimaryOwner: boolean;
  isActive: boolean;
  emailVerified: boolean;
  permissions: PermissionKey[];
  preferredTheme: 'light' | 'dark';
  mfaEnabled: boolean;
  phone: string | null;
  jobTitle: string | null;
}

export interface OwnerSetupStatus {
  isClaimed: boolean;
  authorizedEmail: string;
  ownerFullName: string;
  tokenConfigured: boolean;
}

export interface StaffNotificationItem {
  id: number;
  category: string;
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  isRead?: boolean;
  readBy?: string[];
  createdAt: string;
}

export interface NavItemConfig {
  id: ConsoleSectionId;
  label: string;
  group: 'Operations' | 'Team' | 'Menu & Stock' | 'Guests' | 'Finance' | 'System';
  permissions?: PermissionKey[];
}

export const CONSOLE_NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Dashboard Overview', group: 'Operations' },
  { id: 'orders', label: 'Live Orders', group: 'Operations', permissions: ['orders.view', 'orders.manage'] },
  { id: 'reservations', label: 'Reservations', group: 'Operations', permissions: ['reservations.view', 'reservations.manage'] },
  { id: 'tables', label: 'Table Management', group: 'Operations', permissions: ['reservations.view', 'tables.manage'] },
  { id: 'kitchen', label: 'Kitchen Console', group: 'Operations', permissions: ['kitchen.view', 'kitchen.update'] },
  { id: 'employees', label: 'Employees', group: 'Team', permissions: ['employees.view', 'employees.manage'] },
  { id: 'attendance', label: 'Staff Attendance', group: 'Team', permissions: ['attendance.self', 'attendance.manage'] },
  { id: 'shifts', label: 'Shift Scheduling', group: 'Team', permissions: ['shifts.view', 'shifts.manage'] },
  { id: 'menu', label: 'Menu Management', group: 'Menu & Stock', permissions: ['menu.view', 'menu.manage'] },
  { id: 'specials', label: "Chef's Specials", group: 'Menu & Stock', permissions: ['menu.view', 'menu.manage'] },
  { id: 'inventory', label: 'Inventory & Stock', group: 'Menu & Stock', permissions: ['inventory.view', 'inventory.manage'] },
  { id: 'customers', label: 'Customers', group: 'Guests', permissions: ['customers.view', 'customers.manage'] },
  { id: 'feedback', label: 'Feedback & Reviews', group: 'Guests', permissions: ['feedback.view', 'feedback.manage'] },
  { id: 'support', label: 'Complaints & Support', group: 'Guests', permissions: ['support.view', 'support.manage'] },
  { id: 'payments', label: 'Payments & Transactions', group: 'Finance', permissions: ['payments.view', 'payments.record'] },
  { id: 'expenses', label: 'Expenses', group: 'Finance', permissions: ['expenses.manage', 'finance.reports'] },
  { id: 'reports', label: 'Financial Reports', group: 'Finance', permissions: ['finance.reports'] },
  { id: 'website', label: 'Website Management', group: 'System', permissions: ['cms.manage'] },
  { id: 'notifications', label: 'Notifications', group: 'System', permissions: ['notifications.view'] },
  { id: 'audit', label: 'Activity Logs', group: 'System', permissions: ['audit.view'] },
  { id: 'settings', label: 'Settings', group: 'System', permissions: ['settings.manage', 'reservations.manage'] },
  { id: 'profile', label: 'My Profile', group: 'System' },
];

export function formatKes(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  return `KSh ${Math.round(amount).toLocaleString('en-KE')}`;
}

export function formatEatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-KE', {
    timeZone: 'Africa/Nairobi',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusTone(status: string): string {
  switch (status) {
    case 'confirmed':
    case 'completed':
    case 'paid':
    case 'approved':
    case 'resolved':
    case 'available':
    case 'served':
    case 'ready':
      return 'text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-800/70';
    case 'pending_hold':
    case 'pending':
    case 'accepted':
    case 'preparing':
    case 'reserved':
    case 'in_progress':
    case 'cleaning':
    case 'on_duty':
      return 'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/50 dark:border-amber-800/70';
    case 'seated':
    case 'occupied':
    case 'dispatched':
      return 'text-sky-800 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/50 dark:border-sky-800/70';
    case 'cancelled':
    case 'no_show':
    case 'refunded':
    case 'failed':
    case 'hidden':
    case 'unavailable':
    case 'expired':
      return 'text-rose-800 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/50 dark:border-rose-800/70';
    default:
      return 'text-stone bg-parchment border-ink/10 dark:text-stone-300 dark:bg-stone-800 dark:border-stone-700';
  }
}

export function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Browser autoplay policies may mute audio until user interacts
  }
}
