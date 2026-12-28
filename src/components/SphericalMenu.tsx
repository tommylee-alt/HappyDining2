import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { ChevronLeft, ChevronRight, Eye, Plus } from 'lucide-react';
import type { DishItem } from '../data/restaurant';
import { DishImage } from './DishImage';

interface SphericalMenuProps {
  items: DishItem[];
  categoryKey: string;
  onSelectDish: (dish: DishItem) => void;
  onAddDishNote: (dishName: string) => void;
  notedDishes: string[];
  /** Scroll-driven sphere formation progress (0 = dispersed, 1 = assembled). Optional. */
  assemblyRef?: MutableRefObject<number>;
  /** Scroll-driven exit dispersion progress (0 = assembled, 1 = dispersed). Optional. */
  disperseRef?: MutableRefObject<number>;
}

function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  return ((angle % twoPi) + twoPi) % twoPi;
}

function shortestDelta(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let diff = (to - from) % twoPi;
  if (diff > Math.PI) diff -= twoPi;
  if (diff < -Math.PI) diff += twoPi;
  return diff;
}

// Deterministic scattered offsets so each card floats in from its own direction
function getScatterVector(index: number) {
  const seed = (index + 1) * 2.137;
  return {
    x: Math.sin(seed * 1.9) * 240,
    y: Math.cos(seed * 1.3) * 120 - 24,
    z: -140 - (index % 3) * 55,
    rotZ: Math.sin(seed) * 14,
  };
}

