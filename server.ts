import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  chefsSpecials,
  closures,
  feedbackReviews,
  menuItems,
  notificationOutbox,
  notificationTemplates,
  operatingHours,
  reservationEvents,
  reservations,
  staffUsers,
  supportTickets,
  tables,
  type ClosureType,
  type ModerationStatus,
  type NotificationChannel,
  type NotificationPurpose,
  type ReservationSource,
  type ReservationStatus,
  type StaffRole,
  type SupportChannel,
  type SupportStatus,
  type TableTier,
} from './src/db/schema.ts';
import { dispatchAutoResponses } from './src/server/notifications.ts';
import { getOwnerSetupState, upsertUserAndLoadStaff, writeAuditLog } from './src/db/users.ts';
import { requireAuth, requirePermission, requireStaff, type AuthRequest } from './src/middleware/auth.ts';
import { ownerAndHrRouter } from './src/server/ownerAndHr.ts';
import { operationsRouter } from './src/server/operations.ts';
import { emitStaffAlert } from './src/server/realtime.ts';
import {
  ACTIVE_STATUSES,
  ApiError,
  buildReports,
  createReservationHold,
  expireStaleHolds,
  getAvailability,
  updateStaffReservation,
} from './src/server/reservations.ts';
import {
  createRateLimiter,
  escapeCsvCell,
  getEatTodayString,
  isValidDateString,
  maskEmail,
  maskPhone,
} from './src/server/timeAndRateLimit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

// Strict CORS allowlist for separately hosted frontends (e.g., GitHub Pages)
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.header('Origin');
  if (origin && allowedOrigins.length > 0 && allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type, Accept, Idempotency-Key, X-Idempotency-Key, X-Session-Key',
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '500kb' }));
app.use('/api', ownerAndHrRouter);
app.use('/api', operationsRouter);

const bookingLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 12,
  message: 'Too many reservation requests from this device. Please wait a few minutes and try again.',
});
const feedbackLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 8,
  message: 'Too many feedback submissions right now. Please try again in a few minutes.',
});
const supportLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 15,
  message: 'Please wait a moment before sending another inquiry.',
});

function handleError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: error.message, ...(error.details ?? {}) });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: fallbackMessage });
}

// ---------------------------------------------------------------------------
// Public API Routes
// ---------------------------------------------------------------------------

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timezone: 'Africa/Nairobi' });
});

app.get('/api/catalog', async (_req: Request, res: Response) => {
  try {
    const [menuRows, specialRows, hoursRows, approvedReviews] = await Promise.all([
      db.select().from(menuItems).orderBy(asc(menuItems.sortOrder)),
      db.select().from(chefsSpecials).orderBy(asc(chefsSpecials.sortOrder)),
      db.select().from(operatingHours).orderBy(asc(operatingHours.dayOfWeek)),
      db
        .select({
          id: feedbackReviews.id,
          rating: feedbackReviews.rating,
          guestName: feedbackReviews.guestName,
          comment: feedbackReviews.comment,
          createdAt: feedbackReviews.createdAt,
        })
        .from(feedbackReviews)
        .where(eq(feedbackReviews.moderationStatus, 'approved'))
        .orderBy(desc(feedbackReviews.createdAt))
        .limit(6),
    ]);

    res.json({
      menuItems: menuRows,
      chefsSpecials: specialRows,
      operatingHours: hoursRows,
      approvedReviews,
    });
  } catch (error) {
    handleError(res, error, 'Unable to load menu availability right now.');
  }
});

app.get('/api/availability', async (req: Request, res: Response) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : getEatTodayString();
    const partySize = Number(req.query.partySize ?? 2);
    const tierRaw = typeof req.query.tier === 'string' ? req.query.tier : undefined;
    const tier =
      tierRaw === 'standard' || tierRaw === 'classic' || tierRaw === 'vip' ? tierRaw : undefined;

    const result = await getAvailability({ date, partySize, tier });
    res.json(result);
  } catch (error) {
    handleError(res, error, 'Unable to check table availability right now.');
  }
});

