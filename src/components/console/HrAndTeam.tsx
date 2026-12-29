import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Plus, RefreshCw, Shield, Trash2, UserX } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatEatDateTime, formatKes, statusTone } from './types';

interface EmployeeRow {
  id: number;
  email: string;
  displayName: string;
  role: string;
  roleLabel: string;
  isPrimaryOwner: boolean;
  isActive: boolean;
  phone: string | null;
  jobTitle: string | null;
  hireDate: string | null;
  baseSalaryKes: number | null;
  salaryPayStatus: string | null;
  resolvedPermissions: string[];
}

export const EmployeesView: React.FC<{
  canManage: boolean;
  canManageSalaries: boolean;
}> = ({ canManage, canManageSalaries }) => {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [roles, setRoles] = useState<Array<{ id: string; label: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    role: 'waiter',
    phone: '',
    jobTitle: '',
    baseSalaryKes: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/employees');
      const json = (await res.json()) as {
        employees?: EmployeeRow[];
        assignableRoles?: Array<{ id: string; label: string }>;
      };
      setEmployees(json.employees ?? []);
      setRoles(json.assignableRoles ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await authFetch('/api/staff/employees', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(j.error || 'Could not invite employee.');
      return;
    }
    setMessage(`Saved ${form.displayName} (${form.role}).`);
    setShowInvite(false);
    setForm({ displayName: '', email: '', role: 'waiter', phone: '', jobTitle: '', baseSalaryKes: 0 });
    await load();
  };

  const toggleActive = async (emp: EmployeeRow) => {
    setError(null);
    const res = await authFetch(`/api/staff/employees/${emp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !emp.isActive }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(j.error || 'Action blocked.');
      return;
    }
    await load();
  };

  const remove = async (emp: EmployeeRow) => {
    setError(null);
    const res = await authFetch(`/api/staff/employees/${emp.id}`, { method: 'DELETE' });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(j.error || 'Could not remove employee.');
      return;
    }
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Employees &amp; Roles</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Backend-enforced role permissions with permanent protection for the primary owner account
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="p-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowInvite((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add / Invite Staff
            </button>
          )}
        </div>
      </div>

      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-3.5 py-2 text-sm text-emerald-800 dark:text-emerald-200">{message}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-3.5 py-2 text-sm text-rose-800 dark:text-rose-200">{error}</div>}

      {showInvite && canManage && (
        <form onSubmit={invite} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required placeholder="Full name" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input required type="email" placeholder="Staff email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <input placeholder="Phone (+254...)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input placeholder="Job title" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          {canManageSalaries && (
            <input type="number" min={0} placeholder="Monthly salary (KES)" value={form.baseSalaryKes || ''} onChange={(e) => setForm({ ...form, baseSalaryKes: Number(e.target.value) })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums" />
          )}
          <div className="sm:col-span-3 flex justify-end">
            <button type="submit" className="px-4 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium cursor-pointer">
              Save Employee
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Employee</th>
              <th className="text-left px-4 py-3 font-medium">Role</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              {canManageSalaries && <th className="text-right px-4 py-3 font-medium">Base Salary</th>}
              <th className="text-right px-4 py-3 font-medium">Permissions</th>
              <th className="text-right px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
            {employees.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3">
                  <div className="font-medium flex items-center gap-1.5">
                    {e.displayName}
                    {e.isPrimaryOwner && <Shield className="w-3.5 h-3.5 text-amber-600" aria-label="Protected Owner" />}
                  </div>
                  <div className="text-xs text-stone dark:text-stone-400">{e.email}</div>
                </td>
                <td className="px-4 py-3 text-xs font-medium">{e.roleLabel}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] border font-medium ${e.isActive ? statusTone('available') : statusTone('cancelled')}`}>
                    {e.isActive ? 'Active' : 'Suspended'}
                  </span>
                </td>
                {canManageSalaries && (
                  <td className="px-4 py-3 text-right tabular-nums text-xs">
                    {formatKes(e.baseSalaryKes)}
                  </td>
                )}
                <td className="px-4 py-3 text-right tabular-nums text-xs text-stone dark:text-stone-400">
                  {e.resolvedPermissions.length}
                </td>
                <td className="px-4 py-3 text-right">
                  {e.isPrimaryOwner ? (
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Protected</span>
                  ) : canManage ? (
                    <div className="inline-flex gap-1.5">
                      <button type="button" onClick={() => void toggleActive(e)} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-ink/15 dark:border-stone-700 text-[11px] cursor-pointer">
                        <UserX className="w-3 h-3" /> {e.isActive ? 'Suspend' : 'Activate'}
                      </button>
                      <button type="button" onClick={() => void remove(e)} className="p-1 rounded border border-rose-200 text-rose-600 dark:border-rose-800 cursor-pointer" title="Remove">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AttendanceView: React.FC = () => {
  const [logs, setLogs] = useState<Array<{
    id: number;
    staffName: string;
    staffRole: string;
    workDate: string;
    clockInAt: string;
    clockOutAt: string | null;
    minutesWorked: number;
    status: string;
  }>>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/attendance');
    const json = (await res.json()) as { logs?: typeof logs };
    setLogs(json.logs ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const clock = async (action: 'clock-in' | 'clock-out') => {
    setErr(null);
    setMsg(null);
    const res = await authFetch(`/api/staff/attendance/${action}`, { method: 'POST' });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setErr(j.error || `Could not ${action}.`);
      return;
    }
    setMsg(action === 'clock-in' ? 'Clocked in successfully.' : 'Clocked out and shift duration saved.');
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Staff Attendance</h1>
          <p className="text-sm text-stone dark:text-stone-400">Clock in and out with automatic duration tracking</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void clock('clock-in')} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium cursor-pointer">
            <Clock className="w-3.5 h-3.5" /> Clock In
          </button>
          <button type="button" onClick={() => void clock('clock-out')} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] text-xs font-medium cursor-pointer">
            Clock Out
          </button>
        </div>
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}
      {err && <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-sm text-rose-800 dark:text-rose-200">{err}</div>}

      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
            <tr>
              <th className="text-left px-4 py-3">Staff</th>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Clock In</th>
              <th className="text-left px-4 py-3">Clock Out</th>
              <th className="text-right px-4 py-3">Duration</th>
              <th className="text-left px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
            {logs.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-stone dark:text-stone-400">No attendance logs yet.</td></tr>
            ) : logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-medium">{l.staffName}</td>
                <td className="px-4 py-3 tabular-nums text-xs">{l.workDate}</td>
                <td className="px-4 py-3 tabular-nums text-xs">{formatEatDateTime(l.clockInAt)}</td>
                <td className="px-4 py-3 tabular-nums text-xs">{formatEatDateTime(l.clockOutAt)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-xs">{l.minutesWorked ? `${(l.minutesWorked / 60).toFixed(1)}h` : '—'}</td>
                <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[11px] border capitalize ${statusTone(l.status)}`}>{l.status.replace('_', ' ')}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ShiftsView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [shifts, setShifts] = useState<Array<{
    id: number;
    staffName: string;
    shiftDate: string;
    startTime: string;
    endTime: string;
    roleArea: string;
    notes: string | null;
  }>>([]);
  const [staffOpts, setStaffOpts] = useState<Array<{ id: number; displayName: string }>>([]);
  const [form, setForm] = useState({
    staffUserId: '',
    shiftDate: new Date().toISOString().slice(0, 10),
    startTime: '09:00',
    endTime: '17:00',
    roleArea: 'Main floor',
  });

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/shifts');
    const j = (await res.json()) as { shifts?: typeof shifts };
    setShifts(j.shifts ?? []);
    if (canManage) {
      const empRes = await authFetch('/api/staff/employees');
      const empJson = (await empRes.json()) as { employees?: Array<{ id: number; displayName: string }> };
      const list = empJson.employees ?? [];
      setStaffOpts(list);
      if (!form.staffUserId && list[0]) setForm((p) => ({ ...p, staffUserId: String(list[0].id) }));
    }
  }, [canManage, form.staffUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addShift = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/shifts', {
      method: 'POST',
      body: JSON.stringify({ ...form, staffUserId: Number(form.staffUserId) }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">Shift Scheduling</h1>
        <p className="text-sm text-stone dark:text-stone-400">Assign service shifts across floor, bar, and kitchen teams</p>
      </div>
      {canManage && staffOpts.length > 0 && (
        <form onSubmit={addShift} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
          <select value={form.staffUserId} onChange={(e) => setForm({ ...form, staffUserId: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            {staffOpts.map((s) => <option key={s.id} value={s.id}>{s.displayName}</option>)}
          </select>
          <input type="date" value={form.shiftDate} onChange={(e) => setForm({ ...form, shiftDate: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input value={form.roleArea} onChange={(e) => setForm({ ...form, roleArea: e.target.value })} placeholder="Area" className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-3 py-2 cursor-pointer">Assign</button>
        </form>
      )}
      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
            <tr>
              <th className="text-left px-4 py-3">Staff</th>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Hours</th>
              <th className="text-left px-4 py-3">Station / Area</th>
              {canManage && <th className="text-right px-4 py-3">Remove</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
            {shifts.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-stone dark:text-stone-400">No shifts scheduled yet.</td></tr>
            ) : shifts.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.staffName}</td>
                <td className="px-4 py-3 tabular-nums text-xs">{s.shiftDate}</td>
                <td className="px-4 py-3 tabular-nums text-xs">{s.startTime} – {s.endTime}</td>
                <td className="px-4 py-3 text-xs">{s.roleArea}</td>
                {canManage && (
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={async () => { await authFetch(`/api/staff/shifts/${s.id}`, { method: 'DELETE' }); await load(); }} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
