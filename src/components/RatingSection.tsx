import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { Check, Copy, Mail, MessageCircle, MessageSquareText, Star } from 'lucide-react';
import { RESTAURANT } from '../data/restaurant';
import { Reveal } from './Reveal';
import type { ContactChannel } from './ContactToast';
import { AutoResponseReceiptCard } from './AutoResponseReceiptCard';
import {
  RequestError,
  submitGuestFeedback,
  type AutoResponseReceipt,
} from '../lib/api';

const RATING_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
const STORAGE_KEY = 'happy_dining_last_review';

type SealPhase = 'idle' | 'sealing' | 'sealed';

interface SavedReview {
  rating: number;
  comment: string;
  savedAt: string;
}

interface RatingSectionProps {
  onContactAction?: (channel: ContactChannel) => void;
}

function loadSavedReview(): SavedReview | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedReview;
    if (typeof parsed.rating === 'number' && parsed.rating >= 1 && parsed.rating <= 5) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function RatingSection({ onContactAction }: RatingSectionProps) {
  const [savedReview, setSavedReview] = useState<SavedReview | null>(
    loadSavedReview,
  );
  const [rating, setRating] = useState<number>(savedReview?.rating ?? 0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>(savedReview?.comment ?? '');
  const [guestName, setGuestName] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [notifyChannels, setNotifyChannels] = useState<Array<'sms' | 'whatsapp' | 'email'>>([
    'sms',
    'whatsapp',
    'email',
  ]);
  const [autoResponses, setAutoResponses] = useState<AutoResponseReceipt[]>([]);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(
    null,
  );
  const [phase, setPhase] = useState<SealPhase>('idle');
  const [sealedRating, setSealedRating] = useState<number>(0);
  const [sealedComment, setSealedComment] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [persistedToDb, setPersistedToDb] = useState(false);

  const toggleNotifyChannel = (channel: 'sms' | 'whatsapp' | 'email') => {
    setNotifyChannels((prev) =>
      prev.includes(channel)
        ? prev.filter((item) => item !== channel)
        : [...prev, channel],
    );
  };

  const sealTimerRef = useRef<number>(0);

  useEffect(() => {
    return () => window.clearTimeout(sealTimerRef.current);
  }, []);

  const handleSurfaceMove = (event: MouseEvent<HTMLDivElement | HTMLFormElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
    el.style.setProperty('--spot', '1');
  };

  const handleSurfaceLeave = (event: MouseEvent<HTMLDivElement | HTMLFormElement>) => {
    event.currentTarget.style.setProperty('--spot', '0');
  };

  const displayedRating = hoverRating || rating;
  const activeReviewRating = phase === 'sealed' ? sealedRating : rating;
  const activeReviewComment = phase === 'sealed' ? sealedComment : comment.trim();

  const reviewText = useMemo(() => {
    const lines = [
      'Hello Happy Dining, I would like to share my review.',
      `Rating: ${activeReviewRating}/5 stars${RATING_LABELS[activeReviewRating] ? ` (${RATING_LABELS[activeReviewRating]})` : ''}`,
    ];
    if (activeReviewComment) {
      lines.push(`Comment: ${activeReviewComment}`);
    }
    return lines.join('\n');
  }, [activeReviewRating, activeReviewComment]);

  const whatsappReviewUrl = `https://wa.me/${RESTAURANT.whatsappNumber}?text=${encodeURIComponent(
    reviewText,
  )}`;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rating) {
      setMessage({
        text: 'Please select a star rating before sealing your review.',
        isError: true,
      });
      return;
    }

    const trimmedComment = comment.trim();
    const next: SavedReview = {
      rating,
      comment: trimmedComment,
      savedAt: new Date().toLocaleDateString('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    };
    setSavedReview(next);
    setSealedRating(rating);
    setSealedComment(trimmedComment);
    setMessage(null);
    setCopied(false);
    setPersistedToDb(false);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable; keep session state
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced) {
      setPhase('sealing');
    }

    try {
      const saved = await submitGuestFeedback({
        rating,
        comment: trimmedComment,
        guestName: guestName.trim() || undefined,
        confirmationCode: confirmationCode.trim().toUpperCase() || undefined,
        guestEmail: guestEmail.trim() || undefined,
        guestPhone: guestPhone.trim() || undefined,
        notifyChannels:
          guestEmail.trim() || guestPhone.trim() ? notifyChannels : undefined,
      });
      setPersistedToDb(true);
      setAutoResponses(saved?.autoResponses ?? []);
      setGuestName('');
      setConfirmationCode('');
      setGuestEmail('');
      setGuestPhone('');
    } catch (err) {
      if (err instanceof RequestError && err.status === 429) {
        setPhase('idle');
        setMessage({ text: err.message, isError: true });
        return;
      }
      // If backend API is unavailable (e.g. static preview), keep WhatsApp/copy flow graceful
      setPersistedToDb(false);
      setAutoResponses([]);
    }

    if (prefersReduced) {
      setPhase('sealed');
      return;
    }

    window.clearTimeout(sealTimerRef.current);
    sealTimerRef.current = window.setTimeout(() => {
      setPhase('sealed');
    }, 540);
  };

  const handleReset = () => {
    window.clearTimeout(sealTimerRef.current);
    setPhase('idle');
    setMessage(null);
    setCopied(false);
    setAutoResponses([]);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reviewText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setMessage({
        text: 'Copy was blocked by your browser. Please use the WhatsApp button.',
        isError: false,
      });
    }
  };

  const isPositiveRating = sealedRating >= 4;

  return (
    <section
      id="rating"
      className="gsap-section-curve border-t border-[#2b2622]/10 bg-[#faf8f3] py-20 lg:py-24"
    >
      <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-12">
        <div className="lg:col-span-5" data-motion-stagger>
          <p
            data-motion-item
            className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
          >
            Share your experience
          </p>
          <h2 className="font-display mt-2.5 text-[clamp(2rem,3.4vw,3rem)] font-medium leading-[1.1] tracking-tight text-[#2b2622] text-balance">
            <span className="mask-line">
              <span className="gsap-mask-reveal block">How was</span>
            </span>
            <span className="mask-line">
              <span className="gsap-mask-reveal block">
                <em className="italic text-[#9a4f36]">your visit?</em>
              </span>
            </span>
          </h2>
          <p
            data-motion-item
            className="mt-4 max-w-md text-[15px] leading-relaxed text-[#655e57]"
          >
            Choose a rating and leave a short comment for our team.
          </p>
          {savedReview && (
            <p data-motion-item className="mt-4 text-sm text-[#655e57]">
              Last saved rating:{' '}
              <span className="tabular-nums font-medium text-[#2b2622]">
                {savedReview.rating}/5 ({RATING_LABELS[savedReview.rating]})
              </span>{' '}
              · {savedReview.savedAt}
            </p>
          )}
        </div>

        <Reveal delay={100} className="lg:col-span-7">
          {phase === 'sealed' ? (
            <div
              key="guestbook-sealed"
              onMouseMove={handleSurfaceMove}
              onMouseLeave={handleSurfaceLeave}
              role="status"
              aria-live="polite"
              className="motion-form-surface animate-guestbook-settle relative overflow-hidden rounded-xl border border-[#2E211C]/15 bg-[#FAF7F2] p-7 text-[#2E211C] shadow-[0_24px_54px_-24px_rgba(46,33,28,0.22)] sm:p-10"
            >
              {/* Subtle espresso guestbook header hairline */}
              <div
                aria-hidden="true"
                className="mx-auto mb-6 flex max-w-sm items-center justify-center gap-3 text-[#C99A55]"
              >
                <span className="h-px flex-1 bg-[#2E211C]/12" />
                <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#655e57]">
                  Guestbook Note
                </span>
                <span className="h-px flex-1 bg-[#2E211C]/12" />
              </div>

              <div className="mx-auto max-w-lg text-center">
                {/* Circular ink/wax seal with sequential stroke-dashoffset checkmark */}
                <div className="mx-auto flex h-16 w-16 items-center justify-center">
                  <svg
                    viewBox="0 0 52 52"
                    className="h-16 w-16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="26"
                      cy="26"
                      r="22"
                      stroke="#2E211C"
                      strokeWidth="1.4"
                      className="animate-seal-ring"
                    />
                    <circle
                      cx="26"
                      cy="26"
                      r="17.5"
                      stroke="#C99A55"
                      strokeWidth="0.9"
                      opacity="0.7"
                    />
                    <path
                      d="M17.5 26.5l5.8 5.8L35 20.5"
                      stroke="#2E211C"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-seal-check"
                    />
                  </svg>
                </div>

                {/* Soft gold star echo */}
                <div
                  className="animate-note-line-in mt-4 flex items-center justify-center gap-1"
                  style={{ animationDelay: '580ms' }}
                  aria-label={`Rated ${sealedRating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Star
                      key={value}
                      className={`h-4 w-4 ${
                        value <= sealedRating
                          ? 'fill-[#C99A55] text-[#C99A55]'
                          : 'fill-transparent text-[#2E211C]/20'
                      }`}
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  ))}
                  <span className="ml-2 tabular-nums text-xs font-medium text-[#655e57]">
                    {sealedRating}/5 · {RATING_LABELS[sealedRating]}
                  </span>
                </div>

                {/* Tailored serif confirmation line */}
                <h3
                  className="animate-note-line-in font-display mt-4 text-[clamp(1.5rem,2.6vw,2rem)] font-medium leading-[1.2] tracking-tight text-[#2E211C] text-balance"
                  style={{ animationDelay: '680ms' }}
                >
                  {isPositiveRating
                    ? 'Thank you for dining with us — we’re delighted you felt at home.'
                    : 'Thank you for helping us improve.'}
                </h3>

                <p
                  className="animate-note-line-in mt-3 text-[15px] leading-relaxed text-[#655e57]"
                  style={{ animationDelay: '780ms' }}
                >
                  {isPositiveRating
                    ? persistedToDb
                      ? 'Your feedback has been saved for our team to review. You can also share it on WhatsApp or copy the note.'
                      : 'Your review card is ready below. Share it with our team on WhatsApp or copy the note.'
                    : persistedToDb
                      ? 'Your note has been saved for our managers to follow up. Share it on WhatsApp if you would like a quicker reply.'
                      : 'Every honest note helps our kitchen and hosts do better. Share it on WhatsApp so our team can follow up personally.'}
                </p>

                {sealedComment && (
                  <blockquote
                    className="animate-note-line-in mx-auto mt-5 max-w-md border-y border-[#2E211C]/10 py-3 font-display text-[15px] italic text-[#4f4740]"
                    style={{ animationDelay: '860ms' }}
                  >
                    &ldquo;{sealedComment}&rdquo;
                  </blockquote>
                )}

                {autoResponses.length > 0 && (
                  <div
                    className="animate-note-line-in mx-auto max-w-md"
                    style={{ animationDelay: '890ms' }}
                  >
                    <AutoResponseReceiptCard
                      receipts={autoResponses}
                      tone="light"
                      heading={
                        isPositiveRating
                          ? 'Thank-you reply prepared'
                          : 'Manager follow-up prepared'
                      }
                    />
                  </div>
                )}

                <div
                  className="animate-note-line-in mt-7 flex flex-wrap items-center justify-center gap-3"
                  style={{ animationDelay: '920ms' }}
                >
                  <a
                    href={whatsappReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onContactAction?.('whatsapp')}
                    className="motion-btn-sheen inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#2E211C] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] transition-[background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#9a4f36] active:translate-y-0 whitespace-nowrap shrink-0"
                  >
                    Send on WhatsApp
                  </a>

                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-4 py-2.5 text-sm font-medium transition-[background-color,border-color,color] duration-200 whitespace-nowrap shrink-0 ${
                      copied
                        ? 'border-[#C99A55]/50 bg-[#2E211C]/[0.06] text-[#2E211C]'
                        : 'border-[#2E211C]/18 text-[#4f4740] hover:border-[#2E211C]/40 hover:text-[#2E211C]'
                    }`}
                  >
                    {copied ? (
                      <>
                        <svg
                          viewBox="0 0 24 24"
                          className="animate-copy-check h-4 w-4 text-[#9a4f36]"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M5 13l4.5 4.5L19 7"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        Copied note
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        Copy text
                      </>
                    )}
                  </button>
                </div>

                <div
                  className="animate-note-line-in mt-5"
                  style={{ animationDelay: '980ms' }}
                >
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-[#655e57] underline underline-offset-4 transition-colors hover:text-[#2E211C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9a4f36]"
                  >
                    Send another review
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form
              key="guestbook-form"
              onSubmit={handleSubmit}
              onMouseMove={handleSurfaceMove}
              onMouseLeave={handleSurfaceLeave}
              className="motion-form-surface rounded-xl border border-[#2b2622]/10 bg-[#f4f0e8] p-6 transition-[border-color,box-shadow] duration-300 hover:border-[#9a4f36]/30 hover:shadow-[0_20px_44px_-22px_rgba(43,38,34,0.22)] sm:p-8"
            >
              <fieldset>
                <legend className="text-sm font-medium text-[#2b2622]">
                  Your rating
                </legend>
                <div
                  role="radiogroup"
                  aria-label="Rating from 1 to 5 stars"
                  data-motion-stagger
                  className="mt-3 flex flex-wrap items-center gap-2"
                  onMouseLeave={() => setHoverRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((value, idx) => {
                    const active = value <= displayedRating;
                    const isSelectedExact = rating === value;
                    const driftPx = (3 - value) * 8;
                    const isRippling = phase === 'sealing';
                    return (
                      <button
                        key={value}
                        type="button"
                        data-motion-item
                        role="radio"
                        aria-checked={isSelectedExact}
                        aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                        style={
                          isRippling
                            ? ({
                                '--star-drift-x': `${driftPx}px`,
                                animationDelay: `${idx * 60}ms`,
                              } as CSSProperties)
                            : undefined
                        }
                        onMouseEnter={() => setHoverRating(value)}
                        onFocus={() => setHoverRating(value)}
                        onBlur={() => setHoverRating(0)}
                        onClick={() => {
                          if (phase !== 'idle') return;
                          setRating(value);
                          setMessage(null);
                        }}
                        onKeyDown={(event) => {
                          if (phase !== 'idle') return;
                          let next = value;
                          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                            next = Math.min(5, value + 1);
                          } else if (
                            event.key === 'ArrowLeft' ||
                            event.key === 'ArrowDown'
                          ) {
                            next = Math.max(1, value - 1);
                          } else {
                            return;
                          }
                          event.preventDefault();
                          setRating(next);
                        }}
                        className={`flex h-11 w-11 items-center justify-center rounded-full border border-transparent transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:scale-110 hover:bg-[#9a4f36]/[0.09] hover:shadow-[0_8px_18px_-10px_rgba(154,79,54,0.45)] active:scale-95 focus-visible:border-[#9a4f36] ${
                          isRippling ? 'animate-star-gold-ripple' : ''
                        }`}
                      >
                        <Star
                          key={`${value}-${isSelectedExact ? 'sel' : 'unsel'}-${phase}`}
                          className={`h-7 w-7 transition-[color,fill,transform] duration-200 ${
                            isSelectedExact && phase === 'idle'
                              ? 'animate-star-pop'
                              : ''
                          } ${
                            isRippling && value <= rating
                              ? 'fill-[#C99A55] text-[#C99A55]'
                              : active
                                ? 'fill-[#9a4f36] text-[#9a4f36]'
                                : 'fill-transparent text-[#b9afa4]'
                          }`}
                          strokeWidth={1.6}
                        />
                      </button>
                    );
                  })}
                  <span
                    className={`ml-2 text-sm font-medium text-[#4f4740] transition-opacity duration-300 ${
                      phase === 'sealing' ? 'opacity-0' : 'opacity-100'
                    }`}
                  >
                    {displayedRating > 0
                      ? `${displayedRating} out of 5 · ${RATING_LABELS[displayedRating]}`
                      : 'Select a rating'}
                  </span>
                </div>
              </fieldset>

              <div className={phase === 'sealing' ? 'animate-form-compress' : ''}>
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="motion-field flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-[#2b2622]">
                      Your name{' '}
                      <span className="text-xs font-normal text-[#655e57]">
                        Optional
                      </span>
                    </span>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(event) => setGuestName(event.target.value)}
                      placeholder="e.g. Amina"
                      className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
                    />
                  </label>
                  <label className="motion-field flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-[#2b2622]">
                      Booking code{' '}
                      <span className="text-xs font-normal text-[#655e57]">
                        Optional
                      </span>
                    </span>
                    <input
                      type="text"
                      value={confirmationCode}
                      onChange={(event) => setConfirmationCode(event.target.value.toUpperCase())}
                      placeholder="e.g. HD-AB1234"
                      className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3.5 text-[15px] uppercase tabular-nums text-[#2b2622] placeholder:text-[#8d847c]"
                    />
                  </label>
                </div>

                <label className="motion-field mt-4 flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Your comment{' '}
                    <span className="text-xs font-normal text-[#655e57]">
                      Optional
                    </span>
                  </span>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Tell us what you enjoyed or how we can improve..."
                    className="motion-input rounded-md border border-[#2b2622]/15 bg-white px-3.5 py-2.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
                  />
                </label>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="motion-field flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-[#2b2622]">
                      Email for reply{' '}
                      <span className="text-xs font-normal text-[#655e57]">
                        Optional
                      </span>
                    </span>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(event) => setGuestEmail(event.target.value)}
                      placeholder="you@example.com"
                      className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
                    />
                  </label>
                  <label className="motion-field flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-[#2b2622]">
                      Phone / WhatsApp{' '}
                      <span className="text-xs font-normal text-[#655e57]">
                        Optional
                      </span>
                    </span>
                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(event) => setGuestPhone(event.target.value)}
                      placeholder="+254 ..."
                      className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3.5 text-[15px] tabular-nums text-[#2b2622] placeholder:text-[#8d847c]"
                    />
                  </label>
                </div>

                {(guestEmail.trim() || guestPhone.trim()) && (
                  <fieldset className="mt-4">
                    <legend className="text-xs font-medium text-[#4f4740]">
                      Automatic reply via
                    </legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'sms', label: 'SMS', Icon: MessageSquareText },
                          { id: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
                          { id: 'email', label: 'Email', Icon: Mail },
                        ] as const
                      ).map(({ id, label, Icon }) => {
                        const checked = notifyChannels.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => toggleNotifyChannel(id)}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
                              checked
                                ? 'border-[#9a4f36] bg-white text-[#2b2622]'
                                : 'border-[#2b2622]/15 bg-transparent text-[#655e57]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 text-[#9a4f36]" aria-hidden="true" />
                            {label}
                            {checked && <Check className="h-3 w-3 text-[#9a4f36]" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={phase === 'sealing'}
                    className="motion-btn-sheen inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#2E211C] px-6 py-2.5 text-sm font-medium text-[#FAF7F2] transition-[background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#9a4f36] hover:shadow-[0_12px_24px_-12px_rgba(154,79,54,0.55)] active:translate-y-0 disabled:opacity-75 whitespace-nowrap shrink-0"
                  >
                    {phase === 'sealing' ? 'Sealing note…' : 'Prepare review'}
                  </button>
                </div>

                {message && (
                  <p
                    key={message.text}
                    role="status"
                    aria-live="polite"
                    className={`mt-4 text-sm leading-relaxed ${
                      message.isError
                        ? 'animate-error-shake text-[#8c2f1c]'
                        : 'animate-item-in text-[#4f4740]'
                    }`}
                  >
                    {message.text}
                  </p>
                )}
              </div>
            </form>
          )}
        </Reveal>
      </div>
    </section>
  );
}