app.post('/api/reservations', bookingLimiter, async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const headerKey = req.header('Idempotency-Key') ?? req.header('x-idempotency-key');
    const idempotencyKey =
      typeof headerKey === 'string' && headerKey.trim()
        ? headerKey.trim().slice(0, 128)
        : typeof body.idempotencyKey === 'string'
          ? body.idempotencyKey.trim().slice(0, 128)
          : null;

    const tierRaw = String(body.requestedTier ?? '').toLowerCase();
    const requestedTier: TableTier =
      tierRaw === 'vip' ? 'vip' : tierRaw === 'classic' ? 'classic' : 'standard';

    const sourceRaw = String(body.source ?? 'web').toLowerCase();
    const source: ReservationSource =
      sourceRaw === 'whatsapp' || sourceRaw === 'phone' || sourceRaw === 'walk_in'
        ? sourceRaw
        : 'web';

    const created = await createReservationHold({
      guestName: String(body.guestName ?? ''),
      guestEmail: typeof body.guestEmail === 'string' ? body.guestEmail : null,
      guestPhone: String(body.guestPhone ?? ''),
      partySize: Number(body.partySize ?? 2),
      requestedTier,
      reservationDate: String(body.reservationDate ?? ''),
      startTime: String(body.startTime ?? ''),
      source,
      dietaryNotes: typeof body.dietaryNotes === 'string' ? body.dietaryNotes.slice(0, 800) : null,
      occasionNotes: typeof body.occasionNotes === 'string' ? body.occasionNotes.slice(0, 500) : null,
      idempotencyKey,
      initialStatus: 'pending_hold',
      actorType: 'guest',
    });

    const rawChannels = Array.isArray(body.notifyChannels) ? body.notifyChannels : ['sms', 'whatsapp', 'email'];
    const channels = rawChannels.filter(
      (c: unknown): c is NotificationChannel => c === 'sms' || c === 'whatsapp' || c === 'email',
    );
    const holdExpiryLabel = created.holdExpiresAt
      ? new Date(created.holdExpiresAt).toLocaleTimeString('en-KE', {
          timeZone: 'Africa/Nairobi',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

    const autoResponses =
      created.idempotentReplay || channels.length === 0
        ? []
        : await dispatchAutoResponses({
            purpose: 'reservation_hold',
            channels,
            recipientName: created.guestName,
            phone: created.guestPhone,
            email: created.guestEmail,
            reservationId: created.id,
            variables: {
              confirmationCode: created.confirmationCode,
              tableCode: created.tableCode,
              tier: created.requestedTier.toUpperCase(),
              partySize: created.partySize,
              date: created.reservationDate,
              time: created.startTime,
              holdExpires: holdExpiryLabel,
            },
          });

    if (!created.idempotentReplay) {
      void emitStaffAlert({
        category: 'reservation',
        severity: created.requestedTier === 'vip' ? 'warning' : 'info',
        title: `New ${created.requestedTier.toUpperCase()} reservation ${created.confirmationCode}`,
        body: `${created.guestName} · ${created.partySize} guest(s) on ${created.reservationDate} at ${created.startTime} (${created.tableCode}).`,
        targetRoles: ['owner', 'admin', 'manager', 'receptionist', 'waiter'],
        entityType: 'reservation',
        entityId: created.id,
      });
    }

    res.status(created.idempotentReplay ? 200 : 201).json({
      reservation: {
        confirmationCode: created.confirmationCode,
        status: created.status,
        tableCode: created.tableCode,
        tableZone: created.tableZone,
        requestedTier: created.requestedTier,
        partySize: created.partySize,
        reservationDate: created.reservationDate,
        startTime: created.startTime,
        endsAt: created.endsAt,
        holdExpiresAt: created.holdExpiresAt,
        estimatedFeeKes: created.estimatedFeeKes,
        idempotentReplay: created.idempotentReplay,
      },
      autoResponses,
    });
  } catch (error) {
    handleError(res, error, 'Unable to save your reservation request right now.');
  }
});

app.post(
  '/api/reservations/:code/handoff',
  bookingLimiter,
  async (req: Request, res: Response) => {
    try {
      const code = String(req.params.code ?? '').trim().toUpperCase();
      const channel = req.body?.channel === 'whatsapp' ? 'whatsapp' : req.body?.channel === 'formspree' ? 'formspree' : 'copy';
      if (!/^HD-[A-Z0-9]{4,8}$/.test(code)) {
        res.status(400).json({ error: 'Invalid confirmation code.' });
        return;
      }

      const [existing] = await db
        .select({ id: reservations.id, status: reservations.status })
        .from(reservations)
        .where(eq(reservations.confirmationCode, code))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Reservation not found.' });
        return;
      }

      await db.insert(reservationEvents).values({
        reservationId: existing.id,
        eventType: `guest_handoff_${channel}`,
        actorType: 'guest',
        previousState: { status: existing.status },
        newState: { status: existing.status, channel },
        reason: `Guest continued via ${channel} handoff.`,
      });

      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Unable to record handoff note.');
    }
  },
);

app.post('/api/feedback', feedbackLimiter, async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const rating = Math.round(Number(body.rating));
    const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 1500) : '';
    const guestName = typeof body.guestName === 'string' ? body.guestName.trim().slice(0, 100) : null;
    const confirmationCode =
      typeof body.confirmationCode === 'string' && body.confirmationCode.trim()
        ? body.confirmationCode.trim().toUpperCase().slice(0, 20)
        : null;

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
      return;
    }

    let reservationId: number | null = null;
    if (confirmationCode) {
      const [match] = await db
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.confirmationCode, confirmationCode))
        .limit(1);
      reservationId = match?.id ?? null;
    }

    const guestEmail =
      typeof body.guestEmail === 'string' && body.guestEmail.includes('@')
        ? body.guestEmail.trim().slice(0, 120)
        : null;
    const guestPhone =
      typeof body.guestPhone === 'string' && body.guestPhone.trim().length >= 6
        ? body.guestPhone.trim().slice(0, 32)
        : null;
    const rawChannels = Array.isArray(body.notifyChannels) ? body.notifyChannels : ['sms', 'whatsapp', 'email'];
    const channels = rawChannels.filter(
      (c: unknown): c is NotificationChannel => c === 'sms' || c === 'whatsapp' || c === 'email',
    );

    const [created] = await db
      .insert(feedbackReviews)
      .values({
        rating,
        guestName: guestName || null,
        comment: comment || 'No written comment provided.',
        confirmationCode,
        reservationId,
        moderationStatus: 'pending',
      })
      .returning({
        id: feedbackReviews.id,
        rating: feedbackReviews.rating,
        moderationStatus: feedbackReviews.moderationStatus,
        createdAt: feedbackReviews.createdAt,
      });

    const autoResponses =
      guestEmail || guestPhone
        ? await dispatchAutoResponses({
            purpose: rating >= 4 ? 'feedback_positive' : 'feedback_recovery',
            channels,
            recipientName: guestName || 'Valued Guest',
            email: guestEmail,
            phone: guestPhone,
            feedbackId: created.id,
            variables: { rating },
          })
        : [];

    if (rating <= 3) {
      void emitStaffAlert({
        category: 'complaint',
        severity: rating <= 2 ? 'urgent' : 'warning',
        title: `Low guest rating received (${rating}/5★)`,
        body: `${guestName || 'Guest'}: ${comment || 'No comment left.'}`.slice(0, 220),
        targetRoles: ['owner', 'admin', 'manager'],
        entityType: 'feedback_review',
        entityId: created.id,
      });
    }

    res.status(201).json({ review: created, autoResponses });
  } catch (error) {
    handleError(res, error, 'Unable to save your feedback right now.');
  }
});

