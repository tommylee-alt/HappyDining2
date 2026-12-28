import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Maximize2,
  Plus,
} from 'lucide-react';
import {
  CHEFS_SPECIALS,
  type CuisineFilter,
  type SpecialItem,
} from '../data/restaurant';
import { DishImage } from './DishImage';
import { MagneticButton } from './MagneticButton';
import { Reveal } from './Reveal';
import { SectionHeader } from './SectionHeader';
import { TiltCard } from './TiltCard';

type SortOption = 'featured' | 'price-asc' | 'price-desc';
type ViewMode = 'showcase' | 'grid';

const CUISINE_FILTERS: {
  id: CuisineFilter;
  index: string;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'all',
    index: '00',
    label: 'All',
    subtitle: 'Eight chef-selected plates across four kitchens',
  },
  {
    id: 'italian',
    index: '01',
    label: 'Italian',
    subtitle: 'Creamy arborio rice, wild mushrooms, and crisp hand-stretched bases',
  },
  {
    id: 'japanese',
    index: '02',
    label: 'Japanese',
    subtitle: 'Savoury broths, citrus glazes, and toasted sesame',
  },
  {
    id: 'mediterranean',
    index: '03',
    label: 'Mediterranean',
    subtitle: 'Bright lemon, roasted herbs, and crisp village greens',
  },
  {
    id: 'kenyan',
    index: '04',
    label: 'Kenyan',
    subtitle: 'Charcoal-grilled classics and Swahili coconut spice',
  },
];

function parsePrice(price: string): number {
  return Number(price.replace(/[^\d.]/g, '')) || 0;
}

interface SpecialsSectionProps {
  onAddDishNote: (dishName: string) => void;
  notedDishes: string[];
  onInspectSpecial: (special: SpecialItem) => void;
}

