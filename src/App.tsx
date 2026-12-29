import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  MapPin,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import {
  FAQS,
  GENERATED_IMAGES,
  RESTAURANT,
  SERVICES,
  getNairobiOpenStatus,
  type DishItem,
  type SpecialItem,
} from './data/restaurant';
import { Header } from './components/Header';
import { BrandMark } from './components/BrandMark';
import { DishImage } from './components/DishImage';
import { MenuSection } from './components/MenuSection';
import { SpecialsSection } from './components/SpecialsSection';
import { ReservationSection } from './components/ReservationSection';
import { RatingSection } from './components/RatingSection';
import { DishModal, type InspectableDish } from './components/DishModal';
import { CustomCursor } from './components/CustomCursor';
import { MagneticButton } from './components/MagneticButton';
import { TiltCard } from './components/TiltCard';
import {
  ContactToast,
  type ContactChannel,
  type ContactToastState,
} from './components/ContactToast';
import { registerUnifiedScrollMotion } from './lib/motion';
import {
  fetchLiveCatalog,
  fetchSiteConfig,
  logSupportInquiry,
  type LiveMenuStock,
  type LiveSpecialStock,
  type PublicSiteConfig,
} from './lib/api';
import { StaffConsole } from './components/StaffConsole';
import { QuickInquiryCard } from './components/QuickInquiryCard';
import { OrderDrawer } from './components/OrderDrawer';

gsap.registerPlugin(ScrollTrigger);