app.post('/api/support', supportLimiter, async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const channelRaw = String(body.channel ?? 'email').toLowerCase();
    const channel: SupportChannel =
      channelRaw === 'whatsapp' || channelRaw === 'phone' || channelRaw === 'sms' ? channelRaw : 'email';
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 160)
        : `Guest ${channel} inquiry`;
    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim().slice(0, 1500)
        : `Guest initiated ${channel} contact from website.`;
    const guestName =
      typeof body.guestName === 'string' ? body.guestName.trim().slice(0, 100) : null;
    const guestContact =
      typeof body.guestContact === 'string' ? body.guestContact.trim().slice(0, 120) : null;
    const guestEmail =
      typeof body.guestEmail === 'string' && body.guestEmail.includes('@')
        ? body.guestEmail.trim().slice(0, 120)
        : guestContact && guestContact.includes('@')
          ? guestContact
          : null;
    const guestPhone =
      typeof body.guestPhone === 'string' && body.guestPhone.trim().length >= 6
        ? body.guestPhone.trim().slice(0, 32)
        : guestContact && !guestContact.includes('@') && guestContact.length >= 6
          ? guestContact
          : null;
    const purposeRaw = String(body.purpose ?? 'support_received');
    const purpose: NotificationPurpose =
      purposeRaw === 'dietary_inquiry' || purposeRaw === 'private_dining'
        ? purposeRaw
        : 'support_received';
    const rawChannels = Array.isArray(body.notifyChannels) ? body.notifyChannels : ['sms', 'whatsapp', 'email'];
    const channels = rawChannels.filter(
      (c: unknown): c is NotificationChannel => c === 'sms' || c === 'whatsapp' || c === 'email',
    );
    const confirmationCode =
      typeof body.confirmationCode === 'string' && body.confirmationCode.trim()
        ? body.confirmationCode.trim().toUpperCase().slice(0, 20)
        : null;

    let reservationId: number | null = null;
    if (confirmationCode) {
      const [match] = await db
        .select({ id: reservations.id })
        .from(reservations)
        .where(eq(reservations.confirmationCode, confirmationCode))
        .limit(1);
      reservationId = match?.id ?? null;
    }

    const [ticket] = await db
      .insert(supportTickets)
      .values({
        channel,
        subject,
        message,
        guestName: guestName || null,
        guestContact: guestContact || guestEmail || guestPhone || null,
        confirmationCode,
        reservationId,
        status: 'open',
      })
      .returning({
        id: supportTickets.id,
        channel: supportTickets.channel,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
      });

    const autoResponses =
      guestEmail || guestPhone
        ? await dispatchAutoResponses({
            purpose,
            channels,
            recipientName: guestName || 'Guest',
            email: guestEmail,
            phone: guestPhone,
            supportTicketId: ticket.id,
            variables: { subject },
          })
        : [];

    void emitStaffAlert({
      category: 'complaint',
      severity: purpose === 'private_dining' ? 'info' : 'warning',
      title: `New ${channel.toUpperCase()} guest inquiry`,
      body: `${guestName || 'Guest'} — ${subject}`.slice(0, 220),
      targetRoles: ['owner', 'admin', 'manager', 'receptionist'],
      entityType: 'support_ticket',
      entityId: ticket.id,
    });

    res.status(201).json({ ticket, autoResponses });
  } catch (error) {
    handleError(res, error, 'Unable to log your inquiry right now.');
  }
});

// ---------------------------------------------------------------------------
// Authenticated Staff Profile
// ---------------------------------------------------------------------------

app.get('/api/staff/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const emailVerified = Boolean(req.user!.email_verified);
    const setup = await getOwnerSetupState();

    if (!email) {
      res.status(403).json({
        authenticated: true,
        isStaff: false,
        emailVerified: false,
        profile: null,
        ownerSetup: {
          isClaimed: setup.isClaimed,
          authorizedEmail: setup.authorizedEmail,
          ownerFullName: setup.ownerFullName,
          tokenConfigured: Boolean(process.env['OWNER_SETUP_TOKEN']?.trim()),
        },
      });
      return;
    }

    const sessionKey = req.header('X-Session-Key');
    const { staff, sessionRevoked, emailNotVerified } = await upsertUserAndLoadStaff(
      uid,
      email,
      req.user!.name,
      {
        emailVerified,
        session: sessionKey
          ? {
              sessionKey,
              userAgent: req.header('User-Agent') ?? null,
              ipAddress: req.ip ?? null,
            }
          : undefined,
      },
    );

    if (sessionRevoked) {
      res.status(401).json({
        error: 'This session has been revoked. Please sign in again.',
        code: 'SESSION_REVOKED',
      });
      return;
    }

    res.json({
      authenticated: true,
      isStaff: Boolean(staff),
      email,
      emailVerified,
      emailNotVerified: Boolean(emailNotVerified),
      profile: staff,
      ownerSetup: {
        isClaimed: setup.isClaimed,
        authorizedEmail: setup.authorizedEmail,
        ownerFullName: setup.ownerFullName,
        tokenConfigured: Boolean(process.env['OWNER_SETUP_TOKEN']?.trim()),
      },
    });
  } catch (error) {
    handleError(res, error, 'Unable to verify staff session.');
  }
});

// ---------------------------------------------------------------------------
// Protected Staff Console API
// ---------------------------------------------------------------------------

