import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  ChefHat,
  Clock,
  Download,
  History,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';
import { BrandMark } from './BrandMark';

type ConsoleTab =
  | 'today'
  | 'reservations'
  | 'stock'
  | 'hours'
  | 'feedback'
  | 'reports'
  | 'team';

type StaffRole = 'host' | 'manager' | 'kitchen' | 'admin';

interface StaffProfile {
  userId: number;
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  isActive: boolean;
}

interface FloorTable {
  id: number;
  tableCode: string;
  tier: 'standard' | 'classic' | 'vip';
  minPartySize: number;
  maxPartySize: number;
  zone: string;
  isActive: boolean;
}

interface StaffReservation {
  id: number;
  confirmationCode: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string;
  guestPhoneMasked?: string;
  partySize: number;
  requestedTier: 'standard' | 'classic' | 'vip';
  tableId: number;
  tableCode: string;
  tableZone: string;
  reservationDate: string;
  startTime: string;
  status: string;
  holdExpiresAt: string | null;
  source: string;
  dietaryNotes: string | null;
  occasionNotes: string | null;
  estimatedFeeKes: number;
  version: number;
}

interface ReservationEventRow {
  id: number;
  eventType: string;
  actorType: string;
  actorEmail: string | null;
  reason: string | null;
  createdAt: string;
}

interface SpecialRow {
  id: string;
  name: string;
  kitchenLabel: string;
  priceKes: number;
  isAvailable: boolean;
  dailyPrepLimit: number;
  remainingPortions: number;
}

interface MenuItemRow {
  id: string;
  name: string;
  categoryLabel: string;
  priceKes: number;
  isAvailable: boolean;
}

interface OperatingHourRow {
  dayOfWeek: number;
  dayLabel: string;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
  seatingMinutes: number;
  resetBufferMinutes: number;
  holdTtlMinutes: number;
}

interface ClosureRow {
  id: number;
  title: string;
  closureType: 'holiday' | 'private_buyout' | 'emergency';
  startsAt: string;
  endsAt: string;
  notes: string | null;
}

interface FeedbackRow {
  id: number;
  rating: number;
  guestName: string | null;
  comment: string;
  confirmationCode: string | null;
  moderationStatus: 'pending' | 'approved' | 'hidden';
  createdAt: string;
}

interface SupportRow {
  id: number;
  channel: 'whatsapp' | 'phone' | 'email';
  subject: string;
  message: string;
  guestName: string | null;
  guestContact: string | null;
  confirmationCode: string | null;
  status: 'open' | 'in_progress' | 'resolved';
  handledBy: string | null;
  createdAt: string;
}

interface ReportResponse {
  dateFrom: string;
  dateTo: string;
  summary: {
    totalBookings: number;
    totalCovers: number;
    noShows: number;
    noShowRatePct: number;
    estimatedRevenueKes: number;
  };
  dailyByTier: Array<{
    date: string;
    standardCovers: number;
    classicCovers: number;
    vipCovers: number;
    totalCovers: number;
    bookings: number;
    noShows: number;
    cancelled: number;
    estimatedRevenueKes: number;
  }>;
  peakHours: Array<{ hour: string; bookings: number; covers: number }>;
}

interface StaffMemberRow {
  id: number;
  email: string;
  displayName: string;
  role: StaffRole;
  isActive: boolean;
}

interface StaffConsoleProps {
  onClose: () => void;
  onCatalogUpdated: () => void;
}

