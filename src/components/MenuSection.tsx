import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LayoutGrid, List, Orbit, Plus, Search, X } from 'lucide-react';
import {
  MENU_CATEGORIES,
  type DishItem,
  type MenuCategoryId,
} from '../data/restaurant';
import { DishImage } from './DishImage';
import { Reveal } from './Reveal';
import { SectionHeader } from './SectionHeader';
import { SphericalMenu } from './SphericalMenu';
import { TiltCard } from './TiltCard';
import type { LiveMenuStock } from '../lib/api';

gsap.registerPlugin(ScrollTrigger);

type SortOption = 'featured' | 'price-asc' | 'price-desc';
type ViewMode = 'orbit' | 'grid' | 'list';

interface MenuSectionProps {
  onSelectDish: (dish: DishItem) => void;
  onAddDishNote: (dishName: string) => void;
  notedDishes: string[];
  menuStock?: Record<string, LiveMenuStock>;
}

export function MenuSection({
  onSelectDish,
  onAddDishNote,
  notedDishes,
  menuStock,
}: MenuSectionProps) {
  const [activeCategory, setActiveCategory] = useState<MenuCategoryId>(
    'appetizers',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryOnly, setDietaryOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [viewMode, setViewMode] = useState<ViewMode>('orbit');

  const sectionRef = useRef<HTMLElement>(null);
  const assemblyRef = useRef(1);
  const disperseRef = useRef(0);

  // Scroll-driven sphere formation on entry & graceful dispersion on exit
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      assemblyRef.current = 0;
      disperseRef.current = 0;

      const enterTrigger = ScrollTrigger.create({
        trigger: section,
        start: 'top 95%',
        end: 'top 25%',
        scrub: true,
        onUpdate: (self) => {
          assemblyRef.current = self.progress;
        },
        onLeave: () => {
          assemblyRef.current = 1;
        },
        onEnterBack: (self) => {
          assemblyRef.current = self.progress;
        },
      });

      const exitTrigger = ScrollTrigger.create({
        trigger: section,
        start: 'bottom 78%',
        end: 'bottom 12%',
        scrub: true,
        onUpdate: (self) => {
          disperseRef.current = self.progress;
        },
        onLeaveBack: () => {
          disperseRef.current = 0;
        },
      });

      // Ensure sphere starts formed if page loads already scrolled past top
      if (section.getBoundingClientRect().top < window.innerHeight * 0.35) {
        assemblyRef.current = 1;
      }

      return () => {
        enterTrigger.kill();
        exitTrigger.kill();
        assemblyRef.current = 1;
        disperseRef.current = 0;
      };
    });

    return () => mm.revert();
  }, []);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0 || dietaryOnly;
  const effectiveView: ViewMode = isSearching
    ? viewMode === 'orbit'
      ? 'grid'
      : viewMode
    : viewMode;

  const sortDishes = (items: DishItem[]) => {
    if (sortBy === 'price-asc') {
      return [...items].sort((a, b) => a.priceValue - b.priceValue);
    }
    if (sortBy === 'price-desc') {
      return [...items].sort((a, b) => b.priceValue - a.priceValue);
    }
    return items;
  };

  const activeCategoryObj = useMemo(
    () =>
      MENU_CATEGORIES.find((cat) => cat.id === activeCategory) ??
      MENU_CATEGORIES[0],
    [activeCategory],
  );

  const groups = useMemo(() => {
    const categoriesToScan = isSearching
      ? MENU_CATEGORIES
      : effectiveView === 'orbit'
        ? [activeCategoryObj]
        : MENU_CATEGORIES;

    return categoriesToScan
      .map((cat) => {
        const filtered = cat.items.filter((dish) => {
          if (dietaryOnly && !dish.dietary) return false;
          if (!trimmedQuery) return true;
          return (
            dish.name.toLowerCase().includes(trimmedQuery) ||
            dish.description.toLowerCase().includes(trimmedQuery) ||
            dish.categoryLabel.toLowerCase().includes(trimmedQuery)
          );
        });
        return {
          ...cat,
          items: sortDishes(filtered),
        };
      })
      .filter((cat) => cat.items.length > 0);
  }, [activeCategoryObj, dietaryOnly, effectiveView, isSearching, sortBy, trimmedQuery]);

  const totalCount = groups.reduce((acc, g) => acc + g.items.length, 0);
  const animationKey = `${activeCategory}-${searchQuery}-${dietaryOnly}-${sortBy}-${effectiveView}`;

  const renderDishCard = (dish: DishItem, index: number) => {
    const isNoted = notedDishes.includes(dish.name);
    return (
      <TiltCard
        key={dish.id}
        maxTilt={6}
        className="animate-item-in rounded-xl"
      >
        <article
          style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
          className="group flex h-full flex-col rounded-xl border border-[#2b2622]/10 bg-white p-3 pb-5 transition-[border-color,box-shadow] duration-300 hover:border-[#9a4f36]/40 hover:shadow-[0_20px_42px_-16px_rgba(43,38,34,0.16)]"
        >
          <button
            type="button"
            data-cursor="view"
            onClick={() => onSelectDish(dish)}
            className="block w-full overflow-hidden rounded-lg text-left focus-visible:outline-offset-4"
          >
            <DishImage
              src={dish.image}
              alt={dish.alt}
              fallbackTitle={dish.name}
              className="aspect-[4/3] w-full rounded-lg"
            />
          </button>

          <div className="mt-4 flex flex-1 flex-col px-1.5">
            <div className="flex items-start justify-between gap-4">
              <button
                type="button"
                onClick={() => onSelectDish(dish)}
                className="text-left"
              >
                <h4 className="font-display text-[1.2rem] font-medium leading-snug text-[#2b2622] transition-colors group-hover:text-[#9a4f36]">
                  {dish.name}
                </h4>
              </button>
              <span className="tabular-nums pt-0.5 text-[15px] font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
                {dish.price}
              </span>
            </div>

            <p className="mt-1.5 flex-1 text-[14.5px] leading-relaxed text-[#655e57]">
              {dish.description}
            </p>

            <div className="mt-3.5 flex items-center justify-between gap-3 text-xs text-[#8d847c]">
              <span className="truncate">
                {dish.categoryLabel}
                {dish.dietary ? ` · ${dish.dietary}` : ''}
                {menuStock?.[dish.id] && !menuStock[dish.id].isAvailable ? ' · Sold out' : ''}
              </span>
              <button
                type="button"
                onClick={() => onAddDishNote(dish.name)}
                className={`inline-flex min-h-[32px] items-center gap-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isNoted
                    ? 'text-[#9a4f36]'
                    : 'text-[#2b2622] hover:text-[#9a4f36]'
                }`}
              >
                {isNoted ? (
                  'Noted for table'
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Note for table
                  </>
                )}
              </button>
            </div>
          </div>
        </article>
      </TiltCard>
    );
  };

  const renderDishRow = (dish: DishItem, index: number) => {
    const isNoted = notedDishes.includes(dish.name);
    return (
      <article
        key={dish.id}
        style={{ animationDelay: `${Math.min(index * 30, 210)}ms` }}
        className="animate-item-in group flex flex-col justify-between gap-3 border-b border-[#2b2622]/10 py-4 transition-colors hover:bg-[#f4f0e8]/70 sm:flex-row sm:items-center sm:px-3"
      >
        <button
          type="button"
          data-cursor="view"
          onClick={() => onSelectDish(dish)}
          className="flex min-w-0 flex-1 items-center gap-4 text-left"
        >
          <DishImage
            src={dish.image}
            alt={dish.alt}
            fallbackTitle={dish.name}
            className="h-14 w-16 shrink-0 rounded-md"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h4 className="font-display text-[1.1rem] font-medium text-[#2b2622] transition-colors group-hover:text-[#9a4f36]">
                {dish.name}
              </h4>
              {dish.dietary && (
                <span className="text-xs text-[#8d847c]">{dish.dietary}</span>
              )}
            </div>
            <p className="mt-0.5 truncate text-sm text-[#655e57]">
              {dish.description}
            </p>
          </div>
        </button>

        <div className="flex items-center justify-between gap-5 pl-20 sm:justify-end sm:pl-0">
          <span className="tabular-nums text-[15px] font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
            {dish.price}
          </span>
          <button
            type="button"
            onClick={() => onAddDishNote(dish.name)}
            className={`inline-flex min-h-[34px] items-center gap-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isNoted
                ? 'text-[#9a4f36]'
                : 'text-[#2b2622] hover:text-[#9a4f36]'
            }`}
          >
            {isNoted ? (
              'Noted'
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Note
              </>
            )}
          </button>
        </div>
      </article>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="menu"
      className="gsap-section-curve relative overflow-hidden border-t border-[#2b2622]/10 bg-[#faf8f3] py-20 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[-10%] top-[12%] h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(233,218,206,0.58)_0%,rgba(233,218,206,0)_70%)]"
      />

      <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          kicker="Made fresh for you"
          title={
            <>
              Explore our <em className="italic text-[#9a4f36]">menu.</em>
            </>
          }
          aside="Rotate through each course in 3D orbit, or switch to the full grid or printed list view."
        />

        {/* Organized toolbar */}
        <Reveal delay={80} className="mt-10 border-b border-[#2b2622]/10 pb-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Show menu category"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
            >
              {MENU_CATEGORIES.map((category) => {
                const isActive = !isSearching && activeCategory === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setSearchQuery('');
                      setDietaryOnly(false);
                      setActiveCategory(category.id);
                    }}
                    className={`min-h-[40px] rounded-md px-4 py-2 text-sm font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#3b2c25] text-[#faf8f3] shadow-sm'
                        : 'bg-[#f4f0e8] text-[#4f4740] hover:bg-[#e9e4da] hover:text-[#2b2622]'
                    }`}
                  >
                    <span className="mr-1.5 tabular-nums text-[11px] opacity-65">
                      {category.index}
                    </span>
                    {category.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative flex min-w-[180px] flex-1 items-center sm:w-52 sm:flex-none">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-[#8d847c]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search dishes..."
                  aria-label="Search menu dishes"
                  className="min-h-[40px] w-full rounded-md border border-[#2b2622]/15 bg-white pl-9 pr-9 text-sm text-[#2b2622] placeholder:text-[#8d847c] transition-colors focus:border-[#9a4f36] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 flex h-7 w-7 items-center justify-center rounded text-[#655e57] hover:bg-[#f4f0e8] hover:text-[#2b2622]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>

              <button
                type="button"
                aria-pressed={dietaryOnly}
                onClick={() => setDietaryOnly((prev) => !prev)}
                className={`min-h-[40px] rounded-md border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  dietaryOnly
                    ? 'border-[#9a4f36] bg-[#9a4f36] text-[#faf8f3]'
                    : 'border-[#2b2622]/15 bg-white text-[#4f4740] hover:border-[#9a4f36] hover:text-[#2b2622]'
                }`}
              >
                Vegetarian &amp; light
              </button>

              {effectiveView !== 'orbit' && (
                <select
                  aria-label="Sort dishes"
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(event.target.value as SortOption)
                  }
                  className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm text-[#2b2622] transition-colors focus:border-[#9a4f36] focus:outline-none"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price-asc">Price: Low to high</option>
                  <option value="price-desc">Price: High to low</option>
                </select>
              )}

              <div
                role="group"
                aria-label="Menu view layout"
                className="inline-flex items-center rounded-md border border-[#2b2622]/15 bg-white p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={effectiveView === 'orbit'}
                  aria-label="3D floating orbit view"
                  title="3D Orbit"
                  onClick={() => {
                    setSearchQuery('');
                    setDietaryOnly(false);
                    setViewMode('orbit');
                  }}
                  className={`flex h-9 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors ${
                    effectiveView === 'orbit'
                      ? 'bg-[#3b2c25] text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <Orbit className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">3D</span>
                </button>
                <button
                  type="button"
                  aria-pressed={effectiveView === 'grid'}
                  aria-label="Card grid view"
                  title="Grid view"
                  onClick={() => setViewMode('grid')}
                  className={`flex h-9 w-9 items-center justify-center rounded transition-colors ${
                    effectiveView === 'grid'
                      ? 'bg-[#3b2c25] text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-pressed={effectiveView === 'list'}
                  aria-label="Compact list view"
                  title="List view"
                  onClick={() => setViewMode('list')}
                  className={`flex h-9 w-9 items-center justify-center rounded transition-colors ${
                    effectiveView === 'list'
                      ? 'bg-[#3b2c25] text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-4 text-xs text-[#655e57]">
            <span className="tabular-nums">
              {effectiveView === 'orbit'
                ? `${activeCategoryObj.index}. ${activeCategoryObj.label} · ${activeCategoryObj.subtitle} (${activeCategoryObj.items.length} dishes)`
                : `Showing ${totalCount} ${totalCount === 1 ? 'dish' : 'dishes'}${isSearching ? ' matching your filters' : ' across all categories'}`}
            </span>
            {(isSearching || sortBy !== 'featured') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDietaryOnly(false);
                  setSortBy('featured');
                }}
                className="font-medium text-[#9a4f36] hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        </Reveal>

        {effectiveView === 'orbit' ? (
          <div key="view-orbit" className="animate-view-swap mt-6">
            <SphericalMenu
              items={activeCategoryObj.items}
              categoryKey={activeCategoryObj.id}
              onSelectDish={onSelectDish}
              onAddDishNote={onAddDishNote}
              notedDishes={notedDishes}
              assemblyRef={assemblyRef}
              disperseRef={disperseRef}
            />
          </div>
        ) : groups.length === 0 ? (
          <div className="animate-view-swap mt-10 rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] px-6 py-12 text-center">
            <p className="font-display text-xl text-[#2b2622]">
              No dishes matched your filter.
            </p>
            <p className="mt-1.5 text-sm text-[#655e57]">
              Try another keyword or clear your filters to browse the full menu.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDietaryOnly(false);
                setSortBy('featured');
                setActiveCategory('appetizers');
              }}
              className="mt-5 inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#3b2c25] px-4 py-2 text-sm font-medium text-[#faf8f3] transition-colors hover:bg-[#9a4f36]"
            >
              Reset menu filters
            </button>
          </div>
        ) : (
          <div key={animationKey} className="animate-view-swap mt-10 space-y-14">
            {groups.map((group) => (
              <div key={group.id}>
                <div className="flex items-baseline justify-between gap-4 border-b border-[#2b2622]/10 pb-3">
                  <div>
                    <div className="flex items-baseline gap-3">
                      <h3 className="font-display text-2xl font-medium text-[#2b2622] sm:text-[1.7rem]">
                        {group.index}. {group.label}
                      </h3>
                      <span className="tabular-nums text-xs text-[#9a4f36]">
                        {group.items.length}{' '}
                        {group.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-[#655e57]">
                      {group.subtitle}
                    </p>
                  </div>
                </div>

                {effectiveView === 'grid' ? (
                  <div className="mt-7 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((dish, idx) => renderDishCard(dish, idx))}
                  </div>
                ) : (
                  <div className="mt-2">
                    {group.items.map((dish, idx) => renderDishRow(dish, idx))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
