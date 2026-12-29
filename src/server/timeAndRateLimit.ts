import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const EAT_OFFSET = '+03:00';
export const EAT_TIMEZONE = 'Africa/Nairobi';

export function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function getEatTodayString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: EAT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function getEatDayOfWeek(dateStr: string): number {
  const d = new Date(`${dateStr}T12:00:00${EAT_OFFSET}`);
  return d.getUTCDay();
}

export function parseEatDateTime(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00${EAT_OFFSET}`);
}

export function buildEatWindow(
  dateStr: string,
  timeStr: string,
  seatingMinutes: number,
  resetBufferMinutes: number,
): { startsAt: Date; endsAt: Date; windowEndsAt: Date } {
  const startsAt = parseEatDateTime(dateStr, timeStr);
  const endsAt = new Date(startsAt.getTime() + seatingMinutes * 60_000);
  const windowEndsAt = new Date(
    startsAt.getTime() + (seatingMinutes + resetBufferMinutes) * 60_000,
  );
  return { startsAt, endsAt, windowEndsAt };
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generateConfirmationCode(): string {
  const num = crypto.randomInt(1000, 9999);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = letters[crypto.randomInt(0, letters.length)];
  const c2 = letters[crypto.randomInt(0, letters.length)];
  return `HD-${c1}${c2}${num}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 4)}••••${digits.slice(-2)}`;
}

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function escapeCsvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

interface RateBucket {
  hits: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
}) {
  const store = new Map<string, RateBucket>();

  const cleanup = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, bucket] of store.entries()) {
      const fresh = bucket.hits.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        store.delete(key);
      } else {
        bucket.hits = fresh;
      }
    }
  }, options.windowMs);
  if (typeof cleanup.unref === 'function') {
    cleanup.unref();
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const existing = store.get(key) ?? { hits: [] };
    existing.hits = existing.hits.filter((ts) => ts > cutoff);

    if (existing.hits.length >= options.max) {
      const oldest = existing.hits[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    existing.hits.push(now);
    store.set(key, existing);
    next();
  };
}
