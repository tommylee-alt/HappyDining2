import React, { useMemo, useState } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { CHEFS_SPECIALS, MENU_CATEGORIES } from '../data/restaurant';
import {
  createIdempotencyKey,
  submitPublicOrder,
  type LiveMenuStock,
  type LiveSpecialStock,
  type PublicOrderReceipt,
} from '../lib/api';

interface OrderDrawerProps {
  open: boolean;
  onClose: () => void;
  menuStock: Record<string, LiveMenuStock>;
  specialStock: Record<string, LiveSpecialStock>;
}

interface BagItem {
  itemType: 'menu' | 'special';
  itemId: string;
  name: string;
  unitPriceKes: number;
  quantity: number;
}

export const OrderDrawer: React.FC<OrderDrawerProps> = ({
  open,
  onClose,
  menuStock,
  specialStock,
}) => {
  const [bag, setBag] = useState<BagItem[]>([]);
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway'>('takeaway');
  const [tableCode, setTableCode] = useState('S1');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [dietaryWarnings, setDietaryWarnings] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PublicOrderReceipt | null>(null);
  const [idemKey, setIdemKey] = useState(() => createIdempotencyKey());
  const [activeTab, setActiveTab] = useState<'menu' | 'bag'>('menu');

  const catalog = useMemo(() => {
    const items: Array<{ itemType: 'menu' | 'special'; itemId: string; name: string; group: string; priceKes: number; available: boolean }> = [];
    for (const cat of MENU_CATEGORIES) {
      for (const dish of cat.items) {
        const live = menuStock[dish.id];
        items.push({
          itemType: 'menu',
          itemId: dish.id,
          name: dish.name,
          group: cat.label,
          priceKes: live?.priceKes ?? dish.priceValue,
          available: live ? live.isAvailable : true,
        });
      }
    }
    for (const sp of CHEFS_SPECIALS) {
      const live = specialStock[sp.id];
      const parsed = Number(sp.price.replace(/[^\d]/g, '')) || 0;
      items.push({
        itemType: 'special',
        itemId: sp.id,
        name: sp.name,
        group: `Chef's Special · ${sp.cuisineLabel}`,
        priceKes: live?.priceKes ?? parsed,
        available: live ? live.isAvailable : true,
      });
    }
    return items;
  }, [menuStock, specialStock]);

  if (!open) return null;

  const subtotal = bag.reduce((s, i) => s + i.unitPriceKes * i.quantity, 0);
  const count = bag.reduce((s, i) => s + i.quantity, 0);

  const addItem = (entry: (typeof catalog)[number]) => {
    setBag((prev) => {
      const idx = prev.findIndex((p) => p.itemType === entry.itemType && p.itemId === entry.itemId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          itemType: entry.itemType,
          itemId: entry.itemId,
          name: entry.name,
          unitPriceKes: entry.priceKes,
          quantity: 1,
        },
      ];
    });
  };

  const adjustQty = (itemType: 'menu' | 'special', itemId: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((p) =>
          p.itemType === itemType && p.itemId === itemId
            ? { ...p, quantity: p.quantity + delta }
            : p,
        )
        .filter((p) => p.quantity > 0),
    );
  };

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bag.length) {
      setError('Add at least one dish before placing your order.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const saved = await submitPublicOrder(
        {
          orderType,
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          tableCode: orderType === 'dine_in' ? tableCode : undefined,
          specialInstructions: specialInstructions || undefined,
          dietaryWarnings: dietaryWarnings || undefined,
          items: bag.map((b) => ({
            itemType: b.itemType,
            itemId: b.itemId,
            quantity: b.quantity,
          })),
        },
        idemKey,
      );
      setReceipt(saved);
      setBag([]);
      setIdemKey(createIdempotencyKey());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send your order right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#1f1713]/45 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        role="dialog"
        aria-label="Order online"
        className="relative z-10 w-full max-w-md bg-[#faf8f3] text-[#2b2622] h-full flex flex-col border-l border-[#2b2622]/12 shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-[#2b2622]/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl leading-none">Order online</h2>
            <p className="text-xs text-[#655e57] mt-1">
              Dine-in or takeaway · Pay on arrival or pickup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order drawer"
            className="p-2 rounded-lg hover:bg-[#efe8dc] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {receipt ? (
          <div className="flex-1 p-6 flex flex-col justify-center items-center text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-[#9a4f36]" />
            <div>
              <p className="text-xs uppercase tracking-widest text-[#9a4f36]">Order received</p>
              <h3 className="font-display text-3xl mt-1">{receipt.orderNumber}</h3>
              <p className="text-sm text-[#655e57] mt-2 max-w-xs">
                Sent directly to our kitchen queue. Payment status is{' '}
                <strong className="text-[#2b2622] uppercase">{receipt.paymentStatus}</strong> — settle
                by cash, M-Pesa, or card on pickup or at your table.
              </p>
            </div>
            <div className="w-full rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-4 text-sm flex justify-between tabular-nums">
              <span>Total due</span>
              <strong>KSh {receipt.totalKes.toLocaleString('en-KE')}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                onClose();
              }}
              className="px-6 py-2.5 rounded-lg bg-[#3b2c25] text-[#faf8f3] text-sm font-medium cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="px-5 pt-3 flex gap-2 border-b border-[#2b2622]/10 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('menu')}
                className={`flex-1 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                  activeTab === 'menu'
                    ? 'bg-[#3b2c25] text-[#faf8f3]'
                    : 'bg-[#f4f0e8] text-[#4f4740]'
                }`}
              >
                Add dishes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bag')}
                className={`flex-1 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'bag'
                    ? 'bg-[#3b2c25] text-[#faf8f3]'
                    : 'bg-[#f4f0e8] text-[#4f4740]'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Your order ({count})
              </button>
            </div>

            {activeTab === 'menu' ? (
              <div className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-[#2b2622]/8">
                {catalog.map((item) => (
                  <div
                    key={`${item.itemType}:${item.itemId}`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-[#9a4f36]">
                        {item.group}
                      </div>
                      <div className="text-sm font-medium truncate">{item.name}</div>
                      <div className="text-xs text-[#655e57] tabular-nums">
                        KSh {item.priceKes.toLocaleString('en-KE')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => addItem(item)}
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#2b2622]/15 bg-white text-xs font-medium hover:border-[#9a4f36] hover:text-[#9a4f36] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> {item.available ? 'Add' : 'Sold out'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <form onSubmit={submitOrder} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {error && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {error}
                  </div>
                )}

                {bag.length === 0 ? (
                  <p className="text-sm text-[#655e57] py-6 text-center">
                    Your order bag is empty. Switch to &ldquo;Add dishes&rdquo; to begin.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#2b2622]/10 border-b border-[#2b2622]/10 pb-3">
                    {bag.map((b) => (
                      <li
                        key={`${b.itemType}:${b.itemId}`}
                        className="py-2.5 flex items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{b.name}</div>
                          <div className="text-xs text-[#655e57] tabular-nums">
                            KSh {(b.unitPriceKes * b.quantity).toLocaleString('en-KE')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustQty(b.itemType, b.itemId, -1)}
                            className="w-7 h-7 rounded-md border border-[#2b2622]/15 flex items-center justify-center cursor-pointer"
                          >
                            {b.quantity === 1 ? (
                              <Trash2 className="w-3.5 h-3.5 text-rose-700" />
                            ) : (
                              <Minus className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className="w-5 text-center tabular-nums text-xs font-semibold">
                            {b.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustQty(b.itemType, b.itemId, 1)}
                            className="w-7 h-7 rounded-md border border-[#2b2622]/15 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {(['takeaway', 'dine_in'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setOrderType(t)}
                      className={`py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                        orderType === t
                          ? 'bg-[#3b2c25] text-[#faf8f3] border-[#3b2c25]'
                          : 'bg-white border-[#2b2622]/15 text-[#4f4740]'
                      }`}
                    >
                      {t === 'takeaway' ? 'Takeaway pickup' : 'Dine-in table'}
                    </button>
                  ))}
                </div>

                {orderType === 'dine_in' && (
                  <select
                    value={tableCode}
                    onChange={(e) => setTableCode(e.target.value)}
                    className="w-full rounded-lg border border-[#2b2622]/15 bg-white px-3 py-2 text-sm"
                  >
                    {['S1', 'S2', 'S3', 'S4', 'S5', 'C1', 'C2', 'C3', 'C4', 'V1', 'V2', 'V3'].map((code) => (
                      <option key={code} value={code}>Table {code}</option>
                    ))}
                  </select>
                )}

                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-lg border border-[#2b2622]/15 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (+254...)"
                  className="w-full rounded-lg border border-[#2b2622]/15 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="w-full rounded-lg border border-[#2b2622]/15 bg-white px-3 py-2 text-sm"
                />
                <input
                  value={dietaryWarnings}
                  onChange={(e) => setDietaryWarnings(e.target.value)}
                  placeholder="Allergies or dietary notes (optional)"
                  className="w-full rounded-lg border border-[#2b2622]/15 bg-white px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Kitchen instructions (optional)"
                  className="w-full rounded-lg border border-[#2b2622]/15 bg-white px-3 py-2 text-sm"
                />

                <div className="rounded-xl bg-[#f4f0e8] border border-[#2b2622]/10 p-3.5 text-xs space-y-1">
                  <div className="flex justify-between text-sm font-semibold tabular-nums">
                    <span>Estimated Total</span>
                    <span>KSh {subtotal.toLocaleString('en-KE')}</span>
                  </div>
                  <p className="text-[#655e57]">
                    No online charge is taken here. Your order is recorded as <strong>unpaid</strong> until confirmed at pickup or your table.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting || bag.length === 0}
                  className="w-full py-3 rounded-lg bg-[#3b2c25] text-[#faf8f3] text-sm font-medium hover:bg-[#9a4f36] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Sending order to kitchen…' : 'Place order (pay at venue)'}
                </button>
              </form>
            )}
          </>
        )}
      </aside>
    </div>
  );
};
