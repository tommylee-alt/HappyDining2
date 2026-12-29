import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  CalendarClock,
  CalendarDays,
  ChefHat,
  ClipboardList,
  Clock,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Table2,
  UserCircle,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { hasPermission } from '../lib/permissions';
import { apiUrl, auth, authFetch, getOrCreateSessionKey, logOut } from '../lib/firebase';
import { ConsoleAuthGate } from './console/ConsoleAuthGate';
import { DashboardOverview } from './console/DashboardOverview';
import { LiveOrdersView, KitchenConsoleView } from './console/OrdersAndKitchen';
import { ReservationsView, TableManagementView } from './console/ReservationsFloor';
import { AttendanceView, EmployeesView, ShiftsView } from './console/HrAndTeam';
import { InventoryView, MenuCmsView } from './console/MenuAndInventory';
import { CustomersView, FeedbackView, SupportTicketsView } from './console/CustomersAndInbox';
import { ExpensesView, FinancialReportsView, PaymentsView } from './console/FinanceAndReports';
import {
  ActivityLogsView,
  MyProfileView,
  NotificationsCenterView,
  SettingsView,
  WebsiteCmsView,
} from './console/WebsiteAndSystem';
import {
  CONSOLE_NAV_ITEMS,
  playAlertChime,
  type ConsoleSectionId,
  type OwnerSetupStatus,
  type StaffNotificationItem,
  type StaffProfile,
} from './console/types';

interface StaffConsoleProps {
  onClose: () => void;
}

const SECTION_ICONS: Record<ConsoleSectionId, React.ElementType> = {
  overview: LayoutDashboard,
  orders: ClipboardList,
  reservations: CalendarDays,
  tables: Table2,
  kitchen: ChefHat,
  employees: Users,
  attendance: Clock,
  shifts: CalendarClock,
  menu: UtensilsCrossed,
  specials: Sparkles,
  inventory: Boxes,
  customers: Users,
  feedback: Star,
  support: MessageSquare,
  payments: CreditCard,
  expenses: Receipt,
  reports: BarChart3,
  website: Globe,
  notifications: Bell,
  audit: Activity,
  settings: Settings,
  profile: UserCircle,
};

const THEME_STORAGE_KEY = 'hd_console_theme';
const SOUND_STORAGE_KEY = 'hd_console_sound';

