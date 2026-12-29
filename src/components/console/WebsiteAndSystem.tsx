import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Globe, KeyRound, Laptop, Moon, Save, ShieldCheck, Sun } from 'lucide-react';
import { authFetch, sendPasswordReset } from '../../lib/firebase';
import { formatEatDateTime, type StaffNotificationItem, type StaffProfile } from './types';

export const WebsiteCmsView: React.FC = () => {
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [version, setVersion] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/cms');
    const j = (await res.json()) as {
      settings?: { draftConfig: Record<string, unknown>; version: number; maintenanceMode: boolean };
    };
    if (j.settings) {
      setDraft({ ...j.settings.draftConfig, maintenanceMode: j.settings.maintenanceMode });
      setVersion(j.settings.version);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setMessage(null);
    const res = await authFetch('/api/staff/cms', {
      method: 'PUT',
      body: JSON.stringify({ draftConfig: draft, maintenanceMode: Boolean(draft.maintenanceMode) }),
    });
    if (res.ok) setMessage('Draft saved. Click "Publish Live" to update the public website.');
    setSaving(false);
  };

  const publish = async () => {
    if (!draft) return;
    setSaving(true);
    setMessage(null);
    await authFetch('/api/staff/cms', {
      method: 'PUT',
      body: JSON.stringify({ draftConfig: draft, maintenanceMode: Boolean(draft.maintenanceMode) }),
    });
    const res = await authFetch('/api/staff/cms/publish', { method: 'POST' });
    if (res.ok) {
      const j = (await res.json()) as { settings?: { version: number } };
      setVersion(j.settings?.version ?? version + 1);
      setMessage('Changes published live to the Happy Dining website.');
    }
    setSaving(false);
  };

  if (!draft) {
    return <div className="p-8 text-sm text-stone">Loading website settings…</div>;
  }

  const field = (key: string, label: string, multiline = false) => (
    <label className="block">
      <span className="text-xs font-medium text-stone dark:text-stone-400">{label}</span>
      {multiline ? (
        <textarea
          rows={2}
          value={String(draft[key] ?? '')}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
        />
      ) : (
        <input
          value={String(draft[key] ?? '')}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
        />
      )}
    </label>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl flex items-center gap-2">
            <Globe className="w-6 h-6 text-terracotta" /> Website Management (CMS)
          </h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Live version v{version} · Save drafts, toggle maintenance mode, and publish changes immediately
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveDraft()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] text-xs font-medium cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void publish()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
          >
            Publish Live
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-3.5 py-2 text-sm text-emerald-800 dark:text-emerald-200">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-3">
          <h2 className="font-display text-lg">Brand, Hero &amp; Banners</h2>
          {field('restaurantName', 'Restaurant Name')}
          {field('tagline', 'Tagline')}
          {field('announcementBanner', 'Top Announcement Banner (leave blank to hide)')}
          {field('promoBanner', 'Promotional Highlight Line')}
          {field('heroTitleLine1', 'Hero Title Line 1')}
          {field('heroTitleLine2', 'Hero Title Line 2')}
          {field('heroSubtitle', 'Hero Subtitle', true)}
        </div>

        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-3">
          <h2 className="font-display text-lg">Contact, Hours &amp; Maintenance</h2>
          {field('phoneDisplay', 'Phone Number')}
          {field('whatsappNumber', 'WhatsApp Number (digits only)')}
          {field('email', 'Contact Email')}
          <div className="grid grid-cols-2 gap-3">
            {field('hoursWeekday', 'Mon–Fri Hours')}
            {field('hoursWeekend', 'Sat–Sun Hours')}
          </div>
          {field('reservationPolicy', 'Reservation Policy', true)}
          <label className="flex items-center gap-2.5 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(draft.maintenanceMode)}
              onChange={(e) => setDraft({ ...draft, maintenanceMode: e.target.checked })}
              className="w-4 h-4 accent-terracotta"
            />
            <span className="text-sm font-medium">Enable Maintenance Mode (public site shows notice)</span>
          </label>
          {field('maintenanceMessage', 'Maintenance Message', true)}
        </div>
      </div>
    </div>
  );
};

