import { and, asc, desc, eq, gte, inArray, lt, lte, ne, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  closures,
  operatingHours,
  reservationEvents,
  reservations,
  tables,
  type ReservationSource,
  type ReservationStatus,
  type TableTier,
} from '../db/schema.ts';
import { TIER_FEES_KES } from '../db/seedData.ts';
import {
  buildEatWindow,
  generateConfirmationCode,
  getEatDayOfWeek,
  isValidDateString,
  isValidTimeString,
  minutesToTime,
  parseEatDateTime,
  timeToMinutes,
} from './timeAndRateLimit.ts';

export const ACTIVE_STATUSES: ReservationStatus[] = ['pending_hold', 'confirmed', 'seated'];
const ALL_TIERS: TableTier[] = ['standard', 'classic', 'vip'];

export class ApiError extends Error {
  status: number;
  details?: Record<string, unknown>;

  constructor(status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function expireStaleHolds(): Promise<number> {
  try {
    return await db.transaction(async (tx) => {
      const now = new Date();
      const stale = await tx
        .update(reservations)
        .set({
          status: 'expired',
          version: sql`${reservations.version} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(reservations.status, 'pending_hold'),
            lt(reservations.holdExpiresAt, now),
          ),
        )
        .returning({
          id: reservations.id,
          confirmationCode: reservations.confirmationCode,
        });

      if (stale.length > 0) {
        await tx.insert(reservationEvents).values(
          stale.map((row) => ({
            reservationId: row.id,
            eventType: 'hold_expired',
            actorType: 'system' as const,
            previousState: { status: 'pending_hold' },
            newState: { status: 'expired' },
            reason: 'Pending hold expired automatically after TTL elapsed.',
          })),
        );
      }

      return stale.length;
    });
  } catch (error) {
    console.error('Failed to expire stale holds:', error);
    return 0;
  }
}

export async function getOperatingRuleForDate(dateStr: string) {
  const dayOfWeek = getEatDayOfWeek(dateStr);
  const [rule] = await db
    .select()
    .from(operatingHours)
    .where(eq(operatingHours.dayOfWeek, dayOfWeek))
    .limit(1);

  if (rule) return rule;
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  return {
    dayOfWeek,
    dayLabel: isWeekend ? 'Weekend' : 'Weekday',
    openTime: isWeekend ? '10:00' : '09:00',
    closeTime: isWeekend ? '22:00' : '21:00',
    isClosed: false,
    seatingMinutes: 90,
    resetBufferMinutes: 15,
    holdTtlMinutes: 12,
  };
}

export async function getAvailability(params: {
  date: string;
  partySize: number;
  tier?: TableTier;
}) {
  const { date, partySize, tier } = params;
  if (!isValidDateString(date)) {
    throw new ApiError(400, 'Please provide a valid date (YYYY-MM-DD).');
  }
  const safePartySize = Math.min(12, Math.max(1, Math.round(partySize)));

  await expireStaleHolds();

  const rule = await getOperatingRuleForDate(date);
  const dayStart = parseEatDateTime(date, '00:00');
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60_000);

  const dayClosures = await db
    .select()
    .from(closures)
    .where(and(lt(closures.startsAt, dayEnd), gte(closures.endsAt, dayStart)));

  const activeTables = await db
    .select()
    .from(tables)
    .where(
      and(
        eq(tables.isActive, true),
        lte(tables.minPartySize, safePartySize),
        gte(tables.maxPartySize, safePartySize),
      ),
    )
    .orderBy(asc(tables.maxPartySize), asc(tables.sortOrder));

  const dayReservations = await db
    .select({
      tableId: reservations.tableId,
      startsAt: reservations.startsAt,
      windowEndsAt: reservations.windowEndsAt,
      status: reservations.status,
    })
    .from(reservations)
    .where(
      and(
        inArray(reservations.status, ACTIVE_STATUSES),
        lt(reservations.startsAt, dayEnd),
        gte(reservations.windowEndsAt, dayStart),
      ),
    );

  const tierSummary: Record<
    TableTier,
    { label: string; feeKes: number; totalTablesForParty: number; maxCapacity: number }
  > = {
    standard: { label: 'Standard', feeKes: TIER_FEES_KES.standard, totalTablesForParty: 0, maxCapacity: 4 },
    classic: { label: 'Classic', feeKes: TIER_FEES_KES.classic, totalTablesForParty: 0, maxCapacity: 6 },
    vip: { label: 'VIP', feeKes: TIER_FEES_KES.vip, totalTablesForParty: 0, maxCapacity: 8 },
  };
  for (const t of activeTables) {
    tierSummary[t.tier].totalTablesForParty += 1;
  }

  if (rule.isClosed) {
    return {
      date,
      dayLabel: rule.dayLabel,
      isOpen: false,
      closedReason: `Closed on ${rule.dayLabel}s.`,
      openTime: rule.openTime,
      closeTime: rule.closeTime,
      seatingMinutes: rule.seatingMinutes,
      resetBufferMinutes: rule.resetBufferMinutes,
      holdTtlMinutes: rule.holdTtlMinutes,
      tierSummary,
      slots: [],
    };
  }

  const openMin = timeToMinutes(rule.openTime);
  const closeMin = timeToMinutes(rule.closeTime);
  const lastStartMin = closeMin - rule.seatingMinutes;
  const now = new Date();
  const slots: Array<{
    time: string;
    isAvailable: boolean;
    availableForSelectedTier: number;
    availableByTier: Record<TableTier, number>;
    blockedByClosure: boolean;
    inPast: boolean;
  }> = [];

  for (let m = openMin; m <= lastStartMin; m += 30) {
    const time = minutesToTime(m);
    const { startsAt, endsAt, windowEndsAt } = buildEatWindow(
      date,
      time,
      rule.seatingMinutes,
      rule.resetBufferMinutes,
    );

    const inPast = startsAt.getTime() < now.getTime() - 5 * 60_000;
    const blockedByClosure = dayClosures.some(
      (c) => c.startsAt < endsAt && c.endsAt > startsAt,
    );

    const availableByTier: Record<TableTier, number> = { standard: 0, classic: 0, vip: 0 };

    if (!inPast && !blockedByClosure) {
      for (const table of activeTables) {
        const overlaps = dayReservations.some(
          (r) =>
            r.tableId === table.id &&
            r.startsAt < windowEndsAt &&
            r.windowEndsAt > startsAt,
        );
        if (!overlaps) {
          availableByTier[table.tier] += 1;
        }
      }
    }

    const totalOpen =
      availableByTier.standard + availableByTier.classic + availableByTier.vip;
    const selectedCount = tier ? availableByTier[tier] : totalOpen;

    slots.push({
      time,
      isAvailable: selectedCount > 0,
      availableForSelectedTier: selectedCount,
      availableByTier,
      blockedByClosure,
      inPast,
    });
  }

  const allDayClosure =
    dayClosures.length > 0 &&
    slots.length > 0 &&
    slots.every((s) => s.blockedByClosure || s.inPast);

  return {
    date,
    dayLabel: rule.dayLabel,
    isOpen: !allDayClosure,
    closedReason: allDayClosure
      ? `${dayClosures[0].title} (${dayClosures[0].closureType.replace('_', ' ')})`
      : null,
    openTime: rule.openTime,
    closeTime: rule.closeTime,
    seatingMinutes: rule.seatingMinutes,
    resetBufferMinutes: rule.resetBufferMinutes,
    holdTtlMinutes: rule.holdTtlMinutes,
    tierSummary,
    slots,
  };
}

export async function createReservationHold(input: {
  guestName: string;
  guestEmail?: string | null;
  guestPhone: string;
  partySize: number;
  requestedTier: TableTier;
  reservationDate: string;
  startTime: string;
  source?: ReservationSource;
  dietaryNotes?: string | null;
  occasionNotes?: string | null;
  idempotencyKey?: string | null;
  initialStatus?: 'pending_hold' | 'confirmed';
  actorType?: 'guest' | 'staff';
  actorEmail?: string | null;
}) {
  if (!isValidDateString(input.reservationDate)) {
    throw new ApiError(400, 'Please select a valid reservation date.');
  }
  if (!isValidTimeString(input.startTime)) {
    throw new ApiError(400, 'Please select a valid EAT reservation time.');
  }
  const cleanName = input.guestName.trim();
  const cleanPhone = input.guestPhone.trim();
  if (cleanName.length < 2) {
    throw new ApiError(400, 'Please enter the guest name.');
  }
  if (cleanPhone.length < 6) {
    throw new ApiError(400, 'Please enter a valid contact phone number.');
  }
  if (!ALL_TIERS.includes(input.requestedTier)) {
    throw new ApiError(400, 'Please select Standard, Classic, or VIP seating.');
  }
  const partySize = Math.round(input.partySize);
  if (!Number.isFinite(partySize) || partySize < 1 || partySize > 12) {
    throw new ApiError(400, 'Party size must be between 1 and 12 guests.');
  }

  const idemKey = input.idempotencyKey?.trim() || null;

  if (idemKey) {
    const existing = await db
      .select({
        reservation: reservations,
        tableCode: tables.tableCode,
        tableZone: tables.zone,
      })
      .from(reservations)
      .innerJoin(tables, eq(reservations.tableId, tables.id))
      .where(eq(reservations.idempotencyKey, idemKey))
      .limit(1);

    if (existing[0]) {
      return {
        ...existing[0].reservation,
        tableCode: existing[0].tableCode,
        tableZone: existing[0].tableZone,
        idempotentReplay: true,
      };
    }
  }

  const rule = await getOperatingRuleForDate(input.reservationDate);
  if (rule.isClosed) {
    throw new ApiError(409, `Happy Dining is closed on ${rule.dayLabel}s.`, {
      reason: 'closed_day',
    });
  }

  const startMin = timeToMinutes(input.startTime);
  const openMin = timeToMinutes(rule.openTime);
  const closeMin = timeToMinutes(rule.closeTime);
  if (startMin < openMin || startMin > closeMin - rule.seatingMinutes) {
    throw new ApiError(
      400,
      `Please choose a time between ${rule.openTime} and ${minutesToTime(closeMin - rule.seatingMinutes)} EAT.`,
    );
  }

  const { startsAt, endsAt, windowEndsAt } = buildEatWindow(
    input.reservationDate,
    input.startTime,
    rule.seatingMinutes,
    rule.resetBufferMinutes,
  );

  if (startsAt.getTime() < Date.now() - 5 * 60_000) {
    throw new ApiError(400, 'Please pick a future EAT time slot.');
  }

  const overlappingClosure = await db
    .select()
    .from(closures)
    .where(and(lt(closures.startsAt, endsAt), gte(closures.endsAt, startsAt)))
    .limit(1);

  if (overlappingClosure[0]) {
    throw new ApiError(
      409,
      `That time overlaps a scheduled closure: ${overlappingClosure[0].title}.`,
      { reason: 'closure', closureTitle: overlappingClosure[0].title },
    );
  }

  const initialStatus = input.initialStatus ?? 'pending_hold';
  const holdExpiresAt =
    initialStatus === 'pending_hold'
      ? new Date(Date.now() + rule.holdTtlMinutes * 60_000)
      : null;

  try {
    const created = await db.transaction(async (tx) => {
      await tx
        .update(reservations)
        .set({
          status: 'expired',
          version: sql`${reservations.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(reservations.status, 'pending_hold'),
            lt(reservations.holdExpiresAt, new Date()),
          ),
        );

      const candidateResult = await tx.execute(sql`
        SELECT id, table_code, tier, min_party_size, max_party_size, zone
        FROM tables
        WHERE tier = ${input.requestedTier}
          AND is_active = true
          AND min_party_size <= ${partySize}
          AND max_party_size >= ${partySize}
        ORDER BY max_party_size ASC, sort_order ASC
        FOR UPDATE
      `);

      const candidates = candidateResult.rows as Array<{
        id: number;
        table_code: string;
        tier: TableTier;
        zone: string;
      }>;

      let chosen: { id: number; table_code: string; zone: string } | null = null;

      for (const table of candidates) {
        const conflict = await tx.execute(sql`
          SELECT 1
          FROM reservations
          WHERE table_id = ${table.id}
            AND status IN ('pending_hold', 'confirmed', 'seated')
            AND seating_window && tstzrange(${startsAt.toISOString()}::timestamptz, ${windowEndsAt.toISOString()}::timestamptz, '[)')
          LIMIT 1
        `);

        if (conflict.rows.length === 0) {
          chosen = table;
          break;
        }
      }

      if (!chosen) {
        return null;
      }

      const confirmationCode = generateConfirmationCode();
      const [inserted] = await tx
        .insert(reservations)
        .values({
          confirmationCode,
          guestName: cleanName,
          guestEmail: input.guestEmail?.trim() || null,
          guestPhone: cleanPhone,
          partySize,
          requestedTier: input.requestedTier,
          tableId: chosen.id,
          reservationDate: input.reservationDate,
          startTime: input.startTime,
          startsAt,
          endsAt,
          windowEndsAt,
          seatingWindow: sql`tstzrange(${startsAt.toISOString()}::timestamptz, ${windowEndsAt.toISOString()}::timestamptz, '[)')` as unknown as string,
          status: initialStatus,
          holdExpiresAt,
          source: input.source ?? 'web',
          dietaryNotes: input.dietaryNotes?.trim() || null,
          occasionNotes: input.occasionNotes?.trim() || null,
          estimatedFeeKes: TIER_FEES_KES[input.requestedTier],
          idempotencyKey: idemKey,
          version: 1,
        })
        .returning();

      await tx.insert(reservationEvents).values({
        reservationId: inserted.id,
        eventType: initialStatus === 'confirmed' ? 'created_confirmed' : 'hold_created',
        actorType: input.actorType ?? 'guest',
        actorEmail: input.actorEmail ?? null,
        previousState: null,
        newState: {
          status: inserted.status,
          tableCode: chosen.table_code,
          partySize: inserted.partySize,
          requestedTier: inserted.requestedTier,
          reservationDate: inserted.reservationDate,
          startTime: inserted.startTime,
        },
        reason:
          initialStatus === 'confirmed'
            ? 'Created directly by restaurant staff.'
            : `Temporary ${rule.holdTtlMinutes}-minute table hold created pending confirmation.`,
      });

      return {
        ...inserted,
        tableCode: chosen.table_code,
        tableZone: chosen.zone,
        idempotentReplay: false,
      };
    });

    if (!created) {
      const suggestions = await buildConflictSuggestions({
        date: input.reservationDate,
        time: input.startTime,
        partySize,
        tier: input.requestedTier,
      });
      throw new ApiError(
        409,
        `No ${input.requestedTier.toUpperCase()} table is open at ${input.startTime} EAT for ${partySize} guests.`,
        { reason: 'slot_unavailable', suggestions },
      );
    }

    return created;
  } catch (error: unknown) {
    if (error instanceof ApiError) throw error;

    const pgError = error as { code?: string; cause?: { code?: string } };
    const code = pgError.code ?? pgError.cause?.code;

    if (code === '23P01') {
      const suggestions = await buildConflictSuggestions({
        date: input.reservationDate,
        time: input.startTime,
        partySize,
        tier: input.requestedTier,
      });
      throw new ApiError(
        409,
        'That table was just reserved by another guest. Please choose a nearby open slot.',
        { reason: 'exclusion_conflict', suggestions },
      );
    }

    if (code === '23505' && idemKey) {
      const [replay] = await db
        .select({
          reservation: reservations,
          tableCode: tables.tableCode,
          tableZone: tables.zone,
        })
        .from(reservations)
        .innerJoin(tables, eq(reservations.tableId, tables.id))
        .where(eq(reservations.idempotencyKey, idemKey))
        .limit(1);
      if (replay) {
        return {
          ...replay.reservation,
          tableCode: replay.tableCode,
          tableZone: replay.tableZone,
          idempotentReplay: true,
        };
      }
    }

    console.error('Reservation creation failed:', error);
    throw new ApiError(500, 'Could not complete your table request right now. Please try again.');
  }
}

async function buildConflictSuggestions(params: {
  date: string;
  time: string;
  partySize: number;
  tier: TableTier;
}) {
  const availability = await getAvailability({
    date: params.date,
    partySize: params.partySize,
    tier: params.tier,
  });

  const targetMin = timeToMinutes(params.time);
  const nearbyTimes = availability.slots
    .filter((s) => s.isAvailable && s.time !== params.time)
    .sort((a, b) => Math.abs(timeToMinutes(a.time) - targetMin) - Math.abs(timeToMinutes(b.time) - targetMin))
    .slice(0, 4)
    .map((s) => ({ time: s.time, availableCount: s.availableForSelectedTier }));

  const exactSlot = availability.slots.find((s) => s.time === params.time);
  const alternativeTiers = exactSlot
    ? ALL_TIERS.filter((t) => t !== params.tier && exactSlot.availableByTier[t] > 0).map((t) => ({
        tier: t,
        feeKes: TIER_FEES_KES[t],
        availableCount: exactSlot.availableByTier[t],
      }))
    : [];

  return { nearbyTimes, alternativeTiers };
}

const ALLOWED_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  pending_hold: ['confirmed', 'seated', 'cancelled', 'expired'],
  confirmed: ['seated', 'completed', 'cancelled', 'no_show'],
  seated: ['completed', 'no_show'],
  completed: [],
  cancelled: ['confirmed'],
  no_show: ['confirmed'],
  expired: ['confirmed'],
};

export async function updateStaffReservation(params: {
  id: number;
  expectedVersion: number;
  status?: ReservationStatus;
  tableId?: number;
  reservationDate?: string;
  startTime?: string;
  partySize?: number;
  dietaryNotes?: string | null;
  occasionNotes?: string | null;
  reason?: string;
  actorEmail: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.id, params.id))
        .limit(1);

      if (!current) {
        throw new ApiError(404, 'Reservation not found.');
      }

      if (current.version !== params.expectedVersion) {
        throw new ApiError(
          409,
          'This reservation was updated by another staff member. Refresh and try again.',
          { reason: 'stale_version', currentVersion: current.version },
        );
      }

      const nextStatus = params.status ?? current.status;
      if (
        params.status &&
        params.status !== current.status &&
        !ALLOWED_TRANSITIONS[current.status].includes(params.status)
      ) {
        throw new ApiError(
          400,
          `Cannot move reservation from ${current.status} to ${params.status}.`,
        );
      }

      const nextDate = params.reservationDate ?? current.reservationDate;
      const nextTime = params.startTime ?? current.startTime;
      const nextPartySize = params.partySize ?? current.partySize;
      const nextTableId = params.tableId ?? current.tableId;

      if (!isValidDateString(nextDate) || !isValidTimeString(nextTime)) {
        throw new ApiError(400, 'Please provide a valid date and EAT time.');
      }

      const scheduleChanged =
        nextDate !== current.reservationDate ||
        nextTime !== current.startTime ||
        nextTableId !== current.tableId ||
        nextPartySize !== current.partySize ||
        (nextStatus === 'confirmed' &&
          (current.status === 'expired' || current.status === 'cancelled' || current.status === 'no_show'));

      let nextStartsAt = current.startsAt;
      let nextEndsAt = current.endsAt;
      let nextWindowEndsAt = current.windowEndsAt;
      let nextTier = current.requestedTier;
      let nextTableCode: string | null = null;

      if (scheduleChanged || ACTIVE_STATUSES.includes(nextStatus)) {
        const rule = await getOperatingRuleForDate(nextDate);
        const win = buildEatWindow(nextDate, nextTime, rule.seatingMinutes, rule.resetBufferMinutes);
        nextStartsAt = win.startsAt;
        nextEndsAt = win.endsAt;
        nextWindowEndsAt = win.windowEndsAt;

        const targetTableRes = await tx.execute(sql`
          SELECT id, table_code, tier, min_party_size, max_party_size
          FROM tables
          WHERE id = ${nextTableId} AND is_active = true
          FOR UPDATE
        `);
        const targetTable = targetTableRes.rows[0] as
          | { id: number; table_code: string; tier: TableTier; min_party_size: number; max_party_size: number }
          | undefined;

        if (!targetTable) {
          throw new ApiError(400, 'Selected table is unavailable.');
        }
        nextTableCode = targetTable.table_code;
        nextTier = targetTable.tier;

        if (ACTIVE_STATUSES.includes(nextStatus)) {
          const conflict = await tx.execute(sql`
            SELECT confirmation_code
            FROM reservations
            WHERE table_id = ${nextTableId}
              AND id <> ${current.id}
              AND status IN ('pending_hold', 'confirmed', 'seated')
              AND seating_window && tstzrange(${nextStartsAt.toISOString()}::timestamptz, ${nextWindowEndsAt.toISOString()}::timestamptz, '[)')
            LIMIT 1
          `);
          if (conflict.rows.length > 0) {
            const code = (conflict.rows[0] as { confirmation_code: string }).confirmation_code;
            throw new ApiError(
              409,
              `Table ${targetTable.table_code} already has booking ${code} during that seating window.`,
              { reason: 'table_conflict' },
            );
          }
        }
      }

      const [updated] = await tx
        .update(reservations)
        .set({
          status: nextStatus,
          tableId: nextTableId,
          requestedTier: nextTier,
          estimatedFeeKes: TIER_FEES_KES[nextTier],
          partySize: nextPartySize,
          reservationDate: nextDate,
          startTime: nextTime,
          startsAt: nextStartsAt,
          endsAt: nextEndsAt,
          windowEndsAt: nextWindowEndsAt,
          seatingWindow: sql`tstzrange(${nextStartsAt.toISOString()}::timestamptz, ${nextWindowEndsAt.toISOString()}::timestamptz, '[)')` as unknown as string,
          holdExpiresAt: nextStatus === 'pending_hold' ? current.holdExpiresAt : null,
          dietaryNotes:
            params.dietaryNotes !== undefined ? params.dietaryNotes?.trim() || null : current.dietaryNotes,
          occasionNotes:
            params.occasionNotes !== undefined ? params.occasionNotes?.trim() || null : current.occasionNotes,
          version: sql`${reservations.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(reservations.id, params.id),
            eq(reservations.version, params.expectedVersion),
          ),
        )
        .returning();

      if (!updated) {
        throw new ApiError(409, 'This reservation was modified concurrently. Please refresh.');
      }

      await tx.insert(reservationEvents).values({
        reservationId: updated.id,
        eventType: nextStatus !== current.status ? `status_${nextStatus}` : 'details_updated',
        actorType: 'staff',
        actorEmail: params.actorEmail,
        previousState: {
          status: current.status,
          tableId: current.tableId,
          reservationDate: current.reservationDate,
          startTime: current.startTime,
          partySize: current.partySize,
        },
        newState: {
          status: updated.status,
          tableId: updated.tableId,
          tableCode: nextTableCode,
          reservationDate: updated.reservationDate,
          startTime: updated.startTime,
          partySize: updated.partySize,
        },
        reason: params.reason?.trim() || 'Updated in Staff Console.',
      });

      return updated;
    });
  } catch (error: unknown) {
    if (error instanceof ApiError) throw error;
    const pgError = error as { code?: string; cause?: { code?: string } };
    const code = pgError.code ?? pgError.cause?.code;
    if (code === '23P01') {
      throw new ApiError(409, 'That table change overlaps another active booking.');
    }
    console.error('Staff reservation update failed:', error);
    throw new ApiError(500, 'Could not update the reservation. Please try again.');
  }
}

export async function buildReports(dateFrom: string, dateTo: string) {
  const rows = await db
    .select({
      reservationDate: reservations.reservationDate,
      startTime: reservations.startTime,
      requestedTier: reservations.requestedTier,
      partySize: reservations.partySize,
      status: reservations.status,
      source: reservations.source,
      estimatedFeeKes: reservations.estimatedFeeKes,
    })
    .from(reservations)
    .where(
      and(
        gte(reservations.reservationDate, dateFrom),
        lte(reservations.reservationDate, dateTo),
        ne(reservations.status, 'expired'),
      ),
    )
    .orderBy(desc(reservations.reservationDate), asc(reservations.startTime));

  const dailyMap = new Map<
    string,
    {
      date: string;
      standardCovers: number;
      classicCovers: number;
      vipCovers: number;
      totalCovers: number;
      bookings: number;
      confirmed: number;
      completed: number;
      cancelled: number;
      noShows: number;
      estimatedRevenueKes: number;
    }
  >();

  const hourCounts = new Map<string, { hour: string; bookings: number; covers: number }>();

  let totalBookings = 0;
  let totalCovers = 0;
  let noShows = 0;
  let finalizedOrNoShow = 0;
  let estimatedRevenueKes = 0;
  const sourceCounts: Record<string, number> = { web: 0, whatsapp: 0, phone: 0, walk_in: 0 };

  for (const r of rows) {
    totalBookings += 1;
    sourceCounts[r.source] = (sourceCounts[r.source] ?? 0) + 1;

    const bucket = dailyMap.get(r.reservationDate) ?? {
      date: r.reservationDate,
      standardCovers: 0,
      classicCovers: 0,
      vipCovers: 0,
      totalCovers: 0,
      bookings: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
      noShows: 0,
      estimatedRevenueKes: 0,
    };

    bucket.bookings += 1;
    if (r.status === 'confirmed' || r.status === 'seated') {
      bucket.confirmed += 1;
    } else if (r.status === 'completed') {
      bucket.completed += 1;
      finalizedOrNoShow += 1;
    } else if (r.status === 'cancelled') {
      bucket.cancelled += 1;
    } else if (r.status === 'no_show') {
      bucket.noShows += 1;
      noShows += 1;
      finalizedOrNoShow += 1;
    }

    if (r.status !== 'cancelled' && r.status !== 'no_show') {
      bucket.totalCovers += r.partySize;
      totalCovers += r.partySize;
      bucket.estimatedRevenueKes += r.estimatedFeeKes;
      estimatedRevenueKes += r.estimatedFeeKes;
      if (r.requestedTier === 'standard') bucket.standardCovers += r.partySize;
      if (r.requestedTier === 'classic') bucket.classicCovers += r.partySize;
      if (r.requestedTier === 'vip') bucket.vipCovers += r.partySize;
    }

    dailyMap.set(r.reservationDate, bucket);

    const hourKey = `${r.startTime.slice(0, 2)}:00`;
    const hBucket = hourCounts.get(hourKey) ?? { hour: hourKey, bookings: 0, covers: 0 };
    hBucket.bookings += 1;
    if (r.status !== 'cancelled') hBucket.covers += r.partySize;
    hourCounts.set(hourKey, hBucket);
  }

  return {
    dateFrom,
    dateTo,
    summary: {
      totalBookings,
      totalCovers,
      noShows,
      noShowRatePct: finalizedOrNoShow > 0 ? Math.round((noShows / finalizedOrNoShow) * 1000) / 10 : 0,
      estimatedRevenueKes,
      sourceCounts,
    },
    dailyByTier: Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
    peakHours: Array.from(hourCounts.values()).sort((a, b) => b.covers - a.covers),
  };
}
