import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, CheckCircle2, ExternalLink, Globe, KeyRound, Laptop, Moon, Save, ShieldCheck, Sun } from 'lucide-react';
import {
  authFetch,
  FIREBASE_PROVIDERS_URL,
  formatAuthError,
  getLinkedProviders,
  linkGoogleAccount,
  sendPasswordReset,
  setOrLinkPassword,
} from '../../lib/firebase';
import { formatEatDateTime, type OwnerSetupStatus, type StaffNotificationItem, type StaffProfile } from './types';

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
  ownerSetup?: OwnerSetupStatus | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefreshSession?: () => Promise<void>;
}> = ({ profile, ownerSetup, isDark, onToggleTheme, onRefreshSession }) => {
  const [sessions, setSessions] = useState<Array<{
    id: number;
    deviceLabel: string;
    isSuspicious: boolean;
    lastSeenAt: string;
    isCurrent: boolean;
  }>>([]);
  const [providers, setProviders] = useState<string[]>(() => getLinkedProviders());
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const hasPassword = providers.includes('password');
  const hasGoogle = providers.includes('google.com');
  const canClaimOwner = Boolean(
    ownerSetup &&
      !ownerSetup.isClaimed &&
      profile.email.toLowerCase() === ownerSetup.authorizedEmail.toLowerCase(),
  );

  const loadSessions = useCallback(async () => {
    const res = await authFetch('/api/staff/sessions');
    const j = (await res.json()) as { sessions?: typeof sessions };
    setSessions(j.sessions ?? []);
  }, []);

  useEffect(() => {
    void loadSessions();
    setProviders(getLinkedProviders());
  }, [loadSessions]);

  const sendReset = async () => {
    setError(null);
    setErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      await sendPasswordReset(profile.email);
      setMessage(`Password reset email sent to ${profile.email}. Check your inbox (and spam folder).`);
    } catch (err) {
      const formatted = formatAuthError(err, 'Could not send password reset email.');
      setError(formatted.message);
      setErrorCode(formatted.code);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setMessage(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await setOrLinkPassword(newPassword, currentPassword || undefined);
      setProviders(getLinkedProviders());
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setNeedsReauth(false);
      setMessage(
        result === 'linked'
          ? 'Password set! You can now sign in with either Google or Email & Password.'
          : 'Your password has been updated successfully.',
      );
    } catch (err) {
      const formatted = formatAuthError(err, 'Could not save password.');
      setError(formatted.message);
      setErrorCode(formatted.code);
      if (formatted.code === 'auth/requires-recent-login') {
        setNeedsReauth(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGoogle = async () => {
    setError(null);
    setErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      await linkGoogleAccount();
      setProviders(getLinkedProviders());
      setMessage('Google sign-in connected to your account.');
    } catch (err) {
      const formatted = formatAuthError(err, 'Could not connect Google sign-in.');
      setError(formatted.message);
      setErrorCode(formatted.code);
    } finally {
      setBusy(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await authFetch('/api/owner/setup', {
        method: 'POST',
        body: JSON.stringify({ setupToken: setupToken.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setError(data.error || 'Could not complete owner verification.');
        return;
      }
      setSetupToken('');
      setMessage(data.message || 'Primary ownership verified and permanently locked!');
      if (onRefreshSession) await onRefreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Owner verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: number) => {
    await authFetch(`/api/staff/sessions/${id}`, { method: 'DELETE' });
    await loadSessions();
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">My Profile &amp; Security</h1>
        <p className="text-sm text-stone dark:text-stone-400">Account controls, sign-in methods, password setup, and active device sessions</p>
      </div>
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-200 space-y-1">
          <p>{error}</p>
          {errorCode === 'auth/operation-not-allowed' && (
            <a
              href={FIREBASE_PROVIDERS_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2"
            >
              Enable Email/Password in Firebase Console <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-3.5 py-2 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-display text-2xl">
              {profile.displayName}
              {profile.isPrimaryOwner ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-semibold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <ShieldCheck className="w-3.5 h-3.5" /> Owner
                </span>
              ) : profile.role === 'admin' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-sans font-semibold bg-amber-100/80 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800">
                  <ShieldCheck className="w-3.5 h-3.5" /> Admin
                </span>
              ) : null}
            </div>
            <p className="text-sm text-stone dark:text-stone-400">{profile.email} · {profile.jobTitle || profile.role}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onToggleTheme} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium cursor-pointer">
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </button>
            <button type="button" disabled={busy} onClick={() => void sendReset()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium cursor-pointer disabled:opacity-60">
              <KeyRound className="w-3.5 h-3.5" /> Email Reset Link
            </button>
          </div>
        </div>

        <div className="border-t border-ink/10 dark:border-stone-800 pt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-stone dark:text-stone-400 mr-1">Connected sign-in methods:</span>
          <span className={`px-2 py-0.5 rounded-full font-medium ${hasGoogle ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-parchment text-stone dark:bg-stone-800 dark:text-stone-400'}`}>
            Google {hasGoogle ? 'connected' : 'not connected'}
          </span>
          <span className={`px-2 py-0.5 rounded-full font-medium ${hasPassword ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>
            Password {hasPassword ? 'set' : 'not set'}
          </span>
          {!hasGoogle && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLinkGoogle()}
              className="ml-auto px-2.5 py-1 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer disabled:opacity-60"
            >
              Connect Google Sign-In
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSavePassword} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-5 space-y-3">
        <div>
          <h2 className="font-display text-lg">{hasPassword ? 'Change Password' : 'Set a Sign-In Password'}</h2>
          <p className="text-xs text-stone dark:text-stone-400">
            {hasPassword
              ? 'Update the password used for email sign-in to the Staff & Owner Console.'
              : 'You are signed in with Google. Set a password here so you can also sign in with Email & Password.'}
          </p>
        </div>
        {needsReauth && hasPassword && (
          <label className="block">
            <span className="text-xs font-medium text-stone dark:text-stone-300">Current password (for verification)</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="mt-1 w-full max-w-sm rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
          </label>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-stone dark:text-stone-300">New password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone dark:text-stone-300">Confirm new password</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={busy || !newPassword || !confirmPassword}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          <KeyRound className="w-3.5 h-3.5" />
          {busy ? 'Saving…' : hasPassword ? 'Update Password' : 'Save Password'}
        </button>
      </form>

      {canClaimOwner && (
        <form onSubmit={handleClaimOwner} className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 p-5 space-y-3">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold">Lock Permanent Primary Ownership</h2>
              <p className="text-xs text-stone dark:text-stone-400 mt-0.5">
                You already have full <strong>Admin</strong> access. Enter your server <code>OWNER_SETUP_TOKEN</code> to permanently bind Primary Owner status to <strong>{ownerSetup?.ownerFullName}</strong> and close initial setup.
              </p>
            </div>
          </div>
          {!ownerSetup?.tokenConfigured && (
            <p className="text-xs text-amber-900 dark:text-amber-300">
              <code>OWNER_SETUP_TOKEN</code> is not configured on the backend yet (optional until you want to permanently lock ownership).
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              required
              autoComplete="off"
              value={setupToken}
              onChange={(e) => setSetupToken(e.target.value)}
              placeholder="Paste OWNER_SETUP_TOKEN"
              className="flex-1 min-w-[200px] rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !setupToken.trim()}
              className="px-4 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              Verify &amp; Lock Owner
            </button>
          </div>
        </form>
      )}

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
        <p className="text-xs text-stone dark:text-stone-400 border-t border-ink/10 dark:border-stone-800 pt-3">
          Two-Factor Authentication (2FA): Enforce TOTP MFA directly inside Firebase Authentication → Settings → Multi-factor authentication for Google/Email sign-ins.
        </p>
      </div>
    </div>
  );
};