export const NotificationsCenterView: React.FC<{
  notifications: StaffNotificationItem[];
  onRefresh: () => Promise<void>;
  canManageTemplates: boolean;
}> = ({ notifications, onRefresh, canManageTemplates }) => {
  const [tab, setTab] = useState<'alerts' | 'templates' | 'outbox'>('alerts');
  const [templates, setTemplates] = useState<Array<{ id: number; label: string; channel: string; purpose: string; isEnabled: boolean; bodyTemplate: string }>>([]);
  const [outbox, setOutbox] = useState<Array<{ id: number; channel: string; purpose: string; recipientMasked: string; status: string; deliveryMode: string; createdAt: string }>>([]);

  useEffect(() => {
    if (tab === 'templates' && canManageTemplates) {
      void authFetch('/api/staff/notifications/templates')
        .then((r) => r.json())
        .then((j) => setTemplates(j.templates ?? []));
    }
    if (tab === 'outbox') {
      void authFetch('/api/staff/notifications/outbox')
        .then((r) => r.json())
        .then((j) => setOutbox(j.messages ?? []));
    }
  }, [tab, canManageTemplates]);

  const markAllRead = async () => {
    await authFetch('/api/staff/notifications/read-all', { method: 'POST' });
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Notifications &amp; Auto-Responses</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Real-time staff alerts plus automated SMS, WhatsApp, and Email guest replies
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['alerts', ...(canManageTemplates ? ['templates'] : []), 'outbox'] as Array<'alerts' | 'templates' | 'outbox'>).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
                tab === t
                  ? 'bg-espresso text-cream border-espresso dark:bg-terracotta dark:border-terracotta'
                  : 'border-ink/10 dark:border-stone-700 bg-white dark:bg-[#1c1815]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'alerts' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button type="button" onClick={() => void markAllRead()} className="inline-flex items-center gap-1 text-xs font-medium text-terracotta cursor-pointer">
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          </div>
          <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] divide-y divide-ink/5 dark:divide-stone-800">
            {notifications.length === 0 ? (
              <div className="p-10 text-center text-sm text-stone"><Bell className="w-5 h-5 mx-auto mb-1 opacity-60" />No alerts yet.</div>
            ) : notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-medium">{n.title}</div>
                  <div className="text-xs text-stone dark:text-stone-400 mt-0.5">{n.body}</div>
                </div>
                <span className="text-[11px] text-stone dark:text-stone-500 whitespace-nowrap tabular-nums">
                  {formatEatDateTime(n.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {templates.map((tpl) => (
            <div key={tpl.id} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{tpl.label}</span>
                <span className="text-[11px] uppercase font-semibold text-terracotta">{tpl.channel}</span>
              </div>
              <p className="text-xs text-stone dark:text-stone-400 line-clamp-3">{tpl.bodyTemplate}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'outbox' && (
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
          <table className="w-full text-xs min-w-[540px]">
            <thead className="border-b border-ink/10 dark:border-stone-800 uppercase tracking-wider text-stone dark:text-stone-400">
              <tr>
                <th className="text-left px-4 py-3">Channel</th>
                <th className="text-left px-4 py-3">Purpose</th>
                <th className="text-left px-4 py-3">Recipient</th>
                <th className="text-left px-4 py-3">Mode</th>
                <th className="text-left px-4 py-3">Sent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
              {outbox.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-stone">No outgoing auto-responses yet.</td></tr>
              ) : outbox.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 uppercase font-medium">{m.channel}</td>
                  <td className="px-4 py-2.5">{m.purpose.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-2.5">{m.recipientMasked}</td>
                  <td className="px-4 py-2.5">{m.deliveryMode === 'live_provider' ? 'Live' : 'Queued Preview'}</td>
                  <td className="px-4 py-2.5 tabular-nums">{formatEatDateTime(m.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const ActivityLogsView: React.FC = () => {
  const [logs, setLogs] = useState<Array<{
    id: number;
    actorEmail: string | null;
    actorRole: string | null;
    action: string;
    summary: string;
    createdAt: string;
  }>>([]);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const res = await authFetch(`/api/staff/activity-logs?q=${encodeURIComponent(q)}`);
    const j = (await res.json()) as { logs?: typeof logs };
    setLogs(j.logs ?? []);
  }, [q]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Activity Logs</h1>
          <p className="text-sm text-stone dark:text-stone-400">Audit trail of owner, staff, order, payment, and security events</p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search actor or action…"
          className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] px-3 py-2 text-sm w-60"
        />
      </div>
      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] divide-y divide-ink/5 dark:divide-stone-800">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone">No matching activity records.</div>
        ) : logs.map((l) => (
          <div key={l.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-medium text-sm">{l.summary}</span>
              <div className="text-stone dark:text-stone-400 mt-0.5">
                {l.action} · {l.actorEmail || 'system'} ({l.actorRole || 'sys'})
              </div>
            </div>
            <span className="tabular-nums text-stone dark:text-stone-500">{formatEatDateTime(l.createdAt)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const [hours, setHours] = useState<Array<{
    dayOfWeek: number;
    dayLabel: string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
    seatingMinutes: number;
    resetBufferMinutes: number;
  }>>([]);

  useEffect(() => {
    void authFetch('/api/staff/hours')
      .then((r) => r.json())
      .then((j) => setHours(j.operatingHours ?? []));
  }, []);

  const saveDay = async (d: (typeof hours)[number]) => {
    await authFetch(`/api/staff/hours/${d.dayOfWeek}`, {
      method: 'PATCH',
      body: JSON.stringify(d),
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">Settings &amp; Operating Hours</h1>
        <p className="text-sm text-stone dark:text-stone-400">Configure service windows, seating duration, and turnover buffer (EAT)</p>
      </div>
      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] divide-y divide-ink/5 dark:divide-stone-800">
        {hours.map((d, idx) => (
          <div key={d.dayOfWeek} className="p-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="w-28 font-medium">{d.dayLabel}</span>
            <input type="time" value={d.openTime} onChange={(e) => { const next = [...hours]; next[idx] = { ...d, openTime: e.target.value }; setHours(next); }} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs" />
            <span>to</span>
            <input type="time" value={d.closeTime} onChange={(e) => { const next = [...hours]; next[idx] = { ...d, closeTime: e.target.value }; setHours(next); }} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs" />
            <label className="text-xs flex items-center gap-1.5">
              <input type="checkbox" checked={d.isClosed} onChange={(e) => { const next = [...hours]; next[idx] = { ...d, isClosed: e.target.checked }; setHours(next); }} /> Closed
            </label>
            <span className="text-xs text-stone dark:text-stone-400 tabular-nums">{d.seatingMinutes}m + {d.resetBufferMinutes}m reset</span>
            <button type="button" onClick={() => void saveDay(d)} className="ml-auto px-3 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer">Save</button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const MyProfileView: React.FC<{
  profile: StaffProfile;
  isDark: boolean;
  onToggleTheme: () => void;
}> = ({ profile, isDark, onToggleTheme }) => {
  const [sessions, setSessions] = useState<Array<{
    id: number;
    deviceLabel: string;
    isSuspicious: boolean;
    lastSeenAt: string;
    isCurrent: boolean;
  }>>([]);
  const [message, setMessage] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    const res = await authFetch('/api/staff/sessions');
    const j = (await res.json()) as { sessions?: typeof sessions };
    setSessions(j.sessions ?? []);
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const sendReset = async () => {
    await sendPasswordReset(profile.email);
    setMessage(`Password reset email sent to ${profile.email}.`);
  };

  const revoke = async (id: number) => {
    await authFetch(`/api/staff/sessions/${id}`, { method: 'DELETE' });
    await loadSessions();
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">My Profile &amp; Security</h1>
        <p className="text-sm text-stone dark:text-stone-400">Account controls, appearance, password reset, and active device sessions</p>
      </div>
      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-sm text-emerald-800 dark:text-emerald-200">{message}</div>}

      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-display text-2xl">
              {profile.displayName}
              {profile.isPrimaryOwner && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-semibold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <ShieldCheck className="w-3.5 h-3.5" /> Owner
                </span>
              )}
            </div>
            <p className="text-sm text-stone dark:text-stone-400">{profile.email} · {profile.jobTitle || profile.role}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onToggleTheme} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium cursor-pointer">
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </button>
            <button type="button" onClick={() => void sendReset()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer">
              <KeyRound className="w-3.5 h-3.5" /> Reset Password
            </button>
          </div>
        </div>
        <p className="text-xs text-stone dark:text-stone-400 border-t border-ink/10 dark:border-stone-800 pt-3">
          Two-Factor Authentication (2FA): Enforce TOTP MFA directly inside Firebase Authentication → Settings → Multi-factor authentication for Google/Email sign-ins.
        </p>
      </div>

      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-3">
        <h2 className="font-display text-lg">Active Sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-xs text-stone">Current session active.</p>
        ) : sessions.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 py-2 border-b last:border-b-0 border-ink/5 dark:border-stone-800 text-sm">
            <div className="flex items-center gap-2.5">
              <Laptop className="w-4 h-4 text-stone dark:text-stone-400" />
              <div>
                <div className="font-medium flex items-center gap-2">
                  {s.deviceLabel}
                  {s.isCurrent && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">Current</span>}
                  {s.isSuspicious && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">New device</span>}
                </div>
                <div className="text-xs text-stone dark:text-stone-400 tabular-nums">Last active {formatEatDateTime(s.lastSeenAt)}</div>
              </div>
            </div>
            {!s.isCurrent && (
              <button type="button" onClick={() => void revoke(s.id)} className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-xs cursor-pointer">
                Revoke
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