app.get(
  '/api/staff/dashboard',
  requireAuth,
  requirePermission('dashboard.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      await expireStaleHolds();
      const date =
        typeof req.query.date === 'string' && isValidDateString(req.query.date)
          ? req.query.date
          : getEatTodayString();

      const [allTables, dayReservations, openTicketsCount, pendingFeedbackCount, specialsLow] =
        await Promise.all([
          db.select().from(tables).orderBy(asc(tables.sortOrder)),
          db
            .select({
              id: reservations.id,
              confirmationCode: reservations.confirmationCode,
              guestName: reservations.guestName,
              guestPhone: reservations.guestPhone,
              partySize: reservations.partySize,
              requestedTier: reservations.requestedTier,
              tableId: reservations.tableId,
              reservationDate: reservations.reservationDate,
              startTime: reservations.startTime,
              startsAt: reservations.startsAt,
              endsAt: reservations.endsAt,
              status: reservations.status,
              holdExpiresAt: reservations.holdExpiresAt,
              source: reservations.source,
              dietaryNotes: reservations.dietaryNotes,
              occasionNotes: reservations.occasionNotes,
              estimatedFeeKes: reservations.estimatedFeeKes,
              version: reservations.version,
              tableCode: tables.tableCode,
              tableZone: tables.zone,
            })
            .from(reservations)
            .innerJoin(tables, eq(reservations.tableId, tables.id))
            .where(eq(reservations.reservationDate, date))
            .orderBy(asc(reservations.startTime), asc(reservations.id)),
          db
            .select({ id: supportTickets.id })
            .from(supportTickets)
            .where(eq(supportTickets.status, 'open')),
          db
            .select({ id: feedbackReviews.id })
            .from(feedbackReviews)
            .where(eq(feedbackReviews.moderationStatus, 'pending')),
          db
            .select()
            .from(chefsSpecials)
            .where(eq(chefsSpecials.isAvailable, false)),
        ]);

      const activeHolds = dayReservations.filter((r) => r.status === 'pending_hold');
      const alerts = dayReservations.filter(
        (r) =>
          ACTIVE_STATUSES.includes(r.status) &&
          (r.requestedTier === 'vip' || Boolean(r.dietaryNotes) || Boolean(r.occasionNotes)),
      );

      res.json({
        date,
        role: req.staff!.role,
        tables: allTables,
        reservations: dayReservations.map((r) => ({
          ...r,
          guestPhoneMasked: maskPhone(r.guestPhone),
        })),
        alerts,
        metrics: {
          activeCovers: dayReservations
            .filter((r) => ACTIVE_STATUSES.includes(r.status))
            .reduce((sum, r) => sum + r.partySize, 0),
          activeHolds: activeHolds.length,
          confirmedToday: dayReservations.filter((r) => r.status === 'confirmed').length,
          seatedNow: dayReservations.filter((r) => r.status === 'seated').length,
          openSupportTickets: openTicketsCount.length,
          pendingFeedback: pendingFeedbackCount.length,
          soldOutSpecials: specialsLow.length,
        },
      });
    } catch (error) {
      handleError(res, error, 'Unable to load dashboard overview.');
    }
  },
);

app.get(
  '/api/staff/reservations',
  requireAuth,
  requirePermission('reservations.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      await expireStaleHolds();
      const date = typeof req.query.date === 'string' && isValidDateString(req.query.date) ? req.query.date : null;
      const status = typeof req.query.status === 'string' ? req.query.status : null;
      const tier = typeof req.query.tier === 'string' ? req.query.tier : null;

      const conditions = [];
      if (date) conditions.push(eq(reservations.reservationDate, date));
      if (
        status &&
        ['pending_hold', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show', 'expired'].includes(status)
      ) {
        conditions.push(eq(reservations.status, status as ReservationStatus));
      }
      if (tier && ['standard', 'classic', 'vip'].includes(tier)) {
        conditions.push(eq(reservations.requestedTier, tier as TableTier));
      }

      const rows = await db
        .select({
          id: reservations.id,
          confirmationCode: reservations.confirmationCode,
          guestName: reservations.guestName,
          guestEmail: reservations.guestEmail,
          guestPhone: reservations.guestPhone,
          partySize: reservations.partySize,
          requestedTier: reservations.requestedTier,
          tableId: reservations.tableId,
          tableCode: tables.tableCode,
          tableZone: tables.zone,
          reservationDate: reservations.reservationDate,
          startTime: reservations.startTime,
          startsAt: reservations.startsAt,
          endsAt: reservations.endsAt,
          status: reservations.status,
          holdExpiresAt: reservations.holdExpiresAt,
          source: reservations.source,
          dietaryNotes: reservations.dietaryNotes,
          occasionNotes: reservations.occasionNotes,
          estimatedFeeKes: reservations.estimatedFeeKes,
          version: reservations.version,
          createdAt: reservations.createdAt,
          updatedAt: reservations.updatedAt,
        })
        .from(reservations)
        .innerJoin(tables, eq(reservations.tableId, tables.id))
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(reservations.reservationDate), asc(reservations.startTime))
        .limit(150);

      const isKitchen = req.staff!.role === 'kitchen';
      res.json({
        reservations: rows.map((r) => ({
          ...r,
          guestEmail: isKitchen ? null : r.guestEmail,
          guestPhone: isKitchen ? maskPhone(r.guestPhone) : r.guestPhone,
        })),
      });
    } catch (error) {
      handleError(res, error, 'Unable to load reservations.');
    }
  },
);

app.get(
  '/api/staff/reservations/:id/events',
  requireAuth,
  requireStaff(['host', 'manager', 'kitchen', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid reservation ID.' });
        return;
      }
      const events = await db
        .select()
        .from(reservationEvents)
        .where(eq(reservationEvents.reservationId, id))
        .orderBy(desc(reservationEvents.createdAt));

      res.json({ events });
    } catch (error) {
      handleError(res, error, 'Unable to load reservation history.');
    }
  },
);

