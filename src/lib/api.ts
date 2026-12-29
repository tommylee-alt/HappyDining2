import { apiUrl } from './firebase';

export type TableTierId = 'standard' | 'classic' | 'vip';

export interface LiveSpecialStock {
  id: string;
  name?: string;
  description?: string;
  kitchen?: 'italian' | 'japanese' | 'mediterranean' | 'kenyan';
  kitchenLabel?: string;
  isAvailable: boolean;
  isPublished?: boolean;
  dailyPrepLimit: number;
  remainingPortions: number;
  priceKes: number;
  promoLabel?: string | null;
  promoPriceKes?: number | null;
  allergens?: string[];
  imageUrl?: string | null;
}

export interface LiveMenuStock {
  id: string;
  name?: string;
  description?: string;
  category?: 'appetizers' | 'mains' | 'desserts' | 'beverages';
  categoryLabel?: string;
  isAvailable: boolean;
  isPublished?: boolean;
  priceKes: number;
  promoLabel?: string | null;
  promoPriceKes?: number | null;
  allergens?: string[];
  imageUrl?: string | null;
}

export interface PublicSiteConfig {
  restaurantName: string;
  tagline: string;
  logoUrl: string;
  heroTitleLine1: string;
  heroTitleLine2: string;
  heroSubtitle: string;
  aboutHeading: string;
  aboutParagraph1: string;
  aboutParagraph2: string;
  addressLine1: string;
  addressLine2: string;
  phoneDisplay: string;
  whatsappNumber: string;
  email: string;
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  announcementBanner: string;
  promoBanner: string;
  reservationPolicy: string;
  servicesSummary: string;
  heroImageUrl: string;
  storyImageUrl: string;
  hoursWeekday: string;
  hoursWeekend: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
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

export interface AutoResponseReceipt {
  id: number;
  channel: 'sms' | 'whatsapp' | 'email';
  purpose: string;
  recipient: string;
  subject: string | null;
  renderedBody: string;
  status: 'queued' | 'sent' | 'failed';
  deliveryMode: 'live_provider' | 'queued_preview';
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
  autoResponses?: AutoResponseReceipt[];
}

export interface PublicOrderPayload {
  orderType: 'dine_in' | 'takeaway';
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  tableCode?: string;
  specialInstructions?: string;
  dietaryWarnings?: string;
  items: Array<{
    itemType: 'menu' | 'special';
    itemId: string;
    quantity: number;
    specialNotes?: string;
  }>;
}

export interface PublicOrderReceipt {
  id: number;
  orderNumber: string;
  orderType: 'dine_in' | 'takeaway' | 'delivery';
  status: string;
  paymentStatus: string;
  totalKes: number;
  subtotalKes: number;
  idempotentReplay?: boolean;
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

export async function fetchSiteConfig(): Promise<PublicSiteConfig | null> {
  try {
    const res = await fetch(apiUrl('/api/site-config'), { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as { config?: PublicSiteConfig };
    return data.config ?? null;
  } catch {
    return null;
  }
}

export async function fetchLiveCatalog(): Promise<LiveCatalogResponse | null> {
  try {
    const res = await fetch(apiUrl('/api/catalog'), { headers: { Accept: 'application/json' } });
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
    const res = await fetch(apiUrl(`/api/availability?${qs.toString()}`), {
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

export async function submitPublicOrder(
  payload: PublicOrderPayload,
  idempotencyKey: string,
): Promise<PublicOrderReceipt> {
  const res = await fetch(apiUrl('/api/orders'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    order?: PublicOrderReceipt;
    error?: string;
  };
  if (!res.ok || !data.order) {
    throw new RequestError(res.status, data.error || 'Could not place your order right now.');
  }
  return data.order;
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
    notifyChannels?: Array<'sms' | 'whatsapp' | 'email'>;
  },
  idempotencyKey: string,
): Promise<SavedReservationRecord> {
  const res = await fetch(apiUrl('/api/reservations'), {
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
    autoResponses?: AutoResponseReceipt[];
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

  return { ...data.reservation, autoResponses: data.autoResponses ?? [] };
}

export async function recordReservationHandoff(
  confirmationCode: string,
  channel: 'whatsapp' | 'formspree' | 'copy',
): Promise<void> {
  try {
    await fetch(apiUrl(`/api/reservations/${encodeURIComponent(confirmationCode)}/handoff`), {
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
  guestEmail?: string;
  guestPhone?: string;
  notifyChannels?: Array<'sms' | 'whatsapp' | 'email'>;
}): Promise<{ id: number; autoResponses: AutoResponseReceipt[] } | null> {
  const res = await fetch(apiUrl('/api/feedback'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    review?: { id: number };
    autoResponses?: AutoResponseReceipt[];
    error?: string;
  };
  if (!res.ok) {
    throw new RequestError(res.status, data.error || 'Could not save your review right now.');
  }
  return data.review ? { id: data.review.id, autoResponses: data.autoResponses ?? [] } : null;
}

export async function logSupportInquiry(payload: {
  channel: 'whatsapp' | 'phone' | 'email' | 'sms';
  purpose?: 'support_received' | 'dietary_inquiry' | 'private_dining';
  subject?: string;
  message?: string;
  guestName?: string;
  guestContact?: string;
  guestEmail?: string;
  guestPhone?: string;
  confirmationCode?: string;
  notifyChannels?: Array<'sms' | 'whatsapp' | 'email'>;
}): Promise<AutoResponseReceipt[]> {
  try {
    const res = await fetch(apiUrl('/api/support'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => ({}))) as { autoResponses?: AutoResponseReceipt[] };
    return data.autoResponses ?? [];
  } catch {
    return [];
  }
}
