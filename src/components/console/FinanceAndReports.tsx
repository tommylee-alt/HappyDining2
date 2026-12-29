import React, { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Printer } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatEatDateTime, formatKes, statusTone } from './types';

export const PaymentsView: React.FC<{ canRecord: boolean }> = ({ canRecord }) => {
  const [rows, setRows] = useState<Array<{
    id: number;
    receiptNumber: string;
    orderNumber: string | null;
    customerName: string | null;
    method: string;
    amountKes: number;
    status: string;
    providerReference: string | null;
    createdAt: string;
  }>>([]);
  const [form, setForm] = useState({ method: 'mpesa', amountKes: '', status: 'paid', providerReference: '', notes: '' });

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/payments');
    const j = (await res.json()) as { payments?: typeof rows };
    setRows(j.payments ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const record = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/payments', {
      method: 'POST',
      body: JSON.stringify({ ...form, amountKes: Number(form.amountKes) }),
    });
    setForm({ method: 'mpesa', amountKes: '', status: 'paid', providerReference: '', notes: '' });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">Payments &amp; Transactions</h1>
        <p className="text-sm text-stone dark:text-stone-400">
          Manual ledger for Cash, M-Pesa, Card, and Bank transfers (connect live PSP webhooks anytime)
        </p>
      </div>
      {canRecord && (
        <form onSubmit={record} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
          <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            <option value="mpesa">M-Pesa</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank transfer</option>
          </select>
          <input required type="number" min={1} placeholder="Amount (KES)" value={form.amountKes} onChange={(e) => setForm({ ...form, amountKes: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums" />
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="refunded">Refunded</option>
          </select>
          <input placeholder="Ref code (e.g. M-Pesa TX)" value={form.providerReference} onChange={(e) => setForm({ ...form, providerReference: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-3 py-2 cursor-pointer">Record</button>
        </form>
      )}
      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
            <tr>
              <th className="text-left px-4 py-3">Receipt</th>
              <th className="text-left px-4 py-3">Method</th>
              <th className="text-left px-4 py-3">Reference</th>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Status</th>
              <th className="text-right px-4 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-stone">No payment records logged yet.</td></tr>
            ) : rows.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs">{p.receiptNumber}</td>
                <td className="px-4 py-3 uppercase text-xs font-medium">{p.method.replace('_', ' ')}</td>
                <td className="px-4 py-3 text-xs text-stone dark:text-stone-400">{p.providerReference || '—'}</td>
                <td className="px-4 py-3 text-xs tabular-nums">{formatEatDateTime(p.createdAt)}</td>
                <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[11px] border capitalize ${statusTone(p.status)}`}>{p.status}</span></td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatKes(p.amountKes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ExpensesView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [rows, setRows] = useState<Array<{
    id: number;
    category: string;
    title: string;
    vendor: string | null;
    amountKes: number;
    expenseDate: string;
    paymentMethod: string;
  }>>([]);
  const [form, setForm] = useState({
    category: 'Supplies',
    title: '',
    vendor: '',
    amountKes: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
  });

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/expenses');
    const j = (await res.json()) as { expenses?: typeof rows };
    setRows(j.expenses ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/expenses', {
      method: 'POST',
      body: JSON.stringify({ ...form, amountKes: Number(form.amountKes) }),
    });
    setForm({ ...form, title: '', vendor: '', amountKes: '' });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">Expenses</h1>
        <p className="text-sm text-stone dark:text-stone-400">Track food supplies, utilities, rent, maintenance, and payroll outflows</p>
      </div>
      {canManage && (
        <form onSubmit={submit} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5">
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            <option>Supplies</option>
            <option>Utilities</option>
            <option>Rent</option>
            <option>Maintenance</option>
            <option>Salaries</option>
            <option>Marketing</option>
          </select>
          <input required placeholder="Expense title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="sm:col-span-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input required type="number" min={1} placeholder="KES" value={form.amountKes} onChange={(e) => setForm({ ...form, amountKes: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums" />
          <input type="date" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-3 py-2 cursor-pointer">Log</button>
        </form>
      )}
      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
        <table className="w-full text-sm min-w-[580px]">
          <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
            <tr>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Category</th>
              <th className="text-left px-4 py-3">Title</th>
              <th className="text-right px-4 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
            {rows.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-stone">No expenses logged yet.</td></tr>
            ) : rows.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3 text-xs tabular-nums">{e.expenseDate}</td>
                <td className="px-4 py-3 text-xs">{e.category}</td>
                <td className="px-4 py-3 font-medium">{e.title}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatKes(e.amountKes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const FinancialReportsView: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const [summary, setSummary] = useState<{
    from: string;
    to: string;
    totals: { grossPaidKes: number; pendingCollectionKes: number; refundedKes: number; expensesKes: number; netProfitKes: number };
    byMethod: Array<{ method: string; amountKes: number }>;
    byExpenseCategory: Array<{ category: string; amountKes: number }>;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await authFetch('/api/staff/finance/summary');
      const j = (await res.json()) as typeof summary;
      setSummary(j);
    })();
  }, []);

  const exportCsv = async (kind: 'payments' | 'expenses') => {
    const res = await authFetch(`/api/staff/finance/export.csv?kind=${kind}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `happy-dining-${kind}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const t = summary?.totals;
  const axisColor = isDark ? '#a8a29e' : '#655e57';
  const gridColor = isDark ? '#2c2623' : '#ece7de';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Financial Reports</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Profit &amp; loss summary {summary ? `(${summary.from} to ${summary.to})` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button type="button" onClick={() => void exportCsv('payments')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] text-xs font-medium cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Payments CSV
          </button>
          <button type="button" onClick={() => void exportCsv('expenses')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] text-xs font-medium cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Expenses CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> Print PDF Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {[
          ['Gross Paid', t?.grossPaidKes],
          ['Pending', t?.pendingCollectionKes],
          ['Refunded', t?.refundedKes],
          ['Expenses', t?.expensesKes],
          ['Net Profit', t?.netProfitKes],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4">
            <div className="text-xs text-stone dark:text-stone-400">{label}</div>
            <div className="mt-1.5 font-display text-2xl tabular-nums">{formatKes(val as number)}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4">
          <h2 className="font-display text-lg mb-3">Revenue by Payment Method</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.byMethod ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="method" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="amountKes" name="Amount (KSh)" fill="#9a4f36" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4">
          <h2 className="font-display text-lg mb-3">Expenses by Category</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.byExpenseCategory ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="category" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="amountKes" name="Expense (KSh)" fill="#3b2c25" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
