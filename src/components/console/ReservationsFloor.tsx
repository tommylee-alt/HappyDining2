import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CalendarDays, List, Plus, RefreshCw } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatKes, statusTone } from './types';

interface ReservationRow {
  id: number;
  confirmationCode: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string;
  partySize: number;
  requestedTier: 'standard' | 'classic' | 'vip';
  tableId: number;
  tableCode: string;
  tableZone: string;
  reservationDate: string;
  startTime: string;
  status: string;
  source: string;
  dietaryNotes: string | null;
  occasionNotes: string | null;
  estimatedFeeKes: number;
  version: number;
}

interface FloorTableRow {
  id: number;
  tableCode: string;
  tier: 'standard' | 'classic' | 'vip';
  minPartySize: number;
  maxPartySize: number;
  zone: string;
  isActive: boolean;
  floorStatus: 'available' | 'reserved' | 'occupied' | 'cleaning' | 'unavailable';
  posX: number;
  posY: number;
  notes: string | null;
  upcomingReservations: Array<{
    id: number;
    confirmationCode: string;
    guestName: string;
    partySize: number;
    startTime: string;
    status: string;
  }>;
}

export const ReservationsView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [rows, setRows] = useState<ReservationRow[]>([]);
  const [view, setView] = useState<'list' | 'day' | 'week' | 'month'>('list');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    guestName: '',
    guestPhone: '',
    guestEmail: '',
    partySize: 2,
    requestedTier: 'standard',
    reservationDate: new Date().toISOString().slice(0, 10),
    startTime: '19:00',
    source: 'phone',
    dietaryNotes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/reservations');
      const json = (await res.json()) as { reservations?: ReservationRow[] };
      setRows(json.reservations ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changeStatus = async (r: ReservationRow, status: string) => {
    setError(null);
    setMessage(null);
    const res = await authFetch(`/api/staff/reservations/${r.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, version: r.version }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(j.error || 'Could not update reservation.');
      return;
    }
    setMessage(`${r.confirmationCode} marked ${status.replace('_', ' ')}.`);
    await load();
  };

  const sendReminder = async (id: number) => {
    const res = await authFetch(`/api/staff/reservations/${id}/remind`, { method: 'POST' });
    if (res.ok) setMessage('Reminder SMS/WhatsApp/Email queued.');
  };

  const expireHolds = async () => {
    const res = await authFetch('/api/staff/holds/expire', { method: 'POST' });
    const j = (await res.json().catch(() => ({}))) as { expiredCount?: number };
    setMessage(`Released ${j.expiredCount ?? 0} expired hold(s).`);
    await load();
  };

  const createBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/staff/reservations', {
      method: 'POST',
      body: JSON.stringify({ ...form, status: 'confirmed' }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(j.error || 'Could not create reservation.');
      return;
    }
    setShowAdd(false);
    setForm((p) => ({ ...p, guestName: '', guestPhone: '', guestEmail: '', dietaryNotes: '' }));
    setMessage('Reservation confirmed and assigned to an open table.');
    await load();
  };

  // Group reservations by date for calendar views
  const grouped = rows.reduce<Record<string, ReservationRow[]>>((acc, r) => {
    acc[r.reservationDate] = acc[r.reservationDate] ?? [];
    acc[r.reservationDate].push(r);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort();
  const todayStr = new Date().toISOString().slice(0, 10);
  const calendarDates =
    view === 'day'
      ? [todayStr]
      : view === 'week'
        ? Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() + i);
            return d.toISOString().slice(0, 10);
          })
        : sortedDates.length
          ? sortedDates
          : [todayStr];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Reservations</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Overlap-proof PostgreSQL booking engine with list and calendar views
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-lg border border-ink/10 dark:border-stone-700 bg-white dark:bg-[#1c1815] p-0.5 text-xs">
            {([
              ['list', 'List', List],
              ['day', 'Day', CalendarDays],
              ['week', 'Week', CalendarDays],
              ['month', 'Month', CalendarDays],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                  view === id
                    ? 'bg-espresso text-cream dark:bg-terracotta'
                    : 'text-stone dark:text-stone-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => void expireHolds()}
                className="px-3 py-1.5 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium bg-white dark:bg-[#1c1815] cursor-pointer"
              >
                Release Holds
              </button>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Booking
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-3.5 py-2 text-sm text-emerald-800 dark:text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-3.5 py-2 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {showAdd && canManage && (
        <form
          onSubmit={createBooking}
          className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input required placeholder="Guest name" value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input required placeholder="Phone (+254...)" value={form.guestPhone} onChange={(e) => setForm({ ...form, guestPhone: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input type="email" placeholder="Email (optional)" value={form.guestEmail} onChange={(e) => setForm({ ...form, guestEmail: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input type="number" min={1} max={12} value={form.partySize} onChange={(e) => setForm({ ...form, partySize: Number(e.target.value) })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums" />
          <input type="date" value={form.reservationDate} onChange={(e) => setForm({ ...form, reservationDate: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <select value={form.requestedTier} onChange={(e) => setForm({ ...form, requestedTier: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            <option value="standard">Standard (KSh 1,000)</option>
            <option value="classic">Classic (KSh 2,500)</option>
            <option value="vip">VIP (KSh 3,500)</option>
          </select>
          <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-4 py-2 cursor-pointer">
            Confirm Table
          </button>
        </form>
      )}

      {view === 'list' ? (
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Code</th>
                <th className="text-left px-4 py-3 font-medium">Guest</th>
                <th className="text-left px-4 py-3 font-medium">Date &amp; Time</th>
                <th className="text-left px-4 py-3 font-medium">Table</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-stone dark:text-stone-400">
                    No reservations found yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-parchment/40 dark:hover:bg-stone-900/40">
                    <td className="px-4 py-3 font-mono text-xs">{r.confirmationCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{r.guestName}</div>
                      <div className="text-xs text-stone dark:text-stone-400 tabular-nums">
                        {r.partySize} guests · {r.guestPhone}
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs">
                      {r.reservationDate} · {r.startTime}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.tableCode} <span className="text-stone dark:text-stone-400">({r.requestedTier.toUpperCase()} · {formatKes(r.estimatedFeeKes)})</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] border font-medium capitalize ${statusTone(r.status)}`}>
                        {r.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canManage && (
                        <div className="inline-flex flex-wrap gap-1 justify-end">
                          {r.status === 'pending_hold' && (
                            <button type="button" onClick={() => void changeStatus(r, 'confirmed')} className="px-2 py-1 rounded bg-emerald-700 text-white text-[11px] cursor-pointer">Confirm</button>
                          )}
                          {r.status === 'confirmed' && (
                            <button type="button" onClick={() => void changeStatus(r, 'seated')} className="px-2 py-1 rounded bg-sky-700 text-white text-[11px] cursor-pointer">Seat</button>
                          )}
                          {r.status === 'seated' && (
                            <button type="button" onClick={() => void changeStatus(r, 'completed')} className="px-2 py-1 rounded bg-espresso text-cream dark:bg-terracotta text-[11px] cursor-pointer">Done</button>
                          )}
                          {['pending_hold', 'confirmed'].includes(r.status) && (
                            <>
                              <button type="button" onClick={() => void sendReminder(r.id)} title="Send reminder" className="p-1 rounded border border-ink/15 dark:border-stone-700 cursor-pointer">
                                <Bell className="w-3 h-3" />
                              </button>
                              <button type="button" onClick={() => void changeStatus(r, 'cancelled')} className="px-2 py-1 rounded border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-[11px] cursor-pointer">Cancel</button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={`grid gap-3.5 ${view === 'day' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'}`}>
          {calendarDates.map((d) => {
            const list = grouped[d] ?? [];
            return (
              <div key={d} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-2.5">
                <div className="flex items-center justify-between border-b border-ink/10 dark:border-stone-800 pb-2">
                  <span className="font-semibold text-sm tabular-nums">{d}</span>
                  <span className="text-xs text-stone dark:text-stone-400">{list.length} booking(s)</span>
                </div>
                {list.length === 0 ? (
                  <p className="text-xs text-stone dark:text-stone-500 py-2">No reservations.</p>
                ) : (
                  list.map((r) => (
                    <div key={r.id} className="rounded-lg bg-parchment/50 dark:bg-stone-900/60 p-2.5 text-xs space-y-1">
                      <div className="flex justify-between font-medium">
                        <span>{r.startTime} · {r.guestName}</span>
                        <span>{r.tableCode}</span>
                      </div>
                      <div className="flex justify-between text-stone dark:text-stone-400">
                        <span>{r.partySize} guests · {r.requestedTier.toUpperCase()}</span>
                        <span className="capitalize">{r.status.replace('_', ' ')}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const TableManagementView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [floor, setFloor] = useState<FloorTableRow[]>([]);
  const [selected, setSelected] = useState<FloorTableRow | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/floor');
      const json = (await res.json()) as { tables?: FloorTableRow[] };
      const list = json.tables ?? [];
      setFloor(list);
      setSelected((prev) => (prev ? list.find((t) => t.id === prev.id) ?? list[0] ?? null : list[0] ?? null));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (table: FloorTableRow, floorStatus: FloorTableRow['floorStatus']) => {
    await authFetch(`/api/staff/tables/${table.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ floorStatus }),
    });
    await load();
  };

  const zones = Array.from(new Set(floor.map((t) => t.zone)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Table Management &amp; Floor Plan</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Interactive 12-table layout across Standard, Classic, and VIP zones
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] text-xs font-medium cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Floor
        </button>
      </div>

      {/* Status Legend */}
      <div className="flex flex-wrap gap-2 text-xs">
        {(['available', 'reserved', 'occupied', 'cleaning', 'unavailable'] as const).map((s) => (
          <span key={s} className={`px-2.5 py-1 rounded-full border capitalize font-medium ${statusTone(s)}`}>
            {s} ({floor.filter((t) => t.floorStatus === s).length})
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          {zones.map((zone) => (
            <div key={zone} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4">
              <div className="text-xs uppercase tracking-wider text-stone dark:text-stone-400 mb-3 font-medium">
                {zone}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {floor
                  .filter((t) => t.zone === zone)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelected(t)}
                      className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                        selected?.id === t.id
                          ? 'ring-2 ring-terracotta border-terracotta'
                          : 'border-ink/10 dark:border-stone-700'
                      } ${statusTone(t.floorStatus)}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xl">{t.tableCode}</span>
                        <span className="text-[10px] uppercase font-semibold">{t.tier}</span>
                      </div>
                      <div className="text-xs mt-1 tabular-nums">
                        {t.minPartySize}–{t.maxPartySize} guests
                      </div>
                      <div className="text-[11px] capitalize mt-1.5 font-medium">
                        {t.floorStatus}
                        {t.upcomingReservations.length > 0 && ` · ${t.upcomingReservations.length} today`}
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>

        <aside className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-4 h-fit">
          {selected ? (
            <>
              <div>
                <div className="text-xs uppercase tracking-wider text-stone dark:text-stone-400">{selected.zone}</div>
                <h2 className="font-display text-2xl mt-0.5">Table {selected.tableCode}</h2>
                <p className="text-sm text-stone dark:text-stone-400 tabular-nums">
                  {selected.tier.toUpperCase()} · {selected.minPartySize}–{selected.maxPartySize} guests
                </p>
              </div>
              {canManage && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-stone dark:text-stone-400">Update table status</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['available', 'reserved', 'occupied', 'cleaning', 'unavailable'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void setStatus(selected, s)}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-medium capitalize cursor-pointer ${
                          selected.floorStatus === s
                            ? 'bg-espresso text-cream border-espresso dark:bg-terracotta dark:border-terracotta'
                            : 'border-ink/15 dark:border-stone-700 hover:bg-parchment dark:hover:bg-stone-800'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="border-t border-ink/10 dark:border-stone-800 pt-3">
                <div className="text-xs font-medium text-stone dark:text-stone-400 mb-2">
                  Today&apos;s bookings on {selected.tableCode}
                </div>
                {selected.upcomingReservations.length === 0 ? (
                  <p className="text-xs text-stone dark:text-stone-500">No active bookings today.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {selected.upcomingReservations.map((u) => (
                      <li key={u.id} className="rounded-lg bg-parchment/60 dark:bg-stone-900 p-2">
                        <div className="font-medium">{u.startTime} · {u.guestName} ({u.partySize})</div>
                        <div className="text-stone dark:text-stone-400">{u.confirmationCode} · {u.status}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-stone">Select a table to manage its status.</p>
          )}
        </aside>
      </div>
    </div>
  );
};
