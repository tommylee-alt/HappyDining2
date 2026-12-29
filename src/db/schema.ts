import {
  boolean,
  customType,
  doublePrecision,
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

export type StaffRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'receptionist'
  | 'waiter'
  | 'chef'
  | 'kitchen_staff'
  | 'cashier'
  | 'inventory_manager'
  // Legacy aliases kept for backwards compatibility with existing rows
  | 'host'
  | 'kitchen';

export type TableTier = 'standard' | 'classic' | 'vip';
export type FloorTableStatus =
  | 'available'
  | 'reserved'
  | 'occupied'
  | 'cleaning'
  | 'unavailable';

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
export type SupportChannel = 'whatsapp' | 'phone' | 'email' | 'sms';
export type SupportStatus = 'open' | 'in_progress' | 'resolved';
export type NotificationChannel = 'sms' | 'whatsapp' | 'email';
export type NotificationPurpose =
  | 'reservation_hold'
  | 'reservation_confirmed'
  | 'reservation_cancelled'
  | 'reservation_reminder'
  | 'feedback_positive'
  | 'feedback_recovery'
  | 'support_received'
  | 'dietary_inquiry'
  | 'private_dining';
export type NotificationStatus = 'queued' | 'sent' | 'failed';

export type OrderType = 'dine_in' | 'takeaway' | 'delivery';
export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'dispatched'
  | 'completed'
  | 'cancelled'
  | 'refunded';
export type OrderPaymentStatus =
  | 'unpaid'
  | 'pending'
  | 'paid'
  | 'partially_refunded'
  | 'refunded';
export type OrderPriority = 'normal' | 'high' | 'urgent';
export type PaymentMethod = 'cash' | 'mpesa' | 'card' | 'bank_transfer';
export type PaymentRecordStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type InventoryMovementType =
  | 'restock'
  | 'order_deduction'
  | 'waste'
  | 'damage'
  | 'adjustment';
export type StaffAlertCategory =
  | 'order'
  | 'kitchen'
  | 'reservation'
  | 'complaint'
  | 'inventory'
  | 'payment'
  | 'employee'
  | 'security';
export type StaffAlertSeverity = 'info' | 'warning' | 'urgent';

// ---------------------------------------------------------------------------
// Auth, Owner Lock & Staff RBAC
// ---------------------------------------------------------------------------

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  phone: text('phone'),
  avatarUrl: text('avatar_url'),
  emailVerified: boolean('email_verified').notNull().default(false),
  preferredTheme: text('preferred_theme').$type<'light' | 'dark'>().notNull().default('light'),
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const ownerSetupState = pgTable('owner_setup_state', {
  id: integer('id').primaryKey(), // Always 1 (singleton lock row)
  authorizedEmail: text('authorized_email').notNull().default('bruce2005510@gmail.com'),
  ownerFullName: text('owner_full_name').notNull().default('BRUCE ODHIAMBO'),
  isClaimed: boolean('is_claimed').notNull().default(false),
  ownerUid: text('owner_uid').unique(),
  ownerUserId: integer('owner_user_id').references(() => users.id, { onDelete: 'restrict' }),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const staffUsers = pgTable(
  'staff_users',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: text('email').notNull().unique(),
    displayName: text('display_name').notNull(),
    role: text('role').$type<StaffRole>().notNull().default('receptionist'),
    isPrimaryOwner: boolean('is_primary_owner').notNull().default(false),
    permissionsOverride: jsonb('permissions_override')
      .$type<Record<string, boolean>>()
      .notNull()
      .default({}),
    phone: text('phone'),
    jobTitle: text('job_title'),
    hireDate: text('hire_date'),
    baseSalaryKes: integer('base_salary_kes').notNull().default(0),
    salaryPayStatus: text('salary_pay_status')
      .$type<'pending' | 'paid' | 'partial'>()
      .notNull()
      .default('pending'),
    isActive: boolean('is_active').notNull().default(true),
    suspendedReason: text('suspended_reason'),
    invitedBy: text('invited_by'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('staff_users_email_idx').on(table.email)],
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    staffUserId: integer('staff_user_id').references(() => staffUsers.id, {
      onDelete: 'cascade',
    }),
    sessionKey: text('session_key').notNull().unique(),
    deviceLabel: text('device_label').notNull().default('Web browser'),
    userAgent: text('user_agent'),
    ipHash: text('ip_hash'),
    isSuspicious: boolean('is_suspicious').notNull().default(false),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('user_sessions_user_idx').on(table.userId, table.revokedAt)],
);

// ---------------------------------------------------------------------------
// HR: Attendance, Shifts & Salaries
// ---------------------------------------------------------------------------

export const attendanceLogs = pgTable(
  'attendance_logs',
  {
    id: serial('id').primaryKey(),
    staffUserId: integer('staff_user_id')
      .references(() => staffUsers.id, { onDelete: 'cascade' })
      .notNull(),
    workDate: text('work_date').notNull(),
    clockInAt: timestamp('clock_in_at', { withTimezone: true }).defaultNow().notNull(),
    clockOutAt: timestamp('clock_out_at', { withTimezone: true }),
    minutesWorked: integer('minutes_worked').notNull().default(0),
    status: text('status')
      .$type<'on_duty' | 'clocked_out' | 'late' | 'absent'>()
      .notNull()
      .default('on_duty'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('attendance_staff_date_idx').on(table.staffUserId, table.workDate)],
);

export const shiftSchedules = pgTable(
  'shift_schedules',
  {
    id: serial('id').primaryKey(),
    staffUserId: integer('staff_user_id')
      .references(() => staffUsers.id, { onDelete: 'cascade' })
      .notNull(),
    shiftDate: text('shift_date').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    roleArea: text('role_area').notNull().default('Main floor'),
    notes: text('notes'),
    assignedBy: text('assigned_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('shifts_date_idx').on(table.shiftDate, table.staffUserId)],
);

export const salaryRecords = pgTable(
  'salary_records',
  {
    id: serial('id').primaryKey(),
    staffUserId: integer('staff_user_id')
      .references(() => staffUsers.id, { onDelete: 'cascade' })
      .notNull(),
    payPeriod: text('pay_period').notNull(), // YYYY-MM
    baseSalaryKes: integer('base_salary_kes').notNull(),
    bonusKes: integer('bonus_kes').notNull().default(0),
    deductionsKes: integer('deductions_kes').notNull().default(0),
    netPayKes: integer('net_pay_kes').notNull(),
    status: text('status').$type<'pending' | 'paid'>().notNull().default('pending'),
    paymentMethod: text('payment_method').$type<PaymentMethod>().default('bank_transfer'),
    referenceCode: text('reference_code'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    recordedBy: text('recorded_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('salary_period_idx').on(table.payPeriod, table.staffUserId)],
);

// ---------------------------------------------------------------------------
// Floor Tables, Hours, Closures & Reservations
// ---------------------------------------------------------------------------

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
    floorStatus: text('floor_status')
      .$type<FloorTableStatus>()
      .notNull()
      .default('available'),
    posX: integer('pos_x').notNull().default(0),
    posY: integer('pos_y').notNull().default(0),
    notes: text('notes'),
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

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    phone: text('phone'),
    dietaryPreferences: text('dietary_preferences'),
    notes: text('notes'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    totalVisits: integer('total_visits').notNull().default(0),
    totalSpentKes: integer('total_spent_kes').notNull().default(0),
    lastVisitAt: timestamp('last_visit_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('customers_email_idx').on(table.email),
    index('customers_phone_idx').on(table.phone),
  ],
);

export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    confirmationCode: text('confirmation_code').notNull().unique(),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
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

// ---------------------------------------------------------------------------
// Menu, Chef's Specials & CMS Fields
// ---------------------------------------------------------------------------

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
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    ingredientsText: text('ingredients_text'),
    imageUrl: text('image_url'),
    promoLabel: text('promo_label'),
    promoPriceKes: integer('promo_price_kes'),
    seasonalStart: text('seasonal_start'),
    seasonalEnd: text('seasonal_end'),
    isPublished: boolean('is_published').notNull().default(true),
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
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    ingredientsText: text('ingredients_text'),
    imageUrl: text('image_url'),
    promoLabel: text('promo_label'),
    promoPriceKes: integer('promo_price_kes'),
    seasonalStart: text('seasonal_start'),
    seasonalEnd: text('seasonal_end'),
    isPublished: boolean('is_published').notNull().default(true),
    isAvailable: boolean('is_available').notNull().default(true),
    dailyPrepLimit: integer('daily_prep_limit').notNull().default(12),
    remainingPortions: integer('remaining_portions').notNull().default(12),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('chefs_specials_kitchen_idx').on(table.kitchen, table.sortOrder)],
);

// ---------------------------------------------------------------------------
// Inventory, Suppliers & Recipes
// ---------------------------------------------------------------------------

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  contactName: text('contact_name'),
  phone: text('phone'),
  email: text('email'),
  category: text('category').notNull().default('Fresh Produce'),
  address: text('address'),
  notes: text('notes'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const ingredients = pgTable(
  'ingredients',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull().unique(),
    sku: text('sku'),
    category: text('category').notNull().default('General'),
    quantity: doublePrecision('quantity').notNull().default(0),
    unit: text('unit').notNull().default('kg'),
    minThreshold: doublePrecision('min_threshold').notNull().default(5),
    unitCostKes: integer('unit_cost_kes').notNull().default(0),
    supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    expiryDate: text('expiry_date'),
    lastRestockedAt: timestamp('last_restocked_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('ingredients_category_idx').on(table.category)],
);

export const menuRecipes = pgTable(
  'menu_recipes',
  {
    id: serial('id').primaryKey(),
    itemType: text('item_type').$type<'menu' | 'special'>().notNull(),
    itemId: text('item_id').notNull(),
    ingredientId: integer('ingredient_id')
      .references(() => ingredients.id, { onDelete: 'cascade' })
      .notNull(),
    quantityPerServing: doublePrecision('quantity_per_serving').notNull(),
  },
  (table) => [
    uniqueIndex('menu_recipes_item_ingredient_idx').on(
      table.itemType,
      table.itemId,
      table.ingredientId,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Orders & Kitchen Display System
// ---------------------------------------------------------------------------

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    orderType: text('order_type').$type<OrderType>().notNull().default('dine_in'),
    status: text('status').$type<OrderStatus>().notNull().default('pending'),
    paymentStatus: text('payment_status')
      .$type<OrderPaymentStatus>()
      .notNull()
      .default('unpaid'),
    priority: text('priority').$type<OrderPriority>().notNull().default('normal'),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone'),
    customerEmail: text('customer_email'),
    deliveryAddress: text('delivery_address'),
    tableId: integer('table_id').references(() => tables.id, { onDelete: 'set null' }),
    assignedWaiterId: integer('assigned_waiter_id').references(() => staffUsers.id, {
      onDelete: 'set null',
    }),
    assignedChefId: integer('assigned_chef_id').references(() => staffUsers.id, {
      onDelete: 'set null',
    }),
    subtotalKes: integer('subtotal_kes').notNull().default(0),
    discountKes: integer('discount_kes').notNull().default(0),
    discountReason: text('discount_reason'),
    totalKes: integer('total_kes').notNull().default(0),
    specialInstructions: text('special_instructions'),
    dietaryWarnings: text('dietary_warnings'),
    source: text('source')
      .$type<'web' | 'pos' | 'waiter' | 'phone'>()
      .notNull()
      .default('pos'),
    idempotencyKey: text('idempotency_key').unique(),
    inventoryDeductedAt: timestamp('inventory_deducted_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    preparingAt: timestamp('preparing_at', { withTimezone: true }),
    readyAt: timestamp('ready_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('orders_status_created_idx').on(table.status, table.createdAt),
    index('orders_table_idx').on(table.tableId),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    itemType: text('item_type').$type<'menu' | 'special'>().notNull().default('menu'),
    itemId: text('item_id').notNull(),
    itemName: text('item_name').notNull(),
    unitPriceKes: integer('unit_price_kes').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalKes: integer('line_total_kes').notNull(),
    specialNotes: text('special_notes'),
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
  },
  (table) => [index('order_items_order_idx').on(table.orderId)],
);

export const orderEvents = pgTable(
  'order_events',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    actorEmail: text('actor_email'),
    actorRole: text('actor_role'),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('order_events_order_idx').on(table.orderId, table.createdAt)],
);

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: serial('id').primaryKey(),
    ingredientId: integer('ingredient_id')
      .references(() => ingredients.id, { onDelete: 'cascade' })
      .notNull(),
    movementType: text('movement_type').$type<InventoryMovementType>().notNull(),
    quantityDelta: doublePrecision('quantity_delta').notNull(),
    balanceAfter: doublePrecision('balance_after').notNull(),
    unitCostKes: integer('unit_cost_kes'),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    reason: text('reason'),
    actorEmail: text('actor_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('inventory_movements_ing_idx').on(table.ingredientId, table.createdAt)],
);

// ---------------------------------------------------------------------------
// Payments & Expenses (KES Ledger)
// ---------------------------------------------------------------------------

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    receiptNumber: text('receipt_number').notNull().unique(),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    reservationId: integer('reservation_id').references(() => reservations.id, {
      onDelete: 'set null',
    }),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    method: text('method').$type<PaymentMethod>().notNull(),
    amountKes: integer('amount_kes').notNull(),
    status: text('status').$type<PaymentRecordStatus>().notNull().default('pending'),
    providerReference: text('provider_reference'),
    isLiveVerified: boolean('is_live_verified').notNull().default(false),
    recordedBy: text('recorded_by'),
    notes: text('notes'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('payments_status_created_idx').on(table.status, table.createdAt)],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    vendor: text('vendor'),
    amountKes: integer('amount_kes').notNull(),
    expenseDate: text('expense_date').notNull(),
    paymentMethod: text('payment_method').$type<PaymentMethod>().notNull().default('cash'),
    referenceCode: text('reference_code'),
    notes: text('notes'),
    recordedBy: text('recorded_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('expenses_date_idx').on(table.expenseDate)],
);

// ---------------------------------------------------------------------------
// Feedback, Support, Notifications, Website CMS & Audit Logs
// ---------------------------------------------------------------------------

export const feedbackReviews = pgTable(
  'feedback_reviews',
  {
    id: serial('id').primaryKey(),
    rating: integer('rating').notNull(),
    guestName: text('guest_name'),
    guestEmail: text('guest_email'),
    guestPhone: text('guest_phone'),
    comment: text('comment').notNull(),
    confirmationCode: text('confirmation_code'),
    reservationId: integer('reservation_id').references(() => reservations.id, {
      onDelete: 'set null',
    }),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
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
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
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

export const notificationTemplates = pgTable(
  'notification_templates',
  {
    id: serial('id').primaryKey(),
    purpose: text('purpose').$type<NotificationPurpose>().notNull(),
    channel: text('channel').$type<NotificationChannel>().notNull(),
    label: text('label').notNull(),
    subjectTemplate: text('subject_template'),
    bodyTemplate: text('body_template').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('notification_templates_purpose_channel_idx').on(table.purpose, table.channel),
  ],
);

export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: serial('id').primaryKey(),
    purpose: text('purpose').$type<NotificationPurpose>().notNull(),
    channel: text('channel').$type<NotificationChannel>().notNull(),
    recipient: text('recipient').notNull(),
    recipientName: text('recipient_name'),
    subject: text('subject'),
    renderedBody: text('rendered_body').notNull(),
    status: text('status').$type<NotificationStatus>().notNull().default('queued'),
    deliveryMode: text('delivery_mode')
      .$type<'live_provider' | 'queued_preview'>()
      .notNull()
      .default('queued_preview'),
    providerName: text('provider_name'),
    errorMessage: text('error_message'),
    reservationId: integer('reservation_id').references(() => reservations.id, {
      onDelete: 'set null',
    }),
    feedbackId: integer('feedback_id').references(() => feedbackReviews.id, {
      onDelete: 'set null',
    }),
    supportTicketId: integer('support_ticket_id').references(() => supportTickets.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (table) => [
    index('notification_outbox_created_idx').on(table.createdAt, table.channel, table.status),
  ],
);

export const staffNotifications = pgTable(
  'staff_notifications',
  {
    id: serial('id').primaryKey(),
    category: text('category').$type<StaffAlertCategory>().notNull(),
    severity: text('severity').$type<StaffAlertSeverity>().notNull().default('info'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    targetRoles: jsonb('target_roles').$type<string[]>().notNull().default([]),
    targetStaffId: integer('target_staff_id').references(() => staffUsers.id, {
      onDelete: 'cascade',
    }),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    readBy: jsonb('read_by').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('staff_notifications_created_idx').on(table.createdAt)],
);

export interface WebsiteConfig {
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

export const websiteSettings = pgTable('website_settings', {
  id: integer('id').primaryKey(), // Always 1
  draftConfig: jsonb('draft_config').$type<WebsiteConfig>().notNull(),
  publishedConfig: jsonb('published_config').$type<WebsiteConfig>().notNull(),
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
  version: integer('version').notNull().default(1),
  publishedBy: text('published_by'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