function getTodayEat(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function statusBadgeClasses(status: string): string {
  switch (status) {
    case 'confirmed':
      return 'bg-[#e6efe8] text-[#264b30] border-[#264b30]/15';
    case 'pending_hold':
      return 'bg-[#f8efe0] text-[#7a5216] border-[#C99A55]/40';
    case 'seated':
      return 'bg-[#2E211C] text-[#FAF7F2] border-[#2E211C]';
    case 'completed':
      return 'bg-[#efeae1] text-[#4f4740] border-[#2b2622]/12';
    case 'cancelled':
    case 'no_show':
    case 'expired':
      return 'bg-[#f8e7e3] text-[#7c2e1c] border-[#9a4f36]/20';
    default:
      return 'bg-[#f4f0e8] text-[#4f4740] border-[#2b2622]/10';
  }
}

export function StaffConsole({ onClose, onCatalogUpdated }: StaffConsoleProps) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<ConsoleTab>('today');
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [serviceDate, setServiceDate] = useState(getTodayEat);

  // Operational datasets
  const [floorTables, setFloorTables] = useState<FloorTable[]>([]);
  const [todayReservations, setTodayReservations] = useState<StaffReservation[]>([]);
  const [alerts, setAlerts] = useState<StaffReservation[]>([]);
  const [metrics, setMetrics] = useState({
    activeCovers: 0,
    activeHolds: 0,
    confirmedToday: 0,
    seatedNow: 0,
    openSupportTickets: 0,
    pendingFeedback: 0,
    soldOutSpecials: 0,
  });

  const [reservationsList, setReservationsList] = useState<StaffReservation[]>([]);
  const [resFilterStatus, setResFilterStatus] = useState('');
  const [resFilterDate, setResFilterDate] = useState('');
  const [showNewBooking, setShowNewBooking] = useState(false);
  const [newBooking, setNewBooking] = useState({
    guestName: '',
    guestPhone: '',
    guestEmail: '',
    partySize: 2,
    requestedTier: 'standard' as 'standard' | 'classic' | 'vip',
    reservationDate: getTodayEat(),
    startTime: '19:00',
    source: 'phone' as 'phone' | 'walk_in' | 'whatsapp',
    dietaryNotes: '',
  });
  const [historyFor, setHistoryFor] = useState<{ code: string; events: ReservationEventRow[] } | null>(null);

  const [specials, setSpecials] = useState<SpecialRow[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRow[]>([]);
  const [hours, setHours] = useState<OperatingHourRow[]>([]);
  const [closures, setClosures] = useState<ClosureRow[]>([]);
  const [newClosure, setNewClosure] = useState({
    title: '',
    closureType: 'private_buyout' as 'holiday' | 'private_buyout' | 'emergency',
    startsAt: `${getTodayEat()}T18:00`,
    endsAt: `${getTodayEat()}T22:00`,
    notes: '',
  });

  const [reviews, setReviews] = useState<FeedbackRow[]>([]);
  const [tickets, setTickets] = useState<SupportRow[]>([]);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [reportFrom, setReportFrom] = useState(() => {
    const d = new Date(Date.now() - 14 * 24 * 60 * 60_000);
    return d.toISOString().slice(0, 10);
  });
  const [reportTo, setReportTo] = useState(getTodayEat);
  const [team, setTeam] = useState<StaffMemberRow[]>([]);
  const [newMember, setNewMember] = useState({
    email: '',
    displayName: '',
    role: 'host' as StaffRole,
  });

  const notify = useCallback((text: string, isError = false) => {
    setBanner({ text, isError });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setAuthError(null);
      if (!user) {
        setStaffProfile(null);
        setAccessChecked(true);
        return;
      }
      setAccessChecked(false);
      try {
        const res = await authFetch('/api/staff/me');
        const data = (await res.json()) as { isStaff?: boolean; profile?: StaffProfile | null; error?: string };
        if (res.ok && data.isStaff && data.profile) {
          setStaffProfile(data.profile);
          if (data.profile.role === 'kitchen') {
            setTab('stock');
          }
        } else {
          setStaffProfile(null);
        }
      } catch {
        setAuthError('Could not connect to the staff verification service.');
        setStaffProfile(null);
      } finally {
        setAccessChecked(true);
      }
    });
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!staffProfile) return;
    setLoading(true);
    try {
      const res = await authFetch(`/api/staff/dashboard?date=${encodeURIComponent(serviceDate)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load dashboard.');
      setFloorTables(data.tables ?? []);
      setTodayReservations(data.reservations ?? []);
      setAlerts(data.alerts ?? []);
      if (data.metrics) setMetrics(data.metrics);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load today’s service.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, serviceDate, notify]);

  const loadReservations = useCallback(async () => {
    if (!staffProfile) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (resFilterDate) qs.set('date', resFilterDate);
      if (resFilterStatus) qs.set('status', resFilterStatus);
      const res = await authFetch(`/api/staff/reservations?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load reservations.');
      setReservationsList(data.reservations ?? []);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load reservations.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, resFilterDate, resFilterStatus, notify]);

  const loadStock = useCallback(async () => {
    if (!staffProfile) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/menu');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load menu stock.');
      setSpecials(data.chefsSpecials ?? []);
      setMenuItems(data.menuItems ?? []);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load menu stock.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, notify]);

  const loadHours = useCallback(async () => {
    if (!staffProfile) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/hours');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load operating hours.');
      setHours(data.operatingHours ?? []);
      setClosures(data.closures ?? []);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load hours.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, notify]);

  const loadFeedbackAndSupport = useCallback(async () => {
    if (!staffProfile) return;
    setLoading(true);
    try {
      const [fRes, sRes] = await Promise.all([
        authFetch('/api/staff/feedback'),
        authFetch('/api/staff/support'),
      ]);
      const fData = await fRes.json();
      const sData = await sRes.json();
      if (fRes.ok) setReviews(fData.reviews ?? []);
      if (sRes.ok) setTickets(sData.tickets ?? []);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load guest inbox.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, notify]);

  const loadReports = useCallback(async () => {
    if (!staffProfile) return;
    setLoading(true);
    try {
      const res = await authFetch(
        `/api/staff/reports?from=${encodeURIComponent(reportFrom)}&to=${encodeURIComponent(reportTo)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load reports.');
      setReport(data);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load reports.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, reportFrom, reportTo, notify]);

  const loadTeam = useCallback(async () => {
    if (!staffProfile || staffProfile.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/team');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load team.');
      setTeam(data.members ?? []);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load team.', true);
    } finally {
      setLoading(false);
    }
  }, [staffProfile, notify]);

  useEffect(() => {
    if (!staffProfile) return;
    if (tab === 'today') void loadDashboard();
    if (tab === 'reservations') void loadReservations();
    if (tab === 'stock') void loadStock();
    if (tab === 'hours') void loadHours();
    if (tab === 'feedback') void loadFeedbackAndSupport();
    if (tab === 'reports') void loadReports();
    if (tab === 'team') void loadTeam();
  }, [
    staffProfile,
    tab,
    loadDashboard,
    loadReservations,
    loadStock,
    loadHours,
    loadFeedbackAndSupport,
    loadReports,
    loadTeam,
  ]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch {
      setAuthError('Sign-in was cancelled or blocked. Please allow popups and try again.');
    }
  };

  const handleStatusChange = async (resRow: StaffReservation, nextStatus: string) => {
    try {
      const res = await authFetch(`/api/staff/reservations/${resRow.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          version: resRow.version,
          reason: `Updated to ${nextStatus} in Staff Console`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      notify(`${resRow.confirmationCode} marked ${nextStatus.replace('_', ' ')}.`);
      await Promise.all([loadDashboard(), loadReservations()]);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not update reservation.', true);
    }
  };

  const handleTableReassign = async (resRow: StaffReservation, tableId: number) => {
    try {
      const res = await authFetch(`/api/staff/reservations/${resRow.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          tableId,
          version: resRow.version,
          reason: 'Table reassigned in Staff Console',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Table reassignment failed.');
      notify(`Reassigned ${resRow.confirmationCode} successfully.`);
      await Promise.all([loadDashboard(), loadReservations()]);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Table conflict prevented reassignment.', true);
    }
  };

  const handleExpireHolds = async () => {
    try {
      const res = await authFetch('/api/staff/holds/expire', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sweep failed.');
      notify(`Released ${data.expiredCount ?? 0} expired hold(s).`);
      await loadDashboard();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not sweep holds.', true);
    }
  };

  const handleCreateWalkIn = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/staff/reservations', {
        method: 'POST',
        body: JSON.stringify(newBooking),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create booking.');
      notify(`Booked ${data.reservation.confirmationCode} on Table ${data.reservation.tableCode}.`);
      setShowNewBooking(false);
      setNewBooking({ ...newBooking, guestName: '', guestPhone: '', guestEmail: '', dietaryNotes: '' });
      await Promise.all([loadReservations(), loadDashboard()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Booking conflict or invalid input.', true);
    }
  };

  const handleOpenHistory = async (row: StaffReservation) => {
    try {
      const res = await authFetch(`/api/staff/reservations/${row.id}/events`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load audit trail.');
      setHistoryFor({ code: row.confirmationCode, events: data.events ?? [] });
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load history.', true);
    }
  };

  const handleToggleSpecial = async (s: SpecialRow, patch: Partial<SpecialRow>) => {
    try {
      const res = await authFetch(`/api/staff/specials/${encodeURIComponent(s.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update stock.');
      setSpecials((prev) => prev.map((row) => (row.id === s.id ? data.special : row)));
      onCatalogUpdated();
      notify(`Updated ${s.name}.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Stock update failed.', true);
    }
  };

  const handleToggleMenuItem = async (m: MenuItemRow) => {
    try {
      const res = await authFetch(`/api/staff/menu/${encodeURIComponent(m.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !m.isAvailable }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update dish.');
      setMenuItems((prev) => prev.map((row) => (row.id === m.id ? data.item : row)));
      onCatalogUpdated();
      notify(`${m.name} marked ${data.item.isAvailable ? 'available' : 'sold out'}.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Dish update failed.', true);
    }
  };

  const handleUpdateHour = async (h: OperatingHourRow, patch: Partial<OperatingHourRow>) => {
    try {
      const res = await authFetch(`/api/staff/hours/${h.dayOfWeek}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update hours.');
      setHours((prev) => prev.map((row) => (row.dayOfWeek === h.dayOfWeek ? data.operatingHour : row)));
      notify(`Saved ${h.dayLabel} schedule.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Hours update failed.', true);
    }
  };

  const handleAddClosure = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const startsAt = `${newClosure.startsAt}:00+03:00`;
      const endsAt = `${newClosure.endsAt}:00+03:00`;
      const res = await authFetch('/api/staff/closures', {
        method: 'POST',
        body: JSON.stringify({ ...newClosure, startsAt, endsAt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add closure.');
      setClosures((prev) => [data.closure, ...prev]);
      setNewClosure({ ...newClosure, title: '', notes: '' });
      notify('Closure added — online booking slots updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Closure save failed.', true);
    }
  };

  const handleDeleteClosure = async (id: number) => {
    try {
      const res = await authFetch(`/api/staff/closures/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not remove closure.');
      setClosures((prev) => prev.filter((c) => c.id !== id));
      notify('Closure removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove closure.', true);
    }
  };

  const handleModerateFeedback = async (id: number, moderationStatus: 'approved' | 'hidden' | 'pending') => {
    try {
      const res = await authFetch(`/api/staff/feedback/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ moderationStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update review.');
      setReviews((prev) => prev.map((r) => (r.id === id ? data.review : r)));
      notify(`Review marked ${moderationStatus}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Moderation failed.', true);
    }
  };

  const handleUpdateTicket = async (id: number, status: 'open' | 'in_progress' | 'resolved') => {
    try {
      const res = await authFetch(`/api/staff/support/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update inquiry.');
      setTickets((prev) => prev.map((t) => (t.id === id ? data.ticket : t)));
      notify(`Inquiry #${id} marked ${status.replace('_', ' ')}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', true);
    }
  };

  const handleDownloadCsv = async (type: 'reservations' | 'feedback') => {
    try {
      const url = `/api/staff/reports/export.csv?type=${type}&from=${encodeURIComponent(
        reportFrom,
      )}&to=${encodeURIComponent(reportTo)}`;
      const res = await authFetch(url);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `happy-dining-${type}-${reportTo}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      notify(`Downloaded ${type} CSV report.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not download CSV.', true);
    }
  };

  const handleAddTeamMember = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/staff/team', {
        method: 'POST',
        body: JSON.stringify(newMember),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save team member.');
      await loadTeam();
      setNewMember({ email: '', displayName: '', role: 'host' });
      notify(`Updated access for ${data.member.email}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Team update failed.', true);
    }
  };

  const canManageBookings =
    staffProfile?.role === 'host' || staffProfile?.role === 'manager' || staffProfile?.role === 'admin';
  const canManageHours = staffProfile?.role === 'manager' || staffProfile?.role === 'admin';
  const canManageStock =
    staffProfile?.role === 'kitchen' || staffProfile?.role === 'manager' || staffProfile?.role === 'admin';
  const canViewReports = staffProfile?.role === 'manager' || staffProfile?.role === 'admin';
  const isAdmin = staffProfile?.role === 'admin';

  const navItems: Array<{ id: ConsoleTab; label: string; icon: typeof LayoutDashboard; show: boolean }> = [
    { id: 'today', label: "Today's Service", icon: LayoutDashboard, show: true },
    { id: 'reservations', label: 'Reservations', icon: CalendarClock, show: true },
    { id: 'stock', label: 'Specials & Menu', icon: ChefHat, show: true },
    { id: 'hours', label: 'Hours & Closures', icon: Clock, show: canManageBookings },
    { id: 'feedback', label: 'Feedback & Support', icon: MessageSquare, show: canManageBookings },
    { id: 'reports', label: 'Reports & CSV', icon: Download, show: canViewReports },
    { id: 'team', label: 'Staff Team', icon: Users, show: isAdmin },
  ];

  // Auth Loading / Sign-In / Denied Gates
  if (!authReady || (firebaseUser && !accessChecked)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f3] px-5 text-[#2b2622]">
        <p className="font-display text-xl text-[#4f4740]">Checking staff credentials…</p>
      </div>
    );
  }

  if (!firebaseUser || !staffProfile) {
    return (
      <div className="flex min-h-screen flex-col justify-between bg-[#faf8f3] px-5 py-8 text-[#2b2622]">
        <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between">
          <div className="inline-flex items-center gap-2.5 font-display text-xl font-semibold">
            <BrandMark tone="light" />
            <span>
              Happy <span className="italic text-[#9a4f36]">Dining</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2b2622]/15 bg-white px-4 py-2 text-sm font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to website
          </button>
        </div>

        <div className="mx-auto w-full max-w-md rounded-2xl border border-[#2b2622]/10 bg-[#f4f0e8] p-8 shadow-[0_24px_54px_-24px_rgba(43,38,34,0.18)]">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#2E211C] text-[#DFBA7B]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="font-display mt-5 text-3xl font-medium tracking-tight text-[#2b2622]">
            {firebaseUser ? 'Staff access required' : 'Staff Console'}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#655e57]">
            {firebaseUser
              ? `${firebaseUser.email} is not listed as an active Happy Dining team member. Contact the restaurant administrator for access.`
              : 'Sign in with your authorized Google account to manage reservations, live specials stock, guest feedback, and service reports.'}
          </p>

          {authError && (
            <p className="mt-4 rounded-md bg-[#fae9e5] px-3.5 py-2.5 text-xs text-[#7c2e1c]">
              {authError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => void logOut()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#2E211C] px-5 text-sm font-medium text-[#FAF7F2] transition-colors hover:bg-[#9a4f36]"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[#2E211C] px-5 text-sm font-medium text-[#FAF7F2] transition-colors hover:bg-[#9a4f36]"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-[#8d847c]">123 Moi Avenue, Nairobi · EAT</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8f3] text-[#2b2622]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#2b2622]/10 bg-[#faf8f3]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-4">
            <div className="inline-flex items-center gap-2 font-display text-lg font-semibold">
              <BrandMark tone="light" />
              <span>
                Happy <span className="italic text-[#9a4f36]">Dining</span>
              </span>
            </div>
            <span className="hidden rounded border border-[#2b2622]/12 bg-[#f4f0e8] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-[#655e57] sm:inline-block">
              Staff Console · {staffProfile.role}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs text-[#655e57] md:inline">{staffProfile.email}</span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#2b2622]/15 bg-white px-3 text-xs font-medium text-[#2b2622] hover:border-[#9a4f36] hover:text-[#9a4f36]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Public site
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#2E211C] px-3 text-xs font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-6 px-5 py-6 sm:px-8 lg:grid-cols-12">
        {/* Navigation Rail */}
        <nav className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:col-span-3 lg:flex-col lg:overflow-visible xl:col-span-2">
          {navItems
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex min-h-[42px] shrink-0 items-center gap-2.5 rounded-lg px-3.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#2E211C] text-[#FAF7F2]'
                      : 'text-[#4f4740] hover:bg-[#f4f0e8] hover:text-[#2b2622]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#DFBA7B]' : 'text-[#8d847c]'}`} />
                  {item.label}
                </button>
              );
            })}
        </nav>

        {/* Main Workspace */}
        <main className="min-w-0 lg:col-span-9 xl:col-span-10">
          {banner && (
            <div
              role="status"
              className={`mb-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                banner.isError
                  ? 'border-[#9a4f36]/25 bg-[#fae9e5] text-[#7c2e1c]'
                  : 'border-[#2E211C]/12 bg-[#f4f0e8] text-[#2b2622]'
              }`}
            >
              <span>{banner.text}</span>
              <button type="button" onClick={() => setBanner(null)} aria-label="Dismiss message">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* TAB: TODAY'S SERVICE */}
          {tab === 'today' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-medium">Today&apos;s Service</h1>
                  <p className="text-sm text-[#655e57]">
                    Floor occupancy, pending holds, and VIP or dietary notes (EAT).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="date"
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                    className="min-h-[38px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  {canManageBookings && (
                    <button
                      type="button"
                      onClick={() => void handleExpireHolds()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#2b2622]/15 bg-white px-3 text-xs font-medium hover:border-[#9a4f36] hover:text-[#9a4f36]"
                    >
                      Sweep expired holds
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadDashboard()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#2E211C] px-3.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {/* KPI Row */}
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {[
                  { label: 'Active covers', value: metrics.activeCovers },
                  { label: 'Pending holds', value: metrics.activeHolds },
                  { label: 'Confirmed', value: metrics.confirmedToday },
                  { label: 'Open inquiries', value: metrics.openSupportTickets },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-5"
                  >
                    <p className="text-xs text-[#655e57]">{stat.label}</p>
                    <p className="mt-1.5 font-display text-3xl font-medium tabular-nums text-[#2b2622]">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Floor Strip (12 Tables) */}
              <section className="rounded-xl border border-[#2b2622]/10 bg-white p-6">
                <h2 className="font-display text-xl font-medium">Floor Inventory (12 tables)</h2>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                  {floorTables.map((t) => {
                    const activeForTable = todayReservations.filter(
                      (r) =>
                        r.tableId === t.id &&
                        ['pending_hold', 'confirmed', 'seated'].includes(r.status),
                    );
                    const seated = activeForTable.some((r) => r.status === 'seated');
                    return (
                      <div
                        key={t.id}
                        className={`rounded-lg border p-3.5 ${
                          seated
                            ? 'border-[#2E211C] bg-[#2E211C] text-[#FAF7F2]'
                            : activeForTable.length > 0
                              ? 'border-[#C99A55]/45 bg-[#f8efe0]/60'
                              : 'border-[#2b2622]/10 bg-[#faf8f3]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-lg font-medium">{t.tableCode}</span>
                          <span className={`text-[10px] uppercase tracking-wider ${seated ? 'text-[#DFBA7B]' : 'text-[#8d847c]'}`}>
                            {t.tier}
                          </span>
                        </div>
                        <p className={`mt-1 text-xs ${seated ? 'text-[#d9cbc0]' : 'text-[#655e57]'}`}>
                          {t.minPartySize}–{t.maxPartySize} guests · {t.zone}
                        </p>
                        <p className={`mt-2 tabular-nums text-[11px] font-medium ${seated ? 'text-[#DFBA7B]' : 'text-[#9a4f36]'}`}>
                          {activeForTable.length === 0
                            ? 'Open all day'
                            : `${activeForTable.length} active (${activeForTable[0].startTime})`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* VIP & Dietary Alerts */}
              {alerts.length > 0 && (
                <section className="rounded-xl border border-[#C99A55]/35 bg-[#f8f3ea] p-6">
                  <div className="flex items-center gap-2 text-[#9a4f36]">
                    <AlertCircle className="h-4 w-4" />
                    <h2 className="font-display text-lg font-medium text-[#2b2622]">
                      VIP &amp; Dietary Alerts
                    </h2>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {alerts.map((a) => (
                      <div key={a.id} className="rounded-lg border border-[#2b2622]/10 bg-white p-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">
                            {a.startTime} · {a.guestName} ({a.tableCode})
                          </span>
                          <span className="rounded bg-[#2E211C] px-2 py-0.5 text-[10px] uppercase text-[#DFBA7B]">
                            {a.requestedTier}
                          </span>
                        </div>
                        {a.dietaryNotes && (
                          <p className="mt-1.5 text-xs text-[#655e57]">Notes: {a.dietaryNotes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB: RESERVATIONS */}
          {tab === 'reservations' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-3xl font-medium">Reservations</h1>
                {canManageBookings && (
                  <button
                    type="button"
                    onClick={() => setShowNewBooking((v) => !v)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#2E211C] px-4 text-sm font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                  >
                    <Plus className="h-4 w-4" />
                    New walk-in / phone
                  </button>
                )}
              </div>

              {showNewBooking && (
                <form
                  onSubmit={handleCreateWalkIn}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-[#2b2622]/12 bg-[#f4f0e8] p-5 sm:grid-cols-2 md:grid-cols-4"
                >
                  <input
                    required
                    placeholder="Guest name *"
                    value={newBooking.guestName}
                    onChange={(e) => setNewBooking({ ...newBooking, guestName: e.target.value })}
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                  />
                  <input
                    required
                    placeholder="Phone *"
                    value={newBooking.guestPhone}
                    onChange={(e) => setNewBooking({ ...newBooking, guestPhone: e.target.value })}
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  <input
                    type="date"
                    required
                    value={newBooking.reservationDate}
                    onChange={(e) => setNewBooking({ ...newBooking, reservationDate: e.target.value })}
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  <input
                    type="time"
                    required
                    value={newBooking.startTime}
                    onChange={(e) => setNewBooking({ ...newBooking, startTime: e.target.value })}
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={newBooking.partySize}
                    onChange={(e) => setNewBooking({ ...newBooking, partySize: Number(e.target.value) })}
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  <select
                    value={newBooking.requestedTier}
                    onChange={(e) =>
                      setNewBooking({ ...newBooking, requestedTier: e.target.value as 'standard' | 'classic' | 'vip' })
                    }
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                  >
                    <option value="standard">Standard</option>
                    <option value="classic">Classic</option>
                    <option value="vip">VIP</option>
                  </select>
                  <select
                    value={newBooking.source}
                    onChange={(e) =>
                      setNewBooking({ ...newBooking, source: e.target.value as 'phone' | 'walk_in' | 'whatsapp' })
                    }
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                  >
                    <option value="phone">Phone</option>
                    <option value="walk_in">Walk-in</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                  <input
                    placeholder="Dietary / occasion notes"
                    value={newBooking.dietaryNotes}
                    onChange={(e) => setNewBooking({ ...newBooking, dietaryNotes: e.target.value })}
                    className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                  />
                  <div className="flex gap-2 sm:col-span-2 md:col-span-4">
                    <button
                      type="submit"
                      className="rounded-md bg-[#2E211C] px-5 py-2 text-sm font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                    >
                      Save confirmed booking
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewBooking(false)}
                      className="rounded-md border border-[#2b2622]/15 bg-white px-4 py-2 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap gap-2.5">
                <input
                  type="date"
                  value={resFilterDate}
                  onChange={(e) => setResFilterDate(e.target.value)}
                  className="min-h-[38px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                />
                <select
                  value={resFilterStatus}
                  onChange={(e) => setResFilterStatus(e.target.value)}
                  className="min-h-[38px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="pending_hold">Pending hold</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="seated">Seated</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="no_show">No show</option>
                  <option value="expired">Expired</option>
                </select>
                {(resFilterDate || resFilterStatus) && (
                  <button
                    type="button"
                    onClick={() => {
                      setResFilterDate('');
                      setResFilterStatus('');
                    }}
                    className="text-xs font-medium text-[#9a4f36] hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#2b2622]/10 bg-white">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-[#2b2622]/10 bg-[#f4f0e8] text-xs text-[#655e57]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Guest</th>
                      <th className="px-4 py-3 font-medium">When (EAT)</th>
                      <th className="px-4 py-3 font-medium">Party / Table</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2b2622]/8">
                    {reservationsList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-[#655e57]">
                          No reservations match the current filter.
                        </td>
                      </tr>
                    ) : (
                      reservationsList.map((row) => (
                        <tr key={row.id} className="hover:bg-[#faf8f3]">
                          <td className="px-4 py-3 tabular-nums font-medium">
                            {row.confirmationCode}
                            <span className="block text-[11px] font-normal text-[#8d847c]">
                              {row.source} · v{row.version}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium">{row.guestName}</span>
                            <span className="block text-xs tabular-nums text-[#655e57]">
                              {row.guestPhone}
                            </span>
                            {row.dietaryNotes && (
                              <span className="mt-0.5 block max-w-[200px] truncate text-xs text-[#9a4f36]">
                                {row.dietaryNotes}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.reservationDate}
                            <span className="block text-xs text-[#655e57]">{row.startTime}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="tabular-nums font-medium">{row.partySize} pax</span>
                            {canManageBookings && floorTables.length > 0 ? (
                              <select
                                value={row.tableId}
                                onChange={(e) => void handleTableReassign(row, Number(e.target.value))}
                                className="mt-1 block rounded border border-[#2b2622]/12 bg-[#faf8f3] px-2 py-0.5 text-xs"
                              >
                                {floorTables.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.tableCode} ({t.tier})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="block text-xs text-[#655e57]">
                                {row.tableCode} · {row.requestedTier}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-xs font-medium capitalize ${statusBadgeClasses(
                                row.status,
                              )}`}
                            >
                              {row.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {canManageBookings && row.status === 'pending_hold' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(row, 'confirmed')}
                                  className="rounded bg-[#2E211C] px-2.5 py-1 text-xs font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                                >
                                  Confirm
                                </button>
                              )}
                              {canManageBookings && row.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(row, 'seated')}
                                  className="rounded bg-[#2E211C] px-2.5 py-1 text-xs font-medium text-[#FAF7F2]"
                                >
                                  Seat
                                </button>
                              )}
                              {canManageBookings && row.status === 'seated' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(row, 'completed')}
                                  className="rounded border border-[#2b2622]/20 px-2.5 py-1 text-xs font-medium"
                                >
                                  Complete
                                </button>
                              )}
                              {canManageBookings &&
                                ['pending_hold', 'confirmed'].includes(row.status) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusChange(row, 'cancelled')}
                                    className="rounded border border-[#9a4f36]/25 px-2.5 py-1 text-xs text-[#7c2e1c] hover:bg-[#fae9e5]"
                                  >
                                    Cancel
                                  </button>
                                )}
                              {canManageBookings && row.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => void handleStatusChange(row, 'no_show')}
                                  className="rounded border border-[#9a4f36]/25 px-2.5 py-1 text-xs text-[#7c2e1c] hover:bg-[#fae9e5]"
                                >
                                  No-show
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleOpenHistory(row)}
                                title="View event history"
                                className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#2b2622]/12 text-[#655e57] hover:text-[#2b2622]"
                              >
                                <History className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: SPECIALS & MENU STOCK */}
          {tab === 'stock' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-medium">Specials &amp; Menu Stock</h1>
                <p className="text-sm text-[#655e57]">
                  Updates immediately sync to the public Chef&apos;s Specials showcase and Menu cards.
                </p>
              </div>

              <section className="rounded-xl border border-[#2b2622]/10 bg-white p-6">
                <h2 className="font-display text-xl font-medium">Chef&apos;s Specials (12 plates)</h2>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {specials.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2b2622]/10 bg-[#faf8f3] p-4"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#2b2622]">{s.name}</p>
                        <p className="text-xs text-[#655e57]">
                          {s.kitchenLabel} · <span className="tabular-nums">KSh {s.priceKes.toLocaleString()}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={200}
                          disabled={!canManageStock}
                          value={s.remainingPortions}
                          onChange={(e) =>
                            void handleToggleSpecial(s, {
                              remainingPortions: Number(e.target.value),
                              isAvailable: Number(e.target.value) > 0,
                            })
                          }
                          aria-label={`Remaining portions for ${s.name}`}
                          className="w-16 rounded border border-[#2b2622]/15 bg-white px-2 py-1 text-center text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={!canManageStock}
                          onClick={() => void handleToggleSpecial(s, { isAvailable: !s.isAvailable })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                            s.isAvailable
                              ? 'bg-[#e6efe8] text-[#264b30] hover:bg-[#d2e4d6]'
                              : 'bg-[#fae9e5] text-[#7c2e1c] hover:bg-[#f3d4cc]'
                          }`}
                        >
                          {s.isAvailable ? 'Available' : 'Sold out'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-[#2b2622]/10 bg-white p-6">
                <h2 className="font-display text-xl font-medium">Main Menu ({menuItems.length} dishes)</h2>
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {menuItems.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#2b2622]/8 bg-[#faf8f3] px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{m.name}</p>
                        <p className="text-[11px] text-[#8d847c]">
                          {m.categoryLabel} · KSh {m.priceKes.toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!canManageStock}
                        onClick={() => void handleToggleMenuItem(m)}
                        className={`shrink-0 rounded px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                          m.isAvailable
                            ? 'bg-[#e6efe8] text-[#264b30]'
                            : 'bg-[#fae9e5] text-[#7c2e1c]'
                        }`}
                      >
                        {m.isAvailable ? 'In stock' : 'Sold out'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB: HOURS & CLOSURES */}
          {tab === 'hours' && (
            <div className="space-y-6">
              <h1 className="font-display text-3xl font-medium">Hours &amp; Closures (EAT)</h1>

              <section className="overflow-x-auto rounded-xl border border-[#2b2622]/10 bg-white">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-[#2b2622]/10 bg-[#f4f0e8] text-xs text-[#655e57]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Day</th>
                      <th className="px-4 py-3 font-medium">Open</th>
                      <th className="px-4 py-3 font-medium">Close</th>
                      <th className="px-4 py-3 font-medium">Seating (min)</th>
                      <th className="px-4 py-3 font-medium">Reset (min)</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2b2622]/8">
                    {hours.map((h) => (
                      <tr key={h.dayOfWeek}>
                        <td className="px-4 py-3 font-medium">{h.dayLabel}</td>
                        <td className="px-4 py-3 tabular-nums">{h.openTime}</td>
                        <td className="px-4 py-3 tabular-nums">{h.closeTime}</td>
                        <td className="px-4 py-3 tabular-nums">{h.seatingMinutes}</td>
                        <td className="px-4 py-3 tabular-nums">{h.resetBufferMinutes}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={!canManageHours}
                            onClick={() => void handleUpdateHour(h, { isClosed: !h.isClosed })}
                            className={`rounded px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                              h.isClosed
                                ? 'bg-[#fae9e5] text-[#7c2e1c]'
                                : 'bg-[#e6efe8] text-[#264b30]'
                            }`}
                          >
                            {h.isClosed ? 'Closed' : 'Open'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="rounded-xl border border-[#2b2622]/10 bg-white p-6">
                <h2 className="font-display text-xl font-medium">Scheduled Closures &amp; Buyouts</h2>
                {canManageHours && (
                  <form onSubmit={handleAddClosure} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
                    <input
                      required
                      placeholder="Closure title *"
                      value={newClosure.title}
                      onChange={(e) => setNewClosure({ ...newClosure, title: e.target.value })}
                      className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-[#faf8f3] px-3 text-sm"
                    />
                    <select
                      value={newClosure.closureType}
                      onChange={(e) =>
                        setNewClosure({
                          ...newClosure,
                          closureType: e.target.value as 'holiday' | 'private_buyout' | 'emergency',
                        })
                      }
                      className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-[#faf8f3] px-3 text-sm"
                    >
                      <option value="private_buyout">Private buyout</option>
                      <option value="holiday">Holiday</option>
                      <option value="emergency">Emergency</option>
                    </select>
                    <input
                      type="datetime-local"
                      required
                      value={newClosure.startsAt}
                      onChange={(e) => setNewClosure({ ...newClosure, startsAt: e.target.value })}
                      className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-[#faf8f3] px-3 text-xs tabular-nums"
                    />
                    <input
                      type="datetime-local"
                      required
                      value={newClosure.endsAt}
                      onChange={(e) => setNewClosure({ ...newClosure, endsAt: e.target.value })}
                      className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-[#faf8f3] px-3 text-xs tabular-nums"
                    />
                    <div className="md:col-span-4">
                      <button
                        type="submit"
                        className="rounded-md bg-[#2E211C] px-4 py-2 text-sm font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                      >
                        Add closure window
                      </button>
                    </div>
                  </form>
                )}

                <div className="mt-5 space-y-2.5">
                  {closures.length === 0 ? (
                    <p className="text-sm text-[#655e57]">No upcoming closures scheduled.</p>
                  ) : (
                    closures.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#2b2622]/10 bg-[#faf8f3] px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium">{c.title}</p>
                          <p className="text-xs text-[#655e57]">
                            {c.closureType.replace('_', ' ')} · {new Date(c.startsAt).toLocaleString()} –{' '}
                            {new Date(c.endsAt).toLocaleString()}
                          </p>
                        </div>
                        {canManageHours && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteClosure(c.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#9a4f36]/20 text-[#7c2e1c] hover:bg-[#fae9e5]"
                            aria-label={`Delete closure ${c.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {/* TAB: FEEDBACK & SUPPORT */}
          {tab === 'feedback' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <section className="rounded-xl border border-[#2b2622]/10 bg-white p-6">
                <h2 className="font-display text-2xl font-medium">Guest Feedback</h2>
                <div className="mt-4 space-y-3">
                  {reviews.length === 0 ? (
                    <p className="text-sm text-[#655e57]">No guest reviews submitted yet.</p>
                  ) : (
                    reviews.map((r) => (
                      <div key={r.id} className="rounded-lg border border-[#2b2622]/10 bg-[#faf8f3] p-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-[#C99A55]">
                            <Star className="h-3.5 w-3.5 fill-current" />
                            <span className="tabular-nums font-semibold text-[#2b2622]">{r.rating}/5</span>
                            <span className="ml-1 text-xs text-[#655e57]">{r.guestName || 'Guest'}</span>
                          </div>
                          <span className="rounded border border-[#2b2622]/12 bg-white px-2 py-0.5 text-[11px] capitalize">
                            {r.moderationStatus}
                          </span>
                        </div>
                        <p className="mt-2 text-[#4f4740]">{r.comment}</p>
                        {canManageHours && (
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleModerateFeedback(r.id, 'approved')}
                              className="inline-flex items-center gap-1 rounded bg-[#e6efe8] px-2.5 py-1 text-xs font-medium text-[#264b30]"
                            >
                              <Check className="h-3 w-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleModerateFeedback(r.id, 'hidden')}
                              className="rounded border border-[#2b2622]/15 bg-white px-2.5 py-1 text-xs text-[#655e57]"
                            >
                              Hide
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-[#2b2622]/10 bg-white p-6">
                <h2 className="font-display text-2xl font-medium">Support &amp; Contact Logs</h2>
                <div className="mt-4 space-y-3">
                  {tickets.length === 0 ? (
                    <p className="text-sm text-[#655e57]">No inquiries logged yet.</p>
                  ) : (
                    tickets.map((t) => (
                      <div key={t.id} className="rounded-lg border border-[#2b2622]/10 bg-[#faf8f3] p-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium capitalize">
                            {t.channel} · {t.subject}
                          </span>
                          <span className="rounded border border-[#2b2622]/12 bg-white px-2 py-0.5 text-[11px] capitalize">
                            {t.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[#655e57]">{t.message}</p>
                        <div className="mt-3 flex gap-2">
                          {t.status !== 'resolved' && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateTicket(t.id, 'resolved')}
                              className="rounded bg-[#2E211C] px-2.5 py-1 text-xs font-medium text-[#FAF7F2]"
                            >
                              Mark resolved
                            </button>
                          )}
                          {t.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateTicket(t.id, 'in_progress')}
                              className="rounded border border-[#2b2622]/15 bg-white px-2.5 py-1 text-xs"
                            >
                              In progress
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {/* TAB: REPORTS & CSV */}
          {tab === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-3xl font-medium">Reports &amp; Exports</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={reportFrom}
                    onChange={(e) => setReportFrom(e.target.value)}
                    className="min-h-[38px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  <input
                    type="date"
                    value={reportTo}
                    onChange={(e) => setReportTo(e.target.value)}
                    className="min-h-[38px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDownloadCsv('reservations')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#2E211C] px-3.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Reservations CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadCsv('feedback')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#2b2622]/15 bg-white px-3.5 text-xs font-medium"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Feedback CSV
                  </button>
                </div>
              </div>

              {report && (
                <>
                  <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    <div className="rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-5">
                      <p className="text-xs text-[#655e57]">Total bookings</p>
                      <p className="mt-1 font-display text-3xl font-medium tabular-nums">
                        {report.summary.totalBookings}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-5">
                      <p className="text-xs text-[#655e57]">Total covers</p>
                      <p className="mt-1 font-display text-3xl font-medium tabular-nums">
                        {report.summary.totalCovers}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-5">
                      <p className="text-xs text-[#655e57]">No-show rate</p>
                      <p className="mt-1 font-display text-3xl font-medium tabular-nums">
                        {report.summary.noShowRatePct}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-5">
                      <p className="text-xs text-[#655e57]">Est. tier revenue</p>
                      <p className="mt-1 font-display text-3xl font-medium tabular-nums">
                        KSh {report.summary.estimatedRevenueKes.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[#2b2622]/10 bg-white">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead className="border-b border-[#2b2622]/10 bg-[#f4f0e8] text-xs text-[#655e57]">
                        <tr>
                          <th className="px-4 py-3 font-medium">Date</th>
                          <th className="px-4 py-3 font-medium">Standard</th>
                          <th className="px-4 py-3 font-medium">Classic</th>
                          <th className="px-4 py-3 font-medium">VIP</th>
                          <th className="px-4 py-3 font-medium">Total Covers</th>
                          <th className="px-4 py-3 font-medium">No-shows</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2b2622]/8 tabular-nums">
                        {report.dailyByTier.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-[#655e57]">
                              No booking records in this date range yet.
                            </td>
                          </tr>
                        ) : (
                          report.dailyByTier.map((row) => (
                            <tr key={row.date}>
                              <td className="px-4 py-3 font-medium">{row.date}</td>
                              <td className="px-4 py-3">{row.standardCovers}</td>
                              <td className="px-4 py-3">{row.classicCovers}</td>
                              <td className="px-4 py-3">{row.vipCovers}</td>
                              <td className="px-4 py-3 font-semibold">{row.totalCovers}</td>
                              <td className="px-4 py-3 text-[#7c2e1c]">{row.noShows}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB: STAFF TEAM (ADMIN ONLY) */}
          {tab === 'team' && isAdmin && (
            <div className="space-y-6">
              <h1 className="font-display text-3xl font-medium">Staff Team &amp; Roles</h1>
              <form
                onSubmit={handleAddTeamMember}
                className="grid grid-cols-1 gap-3 rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-5 md:grid-cols-4"
              >
                <input
                  type="email"
                  required
                  placeholder="staff@example.com"
                  value={newMember.email}
                  onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                  className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                />
                <input
                  required
                  placeholder="Display name"
                  value={newMember.displayName}
                  onChange={(e) => setNewMember({ ...newMember, displayName: e.target.value })}
                  className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                />
                <select
                  value={newMember.role}
                  onChange={(e) => setNewMember({ ...newMember, role: e.target.value as StaffRole })}
                  className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm"
                >
                  <option value="host">Host</option>
                  <option value="kitchen">Kitchen</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  className="rounded-md bg-[#2E211C] px-4 text-sm font-medium text-[#FAF7F2] hover:bg-[#9a4f36]"
                >
                  Save role
                </button>
              </form>

              <div className="overflow-x-auto rounded-xl border border-[#2b2622]/10 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#2b2622]/10 bg-[#f4f0e8] text-xs text-[#655e57]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2b2622]/8">
                    {team.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-medium">{m.displayName}</td>
                        <td className="px-4 py-3 text-[#655e57]">{m.email}</td>
                        <td className="px-4 py-3 uppercase text-xs font-semibold text-[#9a4f36]">
                          {m.role}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Event History Modal */}
      {historyFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-5"
          onClick={() => setHistoryFor(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#2b2622]/10 bg-[#faf8f3] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#2b2622]/10 pb-3">
              <h3 className="font-display text-xl font-medium">
                Audit trail · {historyFor.code}
              </h3>
              <button type="button" onClick={() => setHistoryFor(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 max-h-[340px] space-y-3 overflow-y-auto text-sm">
              {historyFor.events.map((ev) => (
                <div key={ev.id} className="rounded-lg border border-[#2b2622]/8 bg-white p-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#655e57]">
                    <span className="font-medium capitalize text-[#2b2622]">
                      {ev.eventType.replace(/_/g, ' ')}
                    </span>
                    <span className="tabular-nums">{new Date(ev.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#4f4740]">
                    {ev.reason || 'Recorded automatically.'}{' '}
                    {ev.actorEmail ? `(${ev.actorEmail})` : `(${ev.actorType})`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
