import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Centralised motion design tokens for Happy Dining.
 * Keeps easing, durations, parallax distances, and staggers consistent across every section.
 */
export const MOTION = {
  ease: {
    editorial: 'power3.out',
    smooth: 'power2.out',
    reveal: 'cubic-bezier(0.16, 1, 0.3, 1)',
    spring: 'back.out(1.45)',
    scrub: 'none',
  },
  duration: {
    fast: 0.24,
    medium: 0.56,
    slow: 0.85,
    mask: 0.9,
  },
  stagger: {
    tight: 0.05,
    base: 0.08,
    relaxed: 0.12,
  },
  scrub: {
    instant: true,
    silky: 0.35,
    weighted: 0.55,
  },
} as const;

gsap.config({ force3D: true, nullTargetWarn: false });
ScrollTrigger.config({ ignoreMobileResize: true, limitCallbacks: true });

export function lerp(current: number, target: number, factor: number): number {
  return current + (target - current) * factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: fine) and (hover: hover)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lightweight shared scroll-velocity tracker for proportional motion cues.
 */
export function createScrollVelocityTracker(onUpdate?: (velocity: number) => void) {
  let lastY = typeof window !== 'undefined' ? window.scrollY : 0;
  let lastTime = performance.now();
  let smoothed = 0;
  let rafId = 0;

  const sample = () => {
    const now = performance.now();
    const dt = Math.max(16, now - lastTime);
    const dy = window.scrollY - lastY;
    const rawVelocity = clamp(dy / dt, -3, 3);
    smoothed = lerp(smoothed, rawVelocity, 0.18);
    lastY = window.scrollY;
    lastTime = now;

    onUpdate?.(smoothed);

    if (Math.abs(smoothed) > 0.005 || Math.abs(dy) > 0.5) {
      rafId = window.requestAnimationFrame(sample);
    } else {
      smoothed = 0;
      onUpdate?.(0);
      rafId = 0;
    }
  };

  const trigger = () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(sample);
    }
  };

  window.addEventListener('scroll', trigger, { passive: true });
  return () => {
    window.removeEventListener('scroll', trigger);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/**
 * Registers the unified scroll-driven motion primitives inside a root element.
 * All animations are strictly reversible on upward scroll and never hide content permanently.
 */
export function registerUnifiedScrollMotion(root: HTMLElement): () => void {
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    // 1. Reversible masked typography reveals
    gsap.utils.toArray<HTMLElement>('.gsap-mask-reveal', root).forEach((el) => {
      const inFooter = Boolean(el.closest('footer'));
      gsap.fromTo(
        el,
        { yPercent: 105, opacity: 0.16 },
        {
          yPercent: 0,
          opacity: 1,
          ease: MOTION.ease.editorial,
          scrollTrigger: {
            trigger: el,
            start: inFooter ? 'top bottom' : 'top 95%',
            end: inFooter ? 'bottom bottom' : 'top 72%',
            scrub: MOTION.scrub.silky,
          },
        },
      );
    });

    // 2. Curved clipping mask reveals on compact photo frames
    gsap.utils.toArray<HTMLElement>('.gsap-clip-reveal', root).forEach((el) => {
      gsap.fromTo(
        el,
        {
          clipPath: 'inset(8% 3.5% 8% 3.5% round 22px)',
          scale: 1.035,
        },
        {
          clipPath: 'inset(0% 0% 0% 0% round 14px)',
          scale: 1,
          ease: MOTION.ease.smooth,
          scrollTrigger: {
            trigger: el,
            start: 'top 94%',
            end: 'top 46%',
            scrub: MOTION.scrub.silky,
          },
        },
      );
    });

    // 3. Circular iris reveal on hero story & map focus panels
    gsap.utils.toArray<HTMLElement>('.gsap-iris-reveal', root).forEach((el) => {
      gsap.fromTo(
        el,
        {
          clipPath: 'circle(40% at 50% 52%)',
          scale: 1.045,
        },
        {
          clipPath: 'circle(85% at 50% 50%)',
          scale: 1,
          ease: MOTION.ease.smooth,
          scrollTrigger: {
            trigger: el,
            start: 'top 94%',
            end: 'top 40%',
            scrub: MOTION.scrub.weighted,
          },
        },
      );
    });

    // 4. Lightweight GPU-composited section entrance (replaces expensive full-section clip-path)
    gsap.utils.toArray<HTMLElement>('.gsap-section-curve', root).forEach((el) => {
      const inFooter = el.tagName === 'FOOTER';
      gsap.fromTo(
        el,
        {
          y: inFooter ? 20 : 28,
          scale: 0.992,
          transformOrigin: '50% 0%',
        },
        {
          y: 0,
          scale: 1,
          ease: MOTION.ease.smooth,
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: inFooter ? 'top 76%' : 'top 62%',
            scrub: MOTION.scrub.silky,
          },
        },
      );
    });

    // 5. Coordinated staggered child groups tied cleanly to scroll
    gsap.utils.toArray<HTMLElement>('[data-motion-stagger]', root).forEach((group) => {
      const items = group.querySelectorAll<HTMLElement>('[data-motion-item]');
      if (items.length === 0) return;
      const inFooter = Boolean(group.closest('footer'));

      gsap.fromTo(
        items,
        { y: 18, opacity: 0.1 },
        {
          y: 0,
          opacity: 1,
          duration: MOTION.duration.medium,
          ease: MOTION.ease.editorial,
          stagger: MOTION.stagger.base,
          scrollTrigger: {
            trigger: group,
            start: inFooter ? 'top bottom' : 'top 93%',
            end: inFooter ? 'bottom bottom' : 'top 66%',
            scrub: MOTION.scrub.silky,
          },
        },
      );
    });

    // 6. Subtle horizontal drift driven by vertical scrolling
    gsap.utils.toArray<HTMLElement>('[data-motion-drift-x]', root).forEach((el) => {
      const distance = Number(el.dataset.motionDriftX || 32);
      gsap.fromTo(
        el,
        { x: -distance },
        {
          x: distance,
          ease: MOTION.ease.scrub,
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: MOTION.scrub.weighted,
          },
        },
      );
    });

    // 7. Gentle parallax layers inside sections
    gsap.utils.toArray<HTMLElement>('[data-motion-parallax]', root).forEach((el) => {
      const speed = Number(el.dataset.motionParallax || 34);
      gsap.fromTo(
        el,
        { y: speed },
        {
          y: -speed,
          ease: MOTION.ease.scrub,
          scrollTrigger: {
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            scrub: MOTION.scrub.silky,
          },
        },
      );
    });

    // Refresh measurements cleanly after web fonts settle
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        ScrollTrigger.refresh();
      });
    }
  });

  return () => mm.revert();
}
