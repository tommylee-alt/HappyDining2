import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import type { LiveSpecialStock } from '../lib/api';

type SortOption = 'featured' | 'price-asc' | 'price-desc';
type ViewMode = 'showcase' | 'grid';

const EASE_CURVE = 'cubic-bezier(0.22, 1, 0.36, 1)';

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
    subtitle: 'Four kitchens, three plates each',
  },
  {
    id: 'italian',
    index: '01',
    label: 'Italian',
    subtitle: 'Creamy arborio rice, wild mushrooms, and braised saffron risotto',
  },
  {
    id: 'japanese',
    index: '02',
    label: 'Japanese',
    subtitle: 'Savoury broths, citrus glazes, and crisp panko curry',
  },
  {
    id: 'mediterranean',
    index: '03',
    label: 'Mediterranean',
    subtitle: 'Bright lemon, roasted herbs, and chargrilled skewers',
  },
  {
    id: 'kenyan',
    index: '04',
    label: 'Kenyan',
    subtitle: 'Charcoal-grilled classics and coastal Swahili coconut spice',
  },
];

function parsePrice(price: string): number {
  return Number(price.replace(/[^\d.]/g, '')) || 0;
}

interface PillRect {
  x: number;
  width: number;
  ready: boolean;
}

interface IndexIndicator {
  y: number;
  height: number;
  ready: boolean;
}

interface SpecialsSectionProps {
  onAddDishNote: (dishName: string) => void;
  notedDishes: string[];
  onInspectSpecial: (special: SpecialItem) => void;
  specialStock?: Record<string, LiveSpecialStock>;
}

