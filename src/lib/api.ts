export type TableTierId = 'standard' | 'classic' | 'vip';

export interface LiveSpecialStock {
  id: string;
  isAvailable: boolean;
  dailyPrepLimit: number;
  remainingPortions: number;
  priceKes: number;
}

export interface LiveMenuStock {
  id: string;
  isAvailable: boolean;
  priceKes: number;
}

export interface LiveCatalogResponse {
  menuItems: LiveMenuStock[];
  chefsSpecials: LiveSpecialStock[];
  operatingHours: Array<{
    dayOfWeek: number;
    dayLabel: string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
    seatingMinutes: number;
    resetBufferMinutes: number;
    holdTtlMinutes: number;
  }>;
  approvedReviews: Array<{
    id: number;
    rating: number;
    guestName: string | null;
    comment: string;
    createdAt: string;
  }>;
}

export interface AvailabilitySlot {
  time: string;
  isAvailable: boolean;
  availableForSelectedTier: number;
  availableByTier: Record<TableTierId, number>;
  blockedByClosure: boolean;
  inPast: boolean;
}

export interface AvailabilityResponse {
  date: string;
  dayLabel: string;
  isOpen: boolean;
  closedReason: string | null;
  openTime: string;
  closeTime: string;
  seatingMinutes: number;
  resetBufferMinutes: number;
  holdTtlMinutes: number;
  tierSummary: Record<
    TableTierId,
    { label: string; feeKes: number; totalTablesForParty: number; maxCapacity: number }
  >;
  slots: AvailabilitySlot[];
}

export interface ConflictSuggestions {
  nearbyTimes: Array<{ time: string; availableCount: number }>;
  alternativeTiers: Array<{ tier: TableTierId; feeKes: number; availableCount: number }>;
}

export interface SavedReservationRecord {
  confirmationCode: string;
  status: 'pending_hold' | 'confirmed';
  tableCode: string;
  tableZone: string;
  requestedTier: TableTierId;
  partySize: number;
  reservationDate: string;
  startTime: string;
  endsAt: string;
  holdExpiresAt: string | null;
  estimatedFeeKes: number;
  idempotentReplay: boolean;
}

export class RequestError extends Error {
  status: number;
  suggestions?: ConflictSuggestions;

  constructor(status: number, message: string, suggestions?: ConflictSuggestions) {
    super(message);
    this.status = status;
    this.suggestions = suggestions;
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `hd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fetchLiveCatalog(): Promise<LiveCatalogResponse | null> {
  try {
    const res = await fetch('/api/catalog', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    return (await res.json()) as LiveCatalogResponse;
  } catch {
    return null;
  }
}

export async function fetchAvailability(params: {
  date: string;
  partySize: number;
  tier?: TableTierId;
}): Promise<AvailabilityResponse | null> {
  try {
    const qs = new URLSearchParams({
      date: params.date,
      partySize: String(params.partySize),
    });
    if (params.tier) qs.set('tier', params.tier);
    const res = await fetch(`/api/availability?${qs.toString()}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    return (await res.json()) as AvailabilityResponse;
  } catch {
    return null;
  }
}

export async function createReservationHoldRequest(
  payload: {
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    partySize: number;
    requestedTier: TableTierId;
    reservationDate: string;
    startTime: string;
    source: 'web' | 'whatsapp';
    dietaryNotes?: string;
    occasionNotes?: string;
  },
  idempotencyKey: string,
): Promise<SavedReservationRecord> {
  const res = await fetch('/api/reservations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    reservation?: SavedReservationRecord;
    error?: string;
    suggestions?: ConflictSuggestions;
  };

  if (!res.ok || !data.reservation) {
    throw new RequestError(
      res.status,
      data.error || 'Could not reserve that table slot right now.',
      data.suggestions,
    );
  }

  return data.reservation;
}

export async function recordReservationHandoff(
  confirmationCode: string,
  channel: 'whatsapp' | 'formspree' | 'copy',
): Promise<void> {
  try {
    await fetch(`/api/reservations/${encodeURIComponent(confirmationCode)}/handoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel }),
    });
  } catch {
    // Non-blocking audit note
  }
}

export async function submitGuestFeedback(payload: {
  rating: number;
  comment: string;
  guestName?: string;
  confirmationCode?: string;
}): Promise<{ id: number } | null> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    review?: { id: number };
    error?: string;
  };
  if (!res.ok) {
    throw new RequestError(res.status, data.error || 'Could not save your review right now.');
  }
  return data.review ?? null;
}

export async function logSupportInquiry(payload: {
  channel: 'whatsapp' | 'phone' | 'email';
  subject?: string;
  message?: string;
  guestName?: string;
  guestContact?: string;
  confirmationCode?: string;
}): Promise<void> {
  try {
    await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking contact log
  }
}