app.post(
  '/api/staff/reservations',
  requireAuth,
  requirePermission('reservations.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const sourceRaw = String(body.source ?? 'phone').toLowerCase();
      const source: ReservationSource =
        sourceRaw === 'walk_in' || sourceRaw === 'whatsapp' || sourceRaw === 'web'
          ? sourceRaw
          : 'phone';
      const tierRaw = String(body.requestedTier ?? 'standard').toLowerCase();
      const requestedTier: TableTier =
        tierRaw === 'vip' ? 'vip' : tierRaw === 'classic' ? 'classic' : 'standard';

      const created = await createReservationHold({
        guestName: String(body.guestName ?? ''),
        guestEmail: typeof body.guestEmail === 'string' ? body.guestEmail : null,
        guestPhone: String(body.guestPhone ?? ''),
        partySize: Number(body.partySize ?? 2),
        requestedTier,
        reservationDate: String(body.reservationDate ?? getEatTodayString()),
        startTime: String(body.startTime ?? '19:00'),
        source,
        dietaryNotes: typeof body.dietaryNotes === 'string' ? body.dietaryNotes : null,
        occasionNotes: typeof body.occasionNotes === 'string' ? body.occasionNotes : null,
        initialStatus: body.status === 'pending_hold' ? 'pending_hold' : 'confirmed',
        actorType: 'staff',
        actorEmail: req.staff!.email,
      });

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'reservation.created',
        entityType: 'reservation',
        entityId: created.id,
        summary: `Created ${source} reservation ${created.confirmationCode} for ${created.partySize} guests`,
      });

      res.status(201).json({ reservation: created });
    } catch (error) {
      handleError(res, error, 'Unable to create reservation.');
    }
  },
);

app.patch(
  '/api/staff/reservations/:id',
  requireAuth,
  requirePermission('reservations.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const body = req.body ?? {};
      const expectedVersion = Number(body.version);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid reservation ID.' });
        return;
      }
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
        res.status(400).json({ error: 'Missing reservation version for safe editing.' });
        return;
      }

      const updated = await updateStaffReservation({
        id,
        expectedVersion,
        status: body.status,
        tableId: body.tableId != null ? Number(body.tableId) : undefined,
        reservationDate: typeof body.reservationDate === 'string' ? body.reservationDate : undefined,
        startTime: typeof body.startTime === 'string' ? body.startTime : undefined,
        partySize: body.partySize != null ? Number(body.partySize) : undefined,
        dietaryNotes: body.dietaryNotes,
        occasionNotes: body.occasionNotes,
        reason: typeof body.reason === 'string' ? body.reason : undefined,
        actorEmail: req.staff!.email,
      });

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'reservation.updated',
        entityType: 'reservation',
        entityId: updated.id,
        summary: `Updated ${updated.confirmationCode} → ${updated.status} (v${updated.version})`,
      });

      let autoResponses = [] as Awaited<ReturnType<typeof dispatchAutoResponses>>;
      if (body.status === 'confirmed' || body.status === 'cancelled') {
        const [tbl] = await db
          .select({ tableCode: tables.tableCode })
          .from(tables)
          .where(eq(tables.id, updated.tableId))
          .limit(1);
        autoResponses = await dispatchAutoResponses({
          purpose: body.status === 'confirmed' ? 'reservation_confirmed' : 'reservation_cancelled',
          channels: ['sms', 'whatsapp', 'email'],
          recipientName: updated.guestName,
          phone: updated.guestPhone,
          email: updated.guestEmail,
          reservationId: updated.id,
          variables: {
            confirmationCode: updated.confirmationCode,
            tableCode: tbl?.tableCode ?? '',
            tier: updated.requestedTier.toUpperCase(),
            partySize: updated.partySize,
            date: updated.reservationDate,
            time: updated.startTime,
          },
        });
      }

      res.json({ reservation: updated, autoResponses });
    } catch (error) {
      handleError(res, error, 'Unable to update reservation.');
    }
  },
);

app.post(
  '/api/staff/holds/expire',
  requireAuth,
  requireStaff(['host', 'manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    const expiredCount = await expireStaleHolds();
    await writeAuditLog({
      actorEmail: req.staff!.email,
      actorRole: req.staff!.role,
      action: 'holds.expired_sweep',
      entityType: 'reservation',
      summary: `Manual hold expiration sweep released ${expiredCount} hold(s)`,
    });
    res.json({ expiredCount });
  },
);

// Menu & Specials stock
app.get(
  '/api/staff/menu',
  requireAuth,
  requirePermission('menu.view'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [menuRows, specialRows] = await Promise.all([
        db.select().from(menuItems).orderBy(asc(menuItems.sortOrder)),
        db.select().from(chefsSpecials).orderBy(asc(chefsSpecials.sortOrder)),
      ]);
      res.json({ menuItems: menuRows, chefsSpecials: specialRows });
    } catch (error) {
      handleError(res, error, 'Unable to load menu and specials stock.');
    }
  },
);

app.patch(
  '/api/staff/specials/:id',
  requireAuth,
  requireStaff(['kitchen', 'manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id);
      const body = req.body ?? {};
      const updates: Partial<typeof chefsSpecials.$inferInsert> = { updatedAt: new Date() };

      if (typeof body.isAvailable === 'boolean') updates.isAvailable = body.isAvailable;
      if (body.dailyPrepLimit != null) {
        const limit = Math.max(0, Math.round(Number(body.dailyPrepLimit)));
        updates.dailyPrepLimit = limit;
      }
      if (body.remainingPortions != null) {
        const rem = Math.max(0, Math.round(Number(body.remainingPortions)));
        updates.remainingPortions = rem;
        if (rem === 0 && typeof body.isAvailable !== 'boolean') {
          updates.isAvailable = false;
        }
      }

      const [updated] = await db
        .update(chefsSpecials)
        .set(updates)
        .where(eq(chefsSpecials.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Special dish not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'special.stock_updated',
        entityType: 'chefs_special',
        entityId: updated.id,
        summary: `${updated.name}: ${updated.isAvailable ? 'Available' : 'Sold out'} (${updated.remainingPortions}/${updated.dailyPrepLimit})`,
      });

      res.json({ special: updated });
    } catch (error) {
      handleError(res, error, 'Unable to update special stock.');
    }
  },
);