export default function App() {
  const [notedDishes, setNotedDishes] = useState<string[]>([]);
  const [selectedDish, setSelectedDish] = useState<InspectableDish | null>(null);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [openFaq, setOpenFaq] = useState<string | null>('reserve');
  const [activeServiceIdx, setActiveServiceIdx] = useState(0);
  const [contactToast, setContactToast] = useState<ContactToastState | null>(null);
  const [showStaffConsole, setShowStaffConsole] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#staff',
  );
  const [specialStock, setSpecialStock] = useState<Record<string, LiveSpecialStock>>({});
  const [menuStock, setMenuStock] = useState<Record<string, LiveMenuStock>>({});
  const [siteConfig, setSiteConfig] = useState<PublicSiteConfig | null>(null);
  const [showOrderDrawer, setShowOrderDrawer] = useState(false);

  const refreshCatalog = async () => {
    const [catalog, config] = await Promise.all([fetchLiveCatalog(), fetchSiteConfig()]);
    if (config) setSiteConfig(config);
    if (!catalog) return;
    const sMap: Record<string, LiveSpecialStock> = {};
    for (const s of catalog.chefsSpecials) sMap[s.id] = s;
    const mMap: Record<string, LiveMenuStock> = {};
    for (const m of catalog.menuItems) mMap[m.id] = m;
    setSpecialStock(sMap);
    setMenuStock(mMap);
  };

  useEffect(() => {
    void refreshCatalog();
    const onFocus = () => void refreshCatalog();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const triggerContactToast = (channel: ContactChannel) => {
    setContactToast({ channel, id: Date.now() });
    void logSupportInquiry({
      channel,
      subject: `Guest ${channel} action`,
      message: `Initiated ${channel} contact from the Happy Dining website.`,
    });
  };

  const pageRef = useRef<HTMLDivElement>(null);
  const heroBgRef = useRef<HTMLDivElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const heroArchRef = useRef<HTMLDivElement>(null);
  const heroPhotoInnerRef = useRef<HTMLDivElement>(null);
  const sprigLeftRef = useRef<HTMLDivElement>(null);
  const sprigRightRef = useRef<HTMLDivElement>(null);
  const serviceCardRefs = useRef<(HTMLElement | null)[]>([]);

  const heroTarget = useRef({ x: 0, y: 0 });
  const heroCurrent = useRef({ x: 0, y: 0 });
  const heroRaf = useRef<number>(0);

  const openStatus = getNairobiOpenStatus();
  const currentYear = new Date().getFullYear();

  // Cursor-responsive multi-layer hero depth (60fps rAF damped, pauses offscreen)
  useEffect(() => {
    const canTrack =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine) and (hover: hover)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canTrack) return;

    let inView = true;

    const tick = () => {
      heroCurrent.current.x +=
        (heroTarget.current.x - heroCurrent.current.x) * 0.08;
      heroCurrent.current.y +=
        (heroTarget.current.y - heroCurrent.current.y) * 0.08;

      const x = heroCurrent.current.x;
      const y = heroCurrent.current.y;

      if (heroBgRef.current) {
        heroBgRef.current.style.transform = `translate3d(${(x * -24).toFixed(1)}px, ${(y * -18).toFixed(1)}px, 0)`;
      }
      if (heroCopyRef.current) {
        heroCopyRef.current.style.transform = `translate3d(${(x * 8).toFixed(1)}px, ${(y * 6).toFixed(1)}px, 0)`;
      }
      if (heroArchRef.current) {
        heroArchRef.current.style.transform = `translate3d(${(x * -12).toFixed(1)}px, ${(y * -9).toFixed(1)}px, 0)`;
      }
      if (heroPhotoInnerRef.current) {
        heroPhotoInnerRef.current.style.transform = `translate3d(${(x * 16).toFixed(1)}px, ${(y * 12).toFixed(1)}px, 0) scale(1.08)`;
      }
      if (sprigLeftRef.current) {
        sprigLeftRef.current.style.transform = `translate3d(${(x * 26).toFixed(1)}px, ${(y * 20).toFixed(1)}px, 0)`;
      }
      if (sprigRightRef.current) {
        sprigRightRef.current.style.transform = `translate3d(${(x * -22).toFixed(1)}px, ${(y * 18).toFixed(1)}px, 0)`;
      }

      const settled =
        Math.abs(heroTarget.current.x - heroCurrent.current.x) < 0.001 &&
        Math.abs(heroTarget.current.y - heroCurrent.current.y) < 0.001;

      heroRaf.current = settled ? 0 : window.requestAnimationFrame(tick);
    };

    const onMove = (event: MouseEvent) => {
      if (!inView) return;
      heroTarget.current.x = event.clientX / window.innerWidth - 0.5;
      heroTarget.current.y = event.clientY / window.innerHeight - 0.5;
      if (!heroRaf.current) {
        heroRaf.current = window.requestAnimationFrame(tick);
      }
    };

    const heroEl = document.querySelector('.hero-section');
    let io: IntersectionObserver | null = null;
    if (heroEl && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.01 },
      );
      io.observe(heroEl);
    }

    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      io?.disconnect();
      window.removeEventListener('mousemove', onMove);
      if (heroRaf.current) window.cancelAnimationFrame(heroRaf.current);
    };
  }, []);

  // Unified GSAP ScrollTrigger choreography (100% reversible scrolling up)
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;

    const cleanupUnified = registerUnifiedScrollMotion(root);
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // Hero scroll parallax exit (heading lifts upward, arch image scales smoothly)
      gsap.to('.hero-scroll-copy', {
        y: -52,
        opacity: 0.65,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.to('.hero-scroll-arch', {
        y: 52,
        scale: 1.04,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      // About Us outward drift as Food Menu sphere enters
      gsap.to('#story .story-inner', {
        y: -30,
        scale: 0.975,
        opacity: 0.78,
        ease: 'none',
        scrollTrigger: {
          trigger: '#menu',
          start: 'top 95%',
          end: 'top 30%',
          scrub: true,
        },
      });

      // Track active chapter inside sticky Services showcase
      serviceCardRefs.current.forEach((card, idx) => {
        if (!card) return;
        ScrollTrigger.create({
          trigger: card,
          start: 'top 60%',
          end: 'bottom 40%',
          onEnter: () => setActiveServiceIdx(idx),
          onEnterBack: () => setActiveServiceIdx(idx),
        });
      });

      // Subtle footer inner parallax settle from beneath FAQ
      gsap.fromTo(
        '.footer-inner',
        { y: 28, opacity: 0.8 },
        {
          y: 0,
          opacity: 1,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: 'footer',
            start: 'top bottom',
            end: 'bottom bottom',
            scrub: 0.55,
          },
        },
      );
    });

    return () => {
      cleanupUnified();
      mm.revert();
    };
  }, []);

  const handleToggleDishNote = (dishName: string) => {
    setNotedDishes((prev) =>
      prev.includes(dishName)
        ? prev.filter((item) => item !== dishName)
        : [...prev, dishName],
    );
  };

  const handleInspectDish = (dish: DishItem) => {
    setSelectedDish({
      name: dish.name,
      description: dish.description,
      price: dish.price,
      meta: dish.dietary
        ? `${dish.categoryLabel} · ${dish.dietary}`
        : dish.categoryLabel,
      image: dish.image,
      alt: dish.alt,
    });
  };

  const handleInspectSpecial = (special: SpecialItem) => {
    setSelectedDish({
      name: special.name,
      description: special.description,
      price: special.price,
      meta: `Chef's Special · ${special.cuisineLabel}`,
      image: special.image,
      alt: special.alt,
    });
  };

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(RESTAURANT.fullAddress);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  if (showStaffConsole) {
    return (
      <StaffConsole
        onClose={() => {
          setShowStaffConsole(false);
          if (window.location.hash === '#staff') {
            window.history.replaceState(null, '', window.location.pathname);
          }
          void refreshCatalog();
        }}
      />
    );
  }

  if (siteConfig?.maintenanceMode) {
    return (
      <div className="min-h-screen bg-[#faf8f3] text-[#2b2622] flex flex-col items-center justify-center p-6 text-center">
        <BrandMark />
        <h1 className="font-display text-4xl mt-6">{siteConfig.restaurantName || RESTAURANT.name}</h1>
        <p className="mt-3 max-w-md text-[#655e57] leading-relaxed">
          {siteConfig.maintenanceMessage}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href={RESTAURANT.phoneHref}
            className="px-5 py-2.5 rounded-md bg-[#3b2c25] text-[#faf8f3] text-sm font-medium"
          >
            Call {siteConfig.phoneDisplay || RESTAURANT.phoneDisplay}
          </a>
          <button
            type="button"
            onClick={() => {
              window.history.replaceState(null, '', '#staff');
              setShowStaffConsole(true);
            }}
            className="px-5 py-2.5 rounded-md border border-[#2b2622]/20 text-sm font-medium cursor-pointer"
          >
            Staff &amp; Owner Console
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={pageRef} id="top" className="min-h-screen bg-[#faf8f3] text-[#2b2622]">
      <CustomCursor />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#3b2c25] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#faf8f3]"
      >
        Skip to main content
      </a>

      {siteConfig?.announcementBanner?.trim() && (
        <div className="bg-[#3b2c25] text-[#faf8f3] text-center text-xs py-2 px-4 tracking-wide">
          {siteConfig.announcementBanner}
        </div>
      )}

      <Header />

      <main id="main-content">
        {/* Interactive Multi-Layer Hero */}
        <section className="hero-section relative overflow-x-clip bg-[#faf8f3]">
          {/* Zero-cost radial warm ambient backdrop layer */}
          <div
            ref={heroBgRef}
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-8 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(233,218,206,0.68)_0%,rgba(233,218,206,0)_68%)]"
          />

          {/* Tasteful minimal botanical floating sprig accents */}
          <div
            ref={sprigLeftRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-[4%] top-20 hidden opacity-35 will-change-transform lg:block"
          >
            <svg
              width="48"
              height="68"
              viewBox="0 0 48 68"
              fill="none"
              className="animate-float-slow text-[#9a4f36]"
            >
              <path
                d="M24 64C24 44 26 24 22 4"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <path
                d="M24 46C14 42 8 34 7 26C16 27 22 33 24 46Z"
                stroke="currentColor"
                strokeWidth="1.1"
              />
              <path
                d="M24 34C33 30 39 22 41 14C32 16 26 22 24 34Z"
                stroke="currentColor"
                strokeWidth="1.1"
              />
              <path
                d="M23 22C15 19 10 13 9 7C16 8 21 13 23 22Z"
                stroke="currentColor"
                strokeWidth="1.1"
              />
            </svg>
          </div>

          <div
            ref={sprigRightRef}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-28 right-[3.5%] hidden opacity-30 will-change-transform lg:block"
          >
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              className="animate-float-slow-alt text-[#403029]"
            >
              <circle cx="22" cy="22" r="14" stroke="currentColor" strokeWidth="1" strokeDasharray="3 5" />
              <circle cx="22" cy="22" r="2.5" fill="currentColor" />
            </svg>
          </div>

          <div className="relative z-10 mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-10 px-5 pb-14 pt-10 sm:px-8 lg:grid-cols-12 lg:gap-12 lg:px-12 lg:pb-20 lg:pt-14">
            <div className="hero-scroll-copy flex flex-col justify-center lg:col-span-6 lg:pr-6">
              <div ref={heroCopyRef} className="will-change-transform">
                <p className="animate-hero-up text-[13px] font-medium tracking-wide text-[#9a4f36]">
                  {RESTAURANT.tagline}
                </p>
                <h1 className="font-display mt-4 text-[clamp(2.7rem,5.1vw,4.6rem)] font-medium leading-[1.04] tracking-tight text-[#2b2622] text-balance">
                  <span className="mask-line">
                    <span className="animate-hero-up-delay-1 block">
                      Welcome to
                    </span>
                  </span>
                  <span className="mask-line">
                    <span className="animate-hero-up-delay-2 block">
                      <em className="italic text-[#9a4f36]">Happy Dining.</em>
                    </span>
                  </span>
                </h1>
                <p className="animate-hero-up-delay-2 mt-6 max-w-lg text-[16px] leading-[1.68] text-[#655e57] sm:text-[17px]">
                  Join us on Moi Avenue for comforting favourites and a relaxed
                  meal with friends or family. Browse the menu or request a table.
                </p>

                <div className="animate-hero-up-delay-3 mt-8 flex flex-wrap items-center gap-5">
                  <MagneticButton strength={0.28}>
                    <a
                      href="#reservation"
                      className="inline-flex min-h-[48px] items-center justify-center rounded-md bg-[#3b2c25] px-7 py-3 text-sm font-medium text-[#faf8f3] transition-colors duration-200 hover:bg-[#9a4f36] active:scale-[0.97] whitespace-nowrap shrink-0"
                    >
                      Find your table
                    </a>
                  </MagneticButton>
                  <MagneticButton strength={0.22}>
                    <a
                      href="#menu"
                      className="inline-flex min-h-[48px] items-center gap-1.5 border-b border-[#2b2622]/25 px-1 text-sm font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36] whitespace-nowrap shrink-0"
                    >
                      Explore the menu
                    </a>
                  </MagneticButton>
                </div>

                <a
                  href="#story"
                  className="animate-hero-up-delay-3 mt-10 hidden items-center gap-2 text-xs font-medium tracking-wide text-[#655e57] transition-colors hover:text-[#2b2622] lg:inline-flex"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Scroll to savor
                </a>
              </div>
            </div>

            <div className="hero-scroll-arch lg:col-span-6">
              <div
                ref={heroArchRef}
                className="animate-image-settle overflow-hidden rounded-t-[999px] rounded-b-xl bg-[#e9e4da] shadow-[0_24px_60px_rgba(43,38,34,0.14)] will-change-transform lg:h-[580px]"
              >
                <div
                  ref={heroPhotoInnerRef}
                  className="h-full w-full scale-[1.06] will-change-transform"
                >
                  <DishImage
                    src={GENERATED_IMAGES.hero}
                    alt="A warmly styled table at Happy Dining beside a sunlit arched window"
                    fallbackTitle="Happy Dining Table"
                    className="aspect-[4/5] w-full lg:aspect-auto lg:h-full"
                    loading="eager"
                    fetchPriority="high"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Clean full-width quiet details bar */}
          <div className="relative z-10 border-y border-[#2b2622]/10 bg-[#f4f0e8]">
            <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-4 px-5 py-5 min-[420px]:grid-cols-2 min-[420px]:gap-6 sm:px-8 lg:grid-cols-4 lg:px-12">
              <div>
                <p className="text-xs text-[#655e57]">Location</p>
                <p className="mt-0.5 text-sm font-medium text-[#2b2622]">
                  {RESTAURANT.addressLine1}, Nairobi
                </p>
              </div>
              <div>
                <p className="text-xs text-[#655e57]">Status</p>
                <p className="mt-0.5 text-sm font-medium text-[#2b2622]">
                  {openStatus.label} · {openStatus.detail}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#655e57]">Opening hours</p>
                <p className="mt-0.5 tabular-nums text-sm font-medium text-[#2b2622]">
                  Mon–Fri 9am–9pm
                </p>
              </div>
              <div>
                <p className="text-xs text-[#655e57]">Reservations</p>
                <a
                  href={RESTAURANT.phoneHref}
                  className="mt-0.5 inline-block tabular-nums text-sm font-medium text-[#9a4f36] transition-colors hover:text-[#2b2622]"
                >
                  {RESTAURANT.phoneDisplay}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Our Story (curved transition envelope + circular iris image reveal) */}
        <section
          id="story"
          className="gsap-section-curve relative bg-[#faf8f3] py-20 lg:py-28"
        >
          <div className="story-inner mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-12 px-5 will-change-transform sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
            <div className="lg:col-span-6">
              <div className="gsap-iris-reveal overflow-hidden rounded-xl bg-[#e9e4da]">
                <DishImage
                  src={GENERATED_IMAGES.story}
                  alt="A freshly prepared meal with seasonal vegetables on stoneware plates"
                  fallbackTitle="Seasonal Cooking"
                  className="aspect-[4/3] w-full"
                />
              </div>
            </div>

            <div className="lg:col-span-6 lg:pl-4" data-motion-stagger>
              <p
                data-motion-item
                className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
              >
                Our story
              </p>
              <h2 className="font-display mt-2.5 text-[clamp(2rem,3.4vw,3rem)] font-medium leading-[1.1] tracking-tight text-[#2b2622] text-balance">
                <span className="mask-line">
                  <span className="gsap-mask-reveal block">
                    About <em className="italic text-[#9a4f36]">Happy Dining.</em>
                  </span>
                </span>
              </h2>
              <p
                data-motion-item
                className="mt-5 max-w-[60ch] text-[15.5px] leading-[1.7] text-[#4f4740]"
              >
                Happy Dining is a place to share a relaxed meal in the heart of
                Nairobi. Find us on Moi Avenue for lunch, dinner, or a meal with
                friends and family.
              </p>
              <p
                data-motion-item
                className="mt-4 max-w-[60ch] text-[15.5px] leading-[1.7] text-[#655e57]"
              >
                Our menu ranges from familiar favourites to dishes inspired by
                cuisines around the world, with appetizers, mains, desserts, and
                drinks. Let us know about dietary needs when you get in touch.
              </p>
              <a
                data-motion-item
                href="#menu"
                className="motion-link-underline mt-7 inline-flex min-h-[42px] items-center text-sm font-medium text-[#2b2622] transition-colors hover:text-[#9a4f36]"
              >
                Explore the menu
              </a>
            </div>
          </div>
        </section>

        {/* Floating Spherical 3D Food Menu + Optional Grid/List Views */}
        <MenuSection
          onSelectDish={handleInspectDish}
          onAddDishNote={handleToggleDishNote}
          notedDishes={notedDishes}
          menuStock={menuStock}
        />

        {/* Interactive Chef's Specials Exhibition */}
        <SpecialsSection
          onAddDishNote={handleToggleDishNote}
          notedDishes={notedDishes}
          onInspectSpecial={handleInspectSpecial}
          specialStock={specialStock}
        />

        {/* Sticky Services Showcase */}
        <section
          id="experience"
          className="gsap-section-curve border-t border-[#2b2622]/10 bg-[#faf8f3] py-20 lg:py-28"
        >
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
            {/* Pinned editorial left column */}
            <div className="lg:sticky lg:top-28 lg:col-span-5 lg:self-start">
              <p className="text-[13px] font-medium tracking-wide text-[#9a4f36]">
                Here for every occasion
              </p>
              <h2 className="font-display mt-2.5 text-[clamp(2rem,3.4vw,3.15rem)] font-medium leading-[1.08] tracking-tight text-[#2b2622]">
                <span className="mask-line">
                  <span className="gsap-mask-reveal block">
                    Our <em className="italic text-[#9a4f36]">services.</em>
                  </span>
                </span>
              </h2>
              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#655e57]">
                From quiet tables for two to lively gatherings with friends, we
                make every visit unhurried and warm.
              </p>

              {/* Dynamic active chapter indicator driven by scroll */}
              <div className="mt-8 space-y-3 border-t border-[#2b2622]/10 pt-6">
                {SERVICES.map((service, idx) => {
                  const isActive = activeServiceIdx === idx;
                  return (
                    <div
                      key={service.number}
                      className={`flex items-baseline justify-between gap-4 transition-colors duration-200 ${
                        isActive ? 'text-[#2b2622]' : 'text-[#8e847b]'
                      }`}
                    >
                      <span className="font-display text-lg font-medium">
                        {service.kicker}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-[1.5px] flex-1 max-w-[72px] origin-left bg-[#9a4f36] transition-transform duration-300 ${
                          isActive ? 'scale-x-100' : 'scale-x-0'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-8">
                <MagneticButton strength={0.22}>
                  <a
                    href="#reservation"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#3b2c25] px-6 py-2.5 text-sm font-medium text-[#faf8f3] transition-colors hover:bg-[#9a4f36]"
                  >
                    Plan your visit
                  </a>
                </MagneticButton>
              </div>
            </div>

            {/* Scrolling visual story cards on right */}
            <div className="space-y-10 lg:col-span-7">
              {SERVICES.map((service, idx) => (
                <article
                  key={service.number}
                  data-motion-parallax={14 + idx * 14}
                  ref={(el) => {
                    serviceCardRefs.current[idx] = el;
                  }}
                  className="will-change-transform"
                >
                  <TiltCard maxTilt={4} className="overflow-hidden rounded-xl">
                    <div className="gsap-clip-reveal group relative flex min-h-[360px] flex-col justify-end overflow-hidden rounded-xl sm:min-h-[420px]">
                      <DishImage
                        src={service.image}
                        alt={service.alt}
                        fallbackTitle={service.title}
                        className="absolute inset-0 h-full w-full"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1f1713]/88 via-[#1f1713]/38 to-transparent"
                        aria-hidden="true"
                      />
                      <div className="relative z-10 max-w-md p-7 text-[#faf8f3] sm:p-9">
                        <p className="text-xs font-medium tracking-wide text-[#e8ad92]">
                          {service.kicker}
                        </p>
                        <h3 className="font-display mt-2 text-3xl font-medium leading-[1.12]">
                          {service.title}
                        </h3>
                        <p className="mt-2.5 text-[15px] leading-relaxed text-[#ece2d8]">
                          {service.description}
                        </p>
                      </div>
                    </div>
                  </TiltCard>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Reservation */}
        <ReservationSection
          notedDishes={notedDishes}
          onRemoveDishNote={(dishName) =>
            setNotedDishes((prev) => prev.filter((item) => item !== dishName))
          }
          onClearDishNotes={() => setNotedDishes([])}
          onContactAction={triggerContactToast}
        />

        {/* Plan your visit */}
        <section
          id="visit"
          className="gsap-section-curve border-t border-[#2b2622]/10 bg-[#faf8f3] py-20 lg:py-28"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
            <div className="max-w-xl" data-motion-stagger>
              <p
                data-motion-item
                className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
              >
                Plan your visit
              </p>
              <h2 className="font-display mt-2.5 text-[clamp(2rem,3.4vw,3rem)] font-medium leading-[1.1] tracking-tight text-[#2b2622]">
                <span className="mask-line">
                  <span className="gsap-mask-reveal block">
                    Find <em className="italic text-[#9a4f36]">us.</em>
                  </span>
                </span>
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
              <div className="gsap-iris-reveal relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-xl border border-[#2b2622]/12 bg-[#efe8dc] p-7 lg:col-span-7">
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-65"
                  viewBox="0 0 800 440"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <rect width="800" height="440" fill="#efe8dc" />
                  <g fill="#e4dbcb">
                    <rect x="40" y="36" width="160" height="100" rx="6" />
                    <rect x="240" y="36" width="210" height="100" rx="6" />
                    <rect x="490" y="36" width="180" height="100" rx="6" />
                    <rect x="710" y="36" width="90" height="100" rx="6" />
                    <rect x="40" y="176" width="160" height="110" rx="6" />
                    <rect x="240" y="176" width="210" height="110" rx="6" />
                    <rect x="490" y="176" width="180" height="110" rx="6" />
                    <rect x="710" y="176" width="90" height="110" rx="6" />
                    <rect x="40" y="326" width="160" height="90" rx="6" />
                    <rect x="240" y="326" width="210" height="90" rx="6" />
                    <rect x="490" y="326" width="180" height="90" rx="6" />
                  </g>
                  <path d="M0 306 L800 146" stroke="#faf8f3" strokeWidth="18" />
                  <path
                    d="M0 306 L800 146"
                    stroke="#c8bdae"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                  />
                  <path d="M220 0 L220 440" stroke="#faf8f3" strokeWidth="12" />
                  <path d="M470 0 L470 440" stroke="#faf8f3" strokeWidth="14" />
                  <path d="M690 0 L690 440" stroke="#faf8f3" strokeWidth="10" />
                </svg>

                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium tracking-wide text-[#5c5147]">
                      Nairobi CBD
                    </p>
                    <p className="font-display mt-1 text-xl font-medium text-[#2b2622]">
                      Moi Avenue
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#4f4740]">
                    {openStatus.label} · {openStatus.detail}
                  </span>
                </div>

                <div className="relative z-10 my-8 flex items-center justify-center">
                  <div className="relative flex h-14 w-14 items-center justify-center">
                    <span
                      aria-hidden="true"
                      className="animate-pin-ring pointer-events-none absolute inset-0 rounded-full border border-[#9a4f36]/60"
                    />
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#3b2c25] text-[#faf8f3] shadow-md transition-transform duration-300 hover:scale-110">
                      <MapPin
                        className="h-6 w-6 text-[#e5a88d]"
                        strokeWidth={1.8}
                      />
                    </div>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <MagneticButton strength={0.2}>
                    <a
                      href={RESTAURANT.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#3b2c25] px-5 py-2 text-sm font-medium text-[#faf8f3] transition-colors hover:bg-[#9a4f36] active:scale-[0.97] whitespace-nowrap shrink-0"
                    >
                      Get directions
                      <ArrowUpRight
                        className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </a>
                  </MagneticButton>
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[#2b2622]/15 bg-[#faf8f3] px-4 py-2 text-sm font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36] whitespace-nowrap shrink-0"
                  >
                    {copiedAddress ? (
                      <>
                        <Check className="h-4 w-4 text-[#9a4f36]" />
                        Address copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy address
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div
                data-motion-stagger
                className="flex flex-col justify-between divide-y divide-[#2b2622]/10 rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-7 lg:col-span-5"
              >
                <div data-motion-item className="pb-6">
                  <p className="text-xs font-medium tracking-wide text-[#655e57]">
                    Find the door
                  </p>
                  <h3 className="font-display mt-2 text-2xl font-medium leading-snug text-[#2b2622]">
                    {RESTAURANT.addressLine1}
                    <br />
                    {RESTAURANT.addressLine2}
                  </h3>
                </div>

                <div data-motion-item className="py-6">
                  <p className="text-xs font-medium tracking-wide text-[#655e57]">
                    When we&apos;re here
                  </p>
                  <div className="mt-3 space-y-2.5 text-[15px]">
                    {RESTAURANT.hours.map((entry) => (
                      <div
                        key={entry.days}
                        className="flex items-center justify-between gap-4"
                      >
                        <span className="text-[#4f4740]">{entry.days}</span>
                        <span className="tabular-nums font-medium text-[#2b2622]">
                          {entry.time}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div data-motion-item className="pt-6">
                  <p className="text-xs font-medium tracking-wide text-[#655e57]">
                    Say hello
                  </p>
                  <a
                    href={RESTAURANT.phoneHref}
                    onClick={() => triggerContactToast('phone')}
                    className="motion-link-underline mt-2 inline-flex items-center gap-2 font-display text-2xl font-medium tabular-nums text-[#2b2622] transition-colors hover:text-[#9a4f36]"
                  >
                    {RESTAURANT.phoneDisplay}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Share your experience / Rating */}
        <RatingSection onContactAction={triggerContactToast} />

        {/* Questions or feedback strip + Instant Auto-Response Inquiry Form */}
        <section
          id="feedback"
          className="gsap-section-curve border-t border-[#2b2622]/10 bg-[#f4f0e8] py-16 lg:py-24"
        >
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
            <div
              data-motion-stagger
              className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-12"
            >
              <div className="lg:col-span-5">
                <p
                  data-motion-item
                  className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
                >
                  We&apos;re here to help
                </p>
                <h2 className="font-display mt-2 text-[clamp(1.9rem,3vw,2.6rem)] font-medium leading-[1.12] tracking-tight text-[#2b2622]">
                  <span className="mask-line">
                    <span className="gsap-mask-reveal block">
                      Questions or <em className="italic text-[#9a4f36]">feedback?</em>
                    </span>
                  </span>
                </h2>
                <p
                  data-motion-item
                  className="mt-3 max-w-md text-[15px] leading-relaxed text-[#655e57]"
                >
                  Reach out directly or send a quick inquiry for an instant
                  automatic reply across SMS, WhatsApp, or Email.
                </p>

                <div data-motion-item className="mt-6 flex flex-wrap items-center gap-2.5">
                  <MagneticButton strength={0.2}>
                    <a
                      href={`https://wa.me/${RESTAURANT.whatsappNumber}?text=${encodeURIComponent(
                        "Hello Happy Dining, I'd like to share some feedback.",
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => triggerContactToast('whatsapp')}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#3b2c25] px-4 py-2.5 text-sm font-medium text-[#faf8f3] transition-colors hover:bg-[#9a4f36] active:scale-[0.97] whitespace-nowrap shrink-0"
                    >
                      Message us on WhatsApp
                    </a>
                  </MagneticButton>
                  <MagneticButton strength={0.18}>
                    <a
                      href={RESTAURANT.phoneHref}
                      onClick={() => triggerContactToast('phone')}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#2b2622]/18 bg-[#faf8f3] px-4 py-2.5 text-sm font-medium tabular-nums text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36] whitespace-nowrap shrink-0"
                    >
                      Call {RESTAURANT.phoneDisplay}
                    </a>
                  </MagneticButton>
                  <a
                    href={`sms:${RESTAURANT.phoneHref.replace('tel:', '')}?body=${encodeURIComponent(
                      'Hello Happy Dining, I have a quick question.',
                    )}`}
                    onClick={() => triggerContactToast('sms')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#2b2622]/18 bg-[#faf8f3] px-4 py-2.5 text-sm font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36] whitespace-nowrap shrink-0"
                  >
                    Send an SMS
                  </a>
                </div>
                <div data-motion-item className="mt-4 flex flex-col gap-1 text-sm text-[#655e57]">
                  <a
                    href={`mailto:${RESTAURANT.email}`}
                    onClick={() => triggerContactToast('email')}
                    className="motion-link-underline w-fit break-all font-medium text-[#2b2622] transition-colors hover:text-[#9a4f36]"
                  >
                    Email {RESTAURANT.email}
                  </a>
                  <p className="text-xs">
                    Our team replies by SMS, WhatsApp, or email during opening hours.
                  </p>
                </div>
              </div>

              <div data-motion-item className="lg:col-span-7">
                <QuickInquiryCard />
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="gsap-section-curve border-t border-[#2b2622]/10 bg-[#faf8f3] py-20 lg:py-24"
        >
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
            <div className="lg:col-span-5" data-motion-stagger>
              <p
                data-motion-item
                className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
              >
                Good to know
              </p>
              <h2 className="font-display mt-2.5 text-[clamp(2rem,3.2vw,2.75rem)] font-medium leading-[1.12] tracking-tight text-[#2b2622]">
                <span className="mask-line">
                  <span className="gsap-mask-reveal block">
                    Frequently asked
                  </span>
                </span>
                <span className="mask-line">
                  <span className="gsap-mask-reveal block">
                    <em className="italic text-[#9a4f36]">questions.</em>
                  </span>
                </span>
              </h2>
            </div>

            <div
              data-motion-stagger
              className="divide-y divide-[#2b2622]/12 border-y border-[#2b2622]/12 lg:col-span-7"
            >
              {FAQS.map((item) => {
                const isOpen = openFaq === item.id;
                return (
                  <div
                    key={item.id}
                    data-motion-item
                    className={`rounded-md px-2 py-1 transition-colors duration-250 sm:px-3 ${
                      isOpen ? 'bg-[#f4f0e8]/65' : ''
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : item.id)}
                      className="flex min-h-[60px] w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[#9a4f36]"
                    >
                      <span
                        className={`font-display text-lg font-medium transition-colors sm:text-xl ${
                          isOpen ? 'text-[#9a4f36]' : 'text-[#2b2622]'
                        }`}
                      >
                        {item.question}
                      </span>
                      <Plus
                        className={`h-5 w-5 shrink-0 text-[#9a4f36] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isOpen ? 'rotate-45' : ''
                        }`}
                        strokeWidth={1.7}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      className={`accordion-panel ${
                        isOpen
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div>
                        <div className="pb-5 pr-8 text-[15px] leading-relaxed text-[#655e57]">
                          {'isContact' in item && item.isContact ? (
                            <p>
                              Call us on{' '}
                              <a
                                href={RESTAURANT.phoneHref}
                                className="font-medium tabular-nums text-[#2b2622] underline underline-offset-4 hover:text-[#9a4f36]"
                              >
                                {RESTAURANT.phoneDisplay}
                              </a>{' '}
                              or use the{' '}
                              <a
                                href="#reservation"
                                className="font-medium text-[#2b2622] underline underline-offset-4 hover:text-[#9a4f36]"
                              >
                                reservation form
                              </a>{' '}
                              and we&apos;ll get back to you.
                            </p>
                          ) : (
                            <p>{item.answer}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="gsap-section-curve overflow-hidden border-t border-[#2b2622]/12 bg-[#2c211c] text-[#efe7de]">
        <div className="footer-inner mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-12">
          <div className="flex items-center justify-between gap-6 border-b border-white/10 pb-10">
            <a
              href="#top"
              aria-label="Happy Dining home"
              className="inline-flex items-center gap-2.5 font-display text-2xl font-semibold tracking-tight text-[#faf8f3]"
            >
              <BrandMark tone="dark" />
              <span>
                Happy <span className="italic text-[#e5a88d]">Dining</span>
              </span>
            </a>
            <MagneticButton strength={0.22}>
              <a
                href="#top"
                className="group inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 px-4 text-xs font-medium tracking-wide text-[#d4c5b9] transition-colors hover:border-[#e5a88d]/60 hover:text-[#faf8f3]"
              >
                Back to top
                <ArrowUp
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </a>
            </MagneticButton>
          </div>

          <div
            data-motion-stagger
            className="grid grid-cols-1 gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div data-motion-item>
              <p className="text-xs font-medium tracking-wide text-[#df9c7f]">
                Visit us
              </p>
              <address className="mt-3 not-italic text-sm leading-relaxed text-[#e6dbd1]">
                {RESTAURANT.addressLine1}
                <br />
                {RESTAURANT.addressLine2}
              </address>
              <a
                href={RESTAURANT.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="motion-link-underline mt-3 inline-block text-sm font-medium text-[#faf8f3] transition-colors hover:text-[#e5a88d]"
              >
                Get directions
              </a>
            </div>

            <div data-motion-item>
              <p className="text-xs font-medium tracking-wide text-[#df9c7f]">
                Contact us
              </p>
              <div className="mt-3 flex flex-col items-start gap-2 text-sm text-[#e6dbd1]">
                <a
                  href={RESTAURANT.phoneHref}
                  onClick={() => triggerContactToast('phone')}
                  className="motion-link-underline tabular-nums transition-colors hover:text-[#faf8f3]"
                >
                  {RESTAURANT.phoneDisplay}
                </a>
                <a
                  href={`mailto:${RESTAURANT.email}`}
                  onClick={() => triggerContactToast('email')}
                  className="motion-link-underline break-all transition-colors hover:text-[#faf8f3]"
                >
                  {RESTAURANT.email}
                </a>
                <a
                  href={`https://wa.me/${RESTAURANT.whatsappNumber}?text=${encodeURIComponent(
                    'Hello Happy Dining',
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => triggerContactToast('whatsapp')}
                  className="motion-link-underline transition-colors hover:text-[#faf8f3]"
                >
                  Chat on WhatsApp
                </a>
                <a
                  href={`sms:${RESTAURANT.phoneHref.replace('tel:', '')}?body=${encodeURIComponent(
                    'Hello Happy Dining',
                  )}`}
                  onClick={() => triggerContactToast('sms')}
                  className="motion-link-underline transition-colors hover:text-[#faf8f3]"
                >
                  Send an SMS
                </a>
              </div>
            </div>

            <div data-motion-item>
              <p className="text-xs font-medium tracking-wide text-[#df9c7f]">
                Opening hours
              </p>
              <div className="mt-3 space-y-2.5 text-sm text-[#e6dbd1]">
                {RESTAURANT.hours.map((entry) => (
                  <p key={entry.days}>
                    <span className="block text-[#c8b9ac]">{entry.days}</span>
                    <span className="tabular-nums text-[#faf8f3]">
                      {entry.time}
                    </span>
                  </p>
                ))}
              </div>
            </div>

            <div data-motion-item>
              <p className="text-xs font-medium tracking-wide text-[#df9c7f]">
                Good to know
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#d9cbc0]">
                Freshly prepared food, warm service, and a table ready for good
                company.
              </p>
            </div>
          </div>

          {/* Monumental masked footer wordmark */}
          <div className="border-t border-white/10 py-8">
            <p
              aria-hidden="true"
              className="font-display select-none text-center text-[clamp(2.8rem,9.5vw,7.5rem)] font-medium leading-[0.95] tracking-tight text-[#faf8f3]/[0.08]"
            >
              <span className="mask-line">
                <span className="gsap-mask-reveal block">
                  Happy <em className="italic text-[#e5a88d]/25">Dining</em>
                </span>
              </span>
            </p>
          </div>

          <div className="flex flex-col justify-between gap-3 border-t border-white/10 pt-8 text-xs text-[#bcae9f] sm:flex-row sm:items-center">
            <span>
              © {currentYear} Happy Dining. Made with care in Nairobi.
            </span>
            <div className="flex items-center gap-4">
              <span>Good food. Good company.</span>
              <button
                type="button"
                onClick={() => {
                  window.history.replaceState(null, '', '#staff');
                  setShowStaffConsole(true);
                  window.scrollTo({ top: 0 });
                }}
                className="text-[#c9bbb0] underline underline-offset-4 transition-colors hover:text-[#faf8f3]"
              >
                Staff Console
              </button>
            </div>
          </div>
        </div>
      </footer>

      <DishModal
        dish={selectedDish}
        isNoted={selectedDish ? notedDishes.includes(selectedDish.name) : false}
        onClose={() => setSelectedDish(null)}
        onAddNote={handleToggleDishNote}
      />

      <ContactToast
        toast={contactToast}
        onDismiss={() => setContactToast(null)}
      />

      <button
        type="button"
        onClick={() => setShowOrderDrawer(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#3b2c25] text-[#faf8f3] px-4 py-3 text-sm font-medium shadow-[0_12px_28px_rgba(43,38,34,0.28)] hover:bg-[#9a4f36] transition-colors cursor-pointer"
        aria-label="Order online"
      >
        <ShoppingBag className="w-4 h-4 text-[#e5a88d]" />
        <span>Order online</span>
      </button>

      <OrderDrawer
        open={showOrderDrawer}
        onClose={() => setShowOrderDrawer(false)}
        menuStock={menuStock}
        specialStock={specialStock}
      />
    </div>
  );
}
