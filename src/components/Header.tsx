import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { RESTAURANT } from '../data/restaurant';
import { BrandMark } from './BrandMark';
import { MagneticButton } from './MagneticButton';

const PRIMARY_LINKS = [
  { label: 'About', href: '#story', id: 'story' },
  { label: 'Menu', href: '#menu', id: 'menu' },
  { label: 'Specials', href: '#specials', id: 'specials' },
  { label: 'Services', href: '#experience', id: 'experience' },
  { label: 'Visit', href: '#visit', id: 'visit' },
];

const MOBILE_LINKS = [
  { label: 'Home', href: '#top' },
  { label: 'About', href: '#story' },
  { label: 'The menu', href: '#menu' },
  { label: "Chef's specials", href: '#specials' },
  { label: 'Services', href: '#experience' },
  { label: 'Visit us', href: '#visit' },
  { label: 'Share a review', href: '#rating' },
  { label: 'Questions & feedback', href: '#feedback' },
  { label: 'FAQ', href: '#faq' },
];

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState<string>('');
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY;
      setScrolled(y > 24);
      if (progressRef.current) {
        const docHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        const ratio =
          docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0;
        progressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const sectionIds = PRIMARY_LINKS.map((l) => l.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.3, 0.6] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        scrolled
          ? 'border-[#2b2622]/12 bg-[#faf8f3]/96 shadow-[0_8px_28px_rgba(43,38,34,0.06)] backdrop-blur-md'
          : 'border-[#2b2622]/8 bg-[#faf8f3]/90 backdrop-blur-sm'
      }`}
    >
      <div
        className={`mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-6 lg:gap-8 lg:px-12 ${
          scrolled ? 'h-[64px]' : 'h-[72px] sm:h-[76px]'
        }`}
      >
        <a
          href="#top"
          aria-label="Happy Dining home"
          style={{ animationDelay: '40ms' }}
          className="animate-nav-in inline-flex items-center gap-2 font-display text-[1.2rem] font-semibold tracking-tight text-[#2b2622] transition-opacity duration-200 hover:opacity-80 whitespace-nowrap shrink-0 sm:gap-2.5 sm:text-[1.35rem]"
        >
          <BrandMark tone="light" />
          <span>
            Happy <span className="italic text-[#9a4f36]">Dining</span>
          </span>
        </a>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-4 md:flex lg:gap-7"
        >
          {PRIMARY_LINKS.map((link, index) => {
            const isActive = activeId === link.id;
            return (
              <a
                key={link.href}
                href={link.href}
                aria-current={isActive ? 'true' : undefined}
                style={{ animationDelay: `${90 + index * 55}ms` }}
                className={`animate-nav-in relative py-1 text-sm font-medium transition-colors duration-200 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#2b2622]'
                    : 'text-[#655e57] hover:text-[#2b2622]'
                }`}
              >
                {link.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 -bottom-0.5 h-[1.5px] origin-left bg-[#9a4f36] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div
          style={{ animationDelay: '360ms' }}
          className="animate-nav-in flex items-center gap-3 shrink-0"
        >
          <MagneticButton strength={0.24} className="hidden sm:inline-block">
            <a
              href="#reservation"
              className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#3b2c25] px-4 py-2 text-sm font-medium text-[#faf8f3] transition-colors duration-200 hover:bg-[#9a4f36] active:scale-[0.97] whitespace-nowrap shrink-0"
            >
              Book a table
            </a>
          </MagneticButton>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#2b2622]/15 text-[#2b2622] transition-colors hover:bg-[#f4f0e8] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Scroll progress indicator (rAF GPU scaleX) */}
      <div
        ref={progressRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#9a4f36] will-change-transform"
        style={{ transform: 'scaleX(0)' }}
      />

      {menuOpen && (
        <div
          id="mobile-nav"
          className="animate-drawer-in max-h-[calc(100dvh-64px)] overflow-y-auto overscroll-contain border-t border-[#2b2622]/10 bg-[#faf8f3] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col">
            {MOBILE_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] items-center border-b border-[#2b2622]/8 text-[15px] font-medium text-[#2b2622] transition-colors hover:text-[#9a4f36]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-5 flex flex-col gap-3">
            <a
              href="#reservation"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[46px] items-center justify-center rounded-md bg-[#3b2c25] px-5 text-sm font-medium text-[#faf8f3] transition-colors hover:bg-[#9a4f36]"
            >
              Book a table
            </a>
            <a
              href={RESTAURANT.phoneHref}
              className="flex min-h-[44px] items-center justify-center rounded-md border border-[#2b2622]/15 px-5 text-sm font-medium text-[#2b2622] transition-colors hover:bg-[#f4f0e8]"
            >
              Call {RESTAURANT.phoneDisplay}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
