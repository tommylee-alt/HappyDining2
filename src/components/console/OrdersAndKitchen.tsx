import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  Plus,
  Printer,
  RefreshCw,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatEatDateTime, formatKes, statusTone } from './types';

interface OrderItemRow {
  id: number;
  itemType: 'menu' | 'special';
  itemId: string;
  itemName: string;
  unitPriceKes: number;
  quantity: number;
  lineTotalKes: number;
  specialNotes: string | null;
  allergens: string[];
}

interface OrderRow {
  id: number;
  orderNumber: string;
  orderType: 'dine_in' | 'takeaway' | 'delivery';
  status: string;
  paymentStatus: string;
  priority: 'normal' | 'high' | 'urgent';
  customerName: string;
  customerPhone: string | null;
  tableCode: string | null;
  waiterName: string | null;
  chefName: string | null;
  subtotalKes: number;
  discountKes: number;
  totalKes: number;
  specialInstructions: string | null;
  dietaryWarnings: string | null;
  createdAt: string;
  preparingAt: string | null;
  readyAt: string | null;
  items: OrderItemRow[];
}

interface MenuOption {
  id: string;
  name: string;
  priceKes: number;
  isAvailable: boolean;
  itemType: 'menu' | 'special';
}

export const LiveOrdersView: React.FC<{
  canManage: boolean;
  canDiscount: boolean;
  canRefund: boolean;
}> = ({ canManage, canDiscount, canRefund }) => {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [menuOptions, setMenuOptions] = useState<MenuOption[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<OrderRow | null>(null);
  const [newCustomer, setNewCustomer] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newType, setNewType] = useState<'dine_in' | 'takeaway'>('dine_in');
  const [newTable, setNewTable] = useState('S1');
  const [newNotes, setNewNotes] = useState('');
  const [newDishId, setNewDishId] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [cart, setCart] = useState<Array<{ itemType: 'menu' | 'special'; itemId: string; name: string; price: number; quantity: number }>>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`;
      const [ordRes, menuRes] = await Promise.all([
        authFetch(`/api/staff/orders${qs}`),
        authFetch('/api/staff/menu'),
      ]);
      const ordJson = (await ordRes.json()) as { orders?: OrderRow[] };
      const menuJson = (await menuRes.json()) as {
        menuItems?: Array<{ id: string; name: string; priceKes: number; isAvailable: boolean }>;
        chefsSpecials?: Array<{ id: string; name: string; priceKes: number; isAvailable: boolean }>;
      };
      setOrders(ordJson.orders ?? []);
      const opts: MenuOption[] = [
        ...(menuJson.menuItems ?? []).map((m) => ({ ...m, itemType: 'menu' as const })),
        ...(menuJson.chefsSpecials ?? []).map((s) => ({ ...s, itemType: 'special' as const })),
      ];
      setMenuOptions(opts);
      if (!newDishId && opts[0]) setNewDishId(`${opts[0].itemType}:${opts[0].id}`);
    } catch {
      setError('Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [filter, newDishId]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateOrder = async (id: number, body: Record<string, unknown>) => {
    setError(null);
    const res = await authFetch(`/api/staff/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error || 'Could not update order.');
      return;
    }
    await load();
  };

  const addToCart = () => {
    const [type, ...rest] = newDishId.split(':');
    const id = rest.join(':');
    const match = menuOptions.find((m) => m.itemType === type && m.id === id);
    if (!match) return;
    setCart((prev) => {
      const idx = prev.findIndex((p) => p.itemType === match.itemType && p.itemId === match.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + newQty };
        return next;
      }
      return [...prev, { itemType: match.itemType, itemId: match.id, name: match.name, price: match.priceKes, quantity: newQty }];
    });
  };

  const submitNewOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) {
      setError('Add at least one dish.');
      return;
    }
    setError(null);
    const res = await authFetch('/api/staff/orders', {
      method: 'POST',
      body: JSON.stringify({
        orderType: newType,
        customerName: newCustomer,
        customerPhone: newPhone,
        tableCode: newType === 'dine_in' ? newTable : undefined,
        specialInstructions: newNotes,
        source: 'pos',
        items: cart.map((c) => ({ itemType: c.itemType, itemId: c.itemId, quantity: c.quantity })),
      }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(j.error || 'Could not create order.');
      return;
    }
    setCart([]);
    setNewCustomer('');
    setNewPhone('');
    setNewNotes('');
    setShowNew(false);
    await load();
  };

  const statuses = ['all', 'pending', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled', 'refunded'];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Live Orders</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Dine-in, takeaway, and web orders with honest payment status tracking
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium bg-white dark:bg-[#1c1815] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Order
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {showNew && canManage && (
        <form
          onSubmit={submitNewOrder}
          className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg">Create POS Order</h2>
            <button type="button" onClick={() => setShowNew(false)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={newCustomer}
              onChange={(e) => setNewCustomer(e.target.value)}
              placeholder="Guest name"
              className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
            <input
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as 'dine_in' | 'takeaway')}
              className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            >
              <option value="dine_in">Dine-In</option>
              <option value="takeaway">Takeaway</option>
            </select>
            {newType === 'dine_in' && (
              <select
                value={newTable}
                onChange={(e) => setNewTable(e.target.value)}
                className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
              >
                {['S1', 'S2', 'S3', 'S4', 'S5', 'C1', 'C2', 'C3', 'C4', 'V1', 'V2', 'V3'].map((t) => (
                  <option key={t} value={t}>Table {t}</option>
                ))}
              </select>
            )}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <select
              value={newDishId}
              onChange={(e) => setNewDishId(e.target.value)}
              className="flex-1 min-w-[200px] rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            >
              {menuOptions.filter((m) => m.isAvailable).map((m) => (
                <option key={`${m.itemType}:${m.id}`} value={`${m.itemType}:${m.id}`}>
                  {m.name} — {formatKes(m.priceKes)} {m.itemType === 'special' ? '(Special)' : ''}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={20}
              value={newQty}
              onChange={(e) => setNewQty(Math.max(1, Number(e.target.value)))}
              className="w-20 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums"
            />
            <button
              type="button"
              onClick={addToCart}
              className="px-3.5 py-2 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium hover:bg-parchment dark:hover:bg-stone-800 cursor-pointer"
            >
              Add dish
            </button>
          </div>
          {cart.length > 0 && (
            <div className="border-t border-ink/10 dark:border-stone-800 pt-3 space-y-1.5 text-sm">
              {cart.map((item, idx) => (
                <div key={`${item.itemType}-${item.itemId}`} className="flex items-center justify-between">
                  <span>{item.quantity}× {item.name}</span>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span>{formatKes(item.price * item.quantity)}</span>
                    <button
                      type="button"
                      onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}
                      className="text-rose-600 text-xs cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex justify-between font-semibold pt-2 border-t border-ink/10 dark:border-stone-800 tabular-nums">
                <span>Subtotal (Unpaid)</span>
                <span>{formatKes(cart.reduce((s, c) => s + c.price * c.quantity, 0))}</span>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <input
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Kitchen notes / allergies (optional)"
              className="flex-1 min-w-[220px] rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium cursor-pointer"
            >
              Save Order
            </button>
          </div>
        </form>
      )}

      {/* Status filter */}
      <div className="flex flex-wrap gap-1.5">
        {statuses.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`px-3 py-1 rounded-full text-xs font-medium capitalize border cursor-pointer ${
              filter === s
                ? 'bg-espresso text-cream border-espresso dark:bg-terracotta dark:border-terracotta'
                : 'border-ink/10 dark:border-stone-700 bg-white dark:bg-[#1c1815] text-stone dark:text-stone-400'
            }`}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Orders list */}
      {loading && !orders.length ? (
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-8 text-center text-sm text-stone">
          Loading orders…
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink/15 dark:border-stone-700 p-10 text-center text-sm text-stone dark:text-stone-400">
          <UtensilsCrossed className="w-6 h-6 mx-auto mb-2 opacity-60" />
          No orders match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold">{ord.orderNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${statusTone(ord.status)}`}>
                      {ord.status}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${statusTone(ord.paymentStatus)}`}>
                      {ord.paymentStatus}
                    </span>
                  </div>
                  <p className="text-xs text-stone dark:text-stone-400 mt-1">
                    {ord.customerName} · {ord.orderType.replace('_', '-')}
                    {ord.tableCode ? ` · Table ${ord.tableCode}` : ''} · {formatEatDateTime(ord.createdAt)}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-semibold text-base">{formatKes(ord.totalKes)}</div>
                  {ord.discountKes > 0 && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      -{formatKes(ord.discountKes)} disc
                    </div>
                  )}
                </div>
              </div>

              <ul className="space-y-1 border-t border-b border-ink/10 dark:border-stone-800 py-2.5 text-sm">
                {ord.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-2">
                    <span>
                      <strong>{item.quantity}×</strong> {item.itemName}
                      {item.specialNotes && (
                        <span className="text-xs text-stone dark:text-stone-400"> — {item.specialNotes}</span>
                      )}
                    </span>
                    <span className="tabular-nums text-stone dark:text-stone-400">
                      {formatKes(item.lineTotalKes)}
                    </span>
                  </li>
                ))}
              </ul>

              {(ord.specialInstructions || ord.dietaryWarnings) && (
                <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 rounded-lg px-2.5 py-1.5">
                  {ord.dietaryWarnings ? `Allergy/Diet: ${ord.dietaryWarnings}. ` : ''}
                  {ord.specialInstructions}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 no-print">
                {canManage && ord.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => void updateOrder(ord.id, { status: 'accepted' })}
                    className="px-2.5 py-1 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs cursor-pointer"
                  >
                    Accept
                  </button>
                )}
                {canManage && ord.status === 'accepted' && (
                  <button
                    type="button"
                    onClick={() => void updateOrder(ord.id, { status: 'preparing' })}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs cursor-pointer"
                  >
                    Send to Kitchen
                  </button>
                )}
                {canManage && ord.status === 'ready' && (
                  <button
                    type="button"
                    onClick={() => void updateOrder(ord.id, { status: ord.orderType === 'dine_in' ? 'served' : 'dispatched' })}
                    className="px-2.5 py-1 rounded-lg bg-sky-700 text-white text-xs cursor-pointer"
                  >
                    Mark {ord.orderType === 'dine_in' ? 'Served' : 'Dispatched'}
                  </button>
                )}
                {canManage && ['served', 'dispatched', 'ready'].includes(ord.status) && (
                  <button
                    type="button"
                    onClick={() => void updateOrder(ord.id, { status: 'completed' })}
                    className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs cursor-pointer"
                  >
                    Complete
                  </button>
                )}
                {canDiscount && ['pending', 'accepted', 'preparing', 'ready', 'served'].includes(ord.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.round(ord.subtotalKes * 0.1);
                      void updateOrder(ord.id, { discountKes: amt, discountReason: '10% courtesy discount' });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-ink/15 dark:border-stone-700 text-xs cursor-pointer"
                  >
                    10% Disc
                  </button>
                )}
                {canManage && ['pending', 'accepted'].includes(ord.status) && (
                  <button
                    type="button"
                    onClick={() => void updateOrder(ord.id, { status: 'cancelled' })}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                {canRefund && ord.status === 'completed' && (
                  <button
                    type="button"
                    onClick={() => void updateOrder(ord.id, { status: 'refunded' })}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-xs cursor-pointer"
                  >
                    Refund
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReceiptOrder(ord)}
                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-ink/15 dark:border-stone-700 text-xs cursor-pointer"
                >
                  <Printer className="w-3 h-3" /> Receipt
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {receiptOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white text-[#2b2622] p-6 space-y-4">
            <div className="text-center border-b border-dashed border-stone-300 pb-3">
              <h3 className="font-display text-xl">Happy Dining</h3>
              <p className="text-xs text-stone-500">123 Moi Avenue, Nairobi · +254 790 862 416</p>
              <p className="text-xs font-mono mt-1">{receiptOrder.orderNumber}</p>
            </div>
            <div className="text-xs space-y-1">
              <p>Guest: {receiptOrder.customerName}</p>
              <p>Type: {receiptOrder.orderType.replace('_', '-')} {receiptOrder.tableCode ? `· Table ${receiptOrder.tableCode}` : ''}</p>
              <p>Payment Status: <strong className="uppercase">{receiptOrder.paymentStatus}</strong></p>
            </div>
            <ul className="border-t border-b border-dashed border-stone-300 py-2.5 text-xs space-y-1.5">
              {receiptOrder.items.map((i) => (
                <li key={i.id} className="flex justify-between tabular-nums">
                  <span>{i.quantity}× {i.itemName}</span>
                  <span>{formatKes(i.lineTotalKes)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 text-sm tabular-nums">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatKes(receiptOrder.subtotalKes)}</span></div>
              {receiptOrder.discountKes > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatKes(receiptOrder.discountKes)}</span></div>
              )}
              <div className="flex justify-between font-bold text-base"><span>Total</span><span>{formatKes(receiptOrder.totalKes)}</span></div>
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-lg bg-[#3b2c25] text-[#faf8f3] text-xs font-medium cursor-pointer"
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const KitchenConsoleView: React.FC<{ canUpdate: boolean }> = ({ canUpdate }) => {
  const [tickets, setTickets] = useState<OrderRow[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/kitchen/orders');
      const json = (await res.json()) as { tickets?: OrderRow[] };
      setTickets(json.tickets ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), 15_000);
    const tick = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [load]);

  const advance = async (id: number, status: 'preparing' | 'ready' | 'served') => {
    await authFetch(`/api/staff/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl flex items-center gap-2">
            <ChefHat className="w-6 h-6 text-terracotta" /> Kitchen Console (KDS)
          </h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Auto-refreshes every 15s · Highlighting orders waiting over 15 minutes
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 dark:border-stone-700 text-xs font-medium bg-white dark:bg-[#1c1815] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Sync now
        </button>
      </div>

      {tickets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink/15 dark:border-stone-700 p-12 text-center text-sm text-stone dark:text-stone-400">
          <CheckCircle2 className="w-7 h-7 mx-auto mb-2 text-emerald-600/80" />
          Kitchen rail is clear. Incoming orders appear here immediately.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tickets.map((t) => {
            const elapsedMin = Math.max(0, Math.floor((nowMs - new Date(t.createdAt).getTime()) / 60_000));
            const isDelayed = elapsedMin >= 15 && t.status !== 'ready';
            return (
              <div
                key={t.id}
                className={`rounded-xl border p-4 space-y-3 bg-white dark:bg-[#1c1815] ${
                  isDelayed
                    ? 'border-rose-400 dark:border-rose-700'
                    : t.priority === 'urgent'
                      ? 'border-amber-400 dark:border-amber-700'
                      : 'border-ink/10 dark:border-stone-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-base font-bold">{t.orderNumber}</div>
                    <div className="text-xs text-stone dark:text-stone-400">
                      {t.tableCode ? `Table ${t.tableCode}` : t.orderType.replace('_', '-')} · {t.customerName}
                    </div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                      isDelayed
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                        : 'bg-parchment text-ink dark:bg-stone-800 dark:text-stone-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" /> {elapsedMin}m
                  </div>
                </div>

                {(t.dietaryWarnings || t.specialInstructions) && (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-2.5 text-xs text-amber-900 dark:text-amber-200 flex gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      {t.dietaryWarnings ? <strong>{t.dietaryWarnings} — </strong> : null}
                      {t.specialInstructions}
                    </span>
                  </div>
                )}

                <ul className="space-y-1.5 border-t border-b border-ink/10 dark:border-stone-800 py-2.5 text-sm">
                  {t.items.map((item) => (
                    <li key={item.id}>
                      <div className="font-medium">
                        {item.quantity}× {item.itemName}
                      </div>
                      {item.allergens?.length > 0 && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-300">
                          Allergens: {item.allergens.join(', ')}
                        </div>
                      )}
                      {item.specialNotes && (
                        <div className="text-xs text-stone dark:text-stone-400">Note: {item.specialNotes}</div>
                      )}
                    </li>
                  ))}
                </ul>

                {canUpdate && (
                  <div className="flex gap-2">
                    {['pending', 'accepted'].includes(t.status) && (
                      <button
                        type="button"
                        onClick={() => void advance(t.id, 'preparing')}
                        className="flex-1 py-2 rounded-lg bg-amber-600 text-white text-xs font-medium cursor-pointer"
                      >
                        Start Preparing
                      </button>
                    )}
                    {t.status === 'preparing' && (
                      <button
                        type="button"
                        onClick={() => void advance(t.id, 'ready')}
                        className="flex-1 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Mark Ready &amp; Alert Waiter
                      </button>
                    )}
                    {t.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => void advance(t.id, 'served')}
                        className="flex-1 py-2 rounded-lg bg-sky-700 text-white text-xs font-medium cursor-pointer"
                      >
                        Picked Up / Served
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
