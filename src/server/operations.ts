import express, { type Request, type Response } from 'express';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  chefsSpecials,
  customers,
  expenses,
  feedbackReviews,
  ingredients,
  inventoryMovements,
  menuItems,
  menuRecipes,
  orderEvents,
  orderItems,
  orders,
  payments,
  reservations,
  staffNotifications,
  staffUsers,
  suppliers,
  supportTickets,
  tables,
  websiteSettings,
  type FloorTableStatus,
  type InventoryMovementType,
  type KitchenId,
  type MenuCourseId,
  type OrderPaymentStatus,
  type OrderPriority,
  type OrderStatus,
  type OrderType,
  type PaymentMethod,
  type PaymentRecordStatus,
  type WebsiteConfig,
} from '../db/schema.ts';
import { writeAuditLog } from '../db/users.ts';
import { requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';
import { emitStaffAlert, registerNotificationClient } from './realtime.ts';
import {
  createRateLimiter,
  escapeCsvCell,
  getEatTodayString,
  isValidDateString,
  maskEmail,
  maskPhone,
} from './timeAndRateLimit.ts';

export const operationsRouter = express.Router();

const publicOrderLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: 15,
  message: 'Too many order requests from this device. Please wait a few minutes.',
});

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed.slice(0, 500);
  return null;
}

function generateCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${code}`;
}

const KITCHEN_LABELS: Record<KitchenId, string> = {
  italian: 'Italian',
  japanese: 'Japanese',
  mediterranean: 'Mediterranean',
  kenyan: 'Kenyan',
};

const COURSE_LABELS: Record<MenuCourseId, string> = {
  appetizers: 'Appetizer',
  mains: 'Main course',
  desserts: 'Dessert',
  beverages: 'Beverage',
};

// ---------------------------------------------------------------------------
// Real-time Notifications (SSE + History)
// ---------------------------------------------------------------------------

operationsRouter.get(
  '/staff/notifications/stream',
  requireAuth,
  requirePermission('notifications.view'),
  (req: AuthRequest, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const cleanup = registerNotificationClient(res, {
      staffId: req.staff!.id,
      role: req.staff!.role,
      isPrimaryOwner: req.staff!.isPrimaryOwner,
    });

    req.on('close', cleanup);
  },
);

operationsRouter.get(
  '/staff/notifications',
  requireAuth,
  requirePermission('notifications.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(staffNotifications)
        .orderBy(desc(staffNotifications.createdAt))
        .limit(80);

      const staffEmail = req.staff!.email;
      const visible = rows.filter((n) => {
        const roleMatch =
          req.staff!.isPrimaryOwner ||
          req.staff!.role === 'owner' ||
          req.staff!.role === 'admin' ||
          !n.targetRoles.length ||
          n.targetRoles.includes(req.staff!.role);
        const userMatch = !n.targetStaffId || n.targetStaffId === req.staff!.id;
        return roleMatch && userMatch;
      });

      res.json({
        notifications: visible.map((n) => ({
          ...n,
          isRead: n.readBy.includes(staffEmail),
        })),
        unreadCount: visible.filter((n) => !n.readBy.includes(staffEmail)).length,
      });
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
      res.status(500).json({ error: 'Unable to load notifications.' });
    }
  },
);

operationsRouter.post(
  '/staff/notifications/:id/read',
  requireAuth,
  requirePermission('notifications.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const [row] = await db
        .select()
        .from(staffNotifications)
        .where(eq(staffNotifications.id, id))
        .limit(1);
      if (!row) {
        res.status(404).json({ error: 'Notification not found.' });
        return;
      }
      if (!row.readBy.includes(req.staff!.email)) {
        await db
          .update(staffNotifications)
          .set({ readBy: [...row.readBy, req.staff!.email] })
          .where(eq(staffNotifications.id, id));
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to mark notification read:', error);
      res.status(500).json({ error: 'Unable to update notification.' });
    }
  },
);

operationsRouter.post(
  '/staff/notifications/read-all',
  requireAuth,
  requirePermission('notifications.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(staffNotifications).limit(100);
      const email = req.staff!.email;
      for (const n of rows) {
        if (!n.readBy.includes(email)) {
          await db
            .update(staffNotifications)
            .set({ readBy: [...n.readBy, email] })
            .where(eq(staffNotifications.id, n.id));
        }
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to mark all notifications read:', error);
      res.status(500).json({ error: 'Unable to mark notifications read.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Dashboard Overview Analytics (100% Real PostgreSQL Aggregates)
// ---------------------------------------------------------------------------

operationsRouter.get(
  '/staff/analytics',
  requireAuth,
  requirePermission('dashboard.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const range =
        req.query.range === 'day' ||
        req.query.range === 'week' ||
        req.query.range === 'month' ||
        req.query.range === 'year'
          ? req.query.range
          : 'week';

      const todayStr = getEatTodayString();
      const now = new Date();
      const daysBack = range === 'day' ? 1 : range === 'week' ? 7 : range === 'month' ? 30 : 365;
      const startDate = new Date(now.getTime() - (daysBack - 1) * 86_400_000);
      const startDateStr = startDate.toISOString().slice(0, 10);

      const [
        allOrders,
        allOrderItems,
        allPayments,
        allExpenses,
        allReservations,
        allTables,
        allReviews,
        allTickets,
        allIngredients,
        allSpecials,
        allStaff,
        allCustomers,
      ] = await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)).limit(1000),
        db.select().from(orderItems).limit(3000),
        db.select().from(payments).limit(1000),
        db.select().from(expenses).limit(1000),
        db.select().from(reservations).limit(1000),
        db.select().from(tables).orderBy(asc(tables.sortOrder)),
        db.select().from(feedbackReviews).limit(1000),
        db.select().from(supportTickets).limit(1000),
        db.select().from(ingredients),
        db.select().from(chefsSpecials),
        db.select({ id: staffUsers.id, isActive: staffUsers.isActive, role: staffUsers.role }).from(staffUsers),
        db.select({ id: customers.id }).from(customers),
      ]);

      const ordersInRange = allOrders.filter((o) => o.createdAt >= startDate);
      const paidPayments = allPayments.filter((p) => p.status === 'paid');
      const paidToday = paidPayments.filter((p) => p.createdAt.toISOString().slice(0, 10) === todayStr);
      const paidInRange = paidPayments.filter((p) => p.createdAt >= startDate);
      const expensesInRange = allExpenses.filter((e) => e.expenseDate >= startDateStr);

      const todayOrders = allOrders.filter((o) => o.createdAt.toISOString().slice(0, 10) === todayStr);
      const todayReservations = allReservations.filter((r) => r.reservationDate === todayStr);
      const activeReservations = allReservations.filter((r) =>
        ['pending_hold', 'confirmed', 'seated'].includes(r.status),
      );
      const occupiedTables = allTables.filter((t) => t.floorStatus === 'occupied').length;
      const reservedTables = allTables.filter((t) => t.floorStatus === 'reserved').length;

      const revenueToday = paidToday.reduce((s, p) => s + p.amountKes, 0);
      const revenueInRange = paidInRange.reduce((s, p) => s + p.amountKes, 0);
      const totalExpensesInRange = expensesInRange.reduce((s, e) => s + e.amountKes, 0);
      const completedOrders = allOrders.filter((o) => o.status === 'completed');
      const pendingOrders = allOrders.filter((o) => ['pending', 'accepted'].includes(o.status));
      const cancelledOrders = allOrders.filter((o) => o.status === 'cancelled');
      const preparingOrders = allOrders.filter((o) => o.status === 'preparing');
      const avgRating = allReviews.length
        ? Number((allReviews.reduce((s, r) => s + r.rating, 0) / allReviews.length).toFixed(2))
        : 0;
      const lowStockCount = allIngredients.filter((i) => i.quantity <= i.minThreshold).length;
      const openComplaints = allTickets.filter((t) => t.status !== 'resolved').length;
      const popularDishesMap = new Map<string, { name: string; count: number; revenueKes: number }>();
      for (const item of allOrderItems) {
        const prev = popularDishesMap.get(item.itemName) ?? {
          name: item.itemName,
          count: 0,
          revenueKes: 0,
        };
        prev.count += item.quantity;
        prev.revenueKes += item.lineTotalKes;
        popularDishesMap.set(item.itemName, prev);
      }
      const popularDishes = Array.from(popularDishesMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);

      // Revenue & Expense time series
      const bucketCount = range === 'day' ? 12 : range === 'week' ? 7 : range === 'month' ? 15 : 12;
      const series: Array<{ label: string; revenue: number; expenses: number; orders: number; reservations: number }> = [];
      for (let i = bucketCount - 1; i >= 0; i--) {
        if (range === 'year') {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const ym = d.toISOString().slice(0, 7);
          const label = d.toLocaleDateString('en-KE', { month: 'short' });
          series.push({
            label,
            revenue: paidPayments
              .filter((p) => p.createdAt.toISOString().slice(0, 7) === ym)
              .reduce((s, p) => s + p.amountKes, 0),
            expenses: allExpenses
              .filter((e) => e.expenseDate.slice(0, 7) === ym)
              .reduce((s, e) => s + e.amountKes, 0),
            orders: allOrders.filter((o) => o.createdAt.toISOString().slice(0, 7) === ym).length,
            reservations: allReservations.filter((r) => r.reservationDate.slice(0, 7) === ym).length,
          });
        } else if (range === 'day') {
          const hourStart = i * 2;
          const label = `${String(hourStart).padStart(2, '0')}:00`;
          series.unshift({
            label,
            revenue: paidToday
              .filter((p) => {
                const h = p.createdAt.getHours();
                return h >= hourStart && h < hourStart + 2;
              })
              .reduce((s, p) => s + p.amountKes, 0),
            expenses: 0,
            orders: todayOrders.filter((o) => {
              const h = o.createdAt.getHours();
              return h >= hourStart && h < hourStart + 2;
            }).length,
            reservations: todayReservations.filter((r) => {
              const h = Number(r.startTime.slice(0, 2));
              return h >= hourStart && h < hourStart + 2;
            }).length,
          });
        } else {
          const step = range === 'month' ? 2 : 1;
          const dEnd = new Date(now.getTime() - i * step * 86_400_000);
          const dStart = new Date(dEnd.getTime() - (step - 1) * 86_400_000);
          const kStart = dStart.toISOString().slice(0, 10);
          const kEnd = dEnd.toISOString().slice(0, 10);
          const label = dEnd.toLocaleDateString('en-KE', { month: 'short', day: 'numeric' });
          series.push({
            label,
            revenue: paidPayments
              .filter((p) => {
                const ds = p.createdAt.toISOString().slice(0, 10);
                return ds >= kStart && ds <= kEnd;
              })
              .reduce((s, p) => s + p.amountKes, 0),
            expenses: allExpenses
              .filter((e) => e.expenseDate >= kStart && e.expenseDate <= kEnd)
              .reduce((s, e) => s + e.amountKes, 0),
            orders: allOrders.filter((o) => {
              const ds = o.createdAt.toISOString().slice(0, 10);
              return ds >= kStart && ds <= kEnd;
            }).length,
            reservations: allReservations.filter(
              (r) => r.reservationDate >= kStart && r.reservationDate <= kEnd,
            ).length,
          });
        }
      }

      // Rating distribution
      const ratingBreakdown = [5, 4, 3, 2, 1].map((stars) => ({
        stars: `${stars}★`,
        count: allReviews.filter((r) => r.rating === stars).length,
      }));

      // Peak dining hours (from reservations)
      const hoursMap = new Map<string, number>();
      for (const r of allReservations) {
        const h = r.startTime.slice(0, 2) + ':00';
        hoursMap.set(h, (hoursMap.get(h) ?? 0) + 1);
      }
      const peakHours = Array.from(hoursMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([hour, count]) => ({ hour, bookings: count }));

      const canSeeFinance =
        req.staff!.isPrimaryOwner ||
        req.staff!.permissions.includes('finance.reports') ||
        req.staff!.permissions.includes('payments.view');

      res.json({
        range,
        today: todayStr,
        kpis: {
          revenueTodayKes: canSeeFinance ? revenueToday : null,
          revenueInRangeKes: canSeeFinance ? revenueInRange : null,
          expensesInRangeKes: canSeeFinance ? totalExpensesInRange : null,
          netProfitInRangeKes: canSeeFinance ? revenueInRange - totalExpensesInRange : null,
          totalOrdersToday: todayOrders.length,
          ordersInRange: ordersInRange.length,
          pendingOrders: pendingOrders.length,
          preparingOrders: preparingOrders.length,
          completedOrders: completedOrders.length,
          cancelledOrders: cancelledOrders.length,
          activeReservations: activeReservations.length,
          reservationsToday: todayReservations.length,
          occupiedTables,
          reservedTables,
          totalTables: allTables.length,
          registeredCustomers: allCustomers.length,
          avgRating,
          reviewCount: allReviews.length,
          lowStockCount,
          soldOutSpecials: allSpecials.filter((s) => !s.isAvailable).length,
          openComplaints,
          activeStaff: allStaff.filter((s) => s.isActive).length,
          avgOrderValueKes:
            canSeeFinance && paidInRange.length
              ? Math.round(revenueInRange / paidInRange.length)
              : 0,
        },
        series: canSeeFinance
          ? series
          : series.map((pt) => ({ ...pt, revenue: 0, expenses: 0 })),
        popularDishes,
        ratingBreakdown,
        peakHours,
      });
    } catch (error) {
      console.error('Failed to build analytics:', error);
      res.status(500).json({ error: 'Unable to load dashboard analytics.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Public & Staff Orders + Kitchen Display System (KDS)
// ---------------------------------------------------------------------------

async function deductInventoryForOrder(orderId: number, actorEmail: string) {
  await db.transaction(async (tx) => {
    const [orderRow] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .for('update');
    if (!orderRow || orderRow.inventoryDeductedAt) return;

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    for (const item of items) {
      const recipes = await tx
        .select()
        .from(menuRecipes)
        .where(and(eq(menuRecipes.itemType, item.itemType), eq(menuRecipes.itemId, item.itemId)));

      for (const recipe of recipes) {
        const deduct = recipe.quantityPerServing * item.quantity;
        const [ing] = await tx
          .select()
          .from(ingredients)
          .where(eq(ingredients.id, recipe.ingredientId))
          .for('update');
        if (!ing) continue;
        const nextQty = Math.max(0, Number((ing.quantity - deduct).toFixed(3)));
        await tx
          .update(ingredients)
          .set({ quantity: nextQty, updatedAt: new Date() })
          .where(eq(ingredients.id, ing.id));

        await tx.insert(inventoryMovements).values({
          ingredientId: ing.id,
          movementType: 'order_deduction',
          quantityDelta: -deduct,
          balanceAfter: nextQty,
          orderId,
          reason: `Auto-deducted for order ${orderRow.orderNumber} (${item.quantity}x ${item.itemName})`,
          actorEmail,
        });

        if (nextQty <= ing.minThreshold) {
          void emitStaffAlert({
            category: 'inventory',
            severity: 'warning',
            title: `Low stock: ${ing.name}`,
            body: `Remaining balance is ${nextQty} ${ing.unit} (reorder threshold: ${ing.minThreshold} ${ing.unit}).`,
            targetRoles: ['owner', 'admin', 'manager', 'inventory_manager', 'chef'],
            entityType: 'ingredient',
            entityId: ing.id,
          });
        }
      }
    }

    await tx
      .update(orders)
      .set({ inventoryDeductedAt: new Date(), updatedAt: new Date() })
      .where(eq(orders.id, orderId));
  });
}

async function createOrderFromInput(
  body: Record<string, unknown>,
  options: { source: 'web' | 'pos' | 'waiter' | 'phone'; idempotencyKey?: string | null; actorEmail?: string | null },
) {
  if (options.idempotencyKey) {
    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.idempotencyKey, options.idempotencyKey))
      .limit(1);
    if (existing) {
      return { order: existing, idempotentReplay: true };
    }
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    throw new Error('Add at least one dish to place an order.');
  }

  const customerName = String(body.customerName ?? '').trim().slice(0, 100);
  if (!customerName) {
    throw new Error('Guest name is required.');
  }

  const orderTypeRaw = String(body.orderType ?? 'dine_in');
  const orderType: OrderType =
    orderTypeRaw === 'takeaway' || orderTypeRaw === 'delivery' ? orderTypeRaw : 'dine_in';

  // Lookup real server-side prices from menuItems & chefsSpecials (never trust client prices)
  const [menuRows, specialRows] = await Promise.all([
    db.select().from(menuItems),
    db.select().from(chefsSpecials),
  ]);
  const menuMap = new Map(menuRows.map((m) => [m.id, m]));
  const specialMap = new Map(specialRows.map((s) => [s.id, s]));

  const validatedItems: Array<{
    itemType: 'menu' | 'special';
    itemId: string;
    itemName: string;
    unitPriceKes: number;
    quantity: number;
    lineTotalKes: number;
    specialNotes: string | null;
    allergens: string[];
  }> = [];

  for (const raw of rawItems.slice(0, 30)) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const itemType = r.itemType === 'special' ? 'special' : 'menu';
    const itemId = String(r.itemId ?? '').trim();
    const quantity = Math.min(25, Math.max(1, Math.round(Number(r.quantity ?? 1))));
    const specialNotes = typeof r.specialNotes === 'string' ? r.specialNotes.trim().slice(0, 200) || null : null;

    const record = itemType === 'special' ? specialMap.get(itemId) : menuMap.get(itemId);
    if (!record) {
      throw new Error(`One of the selected dishes (${itemId}) is no longer available.`);
    }
    if (!record.isAvailable) {
      throw new Error(`${record.name} is currently sold out.`);
    }
    const unitPriceKes =
      record.promoPriceKes && record.promoPriceKes > 0 && record.promoPriceKes < record.priceKes
        ? record.promoPriceKes
        : record.priceKes;

    validatedItems.push({
      itemType,
      itemId,
      itemName: record.name,
      unitPriceKes,
      quantity,
      lineTotalKes: unitPriceKes * quantity,
      specialNotes,
      allergens: Array.isArray(record.allergens) ? record.allergens : [],
    });
  }

  let tableId: number | null = null;
  if (typeof body.tableId === 'number' && Number.isInteger(body.tableId)) {
    tableId = body.tableId;
  } else if (typeof body.tableCode === 'string' && body.tableCode.trim()) {
    const [tbl] = await db
      .select({ id: tables.id })
      .from(tables)
      .where(eq(tables.tableCode, body.tableCode.trim().toUpperCase()))
      .limit(1);
    tableId = tbl?.id ?? null;
  }

  const subtotalKes = validatedItems.reduce((s, i) => s + i.lineTotalKes, 0);
  const discountKes = 0; // Discounts require authorized staff endpoint
  const totalKes = Math.max(0, subtotalKes - discountKes);
  const orderNumber = generateCode('ORD');
  const priorityRaw = String(body.priority ?? 'normal');
  const priority: OrderPriority =
    options.source !== 'web' && (priorityRaw === 'high' || priorityRaw === 'urgent')
      ? priorityRaw
      : 'normal';

  const phone = typeof body.customerPhone === 'string' ? body.customerPhone.trim().slice(0, 32) || null : null;
  const email = typeof body.customerEmail === 'string' && body.customerEmail.includes('@')
    ? body.customerEmail.trim().toLowerCase().slice(0, 120)
    : null;

  const created = await db.transaction(async (tx) => {
    let customerId: number | null = null;
    if (email || phone) {
      const [existingCust] = email
        ? await tx.select().from(customers).where(eq(customers.email, email)).limit(1)
        : phone
          ? await tx.select().from(customers).where(eq(customers.phone, phone)).limit(1)
          : [];
      if (existingCust) {
        customerId = existingCust.id;
      } else {
        const [newCust] = await tx
          .insert(customers)
          .values({ fullName: customerName, email, phone, tags: ['order_guest'] })
          .returning();
        customerId = newCust.id;
      }
    }

    const [saved] = await tx
      .insert(orders)
      .values({
        orderNumber,
        orderType,
        status: 'pending',
        paymentStatus: 'unpaid',
        priority,
        customerId,
        customerName,
        customerPhone: phone,
        customerEmail: email,
        deliveryAddress:
          orderType === 'delivery' && typeof body.deliveryAddress === 'string'
            ? body.deliveryAddress.trim().slice(0, 240) || null
            : null,
        tableId,
        subtotalKes,
        discountKes,
        totalKes,
        specialInstructions:
          typeof body.specialInstructions === 'string'
            ? body.specialInstructions.trim().slice(0, 500) || null
            : null,
        dietaryWarnings:
          typeof body.dietaryWarnings === 'string'
            ? body.dietaryWarnings.trim().slice(0, 300) || null
            : null,
        source: options.source,
        idempotencyKey: options.idempotencyKey ?? null,
      })
      .returning();

    await tx.insert(orderItems).values(validatedItems.map((i) => ({ ...i, orderId: saved.id })));
    await tx.insert(orderEvents).values({
      orderId: saved.id,
      eventType: 'order_created',
      fromStatus: null,
      toStatus: 'pending',
      actorEmail: options.actorEmail ?? null,
      actorRole: options.source === 'web' ? 'guest' : 'staff',
      note: `Placed via ${options.source} (${validatedItems.length} dish item(s))`,
    });

    return saved;
  });

  await emitStaffAlert({
    category: 'order',
    severity: priority === 'urgent' ? 'urgent' : 'info',
    title: `New ${orderType.replace('_', '-')} order ${created.orderNumber}`,
    body: `${customerName} · ${validatedItems.length} item(s) · KSh ${totalKes.toLocaleString()} (unpaid)`,
    targetRoles: ['owner', 'admin', 'manager', 'chef', 'kitchen_staff', 'waiter', 'cashier'],
    entityType: 'order',
    entityId: created.id,
  });

  return { order: created, idempotentReplay: false };
}

operationsRouter.post('/orders', publicOrderLimiter, async (req: Request, res: Response) => {
  try {
    const headerKey = req.header('Idempotency-Key') ?? req.header('x-idempotency-key');
    const idempotencyKey =
      typeof headerKey === 'string' && headerKey.trim() ? headerKey.trim().slice(0, 128) : null;

    const result = await createOrderFromInput(req.body ?? {}, {
      source: 'web',
      idempotencyKey,
    });

    res.status(result.idempotentReplay ? 200 : 201).json({
      order: {
        id: result.order.id,
        orderNumber: result.order.orderNumber,
        orderType: result.order.orderType,
        status: result.order.status,
        paymentStatus: result.order.paymentStatus,
        subtotalKes: result.order.subtotalKes,
        totalKes: result.order.totalKes,
        idempotentReplay: result.idempotentReplay,
      },
    });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to place order.' });
  }
});

operationsRouter.get(
  '/staff/orders',
  requireAuth,
  requirePermission(['orders.view', 'kitchen.view']),
  async (req: AuthRequest, res: Response) => {
    try {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : null;
      const orderRows = await db
        .select({
          order: orders,
          tableCode: tables.tableCode,
        })
        .from(orders)
        .leftJoin(tables, eq(orders.tableId, tables.id))
        .where(
          statusFilter &&
            ['pending', 'accepted', 'preparing', 'ready', 'served', 'dispatched', 'completed', 'cancelled', 'refunded'].includes(
              statusFilter,
            )
            ? eq(orders.status, statusFilter as OrderStatus)
            : undefined,
        )
        .orderBy(desc(orders.createdAt))
        .limit(120);

      const ids = orderRows.map((r) => r.order.id);
      const itemRows = ids.length
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
        : [];
      const itemsByOrder = new Map<number, typeof itemRows>();
      for (const item of itemRows) {
        const list = itemsByOrder.get(item.orderId) ?? [];
        list.push(item);
        itemsByOrder.set(item.orderId, list);
      }

      const staffList = await db
        .select({ id: staffUsers.id, displayName: staffUsers.displayName, role: staffUsers.role })
        .from(staffUsers)
        .where(eq(staffUsers.isActive, true));
      const staffMap = new Map(staffList.map((s) => [s.id, s.displayName]));

      res.json({
        orders: orderRows.map((r) => ({
          ...r.order,
          tableCode: r.tableCode,
          waiterName: r.order.assignedWaiterId ? staffMap.get(r.order.assignedWaiterId) ?? null : null,
          chefName: r.order.assignedChefId ? staffMap.get(r.order.assignedChefId) ?? null : null,
          items: itemsByOrder.get(r.order.id) ?? [],
        })),
        staffOptions: staffList,
      });
    } catch (error) {
      console.error('Failed to list orders:', error);
      res.status(500).json({ error: 'Unable to load orders.' });
    }
  },
);

operationsRouter.post(
  '/staff/orders',
  requireAuth,
  requirePermission('orders.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await createOrderFromInput(req.body ?? {}, {
        source: req.body?.source === 'phone' ? 'phone' : req.body?.source === 'waiter' ? 'waiter' : 'pos',
        actorEmail: req.staff!.email,
      });
      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'order.created',
        entityType: 'order',
        entityId: result.order.id,
        summary: `Created order ${result.order.orderNumber} (KSh ${result.order.totalKes.toLocaleString()})`,
      });
      res.status(201).json({ order: result.order });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to create order.' });
    }
  },
);

operationsRouter.patch(
  '/staff/orders/:id',
  requireAuth,
  requirePermission(['orders.manage', 'kitchen.update']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const body = req.body ?? {};
      const updates: Partial<typeof orders.$inferInsert> = { updatedAt: new Date() };
      const now = new Date();
      let nextStatus = existing.status;

      if (
        typeof body.status === 'string' &&
        ['pending', 'accepted', 'preparing', 'ready', 'served', 'dispatched', 'completed', 'cancelled', 'refunded'].includes(
          body.status,
        )
      ) {
        if (body.status === 'refunded' && !req.staff!.isPrimaryOwner && !req.staff!.permissions.includes('orders.refund')) {
          res.status(403).json({ error: 'You do not have permission to refund orders.' });
          return;
        }
        nextStatus = body.status as OrderStatus;
        updates.status = nextStatus;
        if (nextStatus === 'accepted' && !existing.acceptedAt) updates.acceptedAt = now;
        if (nextStatus === 'preparing' && !existing.preparingAt) updates.preparingAt = now;
        if (nextStatus === 'ready' && !existing.readyAt) updates.readyAt = now;
        if (nextStatus === 'completed' && !existing.completedAt) updates.completedAt = now;
        if (nextStatus === 'refunded') updates.paymentStatus = 'refunded';
      }

      if (body.discountKes != null) {
        if (!req.staff!.isPrimaryOwner && !req.staff!.permissions.includes('orders.discount')) {
          res.status(403).json({ error: 'You do not have permission to apply discounts.' });
          return;
        }
        const discountKes = Math.min(existing.subtotalKes, Math.max(0, Math.round(Number(body.discountKes))));
        updates.discountKes = discountKes;
        updates.totalKes = Math.max(0, existing.subtotalKes - discountKes);
        updates.discountReason =
          typeof body.discountReason === 'string' ? body.discountReason.trim().slice(0, 160) || null : null;
      }

      if (body.priority === 'normal' || body.priority === 'high' || body.priority === 'urgent') {
        updates.priority = body.priority;
      }
      if (body.assignedWaiterId !== undefined) {
        updates.assignedWaiterId = body.assignedWaiterId ? Number(body.assignedWaiterId) : null;
      }
      if (body.assignedChefId !== undefined) {
        updates.assignedChefId = body.assignedChefId ? Number(body.assignedChefId) : null;
      }

      const [updated] = await db.update(orders).set(updates).where(eq(orders.id, id)).returning();

      await db.insert(orderEvents).values({
        orderId: id,
        eventType: nextStatus !== existing.status ? 'status_changed' : 'order_updated',
        fromStatus: existing.status,
        toStatus: nextStatus,
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        note: typeof body.note === 'string' ? body.note.trim().slice(0, 300) || null : null,
      });

      // Automatic, idempotent inventory deduction once accepted/preparing/completed
      if (['accepted', 'preparing', 'ready', 'completed'].includes(nextStatus) && !existing.inventoryDeductedAt) {
        void deductInventoryForOrder(id, req.staff!.email);
      }

      if (nextStatus === 'ready' && existing.status !== 'ready') {
        await emitStaffAlert({
          category: 'kitchen',
          severity: 'info',
          title: `Order ready for service: ${updated.orderNumber}`,
          body: `${updated.customerName} (${updated.orderType.replace('_', '-')}) is ready at the pass.`,
          targetRoles: ['owner', 'admin', 'manager', 'waiter', 'receptionist'],
          targetStaffId: updated.assignedWaiterId,
          entityType: 'order',
          entityId: updated.id,
        });
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'order.updated',
        entityType: 'order',
        entityId: id,
        summary: `Order ${updated.orderNumber}: ${existing.status} → ${updated.status}`,
      });

      res.json({ order: updated });
    } catch (error) {
      console.error('Failed to update order:', error);
      res.status(500).json({ error: 'Unable to update order.' });
    }
  },
);

operationsRouter.get(
  '/staff/kitchen/orders',
  requireAuth,
  requirePermission('kitchen.view'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const activeRows = await db
        .select({
          order: orders,
          tableCode: tables.tableCode,
        })
        .from(orders)
        .leftJoin(tables, eq(orders.tableId, tables.id))
        .where(inArray(orders.status, ['pending', 'accepted', 'preparing', 'ready']))
        .orderBy(asc(orders.createdAt));

      const ids = activeRows.map((r) => r.order.id);
      const itemRows = ids.length
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
        : [];
      const itemsByOrder = new Map<number, typeof itemRows>();
      for (const item of itemRows) {
        const list = itemsByOrder.get(item.orderId) ?? [];
        list.push(item);
        itemsByOrder.set(item.orderId, list);
      }

      res.json({
        tickets: activeRows.map((r) => ({
          id: r.order.id,
          orderNumber: r.order.orderNumber,
          orderType: r.order.orderType,
          tableCode: r.tableCode,
          customerName: r.order.customerName,
          status: r.order.status,
          priority: r.order.priority,
          specialInstructions: r.order.specialInstructions,
          dietaryWarnings: r.order.dietaryWarnings,
          createdAt: r.order.createdAt,
          preparingAt: r.order.preparingAt,
          readyAt: r.order.readyAt,
          items: itemsByOrder.get(r.order.id) ?? [],
        })),
      });
    } catch (error) {
      console.error('Failed to load kitchen queue:', error);
      res.status(500).json({ error: 'Unable to load kitchen display queue.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Table Floor Plan Management
// ---------------------------------------------------------------------------

operationsRouter.get(
  '/staff/floor',
  requireAuth,
  requirePermission(['reservations.view', 'tables.manage']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const today = getEatTodayString();
      const [allTables, todaysRes] = await Promise.all([
        db.select().from(tables).orderBy(asc(tables.sortOrder)),
        db
          .select({
            id: reservations.id,
            tableId: reservations.tableId,
            confirmationCode: reservations.confirmationCode,
            guestName: reservations.guestName,
            partySize: reservations.partySize,
            startTime: reservations.startTime,
            status: reservations.status,
          })
          .from(reservations)
          .where(
            and(
              eq(reservations.reservationDate, today),
              inArray(reservations.status, ['pending_hold', 'confirmed', 'seated']),
            ),
          )
          .orderBy(asc(reservations.startTime)),
      ]);
      res.json({
        tables: allTables.map((t) => ({
          ...t,
          upcomingReservations: todaysRes.filter((r) => r.tableId === t.id),
        })),
      });
    } catch (error) {
      console.error('Failed to load floor plan:', error);
      res.status(500).json({ error: 'Unable to load floor plan.' });
    }
  },
);

operationsRouter.patch(
  '/staff/tables/:id',
  requireAuth,
  requirePermission('tables.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const body = req.body ?? {};
      const updates: Partial<typeof tables.$inferInsert> = {};
      const validStatuses: FloorTableStatus[] = [
        'available',
        'reserved',
        'occupied',
        'cleaning',
        'unavailable',
      ];
      if (validStatuses.includes(body.floorStatus)) {
        updates.floorStatus = body.floorStatus as FloorTableStatus;
      }
      if (typeof body.isActive === 'boolean') updates.isActive = body.isActive;
      if (typeof body.notes === 'string') updates.notes = body.notes.trim().slice(0, 300) || null;
      if (typeof body.posX === 'number') updates.posX = Math.max(0, Math.min(20, Math.round(body.posX)));
      if (typeof body.posY === 'number') updates.posY = Math.max(0, Math.min(12, Math.round(body.posY)));
      if (typeof body.minPartySize === 'number') updates.minPartySize = Math.max(1, Math.round(body.minPartySize));
      if (typeof body.maxPartySize === 'number') updates.maxPartySize = Math.max(1, Math.round(body.maxPartySize));

      const [updated] = await db.update(tables).set(updates).where(eq(tables.id, id)).returning();
      if (!updated) {
        res.status(404).json({ error: 'Table not found.' });
        return;
      }
      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'table.updated',
        entityType: 'table',
        entityId: id,
        summary: `Table ${updated.tableCode} marked ${updated.floorStatus}`,
      });
      res.json({ table: updated });
    } catch (error) {
      console.error('Failed to update table:', error);
      res.status(500).json({ error: 'Unable to update table.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Menu & Chef's Specials CMS (CRUD + Promo + Seasonal + Publish)
// ---------------------------------------------------------------------------

operationsRouter.post(
  '/staff/menu-cms',
  requireAuth,
  requirePermission('menu.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim().slice(0, 120);
      const description = String(body.description ?? '').trim().slice(0, 500);
      const categoryRaw = String(body.category ?? 'mains') as MenuCourseId;
      const category: MenuCourseId =
        categoryRaw === 'appetizers' || categoryRaw === 'desserts' || categoryRaw === 'beverages'
          ? categoryRaw
          : 'mains';
      const id =
        typeof body.id === 'string' && /^[a-z0-9-]{2,64}$/.test(body.id.trim())
          ? body.id.trim()
          : name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 48) + `-${Math.random().toString(36).slice(2, 5)}`;

      if (!name) {
        res.status(400).json({ error: 'Dish name is required.' });
        return;
      }
      const canPublish = req.staff!.isPrimaryOwner || req.staff!.permissions.includes('menu.publish');

      const [created] = await db
        .insert(menuItems)
        .values({
          id,
          name,
          description: description || 'Prepared fresh at Happy Dining.',
          category,
          categoryLabel: COURSE_LABELS[category],
          priceKes: Math.max(0, Math.round(Number(body.priceKes ?? 0))),
          dietaryTags: Array.isArray(body.dietaryTags) ? body.dietaryTags.slice(0, 8) : [],
          allergens: Array.isArray(body.allergens) ? body.allergens.slice(0, 10) : [],
          ingredientsText:
            typeof body.ingredientsText === 'string' ? body.ingredientsText.trim().slice(0, 500) || null : null,
          imageUrl: safeHttpUrl(body.imageUrl),
          promoLabel: typeof body.promoLabel === 'string' ? body.promoLabel.trim().slice(0, 40) || null : null,
          promoPriceKes:
            body.promoPriceKes != null && Number(body.promoPriceKes) > 0
              ? Math.round(Number(body.promoPriceKes))
              : null,
          seasonalStart: typeof body.seasonalStart === 'string' ? body.seasonalStart.slice(0, 10) || null : null,
          seasonalEnd: typeof body.seasonalEnd === 'string' ? body.seasonalEnd.slice(0, 10) || null : null,
          isPublished: canPublish ? Boolean(body.isPublished ?? false) : false,
          isAvailable: body.isAvailable !== false,
          sortOrder: Math.round(Number(body.sortOrder ?? 99)),
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'menu.created',
        entityType: 'menu_item',
        entityId: created.id,
        summary: `Added menu item ${created.name} (${COURSE_LABELS[category]})`,
      });
      res.status(201).json({ item: created });
    } catch (error) {
      console.error('Failed to create menu item:', error);
      res.status(500).json({ error: 'Unable to add menu item.' });
    }
  },
);

operationsRouter.patch(
  '/staff/menu-cms/:id',
  requireAuth,
  requirePermission('menu.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id);
      const body = req.body ?? {};
      const updates: Partial<typeof menuItems.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim().slice(0, 120);
      if (typeof body.description === 'string') updates.description = body.description.trim().slice(0, 500);
      if (body.priceKes != null) updates.priceKes = Math.max(0, Math.round(Number(body.priceKes)));
      if (typeof body.isAvailable === 'boolean') updates.isAvailable = body.isAvailable;
      if (typeof body.isPublished === 'boolean') {
        if (!req.staff!.isPrimaryOwner && !req.staff!.permissions.includes('menu.publish')) {
          res.status(403).json({ error: 'You do not have permission to publish menu changes.' });
          return;
        }
        updates.isPublished = body.isPublished;
      }
      if (Array.isArray(body.dietaryTags)) updates.dietaryTags = body.dietaryTags.slice(0, 8);
      if (Array.isArray(body.allergens)) updates.allergens = body.allergens.slice(0, 10);
      if (typeof body.ingredientsText === 'string') {
        updates.ingredientsText = body.ingredientsText.trim().slice(0, 500) || null;
      }
      if (body.imageUrl !== undefined) updates.imageUrl = safeHttpUrl(body.imageUrl);
      if (body.promoLabel !== undefined) {
        updates.promoLabel = typeof body.promoLabel === 'string' ? body.promoLabel.trim().slice(0, 40) || null : null;
      }
      if (body.promoPriceKes !== undefined) {
        updates.promoPriceKes =
          body.promoPriceKes != null && Number(body.promoPriceKes) > 0
            ? Math.round(Number(body.promoPriceKes))
            : null;
      }
      if (body.seasonalStart !== undefined) updates.seasonalStart = body.seasonalStart || null;
      if (body.seasonalEnd !== undefined) updates.seasonalEnd = body.seasonalEnd || null;

      const [updated] = await db.update(menuItems).set(updates).where(eq(menuItems.id, id)).returning();
      if (!updated) {
        res.status(404).json({ error: 'Menu item not found.' });
        return;
      }
      res.json({ item: updated });
    } catch (error) {
      console.error('Failed to update menu item:', error);
      res.status(500).json({ error: 'Unable to update menu item.' });
    }
  },
);

operationsRouter.delete(
  '/staff/menu-cms/:id',
  requireAuth,
  requirePermission('menu.publish'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id);
      const [deleted] = await db.delete(menuItems).where(eq(menuItems.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Menu item not found.' });
        return;
      }
      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'menu.deleted',
        entityType: 'menu_item',
        entityId: id,
        summary: `Deleted menu item ${deleted.name}`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete menu item:', error);
      res.status(500).json({ error: 'Unable to delete menu item.' });
    }
  },
);

operationsRouter.patch(
  '/staff/specials-cms/:id',
  requireAuth,
  requirePermission('menu.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params.id);
      const body = req.body ?? {};
      const updates: Partial<typeof chefsSpecials.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim().slice(0, 120);
      if (typeof body.description === 'string') updates.description = body.description.trim().slice(0, 500);
      if (body.priceKes != null) updates.priceKes = Math.max(0, Math.round(Number(body.priceKes)));
      if (typeof body.isAvailable === 'boolean') updates.isAvailable = body.isAvailable;
      if (body.dailyPrepLimit != null) updates.dailyPrepLimit = Math.max(0, Math.round(Number(body.dailyPrepLimit)));
      if (body.remainingPortions != null) {
        updates.remainingPortions = Math.max(0, Math.round(Number(body.remainingPortions)));
      }
      if (typeof body.isPublished === 'boolean') {
        if (!req.staff!.isPrimaryOwner && !req.staff!.permissions.includes('menu.publish')) {
          res.status(403).json({ error: 'You do not have permission to publish specials.' });
          return;
        }
        updates.isPublished = body.isPublished;
      }
      if (body.imageUrl !== undefined) updates.imageUrl = safeHttpUrl(body.imageUrl);
      if (Array.isArray(body.allergens)) updates.allergens = body.allergens.slice(0, 10);
      if (body.promoLabel !== undefined) {
        updates.promoLabel = typeof body.promoLabel === 'string' ? body.promoLabel.trim().slice(0, 40) || null : null;
      }
      if (body.promoPriceKes !== undefined) {
        updates.promoPriceKes =
          body.promoPriceKes != null && Number(body.promoPriceKes) > 0
            ? Math.round(Number(body.promoPriceKes))
            : null;
      }
      if (body.kitchen && ['italian', 'japanese', 'mediterranean', 'kenyan'].includes(body.kitchen)) {
        updates.kitchen = body.kitchen as KitchenId;
        updates.kitchenLabel = KITCHEN_LABELS[body.kitchen as KitchenId];
      }

      const [updated] = await db.update(chefsSpecials).set(updates).where(eq(chefsSpecials.id, id)).returning();
      if (!updated) {
        res.status(404).json({ error: 'Chef special not found.' });
        return;
      }
      res.json({ special: updated });
    } catch (error) {
      console.error('Failed to update special:', error);
      res.status(500).json({ error: 'Unable to update special.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Inventory, Suppliers, Recipes & Stock Movements
// ---------------------------------------------------------------------------

operationsRouter.get(
  '/staff/inventory',
  requireAuth,
  requirePermission(['inventory.view', 'inventory.manage']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [ingRows, supRows, recRows, movRows] = await Promise.all([
        db.select().from(ingredients).orderBy(asc(ingredients.name)),
        db.select().from(suppliers).orderBy(asc(suppliers.name)),
        db.select().from(menuRecipes),
        db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.createdAt)).limit(80),
      ]);
      res.json({
        ingredients: ingRows.map((i) => ({
          ...i,
          isLowStock: i.quantity <= i.minThreshold,
          isExpiringSoon:
            Boolean(i.expiryDate) &&
            new Date(i.expiryDate!).getTime() - Date.now() <= 7 * 86_400_000,
        })),
        suppliers: supRows,
        recipes: recRows,
        movements: movRows,
      });
    } catch (error) {
      console.error('Failed to load inventory:', error);
      res.status(500).json({ error: 'Unable to load inventory.' });
    }
  },
);

operationsRouter.post(
  '/staff/inventory/ingredients',
  requireAuth,
  requirePermission('inventory.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim().slice(0, 120);
      if (!name) {
        res.status(400).json({ error: 'Ingredient name is required.' });
        return;
      }
      const [created] = await db
        .insert(ingredients)
        .values({
          name,
          sku: typeof body.sku === 'string' ? body.sku.trim().slice(0, 40) || null : null,
          category: String(body.category ?? 'General').trim().slice(0, 60),
          quantity: Math.max(0, Number(body.quantity ?? 0)),
          unit: String(body.unit ?? 'kg').trim().slice(0, 20),
          minThreshold: Math.max(0, Number(body.minThreshold ?? 5)),
          unitCostKes: Math.max(0, Math.round(Number(body.unitCostKes ?? 0))),
          supplierId: body.supplierId ? Number(body.supplierId) : null,
          expiryDate: typeof body.expiryDate === 'string' ? body.expiryDate.slice(0, 10) || null : null,
          lastRestockedAt: new Date(),
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'inventory.ingredient_added',
        entityType: 'ingredient',
        entityId: created.id,
        summary: `Added ingredient ${created.name} (${created.quantity} ${created.unit})`,
      });
      res.status(201).json({ ingredient: created });
    } catch (error) {
      console.error('Failed to add ingredient:', error);
      res.status(500).json({ error: 'Unable to add ingredient (name may already exist).' });
    }
  },
);

operationsRouter.post(
  '/staff/inventory/movements',
  requireAuth,
  requirePermission('inventory.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const ingredientId = Number(body.ingredientId);
      const movementTypeRaw = String(body.movementType ?? 'restock');
      const movementType: InventoryMovementType =
        movementTypeRaw === 'waste' ||
        movementTypeRaw === 'damage' ||
        movementTypeRaw === 'adjustment' ||
        movementTypeRaw === 'order_deduction'
          ? movementTypeRaw
          : 'restock';
      const rawQty = Number(body.quantity ?? 0);
      if (!Number.isInteger(ingredientId) || !Number.isFinite(rawQty) || rawQty === 0) {
        res.status(400).json({ error: 'Select an ingredient and enter a non-zero quantity.' });
        return;
      }

      const delta =
        movementType === 'waste' || movementType === 'damage' || movementType === 'order_deduction'
          ? -Math.abs(rawQty)
          : movementType === 'restock'
            ? Math.abs(rawQty)
            : rawQty;

      const updated = await db.transaction(async (tx) => {
        const [ing] = await tx
          .select()
          .from(ingredients)
          .where(eq(ingredients.id, ingredientId))
          .for('update');
        if (!ing) return null;

        const nextQty = Math.max(0, Number((ing.quantity + delta).toFixed(3)));
        const [savedIng] = await tx
          .update(ingredients)
          .set({
            quantity: nextQty,
            lastRestockedAt: movementType === 'restock' ? new Date() : ing.lastRestockedAt,
            updatedAt: new Date(),
          })
          .where(eq(ingredients.id, ingredientId))
          .returning();

        const [mov] = await tx
          .insert(inventoryMovements)
          .values({
            ingredientId,
            movementType,
            quantityDelta: delta,
            balanceAfter: nextQty,
            unitCostKes: body.unitCostKes != null ? Math.round(Number(body.unitCostKes)) : ing.unitCostKes,
            reason: typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) || null : null,
            actorEmail: req.staff!.email,
          })
          .returning();

        return { ingredient: savedIng, movement: mov };
      });

      if (!updated) {
        res.status(404).json({ error: 'Ingredient not found.' });
        return;
      }

      if (updated.ingredient.quantity <= updated.ingredient.minThreshold) {
        await emitStaffAlert({
          category: 'inventory',
          severity: 'warning',
          title: `Low stock alert: ${updated.ingredient.name}`,
          body: `Balance is ${updated.ingredient.quantity} ${updated.ingredient.unit}. Restock recommended.`,
          targetRoles: ['owner', 'admin', 'manager', 'inventory_manager', 'chef'],
          entityType: 'ingredient',
          entityId: updated.ingredient.id,
        });
      }

      res.status(201).json(updated);
    } catch (error) {
      console.error('Failed to log stock movement:', error);
      res.status(500).json({ error: 'Unable to record stock movement.' });
    }
  },
);

operationsRouter.post(
  '/staff/inventory/suppliers',
  requireAuth,
  requirePermission('inventory.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim().slice(0, 120);
      if (!name) {
        res.status(400).json({ error: 'Supplier name is required.' });
        return;
      }
      const [created] = await db
        .insert(suppliers)
        .values({
          name,
          contactName: typeof body.contactName === 'string' ? body.contactName.trim().slice(0, 100) || null : null,
          phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) || null : null,
          email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) || null : null,
          category: String(body.category ?? 'Fresh Produce').trim().slice(0, 60),
          address: typeof body.address === 'string' ? body.address.trim().slice(0, 200) || null : null,
          notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) || null : null,
        })
        .returning();
      res.status(201).json({ supplier: created });
    } catch (error) {
      console.error('Failed to create supplier:', error);
      res.status(500).json({ error: 'Unable to save supplier.' });
    }
  },
);

operationsRouter.post(
  '/staff/inventory/recipes',
  requireAuth,
  requirePermission('inventory.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const itemType = body.itemType === 'special' ? 'special' : 'menu';
      const itemId = String(body.itemId ?? '').trim();
      const ingredientId = Number(body.ingredientId);
      const quantityPerServing = Number(body.quantityPerServing ?? 0);
      if (!itemId || !Number.isInteger(ingredientId) || quantityPerServing <= 0) {
        res.status(400).json({ error: 'Dish, ingredient, and positive quantity are required.' });
        return;
      }
      const [saved] = await db
        .insert(menuRecipes)
        .values({ itemType, itemId, ingredientId, quantityPerServing })
        .onConflictDoUpdate({
          target: [menuRecipes.itemType, menuRecipes.itemId, menuRecipes.ingredientId],
          set: { quantityPerServing },
        })
        .returning();
      res.status(201).json({ recipe: saved });
    } catch (error) {
      console.error('Failed to save recipe mapping:', error);
      res.status(500).json({ error: 'Unable to link ingredient to dish.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Customers CRM Directory
// ---------------------------------------------------------------------------

operationsRouter.get(
  '/staff/customers',
  requireAuth,
  requirePermission(['customers.view', 'customers.manage']),
  async (req: AuthRequest, res: Response) => {
    try {
      const canManage = req.staff!.isPrimaryOwner || req.staff!.permissions.includes('customers.manage');
      const [custRows, allRes, allOrders] = await Promise.all([
        db.select().from(customers).orderBy(desc(customers.updatedAt)).limit(200),
        db
          .select({
            id: reservations.id,
            guestEmail: reservations.guestEmail,
            guestPhone: reservations.guestPhone,
            reservationDate: reservations.reservationDate,
            status: reservations.status,
            estimatedFeeKes: reservations.estimatedFeeKes,
          })
          .from(reservations),
        db
          .select({
            id: orders.id,
            customerId: orders.customerId,
            totalKes: orders.totalKes,
            status: orders.status,
          })
          .from(orders),
      ]);

      res.json({
        customers: custRows.map((c) => {
          const matchedRes = allRes.filter(
            (r) => (c.email && r.guestEmail === c.email) || (c.phone && r.guestPhone === c.phone),
          );
          const matchedOrders = allOrders.filter((o) => o.customerId === c.id);
          return {
            ...c,
            email: canManage ? c.email : c.email ? maskEmail(c.email) : null,
            phone: canManage ? c.phone : c.phone ? maskPhone(c.phone) : null,
            reservationsCount: matchedRes.length,
            ordersCount: matchedOrders.length,
            lifetimeValueKes: matchedOrders
              .filter((o) => o.status === 'completed')
              .reduce((s, o) => s + o.totalKes, 0),
          };
        }),
        canManage,
      });
    } catch (error) {
      console.error('Failed to load customers:', error);
      res.status(500).json({ error: 'Unable to load customer directory.' });
    }
  },
);

operationsRouter.post(
  '/staff/customers',
  requireAuth,
  requirePermission('customers.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const fullName = String(body.fullName ?? '').trim().slice(0, 120);
      if (!fullName) {
        res.status(400).json({ error: 'Customer name is required.' });
        return;
      }
      const [created] = await db
        .insert(customers)
        .values({
          fullName,
          email: typeof body.email === 'string' ? body.email.trim().toLowerCase() || null : null,
          phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) || null : null,
          dietaryPreferences:
            typeof body.dietaryPreferences === 'string' ? body.dietaryPreferences.trim().slice(0, 300) || null : null,
          notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null,
          tags: Array.isArray(body.tags) ? body.tags.slice(0, 6) : [],
        })
        .returning();
      res.status(201).json({ customer: created });
    } catch (error) {
      console.error('Failed to create customer:', error);
      res.status(500).json({ error: 'Unable to save customer.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Payments, Expenses & Financial Reports (CSV + Printable PDF Data)
// ---------------------------------------------------------------------------

operationsRouter.get(
  '/staff/payments',
  requireAuth,
  requirePermission('payments.view'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          payment: payments,
          orderNumber: orders.orderNumber,
          customerName: orders.customerName,
        })
        .from(payments)
        .leftJoin(orders, eq(payments.orderId, orders.id))
        .orderBy(desc(payments.createdAt))
        .limit(200);

      res.json({
        payments: rows.map((r) => ({
          ...r.payment,
          orderNumber: r.orderNumber,
          customerName: r.customerName,
        })),
      });
    } catch (error) {
      console.error('Failed to load payments:', error);
      res.status(500).json({ error: 'Unable to load payments ledger.' });
    }
  },
);

operationsRouter.post(
  '/staff/payments',
  requireAuth,
  requirePermission('payments.record'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const amountKes = Math.max(0, Math.round(Number(body.amountKes ?? 0)));
      const methodRaw = String(body.method ?? 'cash');
      const method: PaymentMethod =
        methodRaw === 'mpesa' || methodRaw === 'card' || methodRaw === 'bank_transfer'
          ? methodRaw
          : 'cash';
      const statusRaw = String(body.status ?? 'pending');
      const status: PaymentRecordStatus =
        statusRaw === 'paid' || statusRaw === 'failed' || statusRaw === 'refunded'
          ? statusRaw
          : 'pending';

      if (amountKes <= 0) {
        res.status(400).json({ error: 'Amount must be greater than zero KES.' });
        return;
      }

      const receiptNumber = generateCode('RCP');
      const orderId = body.orderId ? Number(body.orderId) : null;

      const [saved] = await db
        .insert(payments)
        .values({
          receiptNumber,
          orderId,
          reservationId: body.reservationId ? Number(body.reservationId) : null,
          method,
          amountKes,
          status,
          providerReference:
            typeof body.providerReference === 'string'
              ? body.providerReference.trim().slice(0, 80) || null
              : null,
          isLiveVerified: false, // Honest: manual ledger record until live PSP webhook configured
          recordedBy: req.staff!.email,
          notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) || null : null,
          paidAt: status === 'paid' ? new Date() : null,
        })
        .returning();

      if (orderId) {
        const orderPaymentStatus: OrderPaymentStatus =
          status === 'paid' ? 'paid' : status === 'refunded' ? 'refunded' : 'pending';
        await db
          .update(orders)
          .set({ paymentStatus: orderPaymentStatus, updatedAt: new Date() })
          .where(eq(orders.id, orderId));
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'payment.recorded',
        entityType: 'payment',
        entityId: saved.id,
        summary: `Recorded ${method.toUpperCase()} ${status} payment ${receiptNumber} (KSh ${amountKes.toLocaleString()})`,
      });

      await emitStaffAlert({
        category: 'payment',
        severity: 'info',
        title: `Payment recorded (${method.toUpperCase()})`,
        body: `${receiptNumber} · KSh ${amountKes.toLocaleString()} marked ${status}.`,
        targetRoles: ['owner', 'admin', 'manager', 'cashier'],
        entityType: 'payment',
        entityId: saved.id,
      });

      res.status(201).json({ payment: saved });
    } catch (error) {
      console.error('Failed to record payment:', error);
      res.status(500).json({ error: 'Unable to record payment.' });
    }
  },
);

operationsRouter.get(
  '/staff/expenses',
  requireAuth,
  requirePermission(['expenses.manage', 'finance.reports']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(expenses)
        .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
        .limit(200);
      res.json({ expenses: rows });
    } catch (error) {
      console.error('Failed to load expenses:', error);
      res.status(500).json({ error: 'Unable to load expenses.' });
    }
  },
);

operationsRouter.post(
  '/staff/expenses',
  requireAuth,
  requirePermission('expenses.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const title = String(body.title ?? '').trim().slice(0, 140);
      const amountKes = Math.max(0, Math.round(Number(body.amountKes ?? 0)));
      const expenseDate =
        typeof body.expenseDate === 'string' && isValidDateString(body.expenseDate)
          ? body.expenseDate
          : getEatTodayString();

      if (!title || amountKes <= 0) {
        res.status(400).json({ error: 'Expense title and positive amount (KES) are required.' });
        return;
      }

      const methodRaw = String(body.paymentMethod ?? 'cash');
      const paymentMethod: PaymentMethod =
        methodRaw === 'mpesa' || methodRaw === 'card' || methodRaw === 'bank_transfer'
          ? methodRaw
          : 'cash';

      const [created] = await db
        .insert(expenses)
        .values({
          category: String(body.category ?? 'Supplies').trim().slice(0, 60),
          title,
          vendor: typeof body.vendor === 'string' ? body.vendor.trim().slice(0, 120) || null : null,
          amountKes,
          expenseDate,
          paymentMethod,
          referenceCode:
            typeof body.referenceCode === 'string' ? body.referenceCode.trim().slice(0, 80) || null : null,
          notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) || null : null,
          recordedBy: req.staff!.email,
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'expense.recorded',
        entityType: 'expense',
        entityId: created.id,
        summary: `Logged expense ${title} (KSh ${amountKes.toLocaleString()})`,
      });
      res.status(201).json({ expense: created });
    } catch (error) {
      console.error('Failed to record expense:', error);
      res.status(500).json({ error: 'Unable to log expense.' });
    }
  },
);

operationsRouter.get(
  '/staff/finance/summary',
  requireAuth,
  requirePermission('finance.reports'),
  async (req: AuthRequest, res: Response) => {
    try {
      const today = getEatTodayString();
      const from =
        typeof req.query.from === 'string' && isValidDateString(req.query.from)
          ? req.query.from
          : new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      const to =
        typeof req.query.to === 'string' && isValidDateString(req.query.to) ? req.query.to : today;

      const [paymentRows, expenseRows] = await Promise.all([
        db.select().from(payments).orderBy(desc(payments.createdAt)),
        db
          .select()
          .from(expenses)
          .where(and(gte(expenses.expenseDate, from), lte(expenses.expenseDate, to))),
      ]);

      const paymentsInRange = paymentRows.filter((p) => {
        const d = p.createdAt.toISOString().slice(0, 10);
        return d >= from && d <= to;
      });
      const paidTotal = paymentsInRange
        .filter((p) => p.status === 'paid')
        .reduce((s, p) => s + p.amountKes, 0);
      const pendingTotal = paymentsInRange
        .filter((p) => p.status === 'pending')
        .reduce((s, p) => s + p.amountKes, 0);
      const refundedTotal = paymentsInRange
        .filter((p) => p.status === 'refunded')
        .reduce((s, p) => s + p.amountKes, 0);
      const expenseTotal = expenseRows.reduce((s, e) => s + e.amountKes, 0);

      const byMethod = (['cash', 'mpesa', 'card', 'bank_transfer'] as PaymentMethod[]).map((m) => ({
        method: m,
        amountKes: paymentsInRange
          .filter((p) => p.status === 'paid' && p.method === m)
          .reduce((s, p) => s + p.amountKes, 0),
      }));

      const expCatMap = new Map<string, number>();
      for (const e of expenseRows) {
        expCatMap.set(e.category, (expCatMap.get(e.category) ?? 0) + e.amountKes);
      }
      const byExpenseCategory = Array.from(expCatMap.entries()).map(([category, amountKes]) => ({
        category,
        amountKes,
      }));

      res.json({
        from,
        to,
        totals: {
          grossPaidKes: paidTotal,
          pendingCollectionKes: pendingTotal,
          refundedKes: refundedTotal,
          expensesKes: expenseTotal,
          netProfitKes: paidTotal - refundedTotal - expenseTotal,
        },
        byMethod,
        byExpenseCategory,
      });
    } catch (error) {
      console.error('Failed to build finance summary:', error);
      res.status(500).json({ error: 'Unable to calculate financial summary.' });
    }
  },
);

operationsRouter.get(
  '/staff/finance/export.csv',
  requireAuth,
  requirePermission('finance.reports'),
  async (req: AuthRequest, res: Response) => {
    try {
      const kind = req.query.kind === 'expenses' ? 'expenses' : 'payments';
      const today = getEatTodayString();

      if (kind === 'expenses') {
        const rows = await db.select().from(expenses).orderBy(desc(expenses.expenseDate));
        const csv = [
          ['Date', 'Category', 'Title', 'Vendor', 'Amount (KES)', 'Method', 'Reference', 'Recorded By']
            .map(escapeCsvCell)
            .join(','),
          ...rows.map((e) =>
            [e.expenseDate, e.category, e.title, e.vendor ?? '', e.amountKes, e.paymentMethod, e.referenceCode ?? '', e.recordedBy ?? '']
              .map(escapeCsvCell)
              .join(','),
          ),
        ].join('\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="happy-dining-expenses-${today}.csv"`);
        res.send(csv);
        return;
      }

      const rows = await db.select().from(payments).orderBy(desc(payments.createdAt));
      const csv = [
        ['Receipt', 'Date', 'Method', 'Status', 'Amount (KES)', 'Reference', 'Recorded By']
          .map(escapeCsvCell)
          .join(','),
        ...rows.map((p) =>
          [p.receiptNumber, p.createdAt.toISOString(), p.method, p.status, p.amountKes, p.providerReference ?? '', p.recordedBy ?? '']
            .map(escapeCsvCell)
            .join(','),
        ),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="happy-dining-payments-${today}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Failed to export finance CSV:', error);
      res.status(500).json({ error: 'Unable to export CSV.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Website Management CMS (Draft / Preview / Publish + Maintenance Mode)
// ---------------------------------------------------------------------------

operationsRouter.get('/site-config', async (_req: Request, res: Response) => {
  try {
    const [row] = await db.select().from(websiteSettings).where(eq(websiteSettings.id, 1)).limit(1);
    if (!row) {
      res.json({ config: null });
      return;
    }
    res.json({
      config: {
        ...row.publishedConfig,
        maintenanceMode: row.maintenanceMode,
      },
      version: row.version,
      publishedAt: row.publishedAt,
    });
  } catch (error) {
    console.error('Failed to load site config:', error);
    res.json({ config: null });
  }
});

operationsRouter.get(
  '/staff/cms',
  requireAuth,
  requirePermission('cms.manage'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [row] = await db.select().from(websiteSettings).where(eq(websiteSettings.id, 1)).limit(1);
      res.json({ settings: row ?? null });
    } catch (error) {
      console.error('Failed to load CMS settings:', error);
      res.status(500).json({ error: 'Unable to load website settings.' });
    }
  },
);

operationsRouter.put(
  '/staff/cms',
  requireAuth,
  requirePermission('cms.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const [existing] = await db.select().from(websiteSettings).where(eq(websiteSettings.id, 1)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Website settings row not initialized.' });
        return;
      }

      const incoming = (req.body?.draftConfig ?? {}) as Partial<WebsiteConfig>;
      const merged: WebsiteConfig = {
        ...existing.draftConfig,
        restaurantName: String(incoming.restaurantName ?? existing.draftConfig.restaurantName).slice(0, 80),
        tagline: String(incoming.tagline ?? existing.draftConfig.tagline).slice(0, 140),
        logoUrl: safeHttpUrl(incoming.logoUrl ?? existing.draftConfig.logoUrl) ?? '',
        heroTitleLine1: String(incoming.heroTitleLine1 ?? existing.draftConfig.heroTitleLine1).slice(0, 80),
        heroTitleLine2: String(incoming.heroTitleLine2 ?? existing.draftConfig.heroTitleLine2).slice(0, 80),
        heroSubtitle: String(incoming.heroSubtitle ?? existing.draftConfig.heroSubtitle).slice(0, 320),
        aboutHeading: String(incoming.aboutHeading ?? existing.draftConfig.aboutHeading).slice(0, 120),
        aboutParagraph1: String(incoming.aboutParagraph1 ?? existing.draftConfig.aboutParagraph1).slice(0, 500),
        aboutParagraph2: String(incoming.aboutParagraph2 ?? existing.draftConfig.aboutParagraph2).slice(0, 500),
        addressLine1: String(incoming.addressLine1 ?? existing.draftConfig.addressLine1).slice(0, 100),
        addressLine2: String(incoming.addressLine2 ?? existing.draftConfig.addressLine2).slice(0, 100),
        phoneDisplay: String(incoming.phoneDisplay ?? existing.draftConfig.phoneDisplay).slice(0, 32),
        whatsappNumber: String(incoming.whatsappNumber ?? existing.draftConfig.whatsappNumber).replace(/[^\d]/g, '').slice(0, 20),
        email: String(incoming.email ?? existing.draftConfig.email).slice(0, 120),
        instagramUrl: safeHttpUrl(incoming.instagramUrl ?? existing.draftConfig.instagramUrl) ?? '',
        facebookUrl: safeHttpUrl(incoming.facebookUrl ?? existing.draftConfig.facebookUrl) ?? '',
        tiktokUrl: safeHttpUrl(incoming.tiktokUrl ?? existing.draftConfig.tiktokUrl) ?? '',
        announcementBanner: String(incoming.announcementBanner ?? existing.draftConfig.announcementBanner).slice(0, 200),
        promoBanner: String(incoming.promoBanner ?? existing.draftConfig.promoBanner).slice(0, 200),
        reservationPolicy: String(incoming.reservationPolicy ?? existing.draftConfig.reservationPolicy).slice(0, 500),
        servicesSummary: String(incoming.servicesSummary ?? existing.draftConfig.servicesSummary).slice(0, 300),
        heroImageUrl: safeHttpUrl(incoming.heroImageUrl ?? existing.draftConfig.heroImageUrl) ?? '',
        storyImageUrl: safeHttpUrl(incoming.storyImageUrl ?? existing.draftConfig.storyImageUrl) ?? '',
        hoursWeekday: String(incoming.hoursWeekday ?? existing.draftConfig.hoursWeekday).slice(0, 60),
        hoursWeekend: String(incoming.hoursWeekend ?? existing.draftConfig.hoursWeekend).slice(0, 60),
        maintenanceMode: Boolean(incoming.maintenanceMode ?? existing.draftConfig.maintenanceMode),
        maintenanceMessage: String(incoming.maintenanceMessage ?? existing.draftConfig.maintenanceMessage).slice(0, 360),
      };

      const [updated] = await db
        .update(websiteSettings)
        .set({
          draftConfig: merged,
          maintenanceMode:
            typeof req.body?.maintenanceMode === 'boolean'
              ? req.body.maintenanceMode
              : existing.maintenanceMode,
          updatedAt: new Date(),
        })
        .where(eq(websiteSettings.id, 1))
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'cms.draft_saved',
        entityType: 'website_settings',
        entityId: 1,
        summary: 'Saved website CMS draft changes',
      });
      res.json({ settings: updated });
    } catch (error) {
      console.error('Failed to save CMS draft:', error);
      res.status(500).json({ error: 'Unable to save draft.' });
    }
  },
);

operationsRouter.post(
  '/staff/cms/publish',
  requireAuth,
  requirePermission('cms.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const [existing] = await db.select().from(websiteSettings).where(eq(websiteSettings.id, 1)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Website settings not found.' });
        return;
      }

      const [updated] = await db
        .update(websiteSettings)
        .set({
          publishedConfig: existing.draftConfig,
          maintenanceMode: Boolean(existing.draftConfig.maintenanceMode),
          version: sql`${websiteSettings.version} + 1`,
          publishedBy: req.staff!.email,
          publishedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(websiteSettings.id, 1))
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'cms.published',
        entityType: 'website_settings',
        entityId: 1,
        summary: `Published website settings v${updated.version}`,
      });
      res.json({ settings: updated });
    } catch (error) {
      console.error('Failed to publish CMS:', error);
      res.status(500).json({ error: 'Unable to publish changes.' });
    }
  },
);