app.patch(
  '/api/staff/menu/:id',
  requireAuth,
  requireStaff(['kitchen', 'manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id);
      const body = req.body ?? {};
      const updates: Partial<typeof menuItems.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.isAvailable === 'boolean') updates.isAvailable = body.isAvailable;
      if (body.priceKes != null) {
        updates.priceKes = Math.max(0, Math.round(Number(body.priceKes)));
      }

      const [updated] = await db
        .update(menuItems)
        .set(updates)
        .where(eq(menuItems.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Menu dish not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'menu.availability_updated',
        entityType: 'menu_item',
        entityId: updated.id,
        summary: `${updated.name}: ${updated.isAvailable ? 'Available' : 'Sold out'}`,
      });

      res.json({ item: updated });
    } catch (error) {
      handleError(res, error, 'Unable to update menu item.');
    }
  },
);

// Operating hours & closures
app.get(
  '/api/staff/hours',
  requireAuth,
  requireStaff(['host', 'manager', 'admin']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [hoursRows, closureRows] = await Promise.all([
        db.select().from(operatingHours).orderBy(asc(operatingHours.dayOfWeek)),
        db.select().from(closures).orderBy(desc(closures.startsAt)).limit(50),
      ]);
      res.json({ operatingHours: hoursRows, closures: closureRows });
    } catch (error) {
      handleError(res, error, 'Unable to load operating schedule.');
    }
  },
);

app.patch(
  '/api/staff/hours/:dayOfWeek',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const dayOfWeek = Number(req.params.dayOfWeek);
      if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
        res.status(400).json({ error: 'Invalid day of week.' });
        return;
      }
      const body = req.body ?? {};
      const updates: Partial<typeof operatingHours.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.openTime === 'string') updates.openTime = body.openTime;
      if (typeof body.closeTime === 'string') updates.closeTime = body.closeTime;
      if (typeof body.isClosed === 'boolean') updates.isClosed = body.isClosed;
      if (body.seatingMinutes != null) {
        updates.seatingMinutes = Math.min(180, Math.max(45, Math.round(Number(body.seatingMinutes))));
      }
      if (body.resetBufferMinutes != null) {
        updates.resetBufferMinutes = Math.min(60, Math.max(5, Math.round(Number(body.resetBufferMinutes))));
      }
      if (body.holdTtlMinutes != null) {
        updates.holdTtlMinutes = Math.min(30, Math.max(5, Math.round(Number(body.holdTtlMinutes))));
      }

      const [updated] = await db
        .update(operatingHours)
        .set(updates)
        .where(eq(operatingHours.dayOfWeek, dayOfWeek))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Operating hours entry not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'hours.updated',
        entityType: 'operating_hours',
        entityId: dayOfWeek,
        summary: `Updated ${updated.dayLabel}: ${updated.isClosed ? 'Closed' : `${updated.openTime}–${updated.closeTime}`}`,
      });

      res.json({ operatingHour: updated });
    } catch (error) {
      handleError(res, error, 'Unable to update operating hours.');
    }
  },
);

app.post(
  '/api/staff/closures',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const title = String(body.title ?? '').trim().slice(0, 120);
      const closureType: ClosureType =
        body.closureType === 'private_buyout' || body.closureType === 'emergency'
          ? body.closureType
          : 'holiday';
      const startsAt = new Date(String(body.startsAt ?? ''));
      const endsAt = new Date(String(body.endsAt ?? ''));

      if (!title || Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
        res.status(400).json({ error: 'Please provide a closure title and valid start/end range.' });
        return;
      }

      const [created] = await db
        .insert(closures)
        .values({
          title,
          closureType,
          startsAt,
          endsAt,
          notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : null,
          createdBy: req.staff!.email,
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'closure.created',
        entityType: 'closure',
        entityId: created.id,
        summary: `Added ${closureType} closure: ${title}`,
      });

      res.status(201).json({ closure: created });
    } catch (error) {
      handleError(res, error, 'Unable to create closure.');
    }
  },
);

app.delete(
  '/api/staff/closures/:id',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const [deleted] = await db.delete(closures).where(eq(closures.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Closure not found.' });
        return;
      }
      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'closure.deleted',
        entityType: 'closure',
        entityId: id,
        summary: `Removed closure: ${deleted.title}`,
      });
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Unable to remove closure.');
    }
  },
);

// Feedback moderation
app.get(
  '/api/staff/feedback',
  requireAuth,
  requirePermission('feedback.view'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(feedbackReviews)
        .orderBy(desc(feedbackReviews.createdAt))
        .limit(100);
      res.json({ reviews: rows });
    } catch (error) {
      handleError(res, error, 'Unable to load guest feedback.');
    }
  },
);

app.patch(
  '/api/staff/feedback/:id',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const body = req.body ?? {};
      const statusRaw = String(body.moderationStatus ?? 'pending');
      const moderationStatus: ModerationStatus =
        statusRaw === 'approved' || statusRaw === 'hidden' ? statusRaw : 'pending';

      const [updated] = await db
        .update(feedbackReviews)
        .set({
          moderationStatus,
          staffNote: typeof body.staffNote === 'string' ? body.staffNote.trim().slice(0, 500) : null,
          moderatedBy: req.staff!.email,
          updatedAt: new Date(),
        })
        .where(eq(feedbackReviews.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Feedback entry not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'feedback.moderated',
        entityType: 'feedback_review',
        entityId: id,
        summary: `Marked ${updated.rating}-star review as ${moderationStatus}`,
      });

      res.json({ review: updated });
    } catch (error) {
      handleError(res, error, 'Unable to moderate feedback.');
    }
  },
);

// Support tickets & contact logs
app.get(
  '/api/staff/support',
  requireAuth,
  requirePermission('support.view'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(supportTickets)
        .orderBy(desc(supportTickets.createdAt))
        .limit(100);
      res.json({ tickets: rows });
    } catch (error) {
      handleError(res, error, 'Unable to load support inquiries.');
    }
  },
);