export function SphericalMenu({
  items,
  categoryKey,
  onSelectDish,
  onAddDishNote,
  notedDishes,
  assemblyRef,
  disperseRef,
}: SphericalMenuProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [displayItems, setDisplayItems] = useState<DishItem[]>(items);

  // Physics refs (updated at 60fps with zero React re-renders)
  const rotationRef = useRef(0);
  const targetRotationRef = useRef<number | null>(null);
  const velocityRef = useRef(0);
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const focusedRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragMovedRef = useRef(false);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const radiusRef = useRef({ x: 340, y: 28, cardW: 268 });
  const radiusScaleRef = useRef(1);
  const activeIdxRef = useRef(0);
  const itemsRef = useRef(displayItems);
  const reducedMotionRef = useRef(false);
  const inViewRef = useRef(true);
  const cursorTiltTarget = useRef({ x: 0, y: 0 });
  const cursorTiltCurrent = useRef({ x: 0, y: 0 });

  itemsRef.current = displayItems;

  // Coordinated circular orbit transition when switching menu categories
  const prevCatRef = useRef(categoryKey);
  useEffect(() => {
    if (prevCatRef.current === categoryKey) return;
    prevCatRef.current = categoryKey;

    setIsTransitioning(true);
    velocityRef.current = 0;
    targetRotationRef.current = rotationRef.current + 0.85;

    const timer = window.setTimeout(() => {
      setDisplayItems(items);
      rotationRef.current = -0.75;
      targetRotationRef.current = 0;
      activeIdxRef.current = 0;
      setActiveIndex(0);
      setIsTransitioning(false);
    }, 240);

    return () => window.clearTimeout(timer);
  }, [categoryKey, items]);

  // Adapt orbit dimensions cleanly across mobile, tablet, desktop
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateSize = () => {
      const w = stage.clientWidth;
      if (w < 520) {
        radiusRef.current = {
          x: Math.max(122, w * 0.34),
          y: 18,
          cardW: Math.min(238, w * 0.66),
        };
      } else if (w < 920) {
        radiusRef.current = { x: Math.min(280, w * 0.36), y: 26, cardW: 252 };
      } else {
        radiusRef.current = { x: Math.min(410, w * 0.34), y: 34, cardW: 274 };
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  // Main 60fps loop with IntersectionObserver viewport pause + scroll assembly/disperse
  useEffect(() => {
    const stage = stageRef.current;
    reducedMotionRef.current =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let time = 0;
    let running = false;

    const render = () => {
      if (!running) return;
      time += 0.016;
      const list = itemsRef.current;
      const count = list.length || 1;
      const step = (Math.PI * 2) / count;

      // Smooth damped pointer tilt on active front card
      cursorTiltCurrent.current.x +=
        (cursorTiltTarget.current.x - cursorTiltCurrent.current.x) * 0.12;
      cursorTiltCurrent.current.y +=
        (cursorTiltTarget.current.y - cursorTiltCurrent.current.y) * 0.12;

      // Scroll-driven formation (0..1) and exit dispersion (0..1)
      const assembly = reducedMotionRef.current
        ? 1
        : assemblyRef
          ? assemblyRef.current
          : 1;
      const disperse = reducedMotionRef.current
        ? 0
        : disperseRef
          ? disperseRef.current
          : 0;
      const invAssembly = Math.max(0, 1 - assembly);

      // Radius contraction during category switch
      const targetScale = isTransitioning ? 0.28 : 1;
      radiusScaleRef.current += (targetScale - radiusScaleRef.current) * 0.14;

      if (!draggingRef.current) {
        if (targetRotationRef.current !== null) {
          const diff = shortestDelta(
            rotationRef.current,
            targetRotationRef.current,
          );
          rotationRef.current += diff * 0.115;
          if (Math.abs(diff) < 0.0025) {
            rotationRef.current = targetRotationRef.current;
            targetRotationRef.current = null;
          }
        } else if (Math.abs(velocityRef.current) > 0.0004) {
          rotationRef.current += velocityRef.current;
          velocityRef.current *= 0.935;
          if (Math.abs(velocityRef.current) <= 0.0022) {
            const rawIdx = Math.round(-rotationRef.current / step);
            targetRotationRef.current = -rawIdx * step;
            velocityRef.current = 0;
          }
        } else if (
          !hoveredRef.current &&
          !focusedRef.current &&
          !reducedMotionRef.current &&
          !isTransitioning &&
          assembly > 0.85
        ) {
          // Gentle calm idle rotation only once formed & unattended
          rotationRef.current -= 0.00135;
        }
      }

      const { x: radX, y: radY } = radiusRef.current;
      const rScale = radiusScaleRef.current;
      let closestIdx = 0;
      let maxZ = -Infinity;

      for (let i = 0; i < count; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const angle = i * step + rotationRef.current;
        const z = Math.cos(angle);
        const depth = (z + 1) / 2;

        if (z > maxZ) {
          maxZ = z;
          closestIdx = i;
        }

        const scatter = getScatterVector(i);
        // Combined scatter energy from entering sphere & leaving sphere
        const scatterAmount = Math.min(1, invAssembly * 0.95 + disperse * 0.9);
        const easeScatter = scatterAmount * scatterAmount;

        const x =
          Math.sin(angle) * radX * rScale + scatter.x * easeScatter * 1.15;
        const floatY = reducedMotionRef.current
          ? 0
          : Math.sin(time * 1.15 + i * 1.25) * 6;
        const y =
          Math.sin(angle + i * 0.55) * radY * rScale +
          floatY +
          scatter.y * easeScatter;
        const zPos = z * 160 + scatter.z * easeScatter;

        const isFrontCard = i === activeIdxRef.current && depth > 0.85;
        const extraTiltX = isFrontCard ? cursorTiltCurrent.current.x : 0;
        const extraTiltY = isFrontCard ? cursorTiltCurrent.current.y : 0;

        const scale =
          (0.56 + depth * 0.5) *
          (0.85 + rScale * 0.15) *
          (1 - easeScatter * 0.18);
        const opacity =
          (isTransitioning ? 0.08 : 1) *
          (0.32 + depth * 0.68) *
          Math.max(0.18, 1 - disperse * 0.65 - invAssembly * 0.35);
        const tiltY = -Math.sin(angle) * 16 + extraTiltY;
        const tiltZ = scatter.rotZ * easeScatter;

        el.style.transform = `translate3d(-50%, -50%, 0) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${zPos.toFixed(1)}px) rotateX(${extraTiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(1)}deg) rotateZ(${tiltZ.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(Math.round(depth * 100));
      }

      if (closestIdx !== activeIdxRef.current) {
        activeIdxRef.current = closestIdx;
        setActiveIndex(closestIdx);
      }

      rafId = window.requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (running) return;
      running = true;
      rafId = window.requestAnimationFrame(render);
    };

    const stopLoop = () => {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
    };

    if (stage && typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (entries) => {
          const visible = Boolean(entries[0]?.isIntersecting);
          inViewRef.current = visible;
          if (visible) startLoop();
          else stopLoop();
        },
        { rootMargin: '220px 0px 220px 0px', threshold: 0.01 },
      );
      io.observe(stage);
      startLoop();
      return () => {
        io.disconnect();
        stopLoop();
      };
    }

    startLoop();
    return () => stopLoop();
  }, [isTransitioning, assemblyRef, disperseRef]);

  const rotateToIndex = useCallback(
    (index: number) => {
      const count = displayItems.length;
      if (count === 0) return;
      const step = (Math.PI * 2) / count;
      const desired = -index * step;
      const delta = shortestDelta(
        normalizeAngle(rotationRef.current),
        normalizeAngle(desired),
      );
      velocityRef.current = 0;
      targetRotationRef.current = rotationRef.current + delta;
    },
    [displayItems.length],
  );

  const stepBy = useCallback(
    (direction: -1 | 1) => {
      const count = displayItems.length;
      if (count === 0) return;
      const next = (activeIdxRef.current + direction + count) % count;
      rotateToIndex(next);
    },
    [displayItems.length, rotateToIndex],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('button[data-orbit-action]')) return;
    draggingRef.current = true;
    dragMovedRef.current = false;
    setIsDragging(true);
    targetRotationRef.current = null;
    velocityRef.current = 0;
    dragStartXRef.current = event.clientX;
    lastXRef.current = event.clientX;
    lastTimeRef.current = performance.now();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) {
      const now = performance.now();
      const dx = event.clientX - lastXRef.current;
      const dt = Math.max(12, now - lastTimeRef.current);

      if (Math.abs(event.clientX - dragStartXRef.current) > 6) {
        dragMovedRef.current = true;
      }

      const angularDelta = dx * 0.0062;
      rotationRef.current += angularDelta;
      velocityRef.current = (angularDelta / dt) * 16.5;

      lastXRef.current = event.clientX;
      lastTimeRef.current = now;
      return;
    }

    // Subtle cursor-responsive tilt on front card when not dragging
    if (stageRef.current && event.pointerType === 'mouse') {
      const rect = stageRef.current.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      cursorTiltTarget.current.y = nx * 10;
      cursorTiltTarget.current.x = -ny * 7;
    }
  };

  const endDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    velocityRef.current = Math.max(-0.18, Math.min(0.18, velocityRef.current));
  };

  const activeDish = displayItems[activeIndex] ?? displayItems[0];
  const activeIsNoted = activeDish
    ? notedDishes.includes(activeDish.name)
    : false;

  return (
    <div className="relative">
      {/* Invisible 3D sphere stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        role="region"
        aria-roledescription="3D circular menu orbit"
        aria-label="Interactive spherical food menu. Drag horizontally or use arrow keys to rotate."
        data-cursor="drag"
        onMouseEnter={() => {
          hoveredRef.current = true;
        }}
        onMouseLeave={() => {
          hoveredRef.current = false;
          cursorTiltTarget.current = { x: 0, y: 0 };
          endDrag();
        }}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onBlur={() => {
          focusedRef.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            stepBy(1);
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            stepBy(-1);
          } else if (event.key === 'Enter' && activeDish) {
            event.preventDefault();
            onSelectDish(activeDish);
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{
          perspective: '1350px',
          transformStyle: 'preserve-3d',
          touchAction: 'pan-y',
        }}
        className={`relative mx-auto h-[450px] w-full max-w-[1200px] select-none overflow-hidden focus-visible:outline-none sm:h-[490px] ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Subtle warm grounding glow (not a visible sphere outline) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 left-1/2 h-24 w-[66%] max-w-[640px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(59,44,37,0.1)_0%,rgba(59,44,37,0)_72%)]"
        />

        {displayItems.map((dish, index) => {
          const isFront = index === activeIndex;
          const isNoted = notedDishes.includes(dish.name);
          return (
            <div
              key={dish.id}
              ref={(el) => {
                cardRefs.current[index] = el;
              }}
              style={{
                left: '50%',
                top: '50%',
                width: 'min(276px, 68vw)',
                backfaceVisibility: 'hidden',
              }}
              onClick={() => {
                if (dragMovedRef.current) return;
                if (isFront) {
                  onSelectDish(dish);
                } else {
                  rotateToIndex(index);
                }
              }}
              data-cursor={isFront ? 'view' : 'drag'}
              className={`absolute overflow-hidden rounded-xl border bg-white transition-[border-color,box-shadow] duration-300 will-change-transform ${
                isFront
                  ? 'border-[#9a4f36]/45 shadow-[0_26px_54px_-16px_rgba(43,38,34,0.22)]'
                  : 'border-[#2b2622]/10 shadow-[0_14px_30px_-14px_rgba(43,38,34,0.14)]'
              }`}
            >
              <DishImage
                src={dish.image}
                alt={dish.alt}
                fallbackTitle={dish.name}
                className="pointer-events-none aspect-[4/3] w-full"
                loading="lazy"
              />

              <div className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="font-display text-lg font-medium leading-snug text-[#2b2622]">
                    {dish.name}
                  </h4>
                  <span className="tabular-nums pt-0.5 text-sm font-semibold text-[#9a4f36] whitespace-nowrap shrink-0">
                    {dish.price}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#655e57]">
                  {dish.description}
                </p>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#2b2622]/10 pt-2.5 text-[11px]">
                  <span className="font-medium text-[#8d847c]">
                    {isFront ? 'Tap to expand' : 'Rotate to view'}
                  </span>
                  {isFront && (
                    <button
                      type="button"
                      data-orbit-action="true"
                      onClick={(event) => {
                        event.stopPropagation();
                        onAddDishNote(dish.name);
                      }}
                      className={`inline-flex min-h-[26px] items-center gap-1 font-medium transition-colors ${
                        isNoted
                          ? 'text-[#9a4f36]'
                          : 'text-[#2b2622] hover:text-[#9a4f36]'
                      }`}
                    >
                      {isNoted ? 'Noted' : '+ Note'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Focused active dish bar + Orbit controls */}
      {activeDish && (
        <div
          key={activeDish.id}
          className="animate-item-in mx-auto mt-2 flex max-w-[920px] flex-col items-center justify-between gap-5 border-t border-[#2b2622]/10 pt-6 sm:flex-row"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label="Previous dish"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2b2622]/16 bg-white text-[#2b2622] transition-[background-color,border-color,color,transform] duration-200 hover:border-[#3b2c25] hover:bg-[#3b2c25] hover:text-[#faf8f3] active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[64px] text-center tabular-nums text-xs font-medium text-[#655e57]">
              {String(activeIndex + 1).padStart(2, '0')} /{' '}
              {String(displayItems.length).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label="Next dish"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2b2622]/16 bg-white text-[#2b2622] transition-[background-color,border-color,color,transform] duration-200 hover:border-[#3b2c25] hover:bg-[#3b2c25] hover:text-[#faf8f3] active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="text-center sm:flex-1 sm:px-4">
            <p className="font-display text-lg font-medium text-[#2b2622]">
              {activeDish.name}{' '}
              <span className="ml-2 font-sans text-sm font-semibold tabular-nums text-[#9a4f36]">
                {activeDish.price}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-[#655e57]">
              Drag or swipe the orbit · Click the front dish to inspect
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectDish(activeDish)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#2b2622]/18 bg-white px-4 py-2 text-xs font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              View dish
            </button>
            <button
              type="button"
              onClick={() => onAddDishNote(activeDish.name)}
              className={`inline-flex min-h-[40px] items-center gap-1 rounded-md px-4 py-2 text-xs font-medium transition-colors ${
                activeIsNoted
                  ? 'bg-[#9a4f36] text-[#faf8f3]'
                  : 'bg-[#3b2c25] text-[#faf8f3] hover:bg-[#9a4f36]'
              }`}
            >
              {activeIsNoted ? (
                'Noted'
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Note
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
