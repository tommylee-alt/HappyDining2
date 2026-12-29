import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  MailCheck,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  auth,
  authFetch,
  FIREBASE_PROVIDERS_URL,
  FIREBASE_SETTINGS_URL,
  formatAuthError,
  logOut,
  registerWithEmail,
  reloadCurrentUser,
  sendPasswordReset,
  sendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../../lib/firebase';
import type { OwnerSetupStatus } from './types';

interface ConsoleAuthGateProps {
  firebaseUserEmail: string | null;
  emailVerified: boolean;
  isStaff: boolean;
  ownerSetup: OwnerSetupStatus | null;
  authError: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onClosePublic: () => void;
  onRefreshSession: () => Promise<void>;
}

type AuthMode = 'login' | 'register' | 'reset';

export const ConsoleAuthGate: React.FC<ConsoleAuthGateProps> = ({
  firebaseUserEmail,
  emailVerified,
  isStaff,
  ownerSetup,
  authError,
  isDark,
  onToggleTheme,
  onClosePublic,
  onRefreshSession,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localErrorCode, setLocalErrorCode] = useState<string | null>(null);

  const authorizedEmail = ownerSetup?.authorizedEmail?.toLowerCase() ?? 'bruce2005510@gmail.com';
  const isAuthorizedOwnerEmail =
    Boolean(firebaseUserEmail) && firebaseUserEmail!.toLowerCase() === authorizedEmail;
  const showOwnerClaimPanel = Boolean(ownerSetup && !ownerSetup.isClaimed && firebaseUserEmail && isAuthorizedOwnerEmail);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setLocalErrorCode(null);
    setMessage(null);
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setLocalErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      await onRefreshSession();
    } catch (err) {
      const formatted = formatAuthError(err, 'Google sign-in could not complete.');
      setLocalError(formatted.message);
      setLocalErrorCode(formatted.code);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        setMessage('Password reset email sent. Check your inbox (and spam folder).');
      } else if (mode === 'register') {
        await registerWithEmail(email, password, displayName);
        setMessage(
          'Account created! We sent a verification link to your email. Click the link, then press "I verified my email".',
        );
        await onRefreshSession();
      } else {
        await signInWithEmail(email, password);
        await onRefreshSession();
      }
    } catch (err) {
      const formatted = formatAuthError(err, 'Authentication failed.');
      setLocalError(formatted.message);
      setLocalErrorCode(formatted.code);
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setLocalError(null);
    setLocalErrorCode(null);
    setBusy(true);
    try {
      await sendVerificationEmail();
      setMessage('Verification email resent. Check your inbox.');
    } catch (err) {
      const formatted = formatAuthError(err, 'Could not resend verification email.');
      setLocalError(formatted.message);
      setLocalErrorCode(formatted.code);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setLocalError(null);
    setLocalErrorCode(null);
    setBusy(true);
    try {
      await reloadCurrentUser();
      await onRefreshSession();
      if (auth.currentUser?.emailVerified) {
        setMessage('Email verified! Refreshing your access…');
      } else {
        setLocalError('Your email is still showing unverified. Open the link from your inbox and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await authFetch('/api/owner/setup', {
        method: 'POST',
        body: JSON.stringify({ setupToken: setupToken.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setLocalError(data.error || 'Could not complete owner registration.');
        return;
      }
      setMessage(data.message || 'Primary ownership verified and locked!');
      setSetupToken('');
      await onRefreshSession();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Setup request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickPasswordReset = async () => {
    const targetEmail = email.trim();
    if (!targetEmail) {
      setMode('reset');
      return;
    }
    setLocalError(null);
    setLocalErrorCode(null);
    setMessage(null);
    setBusy(true);
    try {
      await sendPasswordReset(targetEmail);
      setMessage(
        `Password link sent to ${targetEmail}. Check your inbox (and spam folder) to set your password, then sign in here.`,
      );
      setMode('login');
    } catch (err) {
      const formatted = formatAuthError(err, 'Could not send password reset email.');
      setLocalError(formatted.message);
      setLocalErrorCode(formatted.code);
    } finally {
      setBusy(false);
    }
  };

  const consoleHelpLink =
    localErrorCode === 'auth/operation-not-allowed'
      ? { href: FIREBASE_PROVIDERS_URL, label: 'Enable sign-in providers in Firebase Console' }
      : localErrorCode === 'auth/unauthorized-domain'
        ? { href: FIREBASE_SETTINGS_URL, label: 'Add authorized domain in Firebase Console' }
        : null;

  const isExistingAccountError =
    localErrorCode === 'auth/email-already-in-use' ||
    localErrorCode === 'auth/account-exists-with-different-credential';

  return (
    <div className={isDark ? 'dark' : ''}>
      <div className="min-h-dvh bg-[#faf8f3] text-[#2b2622] dark:bg-[#14110f] dark:text-[#f4f0e8] flex flex-col">
        <header className="flex items-center justify-between px-4 sm:px-8 h-16 border-b border-ink/10 dark:border-stone-800">
          <button
            type="button"
            onClick={onClosePublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-stone hover:text-ink dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Happy Dining
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-ink/10 dark:border-stone-700 hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-md rounded-2xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-espresso text-cream dark:bg-terracotta flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl leading-tight">Staff &amp; Owner Console</h1>
                <p className="text-xs text-stone dark:text-stone-400">
                  Happy Dining · 123 Moi Avenue, Nairobi
                </p>
              </div>
            </div>

            {(authError || localError) && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-200 space-y-2">
                <p>{localError || authError}</p>
                {consoleHelpLink && (
                  <a
                    href={consoleHelpLink.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2 hover:opacity-80"
                  >
                    {consoleHelpLink.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {isExistingAccountError && !firebaseUserEmail && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGoogle()}
                      className="px-2.5 py-1.5 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      Sign in with Google
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickPasswordReset()}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 text-xs font-medium hover:bg-rose-100/70 dark:hover:bg-rose-900/40 cursor-pointer disabled:opacity-60"
                    >
                      Email me a password link
                    </button>
                  </div>
                )}
              </div>
            )}
            {message && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200 flex gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{message}</span>
              </div>
            )}

            {/* Authenticated user: show verification or Owner One-Time Setup Claim if applicable */}
            {firebaseUserEmail ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-ink/10 dark:border-stone-700 bg-parchment/60 dark:bg-stone-900/60 p-3.5 text-sm">
                  <div className="text-xs uppercase tracking-wider text-stone dark:text-stone-400 mb-1">
                    Signed in as
                  </div>
                  <div className="font-medium break-all">{firebaseUserEmail}</div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                    {emailVerified ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <MailCheck className="w-3.5 h-3.5" /> Email verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                        <Lock className="w-3.5 h-3.5" /> Email verification required
                      </span>
                    )}
                  </div>
                </div>

                {!emailVerified && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCheckVerification}
                      className="w-full py-2.5 px-4 rounded-xl bg-espresso text-cream dark:bg-terracotta text-sm font-medium cursor-pointer disabled:opacity-60"
                    >
                      I verified my email — refresh
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendVerification}
                      className="w-full py-2 px-4 rounded-xl border border-ink/15 dark:border-stone-700 text-sm cursor-pointer hover:bg-parchment dark:hover:bg-stone-800"
                    >
                      Resend verification link
                    </button>
                  </div>
                )}

                {showOwnerClaimPanel && (
                  <form
                    onSubmit={handleClaimOwner}
                    className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <KeyRound className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div>
                        <h2 className="text-sm font-semibold">One-Time Primary Owner Setup</h2>
                        <p className="text-xs text-stone dark:text-stone-400 mt-0.5">
                          Bind permanent ownership to <strong>{ownerSetup?.ownerFullName}</strong> ({ownerSetup?.authorizedEmail}). Once claimed, setup is permanently closed.
                        </p>
                      </div>
                    </div>
                    {!ownerSetup?.tokenConfigured && (
                      <p className="text-xs text-rose-700 dark:text-rose-300">
                        Server env var <code>OWNER_SETUP_TOKEN</code> is not set yet. Add it on your backend host (min 12 chars) and restart before claiming.
                      </p>
                    )}
                    <label className="block">
                      <span className="text-xs font-medium text-stone dark:text-stone-300">
                        One-time server setup token
                      </span>
                      <input
                        type="password"
                        required
                        autoComplete="off"
                        value={setupToken}
                        onChange={(e) => setSetupToken(e.target.value)}
                        placeholder="Paste OWNER_SETUP_TOKEN"
                        className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy || !emailVerified || !setupToken.trim()}
                      className="w-full py-2.5 px-4 rounded-xl bg-espresso text-cream dark:bg-terracotta text-sm font-medium cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Verifying token…' : 'Activate Owner Account & Lock Setup'}
                    </button>
                  </form>
                )}

                {!isStaff && !showOwnerClaimPanel && !authError && !localError && (
                  <p className="text-sm text-stone dark:text-stone-400">
                    This account does not have active staff permissions. Contact{' '}
                    <strong>BRUCE ODHIAMBO</strong> (Owner) to receive an employee invitation.
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onRefreshSession()}
                    className="flex-1 py-2 px-4 rounded-xl border border-ink/15 dark:border-stone-700 text-sm hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
                  >
                    Retry access
                  </button>
                  <button
                    type="button"
                    onClick={() => void logOut()}
                    className="flex-1 py-2 px-4 rounded-xl border border-ink/15 dark:border-stone-700 text-sm hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="w-full py-2.5 px-4 rounded-xl border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-parchment dark:hover:bg-stone-800 text-sm font-medium flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 text-xs text-stone dark:text-stone-500">
                  <span className="flex-1 h-px bg-ink/10 dark:bg-stone-800" />
                  <span>or email &amp; password</span>
                  <span className="flex-1 h-px bg-ink/10 dark:bg-stone-800" />
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-parchment/70 dark:bg-stone-900 border border-ink/10 dark:border-stone-800 text-xs font-medium">
                  {(
                    [
                      ['login', 'Sign in'],
                      ['register', 'Create account'],
                      ['reset', 'Reset password'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => switchMode(id)}
                      className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                        mode === id
                          ? 'bg-white dark:bg-[#2a2420] text-ink dark:text-cream shadow-xs'
                          : 'text-stone dark:text-stone-400 hover:text-ink dark:hover:text-stone-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {mode === 'register' && (
                  <p className="text-xs text-stone dark:text-stone-400">
                    For brand-new emails only. Already have an account? Click <strong>Continue with Google</strong> or use <strong>Reset password</strong>.
                  </p>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  {mode === 'register' && (
                    <label className="block">
                      <span className="text-xs font-medium text-stone dark:text-stone-300">Full name</span>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="BRUCE ODHIAMBO"
                        className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                      />
                    </label>
                  )}
                  <label className="block">
                    <span className="text-xs font-medium text-stone dark:text-stone-300">Email address</span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="bruce2005510@gmail.com"
                      className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                    />
                  </label>
                  {mode !== 'reset' && (
                    <label className="block">
                      <span className="text-xs font-medium text-stone dark:text-stone-300">
                        {mode === 'register' ? 'Choose a password (min 8 chars)' : 'Password'}
                      </span>
                      <input
                        type="password"
                        required
                        minLength={mode === 'register' ? 8 : 6}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="mt-1 w-full rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                      />
                    </label>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 rounded-xl bg-espresso text-cream dark:bg-terracotta text-sm font-medium cursor-pointer disabled:opacity-60"
                  >
                    {busy
                      ? 'Please wait…'
                      : mode === 'register'
                        ? 'Create account & send verification'
                        : mode === 'reset'
                          ? 'Send password reset link'
                          : 'Sign in'}
                  </button>
                </form>

                {ownerSetup && !ownerSetup.isClaimed && (
                  <p className="text-[11px] text-stone dark:text-stone-400 border-t border-ink/10 dark:border-stone-800 pt-3">
                    Admin access is active for <strong>{ownerSetup.authorizedEmail}</strong> upon sign-in. You can set or change your password inside <strong>My Profile</strong> after signing in with Google.
                  </p>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
