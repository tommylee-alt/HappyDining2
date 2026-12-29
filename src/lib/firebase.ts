import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
export const FIREBASE_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

void setPersistence(auth, browserLocalPersistence).catch(() => {
  // fallback gracefully if browser storage is restricted
});

const SESSION_STORAGE_KEY = 'hd_console_session_key_v1';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export function getOrCreateSessionKey(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 16) return existing;
    const key =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `hds-${crypto.randomUUID()}`
        : `hds-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    localStorage.setItem(SESSION_STORAGE_KEY, key);
    return key;
  } catch {
    return `hds-ephemeral-${Date.now()}`;
  }
}

export function resetSessionKey(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getFirebaseErrorCode(err: unknown): string | null {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i) || msg.match(/(auth\/[a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

export function formatAuthError(err: unknown, fallback = 'Authentication failed.'): {
  code: string | null;
  message: string;
} {
  const code = getFirebaseErrorCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'This sign-in method is not enabled yet in Firebase Console. Open Authentication → Sign-in method to enable Email/Password and Google.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Domain "${host}" is not authorized for Firebase sign-in yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Your browser blocked the Google sign-in popup. Allow popups for this site and click "Continue with Google" again.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'Google sign-in window was closed before completing. Click "Continue with Google" to try again.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Another sign-in popup was already open. Please try once more.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'An account with this email already exists using another sign-in method (such as Google). Sign in with Google first, then set your password in My Profile.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          'This email is already registered. Switch to Sign in, or use Forgot password? to set a new password.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message:
          'Incorrect email or password. If you originally signed in with Google, sign in with Google and set a password in My Profile.',
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Choose a stronger password (at least 8 characters recommended).',
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many attempts. Wait a moment and try again, or reset your password.',
      };
    case 'auth/requires-recent-login':
      return {
        code,
        message: 'For security, confirm your identity again before changing your password.',
      };
    case 'auth/provider-already-linked':
      return {
        code,
        message: 'This sign-in method is already connected to your account.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network connection interrupted. Check your internet connection and try again.',
      };
    default: {
      const raw = err instanceof Error ? err.message : fallback;
      return {
        code,
        message: raw.replace(/^Firebase:\s*/i, '').trim() || fallback,
      };
    }
  }
}

export function getLinkedProviders(): string[] {
  return (auth.currentUser?.providerData ?? []).map((p) => p.providerId);
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(email: string, password: string, displayName?: string) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName?.trim()) {
    await updateProfile(credential.user, { displayName: displayName.trim() });
  }
  await sendEmailVerification(credential.user);
  return credential;
}

export async function setOrLinkPassword(
  newPassword: string,
  currentPassword?: string,
): Promise<'linked' | 'updated'> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Sign in first to set or change your password.');
  }
  if (newPassword.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  const providers = user.providerData.map((p) => p.providerId);
  const hasPassword = providers.includes('password');
  const hasGoogle = providers.includes('google.com');

  if (!hasPassword) {
    const credential = EmailAuthProvider.credential(user.email, newPassword);
    try {
      await linkWithCredential(user, credential);
    } catch (err) {
      if (getFirebaseErrorCode(err) === 'auth/requires-recent-login' && hasGoogle) {
        await reauthenticateWithPopup(user, googleAuthProvider);
        await linkWithCredential(user, credential);
      } else {
        throw err;
      }
    }
    await reload(user);
    await user.getIdToken(true);
    return 'linked';
  }

  try {
    await updatePassword(user, newPassword);
  } catch (err) {
    if (getFirebaseErrorCode(err) === 'auth/requires-recent-login') {
      if (currentPassword) {
        const cred = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, cred);
        await updatePassword(user, newPassword);
      } else if (hasGoogle) {
        await reauthenticateWithPopup(user, googleAuthProvider);
        await updatePassword(user, newPassword);
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }
  await reload(user);
  await user.getIdToken(true);
  return 'updated';
}

export async function linkGoogleAccount() {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in first to connect Google.');
  await linkWithPopup(user, googleAuthProvider);
  await reload(user);
  await user.getIdToken(true);
  return user;
}

export async function sendVerificationEmail() {
  if (!auth.currentUser) throw new Error('Sign in first to verify your email address.');
  await sendEmailVerification(auth.currentUser);
}

export async function sendPasswordReset(email: string) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function reloadCurrentUser() {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export const logOut = async () => {
  resetSessionKey();
  await signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('X-Session-Key', getOrCreateSessionKey());
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(apiUrl(input), { ...init, headers });
}