app.patch(
  '/api/staff/support/:id',
  requireAuth,
  requireStaff(['host', 'manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const body = req.body ?? {};
      const statusRaw = String(body.status ?? 'open');
      const status: SupportStatus =
        statusRaw === 'in_progress' || statusRaw === 'resolved' ? statusRaw : 'open';

      const [updated] = await db
        .update(supportTickets)
        .set({
          status,
          resolutionNote:
            typeof body.resolutionNote === 'string'
              ? body.resolutionNote.trim().slice(0, 500)
              : null,
          handledBy: req.staff!.email,
          updatedAt: new Date(),
        })
        .where(eq(supportTickets.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'support.updated',
        entityType: 'support_ticket',
        entityId: id,
        summary: `Updated support ticket #${id} (${updated.channel}) → ${status}`,
      });

      res.json({ ticket: updated });
    } catch (error) {
      handleError(res, error, 'Unable to update support ticket.');
    }
  },
);

// Reports & CSV exports
app.get(
  '/api/staff/reports',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const today = getEatTodayString();
      const defaultFromDate = new Date(Date.now() - 14 * 24 * 60 * 60_000)
        .toISOString()
        .slice(0, 10);
      const dateFrom =
        typeof req.query.from === 'string' && isValidDateString(req.query.from)
          ? req.query.from
          : defaultFromDate;
      const dateTo =
        typeof req.query.to === 'string' && isValidDateString(req.query.to)
          ? req.query.to
          : today;

      const report = await buildReports(dateFrom, dateTo);
      res.json(report);
    } catch (error) {
      handleError(res, error, 'Unable to generate reports right now.');
    }
  },
);

app.get(
  '/api/staff/reports/export.csv',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const today = getEatTodayString();
      const defaultFromDate = new Date(Date.now() - 30 * 24 * 60 * 60_000)
        .toISOString()
        .slice(0, 10);
      const dateFrom =
        typeof req.query.from === 'string' && isValidDateString(req.query.from)
          ? req.query.from
          : defaultFromDate;
      const dateTo =
        typeof req.query.to === 'string' && isValidDateString(req.query.to)
          ? req.query.to
          : today;
      const type = req.query.type === 'feedback' ? 'feedback' : 'reservations';

      if (type === 'feedback') {
        const reviews = await db
          .select()
          .from(feedbackReviews)
          .orderBy(desc(feedbackReviews.createdAt));

        const lines = [
          ['ID', 'Date', 'Rating', 'Guest', 'Confirmation Code', 'Moderation', 'Comment']
            .map(escapeCsvCell)
            .join(','),
          ...reviews.map((r) =>
            [
              r.id,
              r.createdAt.toISOString(),
              r.rating,
              r.guestName ?? 'Anonymous',
              r.confirmationCode ?? '',
              r.moderationStatus,
              r.comment,
            ]
              .map(escapeCsvCell)
              .join(','),
          ),
        ];

        await writeAuditLog({
          actorEmail: req.staff!.email,
          actorRole: req.staff!.role,
          action: 'report.exported_csv',
          entityType: 'feedback_review',
          summary: `Exported ${reviews.length} feedback records as CSV`,
        });

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="happy-dining-feedback-${today}.csv"`);
        res.send(lines.join('\n'));
        return;
      }

      const rows = await db
        .select({
          confirmationCode: reservations.confirmationCode,
          date: reservations.reservationDate,
          time: reservations.startTime,
          guestName: reservations.guestName,
          guestPhone: reservations.guestPhone,
          guestEmail: reservations.guestEmail,
          partySize: reservations.partySize,
          tier: reservations.requestedTier,
          tableCode: tables.tableCode,
          status: reservations.status,
          source: reservations.source,
          feeKes: reservations.estimatedFeeKes,
          dietaryNotes: reservations.dietaryNotes,
        })
        .from(reservations)
        .innerJoin(tables, eq(reservations.tableId, tables.id))
        .where(
          and(
            gte(reservations.reservationDate, dateFrom),
            lte(reservations.reservationDate, dateTo),
            inArray(reservations.status, ['confirmed', 'seated', 'completed', 'cancelled', 'no_show', 'pending_hold']),
          ),
        )
        .orderBy(desc(reservations.reservationDate), asc(reservations.startTime));

      const lines = [
        [
          'Confirmation Code',
          'Date (EAT)',
          'Time (EAT)',
          'Guest',
          'Phone (Masked)',
          'Email (Masked)',
          'Party Size',
          'Tier',
          'Table',
          'Status',
          'Source',
          'Est. Fee (KSh)',
          'Dietary Notes',
        ]
          .map(escapeCsvCell)
          .join(','),
        ...rows.map((r) =>
          [
            r.confirmationCode,
            r.date,
            r.time,
            r.guestName,
            maskPhone(r.guestPhone),
            maskEmail(r.guestEmail),
            r.partySize,
            r.tier,
            r.tableCode,
            r.status,
            r.source,
            r.feeKes,
            r.dietaryNotes ?? '',
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'report.exported_csv',
        entityType: 'reservation',
        summary: `Exported ${rows.length} masked reservation rows (${dateFrom} to ${dateTo})`,
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="happy-dining-reservations-${dateFrom}-to-${dateTo}.csv"`,
      );
      res.send(lines.join('\n'));
    } catch (error) {
      handleError(res, error, 'Unable to export CSV report.');
    }
  },
);

// Staff team & audit logs (admin/manager)
app.get(
  '/api/staff/team',
  requireAuth,
  requireStaff(['admin']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const members = await db.select().from(staffUsers).orderBy(asc(staffUsers.email));
      res.json({ members });
    } catch (error) {
      handleError(res, error, 'Unable to load staff team.');
    }
  },
);

