import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  Printer,
  RefreshCw,
  Star,
  Users,
  Wallet,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatKes, type ConsoleSectionId } from './types';

interface AnalyticsResponse {
  range: 'day' | 'week' | 'month' | 'year';
  today: string;
  kpis: {
    revenueTodayKes: number | null;
    revenueInRangeKes: number | null;
    expensesInRangeKes: number | null;
    netProfitInRangeKes: number | null;
    totalOrdersToday: number;
    ordersInRange: number;
    pendingOrders: number;
    preparingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    activeReservations: number;
    reservationsToday: number;
    occupiedTables: number;
    reservedTables: number;
    totalTables: number;
    registeredCustomers: number;
    avgRating: number;
    reviewCount: number;
    lowStockCount: number;
    soldOutSpecials: number;
    openComplaints: number;
    activeStaff: number;
    avgOrderValueKes: number;
  };
  series: Array<{ label: string; revenue: number; expenses: number; orders: number; reservations: number }>;
  popularDishes: Array<{ name: string; count: number; revenueKes: number }>;
  ratingBreakdown: Array<{ stars: string; count: number }>;
  peakHours: Array<{ hour: string; bookings: number }>;
}

interface DashboardOverviewProps {
  isDark: boolean;
  onNavigate: (section: ConsoleSectionId) => void;
  showFinance: boolean;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  isDark,
  onNavigate,
  showFinance,
}) => {
  const [range, setRange] = useState<'day' | 'week' | 'month' | 'year'>('week');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/staff/analytics?range=${range}`);
      const json = (await res.json()) as AnalyticsResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not load dashboard metrics.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const downloadCsv = async (type: 'reservations' | 'feedback') => {
    const res = await authFetch(`/api/staff/reports/export.csv?type=${type}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `happy-dining-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const axisColor = isDark ? '#a8a29e' : '#655e57';
  const gridColor = isDark ? '#2c2623' : '#ece7de';

  const k = data?.kpis;
  const kpiCards = [
    ...(showFinance
      ? [
          {
            label: "Today's Revenue",
            value: formatKes(k?.revenueTodayKes ?? 0),
            sub: `${formatKes(k?.revenueInRangeKes ?? 0)} this ${range}`,
            icon: Wallet,
            action: () => onNavigate('payments'),
          },
          {
            label: 'Net Profit',
            value: formatKes(k?.netProfitInRangeKes ?? 0),
            sub: `Expenses ${formatKes(k?.expensesInRangeKes ?? 0)}`,
            icon: CheckCircle2,
            action: () => onNavigate('reports'),
          },
        ]
      : []),
    {
      label: 'Orders Today',
      value: String(k?.totalOrdersToday ?? 0),
      sub: `${k?.pendingOrders ?? 0} pending · ${k?.preparingOrders ?? 0} cooking`,
      icon: ClipboardList,
      action: () => onNavigate('orders'),
    },
    {
      label: 'Active Reservations',
      value: String(k?.activeReservations ?? 0),
      sub: `${k?.reservationsToday ?? 0} scheduled today`,
      icon: CalendarDays,
      action: () => onNavigate('reservations'),
    },
    {
      label: 'Floor Occupancy',
      value: `${k?.occupiedTables ?? 0}/${k?.totalTables ?? 12}`,
      sub: `${k?.reservedTables ?? 0} reserved now`,
      icon: Users,
      action: () => onNavigate('tables'),
    },
    {
      label: 'Guest Rating',
      value: k?.reviewCount ? `${k.avgRating.toFixed(1)}★` : '—',
      sub: `${k?.reviewCount ?? 0} review(s) logged`,
      icon: Star,
      action: () => onNavigate('feedback'),
    },
    {
      label: 'Low Stock Alerts',
      value: String(k?.lowStockCount ?? 0),
      sub: `${k?.soldOutSpecials ?? 0} special(s) sold out`,
      icon: AlertTriangle,
      action: () => onNavigate('inventory'),
    },
    {
      label: 'Open Complaints',
      value: String(k?.openComplaints ?? 0),
      sub: `${k?.activeStaff ?? 0} active staff · ${k?.registeredCustomers ?? 0} guests`,
      icon: Users,
      action: () => onNavigate('support'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl leading-tight">Dashboard Overview</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Live database metrics · EAT timezone {data?.today ? `· ${data.today}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-lg border border-ink/10 dark:border-stone-700 bg-white dark:bg-[#1c1815] p-0.5">
            {(['day', 'week', 'month', 'year'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-espresso text-cream dark:bg-terracotta'
                    : 'text-stone dark:text-stone-400 hover:text-ink dark:hover:text-stone-100'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-ink/10 dark:border-stone-700 text-xs font-medium bg-white dark:bg-[#1c1815] hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void downloadCsv('reservations')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-ink/10 dark:border-stone-700 text-xs font-medium bg-white dark:bg-[#1c1815] hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className="text-left rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 hover:border-terracotta/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-stone dark:text-stone-400">
                <span>{card.label}</span>
                <Icon className="w-4 h-4 text-terracotta/80" />
              </div>
              <div className="mt-2 font-display text-2xl sm:text-[26px] tabular-nums leading-none">
                {loading && !data ? '…' : card.value}
              </div>
              <div className="mt-2 text-xs text-stone dark:text-stone-400 tabular-nums">
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg">
                {showFinance ? 'Revenue vs Expenses' : 'Orders & Reservations Trend'}
              </h2>
              <p className="text-xs text-stone dark:text-stone-400">
                Real recorded activity over the selected {range}
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.series ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#1c1815' : '#ffffff',
                    borderColor: isDark ? '#44403c' : '#e7e5e4',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                {showFinance ? (
                  <>
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue (KSh)"
                      stroke="#9a4f36"
                      fill="#9a4f36"
                      fillOpacity={0.18}
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      name="Expenses (KSh)"
                      stroke="#64748b"
                      fill="#64748b"
                      fillOpacity={0.12}
                    />
                  </>
                ) : (
                  <>
                    <Area
                      type="monotone"
                      dataKey="orders"
                      name="Orders"
                      stroke="#9a4f36"
                      fill="#9a4f36"
                      fillOpacity={0.18}
                    />
                    <Area
                      type="monotone"
                      dataKey="reservations"
                      name="Reservations"
                      stroke="#0f766e"
                      fill="#0f766e"
                      fillOpacity={0.12}
                    />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="font-display text-lg">Popular Dishes</h2>
            <p className="text-xs text-stone dark:text-stone-400">
              Ranked by quantity ordered across dine-in and takeaway
            </p>
          </div>
          {data?.popularDishes?.length ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.popularDishes} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis type="number" tick={{ fill: axisColor, fontSize: 11 }} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={120}
                    tick={{ fill: axisColor, fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1c1815' : '#ffffff',
                      borderColor: isDark ? '#44403c' : '#e7e5e4',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Portions sold" fill="#9a4f36" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-stone dark:text-stone-400 border border-dashed border-ink/15 dark:border-stone-700 rounded-xl p-6">
              <p>No completed orders yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="mt-3 px-3.5 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
              >
                Create first order
              </button>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="font-display text-lg">Peak Dining Hours</h2>
            <p className="text-xs text-stone dark:text-stone-400">
              Booking density by EAT hour
            </p>
          </div>
          {data?.peakHours?.length ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.peakHours}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="hour" tick={{ fill: axisColor, fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#1c1815' : '#ffffff',
                      borderColor: isDark ? '#44403c' : '#e7e5e4',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="bookings" name="Bookings" fill="#3b2c25" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-stone dark:text-stone-400 border border-dashed border-ink/15 dark:border-stone-700 rounded-xl">
              Peak hours populate automatically as reservations arrive.
            </div>
          )}
        </section>

        <section className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="font-display text-lg">Guest Satisfaction Breakdown</h2>
            <p className="text-xs text-stone dark:text-stone-400">
              Star distribution from verified feedback submissions
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.ratingBreakdown ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="stars" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#1c1815' : '#ffffff',
                    borderColor: isDark ? '#44403c' : '#e7e5e4',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Reviews" fill="#d97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Order status strip */}
      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-6 tabular-nums">
          <span>
            <strong className="font-semibold">{k?.completedOrders ?? 0}</strong>{' '}
            <span className="text-stone dark:text-stone-400">completed orders</span>
          </span>
          <span>
            <strong className="font-semibold">{k?.cancelledOrders ?? 0}</strong>{' '}
            <span className="text-stone dark:text-stone-400">cancelled</span>
          </span>
          {showFinance && (
            <span>
              <strong className="font-semibold">{formatKes(k?.avgOrderValueKes ?? 0)}</strong>{' '}
              <span className="text-stone dark:text-stone-400">avg paid order</span>
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => onNavigate('kitchen')}
            className="px-3 py-1.5 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
          >
            Open Kitchen Console
          </button>
          <button
            type="button"
            onClick={() => void downloadCsv('feedback')}
            className="px-3 py-1.5 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
          >
            Export Feedback CSV
          </button>
        </div>
      </div>
    </div>
  );
};