export const StaffConsole: React.FC<StaffConsoleProps> = ({ onClose }) => {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [ownerSetup, setOwnerSetup] = useState<OwnerSetupStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [section, setSection] = useState<ConsoleSectionId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<StaffNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      if (profile) {
        void authFetch('/api/staff/profile', {
          method: 'PATCH',
          body: JSON.stringify({ preferredTheme: next ? 'dark' : 'light' }),
        });
      }
      return next;
    });
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadSetupStatus = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/owner/setup-status'));
      if (res.ok) {
        const j = (await res.json()) as OwnerSetupStatus;
        setOwnerSetup(j);
      }
    } catch {
      // ignore transient network check
    }
  }, []);

  const refreshSession = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const run = async () => {
      const current = auth.currentUser;
      if (!current) {
        setProfile(null);
        await loadSetupStatus();
        return;
      }
      setAuthError(null);
      try {
        const res = await authFetch('/api/staff/me');
        const contentType = res.headers.get('content-type') ?? '';
        const isJson = contentType.includes('application/json');
        const data = isJson
          ? ((await res.json().catch(() => ({}))) as {
              isStaff?: boolean;
              profile?: StaffProfile | null;
              ownerSetup?: OwnerSetupStatus;
              error?: string;
              code?: string;
            })
          : {};

        if (!isJson) {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          const isGitHubPages = host.endsWith('.github.io');
          setAuthError(
            isGitHubPages
              ? 'This GitHub Pages site is frontend-only and is not connected to the Happy Dining backend API yet. Open the AI Studio live app URL (with /#staff) to use the Staff Console right now, or set the VITE_API_BASE_URL repository variable to your hosted backend URL and redeploy.'
              : `Could not reach the backend API (HTTP ${res.status} returned ${contentType || 'non-JSON'}). Confirm the Express server is running and VITE_API_BASE_URL is configured.`,
          );
          setProfile(null);
          return;
        }

        if (data.ownerSetup) setOwnerSetup(data.ownerSetup);
        if (res.status === 401 && data.code === 'SESSION_REVOKED') {
          setAuthError(data.error || 'Session revoked. Please sign in again.');
          await logOut();
          setProfile(null);
          return;
        }
        if (!res.ok) {
          setAuthError(data.error || `Unable to verify staff permissions (HTTP ${res.status}).`);
          setProfile(null);
          return;
        }
        setProfile(data.isStaff && data.profile ? data.profile : null);
        if (data.profile?.preferredTheme) {
          setIsDark(data.profile.preferredTheme === 'dark');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setAuthError(
          msg
            ? `Could not verify your session: ${msg}`
            : 'Network error while checking your session.',
        );
      }
    };
    const promise = run().finally(() => {
      refreshInFlightRef.current = null;
    });
    refreshInFlightRef.current = promise;
    return promise;
  }, [loadSetupStatus]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      void refreshSession();
    });
    return () => unsub();
  }, [refreshSession]);

  const loadNotifications = useCallback(async () => {
    if (!profile) return;
    try {
      const res = await authFetch('/api/staff/notifications');
      if (!res.ok) return;
      const j = (await res.json()) as {
        notifications?: StaffNotificationItem[];
        unreadCount?: number;
      };
      setNotifications(j.notifications ?? []);
      setUnreadCount(j.unreadCount ?? 0);
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    void loadNotifications();

    // Header-authenticated SSE stream (JWT never placed in URL query string)
    const controller = new AbortController();
    const connect = async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;
        const token = await user.getIdToken();
        const res = await fetch(apiUrl('/api/staff/notifications/stream'), {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Session-Key': getOrCreateSessionKey(),
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';
          for (const chunk of parts) {
            const dataLine = chunk.split('\n').find((l) => l.startsWith('data:'));
            if (dataLine) {
              try {
                const payload = JSON.parse(dataLine.slice(5).trim()) as StaffNotificationItem;
                setNotifications((prev) => [payload, ...prev].slice(0, 80));
                setUnreadCount((c) => c + 1);
                if (soundRef.current) playAlertChime();
              } catch {
                // ignore malformed SSE chunk
              }
            }
          }
        }
      } catch {
        // stream closed or aborted
      }
    };
    void connect();
    return () => controller.abort();
  }, [profile, loadNotifications]);

  const can = useCallback(
    (perm: StaffProfile['permissions'][number]) =>
      Boolean(profile && (profile.isPrimaryOwner || profile.role === 'owner' || hasPermission(profile.permissions, perm))),
    [profile],
  );

  const visibleNav = useMemo(() => {
    if (!profile) return [];
    return CONSOLE_NAV_ITEMS.filter((item) => {
      if (item.permissions && !item.permissions.some((p) => can(p))) return false;
      if (searchQuery.trim()) {
        return item.label.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }
      return true;
    });
  }, [profile, can, searchQuery]);

  const navGroups = ['Operations', 'Team', 'Menu & Stock', 'Guests', 'Finance', 'System'] as const;

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#faf8f3] text-[#2b2622] flex items-center justify-center text-sm">
        Checking Happy Dining session…
      </div>
    );
  }

  if (!profile) {
    return (
      <ConsoleAuthGate
        firebaseUserEmail={fbUser?.email ?? null}
        emailVerified={Boolean(fbUser?.emailVerified)}
        isStaff={Boolean(profile)}
        ownerSetup={ownerSetup}
        authError={authError}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onClosePublic={onClose}
        onRefreshSession={refreshSession}
      />
    );
  }

  const todayLabel = new Date().toLocaleDateString('en-KE', {
    timeZone: 'Africa/Nairobi',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const renderSection = () => {
    switch (section) {
      case 'overview':
        return <DashboardOverview isDark={isDark} onNavigate={setSection} showFinance={can('finance.reports') || can('payments.view')} />;
      case 'orders':
        return <LiveOrdersView canManage={can('orders.manage')} canDiscount={can('orders.discount')} canRefund={can('orders.refund')} />;
      case 'reservations':
        return <ReservationsView canManage={can('reservations.manage')} />;
      case 'tables':
        return <TableManagementView canManage={can('tables.manage')} />;
      case 'kitchen':
        return <KitchenConsoleView canUpdate={can('kitchen.update')} />;
      case 'employees':
        return <EmployeesView canManage={can('employees.manage')} canManageSalaries={can('salaries.manage')} />;
      case 'attendance':
        return <AttendanceView />;
      case 'shifts':
        return <ShiftsView canManage={can('shifts.manage')} />;
      case 'menu':
        return <MenuCmsView mode="menu" canManage={can('menu.manage')} canPublish={can('menu.publish')} />;
      case 'specials':
        return <MenuCmsView mode="specials" canManage={can('menu.manage')} canPublish={can('menu.publish')} />;
      case 'inventory':
        return <InventoryView canManage={can('inventory.manage')} />;
      case 'customers':
        return <CustomersView canManage={can('customers.manage')} />;
      case 'feedback':
        return <FeedbackView canManage={can('feedback.manage')} />;
      case 'support':
        return <SupportTicketsView canManage={can('support.manage')} />;
      case 'payments':
        return <PaymentsView canRecord={can('payments.record')} />;
      case 'expenses':
        return <ExpensesView canManage={can('expenses.manage')} />;
      case 'reports':
        return <FinancialReportsView isDark={isDark} />;
      case 'website':
        return <WebsiteCmsView />;
      case 'notifications':
        return <NotificationsCenterView notifications={notifications} onRefresh={loadNotifications} canManageTemplates={can('notifications.manage')} />;
      case 'audit':
        return <ActivityLogsView />;
      case 'settings':
        return <SettingsView />;
      case 'profile':
        return (
          <MyProfileView
            profile={profile}
            ownerSetup={ownerSetup}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            onRefreshSession={refreshSession}
          />
        );
    }
  };

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 border-b border-ink/10 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
        {(!sidebarCollapsed || isMobile) && (
          <div className="min-w-0">
            <div className="font-display text-lg leading-none truncate">Happy Dining</div>
            <div className="text-[10px] uppercase tracking-widest text-terracotta mt-1">
              {profile.isPrimaryOwner ? 'Owner Console' : 'Staff Console'}
            </div>
          </div>
        )}
        {isMobile ? (
          <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="p-1.5 rounded-lg hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {navGroups.map((group) => {
          const items = visibleNav.filter((i) => i.group === group);
          if (!items.length) return null;
          return (
            <div key={group}>
              {(!sidebarCollapsed || isMobile) && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-stone/80 dark:text-stone-500">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = SECTION_ICONS[item.id];
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-espresso text-cream dark:bg-terracotta font-medium'
                          : 'text-ink/80 dark:text-stone-300 hover:bg-parchment dark:hover:bg-stone-800/80'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!sidebarCollapsed || isMobile) && (
                        <span className="truncate flex-1 text-left">{item.label}</span>
                      )}
                      {item.id === 'notifications' && unreadCount > 0 && (!sidebarCollapsed || isMobile) && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-rose-600 text-white font-semibold tabular-nums">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-2.5 border-t border-ink/10 dark:border-stone-800 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => void logOut()}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className={isDark ? 'dark' : ''}>
      <div className="min-h-dvh flex bg-[#f6f3ed] text-[#2b2622] dark:bg-[#12100e] dark:text-[#f4f0e8]">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col border-r border-ink/10 dark:border-stone-800 bg-white dark:bg-[#191613] transition-all shrink-0 sticky top-0 h-dvh no-print ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          {sidebarContent(false)}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex no-print">
            <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#191613] h-full border-r border-ink/10 dark:border-stone-800">
              {sidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 sticky top-0 z-30 bg-white/90 dark:bg-[#191613]/90 backdrop-blur border-b border-ink/10 dark:border-stone-800 px-3 sm:px-6 flex items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="lg:hidden p-2 rounded-lg border border-ink/10 dark:border-stone-700 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="relative hidden sm:block w-56 md:w-72">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone dark:text-stone-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to module…"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-ink/10 dark:border-stone-700 bg-[#faf8f3] dark:bg-stone-900 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <span className="hidden md:inline text-xs text-stone dark:text-stone-400 tabular-nums">
                {todayLabel} · EAT
              </span>
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? 'Alert sound on' : 'Alert sound muted'}
                className="p-2 rounded-lg border border-ink/10 dark:border-stone-700 hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-stone" />}
              </button>
              <button
                type="button"
                onClick={() => setSection('notifications')}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-ink/10 dark:border-stone-700 hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle dark mode"
                className="p-2 rounded-lg border border-ink/10 dark:border-stone-700 hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setSection('profile')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-ink/10 dark:border-stone-700 text-xs font-medium hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
              >
                {(profile.isPrimaryOwner || profile.role === 'admin') && (
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span className="max-w-[140px] truncate">{profile.displayName}</span>
                {profile.isPrimaryOwner ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-semibold">
                    Owner
                  </span>
                ) : profile.role === 'admin' ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 text-[10px] font-semibold">
                    Admin
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Public site</span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1500px] w-full mx-auto">
            {renderSection()}
          </main>
        </div>
      </div>
    </div>
  );
};
