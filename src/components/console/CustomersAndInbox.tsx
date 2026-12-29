import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Plus, Star, Users } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatEatDateTime, formatKes, statusTone } from './types';

export const CustomersView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [customers, setCustomers] = useState<Array<{
    id: number;
    fullName: string;
    email: string | null;
    phone: string | null;
    dietaryPreferences: string | null;
    reservationsCount: number;
    ordersCount: number;
    lifetimeValueKes: number;
  }>>([]);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', dietaryPreferences: '' });
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/customers');
    const json = (await res.json()) as { customers?: typeof customers };
    setCustomers(json.customers ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/customers', { method: 'POST', body: JSON.stringify(form) });
    setForm({ fullName: '', email: '', phone: '', dietaryPreferences: '' });
    setShowAdd(false);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Customers</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Guest profiles linked with orders, bookings, and dietary notes
          </p>
        </div>
        {canManage && (
          <button type="button" onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Customer
          </button>
        )}
      </div>

      {showAdd && (
        <form onSubmit={create} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-3 py-2 cursor-pointer">Save</button>
        </form>
      )}

      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
            <tr>
              <th className="text-left px-4 py-3">Guest</th>
              <th className="text-left px-4 py-3">Contact</th>
              <th className="text-right px-4 py-3">Bookings</th>
              <th className="text-right px-4 py-3">Orders</th>
              <th className="text-right px-4 py-3">Spend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
            {customers.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-stone dark:text-stone-400"><Users className="w-5 h-5 mx-auto mb-1 opacity-60" />No customer records yet.</td></tr>
            ) : customers.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium">{c.fullName}</td>
                <td className="px-4 py-3 text-xs text-stone dark:text-stone-400">{c.email || '—'} · {c.phone || '—'}</td>
                <td className="px-4 py-3 text-right tabular-nums">{c.reservationsCount}</td>
                <td className="px-4 py-3 text-right tabular-nums">{c.ordersCount}</td>
                <td className="px-4 py-3 text-right tabular-nums font-medium">{formatKes(c.lifetimeValueKes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const FeedbackView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [reviews, setReviews] = useState<Array<{
    id: number;
    rating: number;
    guestName: string | null;
    comment: string;
    moderationStatus: string;
    confirmationCode: string | null;
    createdAt: string;
  }>>([]);

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/feedback');
    const json = (await res.json()) as { reviews?: typeof reviews };
    setReviews(json.reviews ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const moderate = async (id: number, moderationStatus: 'approved' | 'hidden' | 'pending') => {
    await authFetch(`/api/staff/feedback/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ moderationStatus }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">Feedback &amp; Reviews</h1>
        <p className="text-sm text-stone dark:text-stone-400">Moderate guest ratings before publishing to the website</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {reviews.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-ink/15 dark:border-stone-700 p-10 text-center text-sm text-stone">
            No guest reviews logged yet.
          </div>
        ) : reviews.map((r) => (
          <div key={r.id} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1 text-amber-500">
                  {Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-current" />)}
                </div>
                <div className="text-xs text-stone dark:text-stone-400 mt-0.5">
                  {r.guestName || 'Guest'} · {formatEatDateTime(r.createdAt)}
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[11px] border capitalize ${statusTone(r.moderationStatus)}`}>
                {r.moderationStatus}
              </span>
            </div>
            <p className="text-sm">{r.comment}</p>
            {canManage && (
              <div className="flex gap-1.5 pt-1">
                <button type="button" onClick={() => void moderate(r.id, 'approved')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-xs cursor-pointer">Approve</button>
                <button type="button" onClick={() => void moderate(r.id, 'hidden')} className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-xs cursor-pointer">Hide</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const SupportTicketsView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [tickets, setTickets] = useState<Array<{
    id: number;
    channel: string;
    subject: string;
    message: string;
    guestName: string | null;
    guestContact: string | null;
    status: string;
    resolutionNote: string | null;
    createdAt: string;
  }>>([]);

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/support');
    const json = (await res.json()) as { tickets?: typeof tickets };
    setTickets(json.tickets ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (id: number, status: 'open' | 'in_progress' | 'resolved') => {
    await authFetch(`/api/staff/support/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">Complaints &amp; Support</h1>
        <p className="text-sm text-stone dark:text-stone-400">WhatsApp, SMS, phone, and email inquiries from guests</p>
      </div>
      <div className="space-y-3">
        {tickets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-ink/15 dark:border-stone-700 p-10 text-center text-sm text-stone">
            <MessageSquare className="w-6 h-6 mx-auto mb-1 opacity-60" /> No open inquiries or complaints.
          </div>
        ) : tickets.map((t) => (
          <div key={t.id} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium text-sm">{t.subject}</div>
                <div className="text-xs text-stone dark:text-stone-400">
                  {t.channel.toUpperCase()} · {t.guestName || 'Guest'} ({t.guestContact || 'No contact'}) · {formatEatDateTime(t.createdAt)}
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[11px] border capitalize ${statusTone(t.status)}`}>
                {t.status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-sm text-stone dark:text-stone-300">{t.message}</p>
            {canManage && t.status !== 'resolved' && (
              <div className="flex gap-1.5 pt-1">
                {t.status === 'open' && (
                  <button type="button" onClick={() => void update(t.id, 'in_progress')} className="px-2.5 py-1 rounded border border-ink/15 dark:border-stone-700 text-xs cursor-pointer">Mark In Progress</button>
                )}
                <button type="button" onClick={() => void update(t.id, 'resolved')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-xs cursor-pointer">Resolve</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