app.post(
  '/api/staff/team',
  requireAuth,
  requirePermission('employees.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const email = String(body.email ?? '').trim().toLowerCase();
      const displayName = String(body.displayName ?? '').trim().slice(0, 100);
      const roleRaw = String(body.role ?? 'receptionist');
      if (roleRaw === 'owner') {
        res.status(403).json({ error: 'Owner privileges cannot be delegated via team management.' });
        return;
      }
      const role: StaffRole =
        roleRaw === 'admin' ||
        roleRaw === 'manager' ||
        roleRaw === 'kitchen' ||
        roleRaw === 'chef' ||
        roleRaw === 'kitchen_staff' ||
        roleRaw === 'waiter' ||
        roleRaw === 'cashier' ||
        roleRaw === 'inventory_manager' ||
        roleRaw === 'receptionist'
          ? roleRaw
          : 'receptionist';

      if (!email.includes('@') || !displayName) {
        res.status(400).json({ error: 'Please provide a valid email and display name.' });
        return;
      }

      const [existing] = await db.select().from(staffUsers).where(eq(staffUsers.email, email)).limit(1);
      if (existing?.isPrimaryOwner) {
        res.status(403).json({ error: 'The primary owner account cannot be modified.' });
        return;
      }

      const [member] = await db
        .insert(staffUsers)
        .values({ email, displayName, role, isActive: true, invitedBy: req.staff!.email })
        .onConflictDoUpdate({
          target: staffUsers.email,
          set: { displayName, role, isActive: true, updatedAt: new Date() },
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'staff.upserted',
        entityType: 'staff_user',
        entityId: member.id,
        summary: `Assigned ${role} role to ${email}`,
      });

      res.status(201).json({ member });
    } catch (error) {
      handleError(res, error, 'Unable to save staff member.');
    }
  },
);

app.get(
  '/api/staff/audit-logs',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const logs = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(80);
      res.json({ logs });
    } catch (error) {
      handleError(res, error, 'Unable to load audit logs.');
    }
  },
);

// Automatic response templates & outbox (SMS, WhatsApp, Email)
app.post(
  '/api/staff/reservations/:id/remind',
  requireAuth,
  requireStaff(['host', 'manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const [row] = await db
        .select({
          reservation: reservations,
          tableCode: tables.tableCode,
        })
        .from(reservations)
        .innerJoin(tables, eq(reservations.tableId, tables.id))
        .where(eq(reservations.id, id))
        .limit(1);

      if (!row) {
        res.status(404).json({ error: 'Reservation not found.' });
        return;
      }

      const sent = await dispatchAutoResponses({
        purpose: 'reservation_reminder',
        channels: ['sms', 'whatsapp', 'email'],
        recipientName: row.reservation.guestName,
        phone: row.reservation.guestPhone,
        email: row.reservation.guestEmail,
        reservationId: row.reservation.id,
        variables: {
          confirmationCode: row.reservation.confirmationCode,
          tableCode: row.tableCode,
          tier: row.reservation.requestedTier.toUpperCase(),
          partySize: row.reservation.partySize,
          date: row.reservation.reservationDate,
          time: row.reservation.startTime,
        },
      });

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'reservation.reminder_queued',
        entityType: 'reservation',
        entityId: id,
        summary: `Triggered ${sent.length} reminder message(s) for ${row.reservation.confirmationCode}`,
      });

      res.json({ autoResponses: sent });
    } catch (error) {
      handleError(res, error, 'Unable to trigger reminder messages.');
    }
  },
);

app.get(
  '/api/staff/notifications/templates',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(notificationTemplates)
        .orderBy(asc(notificationTemplates.purpose), asc(notificationTemplates.channel));
      res.json({ templates: rows });
    } catch (error) {
      handleError(res, error, 'Unable to load auto-response templates.');
    }
  },
);

app.patch(
  '/api/staff/notifications/templates/:id',
  requireAuth,
  requireStaff(['manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const body = req.body ?? {};
      const updates: Partial<typeof notificationTemplates.$inferInsert> = {
        updatedBy: req.staff!.email,
        updatedAt: new Date(),
      };
      if (typeof body.isEnabled === 'boolean') updates.isEnabled = body.isEnabled;
      if (typeof body.subjectTemplate === 'string') {
        updates.subjectTemplate = body.subjectTemplate.trim().slice(0, 200) || null;
      }
      if (typeof body.bodyTemplate === 'string' && body.bodyTemplate.trim()) {
        updates.bodyTemplate = body.bodyTemplate.trim().slice(0, 2000);
      }

      const [updated] = await db
        .update(notificationTemplates)
        .set(updates)
        .where(eq(notificationTemplates.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'notification.template_updated',
        entityType: 'notification_template',
        entityId: id,
        summary: `Updated template ${updated.label} (${updated.isEnabled ? 'enabled' : 'paused'})`,
      });

      res.json({ template: updated });
    } catch (error) {
      handleError(res, error, 'Unable to update response template.');
    }
  },
);

app.get(
  '/api/staff/notifications/outbox',
  requireAuth,
  requireStaff(['host', 'manager', 'admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const channelFilter = typeof req.query.channel === 'string' ? req.query.channel : null;
      const rows = await db
        .select()
        .from(notificationOutbox)
        .where(
          channelFilter && ['sms', 'whatsapp', 'email'].includes(channelFilter)
            ? eq(notificationOutbox.channel, channelFilter as NotificationChannel)
            : undefined,
        )
        .orderBy(desc(notificationOutbox.createdAt))
        .limit(100);

      res.json({
        messages: rows.map((m) => ({
          ...m,
          recipientMasked: m.channel === 'email' ? maskEmail(m.recipient) : maskPhone(m.recipient),
        })),
      });
    } catch (error) {
      handleError(res, error, 'Unable to load auto-response outbox.');
    }
  },
);

// ---------------------------------------------------------------------------
// Frontend Hosting (Vite dev middleware or static dist)
// ---------------------------------------------------------------------------

async function startServer() {
  const port = Number(process.env['PORT'] ?? 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Happy Dining server listening on http://0.0.0.0:${port}`);
    // Start periodic hold expiration sweeper after server binds (no eager startup DB probe)
    const sweeper = setInterval(() => {
      void expireStaleHolds();
    }, 60_000);
    if (typeof sweeper.unref === 'function') {
      sweeper.unref();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