export function SpecialsSection({
  onAddDishNote,
  notedDishes,
  onInspectSpecial,
}: SpecialsSectionProps) {
  const [filter, setFilter] = useState<CuisineFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [viewMode, setViewMode] = useState<ViewMode>('showcase');
  const [activeIndex, setActiveIndex] = useState(0);

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const stageImgRef = useRef<HTMLDivElement>(null);
  const mobileStripRef = useRef<HTMLDivElement>(null);
  const pointerRaf = useRef<number>(0);
  const targetOffset = useRef({ x: 0, y: 0 });
  const currentOffset = useRef({ x: 0, y: 0 });

  const filtered = useMemo(() => {
    const base =
      filter === 'all'
        ? CHEFS_SPECIALS
        : CHEFS_SPECIALS.filter((item) => item.cuisine === filter);

    if (sortBy === 'price-asc') {
      return [...base].sort((a, b) => parsePrice(a.price) - parsePrice(b.price));
    }
    if (sortBy === 'price-desc') {
      return [...base].sort((a, b) => parsePrice(b.price) - parsePrice(a.price));
    }
    return base;
  }, [filter, sortBy]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));
  const activeSpecial = filtered[safeIndex] ?? CHEFS_SPECIALS[0];
  const activeFilterMeta =
    CUISINE_FILTERS.find((item) => item.id === filter) ?? CUISINE_FILTERS[0];
  const isActiveNoted = notedDishes.includes(activeSpecial.name);

  const handleFilterChange = (next: CuisineFilter) => {
    setFilter(next);
    setActiveIndex(0);
    mobileStripRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
  };

  const stepActive = (dir: -1 | 1) => {
    if (filtered.length === 0) return;
    setActiveIndex((prev) => (prev + dir + filtered.length) % filtered.length);
  };

  // Subtle cursor-responsive image shift inside the spotlight frame
  useEffect(() => {
    if (viewMode !== 'showcase') return;
    const canTrack =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine) and (hover: hover)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canTrack) return;

    const frame = stageWrapRef.current;
    if (!frame) return;

    const tick = () => {
      currentOffset.current.x +=
        (targetOffset.current.x - currentOffset.current.x) * 0.1;
      currentOffset.current.y +=
        (targetOffset.current.y - currentOffset.current.y) * 0.1;

      if (stageImgRef.current) {
        stageImgRef.current.style.transform = `translate3d(${currentOffset.current.x.toFixed(1)}px, ${currentOffset.current.y.toFixed(1)}px, 0) scale(1.05)`;
      }

      const settled =
        Math.abs(targetOffset.current.x - currentOffset.current.x) < 0.08 &&
        Math.abs(targetOffset.current.y - currentOffset.current.y) < 0.08;
      pointerRaf.current = settled ? 0 : window.requestAnimationFrame(tick);
    };

    const onMove = (event: MouseEvent) => {
      const rect = frame.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      targetOffset.current.x = nx * -16;
      targetOffset.current.y = ny * -10;
      if (!pointerRaf.current) {
        pointerRaf.current = window.requestAnimationFrame(tick);
      }
    };

    const onLeave = () => {
      targetOffset.current.x = 0;
      targetOffset.current.y = 0;
      if (!pointerRaf.current) {
        pointerRaf.current = window.requestAnimationFrame(tick);
      }
    };

    frame.addEventListener('mousemove', onMove, { passive: true });
    frame.addEventListener('mouseleave', onLeave);
    return () => {
      frame.removeEventListener('mousemove', onMove);
      frame.removeEventListener('mouseleave', onLeave);
      if (pointerRaf.current) window.cancelAnimationFrame(pointerRaf.current);
    };
  }, [viewMode, activeSpecial.id]);

  return (
    <section
      id="specials"
      className="gsap-section-curve relative overflow-hidden border-t border-[#2b2622]/10 bg-[#f4f0e8] py-20 text-[#2b2622] lg:py-28"
    >
      {/* Subtle scroll-linked horizontal editorial motif behind header */}
      <div
        aria-hidden="true"
        data-motion-drift-x="46"
        className="pointer-events-none select-none absolute -top-6 right-[6%] font-display text-[clamp(4.5rem,11vw,9.5rem)] italic leading-none text-[#2b2622]/[0.035] will-change-transform"
      >
        Chef&apos;s Table
      </div>

      <div className="relative z-10 mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          kicker="Chef's curated plates"
          title={
            <>
              Chef&apos;s <em className="italic text-[#9a4f36]">specials.</em>
            </>
          }
          aside="Browse our numbered tasting index for a closer look at each signature plate, or switch to the gallery grid."
        />

        {/* Cohesive toolbar matching MenuSection */}
        <Reveal delay={80} className="mt-10 border-b border-[#2b2622]/10 pb-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter chef's specials by cuisine"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
            >
              {CUISINE_FILTERS.map((option) => {
                const isActive = filter === option.id;
                const count =
                  option.id === 'all'
                    ? CHEFS_SPECIALS.length
                    : CHEFS_SPECIALS.filter((s) => s.cuisine === option.id)
                        .length;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleFilterChange(option.id)}
                    className={`min-h-[40px] rounded-md px-4 py-2 text-sm font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#3b2c25] text-[#faf8f3] shadow-sm'
                        : 'border border-[#2b2622]/12 bg-white text-[#4f4740] hover:border-[#9a4f36]/45 hover:text-[#2b2622]'
                    }`}
                  >
                    {option.label}
                    <span
                      className={`ml-1.5 tabular-nums text-[11px] ${
                        isActive ? 'text-[#e5a88d]' : 'text-[#8d847c]'
                      }`}
                    >
                      {String(count).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Sort chef's specials"
                value={sortBy}
                onChange={(event) => {
                  setSortBy(event.target.value as SortOption);
                  setActiveIndex(0);
                }}
                className="min-h-[40px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm text-[#2b2622] transition-colors focus:border-[#9a4f36] focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to high</option>
                <option value="price-desc">Price: High to low</option>
              </select>

              <div
                role="group"
                aria-label="Chef's specials view layout"
                className="inline-flex items-center rounded-md border border-[#2b2622]/15 bg-white p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'showcase'}
                  aria-label="Tasting index showcase view"
                  title="Tasting Showcase"
                  onClick={() => setViewMode('showcase')}
                  className={`flex h-9 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors ${
                    viewMode === 'showcase'
                      ? 'bg-[#3b2c25] text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Showcase</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'grid'}
                  aria-label="Gallery grid view"
                  title="Grid view"
                  onClick={() => setViewMode('grid')}
                  className={`flex h-9 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[#3b2c25] text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Grid</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-4 text-xs text-[#655e57]">
            <span className="tabular-nums">
              {activeFilterMeta.label === 'All'
                ? `${filtered.length} signature plates · ${activeFilterMeta.subtitle}`
                : `${activeFilterMeta.index}. ${activeFilterMeta.label} · ${activeFilterMeta.subtitle} (${filtered.length} ${filtered.length === 1 ? 'plate' : 'plates'})`}
            </span>
            {(filter !== 'all' || sortBy !== 'featured') && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSortBy('featured');
                  setActiveIndex(0);
                }}
                className="font-medium text-[#9a4f36] hover:underline whitespace-nowrap shrink-0"
              >
                Reset filters
              </button>
            )}
          </div>
        </Reveal>

        {viewMode === 'showcase' ? (
          <div
            key="specials-showcase"
            className="animate-view-swap mt-9 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10"
          >
            {/* Framed Editorial Spotlight (ordered first on mobile, right on desktop) */}
            <div
              key={activeSpecial.id}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  stepActive(1);
                } else if (
                  event.key === 'ArrowLeft' ||
                  event.key === 'ArrowUp'
                ) {
                  event.preventDefault();
                  stepActive(-1);
                }
              }}
              className="animate-item-in order-1 overflow-hidden rounded-2xl border border-[#2b2622]/10 bg-white shadow-[0_24px_54px_-22px_rgba(43,38,34,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] lg:order-2 lg:col-span-7"
            >
              <div
                ref={stageWrapRef}
                data-cursor="view"
                onClick={() => onInspectSpecial(activeSpecial)}
                className="group relative cursor-pointer overflow-hidden bg-[#e9e4da]"
              >
                <div
                  ref={stageImgRef}
                  className="h-full w-full will-change-transform"
                >
                  <DishImage
                    src={activeSpecial.image}
                    alt={activeSpecial.alt}
                    fallbackTitle={activeSpecial.name}
                    className="aspect-[16/10] w-full sm:aspect-[16/9]"
                    loading="lazy"
                  />
                </div>
              </div>

              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-medium tracking-wide text-[#9a4f36]">
                    {activeSpecial.cuisineLabel} kitchen
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="mr-1 tabular-nums text-xs text-[#8d847c]">
                      {String(safeIndex + 1).padStart(2, '0')} /{' '}
                      {String(filtered.length).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepActive(-1)}
                      aria-label="Previous chef's special"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2b2622]/15 text-[#2b2622] transition-colors hover:border-[#3b2c25] hover:bg-[#3b2c25] hover:text-[#faf8f3]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepActive(1)}
                      aria-label="Next chef's special"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2b2622]/15 text-[#2b2622] transition-colors hover:border-[#3b2c25] hover:bg-[#3b2c25] hover:text-[#faf8f3]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <h3 className="font-display text-[clamp(1.7rem,2.7vw,2.35rem)] font-medium leading-[1.12] tracking-tight text-[#2b2622] text-balance">
                    {activeSpecial.name}
                  </h3>
                  <span className="tabular-nums text-xl font-semibold text-[#9a4f36] whitespace-nowrap shrink-0 sm:text-2xl">
                    {activeSpecial.price}
                  </span>
                </div>

                <p className="mt-3 max-w-xl text-[15px] leading-[1.7] text-[#655e57]">
                  {activeSpecial.description}
                </p>

                <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-[#2b2622]/10 pt-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <MagneticButton strength={0.2}>
                      <button
                        type="button"
                        onClick={() => onAddDishNote(activeSpecial.name)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 ${
                          isActiveNoted
                            ? 'bg-[#9a4f36] text-[#faf8f3]'
                            : 'bg-[#3b2c25] text-[#faf8f3] hover:bg-[#9a4f36]'
                        }`}
                      >
                        {isActiveNoted ? (
                          <>
                            <Check className="h-4 w-4" strokeWidth={2.3} />
                            Noted for reservation
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4" />
                            Note for reservation
                          </>
                        )}
                      </button>
                    </MagneticButton>

                    <button
                      type="button"
                      onClick={() => onInspectSpecial(activeSpecial)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#2b2622]/18 px-4 py-2.5 text-sm font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36] whitespace-nowrap shrink-0"
                    >
                      <Maximize2 className="h-4 w-4" aria-hidden="true" />
                      Full view
                    </button>
                  </div>

                  <p className="text-xs text-[#8d847c]">
                    Estimated price — confirm availability with our team.
                  </p>
                </div>
              </div>
            </div>

            {/* Numbered Tasting Index — vertical editorial ledger on desktop */}
            <div className="order-2 lg:order-1 lg:col-span-5">
              {/* Desktop ledger */}
              <div
                role="listbox"
                aria-label="Chef's specials tasting index"
                className="hidden divide-y divide-[#2b2622]/10 border-y border-[#2b2622]/10 lg:block"
              >
                {filtered.map((special, index) => {
                  const isSelected = index === safeIndex;
                  const isNoted = notedDishes.includes(special.name);
                  return (
                    <button
                      key={special.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => setActiveIndex(index)}
                      className={`group relative flex w-full items-start gap-4 px-4 py-4 text-left transition-colors duration-200 ${
                        isSelected
                          ? 'bg-[#faf8f3]'
                          : 'hover:bg-[#faf8f3]/60'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute inset-y-0 left-0 w-[2px] transition-opacity duration-200 ${
                          isSelected
                            ? 'bg-[#9a4f36] opacity-100'
                            : 'bg-[#9a4f36]/40 opacity-0 group-hover:opacity-100'
                        }`}
                      />
                      <span
                        className={`tabular-nums pt-0.5 text-xs font-medium ${
                          isSelected ? 'text-[#9a4f36]' : 'text-[#8d847c]'
                        }`}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <h4
                            className={`font-display text-[1.12rem] font-medium leading-snug transition-colors ${
                              isSelected
                                ? 'text-[#9a4f36]'
                                : 'text-[#2b2622] group-hover:text-[#9a4f36]'
                            }`}
                          >
                            {special.name}
                          </h4>
                          <span className="tabular-nums text-[14px] font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
                            {special.price}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[#655e57]">
                          <span>{special.cuisineLabel}</span>
                          {isNoted && (
                            <span className="inline-flex items-center gap-1 font-medium text-[#9a4f36]">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              Noted
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Mobile & tablet horizontal swipe strip */}
              <div
                ref={mobileStripRef}
                className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:hidden"
              >
                {filtered.map((special, index) => {
                  const isSelected = index === safeIndex;
                  return (
                    <button
                      key={special.id}
                      type="button"
                      onClick={() => setActiveIndex(index)}
                      className={`w-[220px] shrink-0 snap-start rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow] duration-200 ${
                        isSelected
                          ? 'border-[#9a4f36] bg-white shadow-[0_12px_26px_-14px_rgba(43,38,34,0.2)]'
                          : 'border-[#2b2622]/10 bg-[#faf8f3]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <DishImage
                          src={special.image}
                          alt={special.alt}
                          fallbackTitle={special.name}
                          className="h-14 w-14 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block tabular-nums text-[11px] font-medium text-[#8d847c]">
                            {String(index + 1).padStart(2, '0')} ·{' '}
                            {special.cuisineLabel}
                          </span>
                          <span
                            className={`font-display mt-0.5 block truncate text-[0.98rem] font-medium ${
                              isSelected ? 'text-[#9a4f36]' : 'text-[#2b2622]'
                            }`}
                          >
                            {special.name}
                          </span>
                          <span className="mt-0.5 block tabular-nums text-xs font-semibold text-[#9a4f36]">
                            {special.price}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="mt-4 hidden text-xs text-[#8d847c] lg:block">
                Select any dish from the tasting index, or use the arrow keys
                when viewing the spotlight card.
              </p>
            </div>
          </div>
        ) : (
          <div
            key={`${filter}-${sortBy}-grid`}
            className="animate-view-swap mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {filtered.map((special, index) => {
              const isNoted = notedDishes.includes(special.name);
              return (
                <TiltCard
                  key={special.id}
                  maxTilt={5}
                  className="animate-item-in rounded-xl"
                >
                  <article
                    style={{ animationDelay: `${Math.min(index * 45, 280)}ms` }}
                    className="group flex h-full flex-col rounded-xl border border-[#2b2622]/10 bg-white p-3 pb-4 transition-[border-color,box-shadow] duration-300 hover:border-[#9a4f36]/40 hover:shadow-[0_20px_42px_-16px_rgba(43,38,34,0.16)]"
                  >
                    <button
                      type="button"
                      data-cursor="view"
                      onClick={() => onInspectSpecial(special)}
                      className="block w-full overflow-hidden rounded-lg text-left focus-visible:outline-offset-4"
                    >
                      <DishImage
                        src={special.image}
                        alt={special.alt}
                        fallbackTitle={special.name}
                        className="aspect-[16/10] w-full rounded-lg"
                      />
                    </button>

                    <div className="mt-3.5 flex flex-1 flex-col px-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium text-[#8d847c]">
                          {special.cuisineLabel}
                        </span>
                        <span className="tabular-nums text-[14px] font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
                          {special.price}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectSpecial(special)}
                        className="mt-1.5 text-left"
                      >
                        <h3 className="font-display text-[1.15rem] font-medium leading-snug text-[#2b2622] transition-colors group-hover:text-[#9a4f36]">
                          {special.name}
                        </h3>
                      </button>

                      <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-[#655e57]">
                        {special.description}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#2b2622]/8 pt-3 text-xs">
                        <button
                          type="button"
                          onClick={() => onInspectSpecial(special)}
                          className="font-medium text-[#655e57] transition-colors hover:text-[#2b2622]"
                        >
                          Full view
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddDishNote(special.name)}
                          className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                            isNoted
                              ? 'text-[#9a4f36]'
                              : 'text-[#2b2622] hover:text-[#9a4f36]'
                          }`}
                        >
                          {isNoted ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Noted
                            </>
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
            })}
          </div>
        )}
      </div>
    </section>
  );
}