export function SpecialsSection({
  onAddDishNote,
  notedDishes,
  onInspectSpecial,
  specialStock,
}: SpecialsSectionProps) {
  const [filter, setFilter] = useState<CuisineFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [viewMode, setViewMode] = useState<ViewMode>('showcase');
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevSpecial, setPrevSpecial] = useState<SpecialItem | null>(null);
  const [scrollEdges, setScrollEdges] = useState({ top: false, bottom: true });

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const stageImgRef = useRef<HTMLDivElement>(null);
  const mobileStripRef = useRef<HTMLDivElement>(null);
  const mobileChipRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Shared-element sliding indicator refs (filter tabs)
  const filterTrackRef = useRef<HTMLDivElement>(null);
  const filterBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [filterPill, setFilterPill] = useState<PillRect>({ x: 0, width: 0, ready: false });

  // Shared-element sliding indicator refs (view toggle)
  const viewTrackRef = useRef<HTMLDivElement>(null);
  const viewBtnRefs = useRef<Record<ViewMode, HTMLButtonElement | null>>({
    showcase: null,
    grid: null,
  });
  const [viewPill, setViewPill] = useState<PillRect>({ x: 0, width: 0, ready: false });

  // Shared-element sliding indicator refs (desktop tasting index)
  const indexScrollRef = useRef<HTMLDivElement>(null);
  const indexInnerRef = useRef<HTMLDivElement>(null);
  const indexRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indexIndicator, setIndexIndicator] = useState<IndexIndicator>({
    y: 0,
    height: 0,
    ready: false,
  });

  // Subtle cursor parallax inside spotlight image
  const pointerRaf = useRef<number>(0);
  const targetOffset = useRef({ x: 0, y: 0 });
  const currentOffset = useRef({ x: 0, y: 0 });
  const clearPrevTimerRef = useRef<number>(0);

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

  // Display order: group by kitchen cleanly when browsing All + Featured
  const showKitchenGroups = filter === 'all' && sortBy === 'featured';

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));
  const activeSpecial = filtered[safeIndex] ?? CHEFS_SPECIALS[0];
  const activeFilterMeta =
    CUISINE_FILTERS.find((item) => item.id === filter) ?? CUISINE_FILTERS[0];
  const isActiveNoted = notedDishes.includes(activeSpecial.name);

  const selectIndex = useCallback(
    (nextIndex: number) => {
      if (filtered.length === 0) return;
      const wrapped = (nextIndex + filtered.length) % filtered.length;
      if (wrapped === safeIndex) return;
      setPrevSpecial(activeSpecial);
      window.clearTimeout(clearPrevTimerRef.current);
      clearPrevTimerRef.current = window.setTimeout(() => {
        setPrevSpecial(null);
      }, 560);
      setActiveIndex(wrapped);
    },
    [activeSpecial, filtered.length, safeIndex],
  );

  const stepActive = useCallback(
    (dir: -1 | 1) => {
      selectIndex(safeIndex + dir);
    },
    [safeIndex, selectIndex],
  );

  const handleFilterChange = (next: CuisineFilter) => {
    if (next === filter) return;
    setPrevSpecial(activeSpecial);
    window.clearTimeout(clearPrevTimerRef.current);
    clearPrevTimerRef.current = window.setTimeout(() => {
      setPrevSpecial(null);
    }, 560);
    setFilter(next);
    setActiveIndex(0);
    indexScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    mobileStripRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    return () => window.clearTimeout(clearPrevTimerRef.current);
  }, []);

  // Measure sliding filter pill
  const measureFilterPill = useCallback(() => {
    const track = filterTrackRef.current;
    const btn = filterBtnRefs.current[filter];
    if (!track || !btn) return;
    const trackRect = track.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    setFilterPill({
      x: btnRect.left - trackRect.left + track.scrollLeft,
      width: btnRect.width,
      ready: true,
    });
  }, [filter]);

  // Measure sliding view-toggle pill
  const measureViewPill = useCallback(() => {
    const track = viewTrackRef.current;
    const btn = viewBtnRefs.current[viewMode];
    if (!track || !btn) return;
    setViewPill({
      x: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [viewMode]);

  // Measure sliding tasting-index indicator
  const measureIndexIndicator = useCallback(() => {
    const inner = indexInnerRef.current;
    const row = indexRowRefs.current[activeSpecial.id];
    if (!inner || !row) return;
    const innerRect = inner.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    setIndexIndicator({
      y: rowRect.top - innerRect.top,
      height: rowRect.height,
      ready: true,
    });
  }, [activeSpecial.id]);

  // Measure scroll fade edges for desktop tasting index
  const updateScrollEdges = useCallback(() => {
    const scroller = indexScrollRef.current;
    if (!scroller) return;
    const hasTop = scroller.scrollTop > 8;
    const hasBottom = scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 8;
    setScrollEdges((prev) =>
      prev.top === hasTop && prev.bottom === hasBottom
        ? prev
        : { top: hasTop, bottom: hasBottom },
    );
  }, []);

  useLayoutEffect(() => {
    measureFilterPill();
    measureViewPill();
    if (viewMode === 'showcase') {
      measureIndexIndicator();
      updateScrollEdges();
    }
  }, [
    filter,
    sortBy,
    viewMode,
    activeSpecial.id,
    measureFilterPill,
    measureViewPill,
    measureIndexIndicator,
    updateScrollEdges,
  ]);

  useEffect(() => {
    const onResize = () => {
      measureFilterPill();
      measureViewPill();
      measureIndexIndicator();
      updateScrollEdges();
    };
    window.addEventListener('resize', onResize, { passive: true });
    if (document.fonts?.ready) {
      document.fonts.ready.then(onResize);
    }
    return () => window.removeEventListener('resize', onResize);
  }, [measureFilterPill, measureViewPill, measureIndexIndicator, updateScrollEdges]);

  // Keep active row visible inside desktop scrollable index & mobile horizontal strip (without hijacking page scroll)
  useEffect(() => {
    if (viewMode !== 'showcase') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';

    const scroller = indexScrollRef.current;
    const row = indexRowRefs.current[activeSpecial.id];
    if (scroller && row && scroller.offsetParent !== null) {
      const inner = indexInnerRef.current;
      if (inner) {
        const innerRect = inner.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        const rowTop = rowRect.top - innerRect.top;
        const rowBottom = rowTop + rowRect.height;
        const pad = 20;
        if (rowTop < scroller.scrollTop + pad) {
          scroller.scrollTo({ top: Math.max(0, rowTop - pad), behavior });
        } else if (rowBottom > scroller.scrollTop + scroller.clientHeight - pad) {
          scroller.scrollTo({
            top: rowBottom - scroller.clientHeight + pad,
            behavior,
          });
        }
      }
    }

    const mobileStrip = mobileStripRef.current;
    const chip = mobileChipRefs.current[activeSpecial.id];
    if (mobileStrip && chip && mobileStrip.offsetParent !== null) {
      const targetLeft =
        chip.offsetLeft - mobileStrip.clientWidth / 2 + chip.offsetWidth / 2;
      mobileStrip.scrollTo({ left: Math.max(0, targetLeft), behavior });
    }
  }, [activeSpecial.id, viewMode]);

  // Subtle cursor-responsive image shift inside spotlight frame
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
        stageImgRef.current.style.transform = `translate3d(${currentOffset.current.x.toFixed(1)}px, ${currentOffset.current.y.toFixed(1)}px, 0) scale(1.045)`;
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
      targetOffset.current.x = nx * -14;
      targetOffset.current.y = ny * -9;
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

  const handleKeyNavigation = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      stepActive(1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      stepActive(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectIndex(filtered.length - 1);
    }
  };

  return (
    <section
      id="specials"
      className="gsap-section-curve relative overflow-x-clip border-t border-[#2b2622]/10 bg-[#f4f0e8] py-20 text-[#2b2622] lg:py-28"
    >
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

        {/* Single balanced toolbar anchored cleanly with a bottom hairline */}
        <Reveal delay={60} className="mt-10 border-b border-[#2b2622]/10 pb-5">
          <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Cuisine filter tabs with shared-element sliding espresso pill */}
            <div
              ref={filterTrackRef}
              role="tablist"
              aria-label="Filter chef's specials by cuisine"
              className="no-scrollbar relative inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-[#2b2622]/10 bg-[#faf8f3] p-1"
            >
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(${filterPill.x}px, 0, 0)`,
                  width: `${filterPill.width}px`,
                  opacity: filterPill.ready ? 1 : 0,
                  transition: `transform 360ms ${EASE_CURVE}, width 360ms ${EASE_CURVE}, opacity 180ms ease`,
                }}
                className="pointer-events-none absolute bottom-1 top-1 left-0 rounded-md bg-[#3b2c25] shadow-sm"
              />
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
                    ref={(el) => {
                      filterBtnRefs.current[option.id] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleFilterChange(option.id)}
                    className={`relative z-10 min-h-[38px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] focus-visible:ring-offset-1 whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-[#faf8f3]'
                        : 'text-[#4f4740] hover:text-[#2b2622]'
                    }`}
                  >
                    {option.label}
                    <span
                      className={`ml-1.5 tabular-nums text-[11px] transition-colors duration-200 ${
                        isActive ? 'text-[#e5a88d]' : 'text-[#8d847c]'
                      }`}
                    >
                      {String(count).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Sort + Showcase/Grid segmented toggle */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                aria-label="Sort chef's specials"
                value={sortBy}
                onChange={(event) => {
                  setSortBy(event.target.value as SortOption);
                  setActiveIndex(0);
                  indexScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[40px] rounded-lg border border-[#2b2622]/12 bg-[#faf8f3] px-3.5 text-sm text-[#2b2622] transition-colors hover:border-[#9a4f36]/45 focus:border-[#9a4f36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36]"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to high</option>
                <option value="price-desc">Price: High to low</option>
              </select>

              <div
                ref={viewTrackRef}
                role="group"
                aria-label="Chef's specials view layout"
                className="relative inline-flex items-center rounded-lg border border-[#2b2622]/12 bg-[#faf8f3] p-1"
              >
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${viewPill.x}px, 0, 0)`,
                    width: `${viewPill.width}px`,
                    opacity: viewPill.ready ? 1 : 0,
                    transition: `transform 320ms ${EASE_CURVE}, width 320ms ${EASE_CURVE}, opacity 180ms ease`,
                  }}
                  className="pointer-events-none absolute bottom-1 top-1 left-0 rounded-md bg-[#3b2c25]"
                />
                <button
                  ref={(el) => {
                    viewBtnRefs.current.showcase = el;
                  }}
                  type="button"
                  aria-pressed={viewMode === 'showcase'}
                  aria-label="Tasting index showcase view"
                  title="Tasting Showcase"
                  onClick={() => setViewMode('showcase')}
                  className={`relative z-10 flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] whitespace-nowrap shrink-0 ${
                    viewMode === 'showcase'
                      ? 'text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Showcase</span>
                </button>
                <button
                  ref={(el) => {
                    viewBtnRefs.current.grid = el;
                  }}
                  type="button"
                  aria-pressed={viewMode === 'grid'}
                  aria-label="Gallery grid view"
                  title="Grid view"
                  onClick={() => setViewMode('grid')}
                  className={`relative z-10 flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] whitespace-nowrap shrink-0 ${
                    viewMode === 'grid'
                      ? 'text-[#faf8f3]'
                      : 'text-[#655e57] hover:text-[#2b2622]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Grid</span>
                </button>
              </div>
            </div>
          </div>

          {/* Accurate, concise count & kitchen subtitle */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#655e57]">
            <p className="tabular-nums">
              {activeFilterMeta.label === 'All'
                ? `${filtered.length} signature plates · ${activeFilterMeta.subtitle}`
                : `${activeFilterMeta.index}. ${activeFilterMeta.label} · ${activeFilterMeta.subtitle} (${filtered.length} ${filtered.length === 1 ? 'plate' : 'plates'})`}
            </p>
            {(filter !== 'all' || sortBy !== 'featured') && (
              <button
                type="button"
                onClick={() => {
                  handleFilterChange('all');
                  setSortBy('featured');
                }}
                className="font-medium text-[#9a4f36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] whitespace-nowrap shrink-0"
              >
                Reset filters
              </button>
            )}
          </div>
        </Reveal>

        {viewMode === 'showcase' ? (
          <div
            key="specials-showcase"
            className="animate-view-swap mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-10"
          >
            {/* Mobile & tablet compact horizontal scrollable chip strip ABOVE spotlight card */}
            <div className="order-1 lg:hidden">
              <div
                ref={mobileStripRef}
                role="listbox"
                aria-label="Choose a chef's special"
                onKeyDown={handleKeyNavigation}
                className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8"
              >
                {filtered.map((special, index) => {
                  const isSelected = index === safeIndex;
                  return (
                    <button
                      key={special.id}
                      ref={(el) => {
                        mobileChipRefs.current[special.id] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => selectIndex(index)}
                      className={`inline-flex min-h-[42px] shrink-0 snap-start items-center gap-2 rounded-lg border px-3.5 py-2 text-left text-sm transition-[border-color,background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] whitespace-nowrap ${
                        isSelected
                          ? 'border-[#3b2c25] bg-[#3b2c25] text-[#faf8f3] shadow-sm'
                          : 'border-[#2b2622]/12 bg-[#faf8f3] text-[#2b2622] hover:border-[#9a4f36]/45'
                      }`}
                    >
                      <span
                        className={`tabular-nums text-[11px] font-medium ${
                          isSelected ? 'text-[#e5a88d]' : 'text-[#8d847c]'
                        }`}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="max-w-[165px] truncate font-medium">
                        {special.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop compact scrollable numbered tasting index */}
            <Reveal delay={140} className="order-3 hidden lg:order-1 lg:col-span-5 lg:block">
              <div className="relative">
                {/* Soft top fade when scrolled */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-10 bg-gradient-to-b from-[#f4f0e8] via-[#f4f0e8]/75 to-transparent transition-opacity duration-200 ${
                    scrollEdges.top ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                <div
                  ref={indexScrollRef}
                  onScroll={updateScrollEdges}
                  role="listbox"
                  tabIndex={0}
                  aria-label="Chef's specials tasting index"
                  onKeyDown={handleKeyNavigation}
                  className="no-scrollbar relative max-h-[min(600px,calc(100vh-11rem))] overflow-y-auto border-y border-[#2b2622]/10 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f4f0e8]"
                >
                  <div ref={indexInnerRef} className="relative">
                    {/* Shared-element sliding cream plate & terracotta left accent */}
                    <div
                      aria-hidden="true"
                      style={{
                        transform: `translate3d(0, ${indexIndicator.y}px, 0)`,
                        height: `${indexIndicator.height}px`,
                        opacity: indexIndicator.ready ? 1 : 0,
                        transition: `transform 360ms ${EASE_CURVE}, height 320ms ${EASE_CURVE}, opacity 180ms ease`,
                      }}
                      className="pointer-events-none absolute inset-x-0 top-0 z-0 rounded-md bg-[#faf8f3] shadow-[0_8px_22px_-16px_rgba(43,38,34,0.22)]"
                    >
                      <span className="absolute bottom-2.5 left-0 top-2.5 w-[2.5px] rounded-full bg-[#9a4f36]" />
                    </div>

                    {filtered.map((special, index) => {
                      const isSelected = index === safeIndex;
                      const isNoted = notedDishes.includes(special.name);
                      const prevItem = index > 0 ? filtered[index - 1] : null;
                      const startsNewKitchen =
                        showKitchenGroups &&
                        (!prevItem || prevItem.cuisine !== special.cuisine);

                      return (
                        <div key={special.id}>
                          {startsNewKitchen && index > 0 && (
                            <div
                              aria-hidden="true"
                              className="h-3 border-t border-[#2b2622]/10"
                            />
                          )}
                          <button
                            ref={(el) => {
                              indexRowRefs.current[special.id] = el;
                            }}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => selectIndex(index)}
                            className={`group relative z-10 flex w-full items-center gap-3.5 rounded-md px-3.5 py-2.5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9a4f36] ${
                              startsNewKitchen && index === 0
                                ? ''
                                : !startsNewKitchen
                                  ? 'border-t border-[#2b2622]/[0.06]'
                                  : ''
                            } ${isSelected ? '' : 'hover:bg-[#faf8f3]/55'}`}
                          >
                            <span
                              className={`tabular-nums w-5 shrink-0 text-[11px] font-medium transition-colors duration-200 ${
                                isSelected ? 'text-[#9a4f36]' : 'text-[#8d847c]'
                              }`}
                            >
                              {String(index + 1).padStart(2, '0')}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-3">
                                <span
                                  className={`font-display truncate text-[1.03rem] font-medium leading-snug transition-colors duration-200 ${
                                    isSelected
                                      ? 'text-[#9a4f36]'
                                      : 'text-[#2b2622] group-hover:text-[#9a4f36]'
                                  }`}
                                >
                                  {special.name}
                                </span>
                                <span className="tabular-nums text-[13px] font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
                                  {special.price}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] text-[#655e57]">
                                <span>
                                  {special.cuisineLabel}
                                  {specialStock?.[special.id] && !specialStock[special.id].isAvailable
                                    ? ' · Sold out today'
                                    : ''}
                                </span>
                                {isNoted && (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#9a4f36]">
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    Noted
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Soft bottom fade mask hinting at scrollability */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 h-12 bg-gradient-to-t from-[#f4f0e8] via-[#f4f0e8]/80 to-transparent transition-opacity duration-200 ${
                    scrollEdges.bottom ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>

              <p className="mt-3 text-xs text-[#8d847c]">
                Scroll the index or press arrow keys to step through each plate.
              </p>
            </Reveal>

            {/* Right-hand sticky Editorial Spotlight Card */}
            <Reveal
              delay={200}
              className="order-2 lg:order-2 lg:col-span-7 lg:sticky lg:top-24"
            >
              <div
                tabIndex={0}
                onKeyDown={handleKeyNavigation}
                aria-label={`${activeSpecial.name}, ${activeSpecial.price}`}
                className="overflow-hidden rounded-2xl border border-[#2b2622]/10 bg-white shadow-[0_24px_54px_-22px_rgba(43,38,34,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f4f0e8]"
              >
                {/* Cross-fading image frame */}
                <div
                  ref={stageWrapRef}
                  data-cursor="view"
                  onClick={() => onInspectSpecial(activeSpecial)}
                  className="group relative aspect-[16/10] w-full cursor-pointer overflow-hidden bg-[#e9e4da]"
                >
                  {prevSpecial && prevSpecial.id !== activeSpecial.id && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0"
                    >
                      <DishImage
                        src={prevSpecial.image}
                        alt=""
                        fallbackTitle={prevSpecial.name}
                        className="h-full w-full"
                        loading="eager"
                      />
                    </div>
                  )}
                  <div
                    ref={stageImgRef}
                    key={`img-${activeSpecial.id}`}
                    className="animate-special-image relative z-10 h-full w-full will-change-transform"
                  >
                    <DishImage
                      src={activeSpecial.image}
                      alt={activeSpecial.alt}
                      fallbackTitle={activeSpecial.name}
                      className="h-full w-full"
                      loading="eager"
                    />
                  </div>
                </div>

                <div className="p-6 sm:p-8" aria-live="polite">
                  {/* Crisp meta row: kitchen label + counter/arrows */}
                  <div className="flex items-center justify-between gap-4 border-b border-[#2b2622]/8 pb-4">
                    <span
                      key={`meta-${activeSpecial.id}`}
                      className="animate-special-content text-xs font-medium tracking-wide text-[#9a4f36]"
                    >
                      {activeSpecial.cuisineLabel} kitchen
                    </span>

                    <div className="flex items-center gap-2">
                      <span className="mr-1 tabular-nums text-xs text-[#655e57]">
                        {String(safeIndex + 1).padStart(2, '0')} /{' '}
                        {String(filtered.length).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepActive(-1)}
                        aria-label="Previous chef's special"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2b2622]/15 text-[#2b2622] transition-colors duration-200 hover:border-[#3b2c25] hover:bg-[#3b2c25] hover:text-[#faf8f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepActive(1)}
                        aria-label="Next chef's special"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2b2622]/15 text-[#2b2622] transition-colors duration-200 hover:border-[#3b2c25] hover:bg-[#3b2c25] hover:text-[#faf8f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Animated dish title, price on one baseline, and description */}
                  <div
                    key={`content-${activeSpecial.id}`}
                    className="animate-special-content mt-5"
                  >
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="font-display text-[clamp(1.55rem,2.5vw,2.2rem)] font-medium leading-[1.15] tracking-tight text-[#2b2622] text-balance">
                        {activeSpecial.name}
                      </h3>
                      <span className="tabular-nums text-lg font-semibold text-[#9a4f36] whitespace-nowrap shrink-0 sm:text-[1.45rem]">
                        {activeSpecial.price}
                      </span>
                    </div>

                    <p className="mt-3 max-w-xl text-[15px] leading-[1.68] text-[#655e57]">
                      {activeSpecial.description}
                    </p>
                  </div>

                  {/* Clean right-aligned CTA group with subtle estimated-price note below */}
                  <div className="mt-7 border-t border-[#2b2622]/10 pt-5">
                    <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                      <button
                        type="button"
                        onClick={() => onInspectSpecial(activeSpecial)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[#2b2622]/18 px-4 py-2.5 text-sm font-medium text-[#2b2622] transition-colors duration-200 hover:border-[#9a4f36] hover:text-[#9a4f36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] whitespace-nowrap shrink-0"
                      >
                        <Maximize2 className="h-4 w-4" aria-hidden="true" />
                        Full view
                      </button>

                      <MagneticButton strength={0.2}>
                        <button
                          type="button"
                          onClick={() => onAddDishNote(activeSpecial.name)}
                          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 ${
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
                    </div>

                    <p className="mt-3 text-xs text-[#8d847c] sm:text-right">
                      {(() => {
                        const live = specialStock?.[activeSpecial.id];
                        if (!live) {
                          return 'Estimated price — confirm availability with our team.';
                        }
                        if (!live.isAvailable || live.remainingPortions <= 0) {
                          return 'Currently sold out for today — ask our team about next prep or alternatives.';
                        }
                        return `Estimated price · ${live.remainingPortions} of ${live.dailyPrepLimit} portions available today.`;
                      })()}
                    </p>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        ) : (
          <div
            key={`${filter}-${sortBy}-grid`}
            className="animate-view-swap mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filtered.map((special, index) => {
              const isNoted = notedDishes.includes(special.name);
              return (
                <TiltCard
                  key={special.id}
                  maxTilt={5}
                  className="rounded-xl"
                >
                  <article
                    style={{ animationDelay: `${Math.min(index * 45, 280)}ms` }}
                    className="animate-special-content group flex h-full flex-col rounded-xl border border-[#2b2622]/10 bg-white p-3 pb-5 transition-[border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#9a4f36]/40 hover:shadow-[0_20px_42px_-16px_rgba(43,38,34,0.16)]"
                  >
                    <button
                      type="button"
                      data-cursor="view"
                      onClick={() => onInspectSpecial(special)}
                      className="block w-full overflow-hidden rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] focus-visible:ring-offset-2"
                    >
                      <DishImage
                        src={special.image}
                        alt={special.alt}
                        fallbackTitle={special.name}
                        className="aspect-[4/3] w-full rounded-lg"
                      />
                    </button>

                    <div className="mt-4 flex flex-1 flex-col px-1.5">
                      <div className="flex items-baseline justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => onInspectSpecial(special)}
                          className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36]"
                        >
                          <h3 className="font-display text-[1.2rem] font-medium leading-snug text-[#2b2622] transition-colors group-hover:text-[#9a4f36]">
                            {special.name}
                          </h3>
                        </button>
                        <span className="tabular-nums text-[15px] font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
                          {special.price}
                        </span>
                      </div>

                      <p className="mt-1.5 flex-1 text-[14.5px] leading-relaxed text-[#655e57]">
                        {special.description}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#2b2622]/8 pt-3 text-xs text-[#8d847c]">
                        <span className="truncate font-medium">
                          {special.cuisineLabel} kitchen
                          {specialStock?.[special.id] &&
                          (!specialStock[special.id].isAvailable ||
                            specialStock[special.id].remainingPortions <= 0)
                            ? ' · Sold out'
                            : ''}
                        </span>
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => onInspectSpecial(special)}
                            className="font-medium text-[#655e57] transition-colors hover:text-[#2b2622] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36]"
                          >
                            Full view
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddDishNote(special.name)}
                            className={`inline-flex min-h-[30px] items-center gap-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36] whitespace-nowrap shrink-0 ${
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
                                Note
                              </>
                            )}
                          </button>
                        </div>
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
