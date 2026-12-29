import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatKes, statusTone } from './types';

interface MenuItemRow {
  id: string;
  name: string;
  description: string;
  category: string;
  categoryLabel: string;
  priceKes: number;
  promoLabel: string | null;
  promoPriceKes: number | null;
  allergens: string[];
  imageUrl: string | null;
  isAvailable: boolean;
  isPublished: boolean;
}

interface SpecialRow {
  id: string;
  name: string;
  description: string;
  kitchen: string;
  kitchenLabel: string;
  priceKes: number;
  promoLabel: string | null;
  promoPriceKes: number | null;
  dailyPrepLimit: number;
  remainingPortions: number;
  isAvailable: boolean;
  isPublished: boolean;
}

export const MenuCmsView: React.FC<{
  mode: 'menu' | 'specials';
  canManage: boolean;
  canPublish: boolean;
}> = ({ mode, canManage, canPublish }) => {
  const [menuItems, setMenuItems] = useState<MenuItemRow[]>([]);
  const [specials, setSpecials] = useState<SpecialRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newItem, setNewItem] = useState({
    name: '',
    description: '',
    category: 'mains',
    priceKes: 1200,
    imageUrl: '',
    allergens: '',
    promoLabel: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/staff/menu');
      const json = (await res.json()) as { menuItems?: MenuItemRow[]; chefsSpecials?: SpecialRow[] };
      setMenuItems(json.menuItems ?? []);
      setSpecials(json.chefsSpecials ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patchMenu = async (id: string, body: Record<string, unknown>) => {
    await authFetch(`/api/staff/menu-cms/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    await load();
  };

  const patchSpecial = async (id: string, body: Record<string, unknown>) => {
    await authFetch(`/api/staff/specials-cms/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    await load();
  };

  const addMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/menu-cms', {
      method: 'POST',
      body: JSON.stringify({
        name: newItem.name,
        description: newItem.description,
        category: newItem.category,
        priceKes: newItem.priceKes,
        imageUrl: newItem.imageUrl || undefined,
        promoLabel: newItem.promoLabel || undefined,
        allergens: newItem.allergens
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        isPublished: canPublish,
      }),
    });
    setShowAdd(false);
    setNewItem({ name: '', description: '', category: 'mains', priceKes: 1200, imageUrl: '', allergens: '', promoLabel: '' });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">
            {mode === 'menu' ? 'Menu Management' : "Chef's Specials"}
          </h1>
          <p className="text-sm text-stone dark:text-stone-400">
            {mode === 'menu'
              ? 'Manage dishes, prices, promos, allergens, and live availability'
              : 'Control the 12 signature plates across four kitchens and daily prep portions'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="p-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-[#1c1815] cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {mode === 'menu' && canManage && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-espresso text-cream dark:bg-terracotta text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Dish
            </button>
          )}
        </div>
      </div>

      {showAdd && mode === 'menu' && (
        <form onSubmit={addMenu} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required placeholder="Dish name" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <select value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm">
            <option value="appetizers">Appetizers</option>
            <option value="mains">Main courses</option>
            <option value="desserts">Desserts</option>
            <option value="beverages">Beverages</option>
          </select>
          <input required type="number" min={0} placeholder="Price (KES)" value={newItem.priceKes} onChange={(e) => setNewItem({ ...newItem, priceKes: Number(e.target.value) })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums" />
          <input placeholder="Photo URL (https://...)" value={newItem.imageUrl} onChange={(e) => setNewItem({ ...newItem, imageUrl: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input placeholder="Allergens (comma-separated)" value={newItem.allergens} onChange={(e) => setNewItem({ ...newItem, allergens: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input placeholder="Promo label (e.g. Seasonal)" value={newItem.promoLabel} onChange={(e) => setNewItem({ ...newItem, promoLabel: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <input placeholder="Short description" value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} className="sm:col-span-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-4 py-2 cursor-pointer">Save Dish</button>
        </form>
      )}

      {mode === 'menu' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {menuItems.map((m) => (
            <div key={m.id} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-stone dark:text-stone-400">{m.categoryLabel}</div>
                  <div className="font-medium leading-snug">{m.name}</div>
                </div>
                <div className="text-sm font-semibold tabular-nums">{formatKes(m.priceKes)}</div>
              </div>
              <p className="text-xs text-stone dark:text-stone-400 line-clamp-2">{m.description}</p>
              <div className="flex flex-wrap gap-1.5 items-center pt-1">
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => void patchMenu(m.id, { isAvailable: !m.isAvailable })}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                    m.isAvailable ? statusTone('available') : statusTone('cancelled')
                  }`}
                >
                  {m.isAvailable ? 'Available' : 'Sold out'}
                </button>
                {canPublish && (
                  <button
                    type="button"
                    onClick={() => void patchMenu(m.id, { isPublished: !m.isPublished })}
                    className="px-2.5 py-1 rounded-full text-[11px] border border-ink/15 dark:border-stone-700 cursor-pointer"
                  >
                    {m.isPublished ? 'Published' : 'Draft'}
                  </button>
                )}
                {canPublish && (
                  <button
                    type="button"
                    onClick={async () => { await authFetch(`/api/staff/menu-cms/${encodeURIComponent(m.id)}`, { method: 'DELETE' }); await load(); }}
                    className="ml-auto text-rose-600 p-1 cursor-pointer"
                    title="Delete dish"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {specials.map((s) => (
            <div key={s.id} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-terracotta">{s.kitchenLabel}</div>
                  <div className="font-medium leading-snug">{s.name}</div>
                </div>
                <div className="text-sm font-semibold tabular-nums">{formatKes(s.priceKes)}</div>
              </div>
              <p className="text-xs text-stone dark:text-stone-400 line-clamp-2">{s.description}</p>
              <div className="flex items-center justify-between gap-2 text-xs pt-1">
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => void patchSpecial(s.id, { isAvailable: !s.isAvailable })}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                    s.isAvailable ? statusTone('available') : statusTone('cancelled')
                  }`}
                >
                  {s.isAvailable ? 'Available' : 'Sold out'}
                </button>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <span className="text-stone dark:text-stone-400">Left:</span>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => void patchSpecial(s.id, { remainingPortions: Math.max(0, s.remainingPortions - 1) })}
                    className="w-6 h-6 rounded border border-ink/15 dark:border-stone-700 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-6 text-center font-semibold">{s.remainingPortions}</span>
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => void patchSpecial(s.id, { remainingPortions: s.remainingPortions + 1, isAvailable: true })}
                    className="w-6 h-6 rounded border border-ink/15 dark:border-stone-700 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const InventoryView: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const [data, setData] = useState<{
    ingredients: Array<{
      id: number;
      name: string;
      category: string;
      quantity: number;
      unit: string;
      minThreshold: number;
      unitCostKes: number;
      expiryDate: string | null;
      isLowStock: boolean;
      isExpiringSoon: boolean;
    }>;
    suppliers: Array<{ id: number; name: string; phone: string | null; category: string }>;
    movements: Array<{ id: number; ingredientId: number; movementType: string; quantityDelta: number; balanceAfter: number; reason: string | null; createdAt: string }>;
  }>({ ingredients: [], suppliers: [], movements: [] });
  const [tab, setTab] = useState<'stock' | 'suppliers' | 'movements'>('stock');
  const [ingForm, setIngForm] = useState({ name: '', category: 'Produce', quantity: 10, unit: 'kg', minThreshold: 3, unitCostKes: 0, expiryDate: '' });
  const [supForm, setSupForm] = useState({ name: '', phone: '', category: 'Fresh Produce' });

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/inventory');
    const json = (await res.json()) as typeof data;
    setData({
      ingredients: json.ingredients ?? [],
      suppliers: json.suppliers ?? [],
      movements: json.movements ?? [],
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/inventory/ingredients', { method: 'POST', body: JSON.stringify(ingForm) });
    setIngForm({ name: '', category: 'Produce', quantity: 10, unit: 'kg', minThreshold: 3, unitCostKes: 0, expiryDate: '' });
    await load();
  };

  const addSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await authFetch('/api/staff/inventory/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
    setSupForm({ name: '', phone: '', category: 'Fresh Produce' });
    await load();
  };

  const logMove = async (ingredientId: number, movementType: 'restock' | 'waste', quantity: number) => {
    await authFetch('/api/staff/inventory/movements', {
      method: 'POST',
      body: JSON.stringify({ ingredientId, movementType, quantity, reason: `Quick ${movementType} entry` }),
    });
    await load();
  };

  const lowCount = data.ingredients.filter((i) => i.isLowStock).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Inventory &amp; Stock</h1>
          <p className="text-sm text-stone dark:text-stone-400">
            Track ingredients, suppliers, expiry alerts, waste, and automatic order deductions
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['stock', 'suppliers', 'movements'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
                tab === t
                  ? 'bg-espresso text-cream border-espresso dark:bg-terracotta dark:border-terracotta'
                  : 'border-ink/10 dark:border-stone-700 bg-white dark:bg-[#1c1815]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {lowCount > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-4 py-2.5 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {lowCount} ingredient(s) are at or below reorder threshold.
        </div>
      )}

      {tab === 'stock' && (
        <div className="space-y-4">
          {canManage && (
            <form onSubmit={addIngredient} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <input required placeholder="Ingredient name" value={ingForm.name} onChange={(e) => setIngForm({ ...ingForm, name: e.target.value })} className="sm:col-span-2 rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
              <input type="number" step="0.1" placeholder="Qty" value={ingForm.quantity} onChange={(e) => setIngForm({ ...ingForm, quantity: Number(e.target.value) })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm tabular-nums" />
              <input placeholder="Unit (kg, L, pcs)" value={ingForm.unit} onChange={(e) => setIngForm({ ...ingForm, unit: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
              <input type="date" value={ingForm.expiryDate} onChange={(e) => setIngForm({ ...ingForm, expiryDate: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-3 py-2 cursor-pointer">Add Item</button>
            </form>
          )}
          <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] overflow-x-auto">
            <table className="w-full text-sm min-w-[620px]">
              <thead className="border-b border-ink/10 dark:border-stone-800 text-xs uppercase tracking-wider text-stone dark:text-stone-400">
                <tr>
                  <th className="text-left px-4 py-3">Ingredient</th>
                  <th className="text-right px-4 py-3">On Hand</th>
                  <th className="text-right px-4 py-3">Threshold</th>
                  <th className="text-left px-4 py-3">Expiry</th>
                  {canManage && <th className="text-right px-4 py-3">Quick Log</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5 dark:divide-stone-800">
                {data.ingredients.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-stone dark:text-stone-400">No ingredients tracked yet. Add stock items above.</td></tr>
                ) : data.ingredients.map((i) => (
                  <tr key={i.id}>
                    <td className="px-4 py-3 font-medium">
                      {i.name}
                      {i.isLowStock && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">LOW</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{i.quantity} {i.unit}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-stone dark:text-stone-400">{i.minThreshold} {i.unit}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{i.expiryDate ?? '—'}</td>
                    {canManage && (
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button type="button" onClick={() => void logMove(i.id, 'restock', 5)} className="px-2 py-1 rounded bg-emerald-700 text-white text-[11px] cursor-pointer">+5</button>
                        <button type="button" onClick={() => void logMove(i.id, 'waste', 1)} className="px-2 py-1 rounded border border-rose-200 text-rose-700 dark:border-rose-800 dark:text-rose-300 text-[11px] cursor-pointer">−1 Waste</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          {canManage && (
            <form onSubmit={addSupplier} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input required placeholder="Supplier name" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
              <input placeholder="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
              <input placeholder="Category" value={supForm.category} onChange={(e) => setSupForm({ ...supForm, category: e.target.value })} className="rounded-lg border border-ink/15 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-lg bg-espresso text-cream dark:bg-terracotta text-sm font-medium px-3 py-2 cursor-pointer">Save Supplier</button>
            </form>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.suppliers.map((s) => (
              <div key={s.id} className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] p-4">
                <div className="font-medium">{s.name}</div>
                <div className="text-xs text-stone dark:text-stone-400">{s.category} · {s.phone || 'No phone'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-xl border border-ink/10 dark:border-stone-800 bg-white dark:bg-[#1c1815] divide-y divide-ink/5 dark:divide-stone-800">
          {data.movements.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone">No stock movements logged yet.</div>
          ) : data.movements.map((m) => (
            <div key={m.id} className="px-4 py-3 flex items-center justify-between text-xs gap-3">
              <div>
                <span className="font-medium capitalize">{m.movementType.replace('_', ' ')}</span>
                {m.reason && <span className="text-stone dark:text-stone-400"> · {m.reason}</span>}
              </div>
              <div className="tabular-nums font-medium">
                {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta} → {m.balanceAfter}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
