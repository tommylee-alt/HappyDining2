import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const tstzrange = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'tstzrange';
  },
});

export type StaffRole = 'host' | 'manager' | 'kitchen' | 'admin';
export type TableTier = 'standard' | 'classic' | 'vip';
export type ReservationStatus =
  | 'pending_hold'
  | 'confirmed'
  | 'seated'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'expired';
export type ReservationSource = 'web' | 'whatsapp' | 'phone' | 'walk_in';
export type ClosureType = 'holiday' | 'private_buyout' | 'emergency';
export type KitchenId = 'italian' | 'japanese' | 'mediterranean' | 'kenyan';
export type MenuCourseId = 'appetizers' | 'mains' | 'desserts' | 'beverages';
export type ModerationStatus = 'pending' | 'approved' | 'hidden';
export type SupportChannel = 'whatsapp' | 'phone' | 'email';
export type SupportStatus = 'open' | 'in_progress' | 'resolved';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const staffUsers = pgTable(
  'staff_users',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: text('email').notNull().unique(),
    displayName: text('display_name').notNull(),
    role: text('role').$type<StaffRole>().notNull().default('host'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('staff_users_email_idx').on(table.email)],
);

export const tables = pgTable(
  'tables',
  {
    id: serial('id').primaryKey(),
    tableCode: text('table_code').notNull().unique(),
    tier: text('tier').$type<TableTier>().notNull(),
    minPartySize: integer('min_party_size').notNull(),
    maxPartySize: integer('max_party_size').notNull(),
    zone: text('zone').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('tables_tier_active_idx').on(table.tier, table.isActive)],
);

export const operatingHours = pgTable('operating_hours', {
  id: serial('id').primaryKey(),
  dayOfWeek: integer('day_of_week').notNull().unique(),
  dayLabel: text('day_label').notNull(),
  openTime: text('open_time').notNull(),
  closeTime: text('close_time').notNull(),
  isClosed: boolean('is_closed').notNull().default(false),
  seatingMinutes: integer('seating_minutes').notNull().default(90),
  resetBufferMinutes: integer('reset_buffer_minutes').notNull().default(15),
  holdTtlMinutes: integer('hold_ttl_minutes').notNull().default(12),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const closures = pgTable(
  'closures',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    closureType: text('closure_type').$type<ClosureType>().notNull().default('holiday'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    notes: text('notes'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('closures_window_idx').on(table.startsAt, table.endsAt)],
);

export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    confirmationCode: text('confirmation_code').notNull().unique(),
    guestName: text('guest_name').notNull(),
    guestEmail: text('guest_email'),
    guestPhone: text('guest_phone').notNull(),
    partySize: integer('party_size').notNull(),
    requestedTier: text('requested_tier').$type<TableTier>().notNull(),
    tableId: integer('table_id')
      .references(() => tables.id, { onDelete: 'restrict' })
      .notNull(),
    reservationDate: text('reservation_date').notNull(),
    startTime: text('start_time').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    windowEndsAt: timestamp('window_ends_at', { withTimezone: true }).notNull(),
    seatingWindow: tstzrange('seating_window').notNull(),
    status: text('status').$type<ReservationStatus>().notNull().default('pending_hold'),
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
    source: text('source').$type<ReservationSource>().notNull().default('web'),
    dietaryNotes: text('dietary_notes'),
    occasionNotes: text('occasion_notes'),
    estimatedFeeKes: integer('estimated_fee_kes').notNull(),
    idempotencyKey: text('idempotency_key').unique(),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('reservations_date_status_idx').on(table.reservationDate, table.status),
    index('reservations_table_window_idx').on(table.tableId, table.startsAt, table.windowEndsAt),
    index('reservations_hold_expiry_idx').on(table.status, table.holdExpiresAt),
  ],
);

export const reservationEvents = pgTable(
  'reservation_events',
  {
    id: serial('id').primaryKey(),
    reservationId: integer('reservation_id')
      .references(() => reservations.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(),
    actorType: text('actor_type').$type<'guest' | 'staff' | 'system'>().notNull(),
    actorEmail: text('actor_email'),
    previousState: jsonb('previous_state').$type<Record<string, unknown> | null>(),
    newState: jsonb('new_state').$type<Record<string, unknown> | null>(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('reservation_events_res_idx').on(table.reservationId, table.createdAt)],
);

export const menuItems = pgTable(
  'menu_items',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    category: text('category').$type<MenuCourseId>().notNull(),
    categoryLabel: text('category_label').notNull(),
    priceKes: integer('price_kes').notNull(),
    isEstimatedPrice: boolean('is_estimated_price').notNull().default(false),
    dietaryTags: jsonb('dietary_tags').$type<string[]>().notNull().default([]),
    isAvailable: boolean('is_available').notNull().default(true),
    dailyPrepLimit: integer('daily_prep_limit'),
    remainingPortions: integer('remaining_portions'),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('menu_items_category_idx').on(table.category, table.sortOrder)],
);

export const chefsSpecials = pgTable(
  'chefs_specials',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    kitchen: text('kitchen').$type<KitchenId>().notNull(),
    kitchenLabel: text('kitchen_label').notNull(),
    priceKes: integer('price_kes').notNull(),
    isEstimatedPrice: boolean('is_estimated_price').notNull().default(true),
    dietaryTags: jsonb('dietary_tags').$type<string[]>().notNull().default([]),
    isAvailable: boolean('is_available').notNull().default(true),
    dailyPrepLimit: integer('daily_prep_limit').notNull().default(12),
    remainingPortions: integer('remaining_portions').notNull().default(12),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('chefs_specials_kitchen_idx').on(table.kitchen, table.sortOrder)],
);

export const feedbackReviews = pgTable(
  'feedback_reviews',
  {
    id: serial('id').primaryKey(),
    rating: integer('rating').notNull(),
    guestName: text('guest_name'),
    comment: text('comment').notNull(),
    confirmationCode: text('confirmation_code'),
    reservationId: integer('reservation_id').references(() => reservations.id, {
      onDelete: 'set null',
    }),
    moderationStatus: text('moderation_status')
      .$type<ModerationStatus>()
      .notNull()
      .default('pending'),
    staffNote: text('staff_note'),
    moderatedBy: text('moderated_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('feedback_status_created_idx').on(table.moderationStatus, table.createdAt)],
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    channel: text('channel').$type<SupportChannel>().notNull(),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    guestName: text('guest_name'),
    guestContact: text('guest_contact'),
    confirmationCode: text('confirmation_code'),
    reservationId: integer('reservation_id').references(() => reservations.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<SupportStatus>().notNull().default('open'),
    handledBy: text('handled_by'),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('support_tickets_status_idx').on(table.status, table.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorEmail: text('actor_email'),
    actorRole: text('actor_role'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    summary: text('summary').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)],
);
