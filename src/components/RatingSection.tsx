import { useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { Check, Copy, Star } from 'lucide-react';
import { RESTAURANT } from '../data/restaurant';
import { Reveal } from './Reveal';

const RATING_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
const STORAGE_KEY = 'happy_dining_last_review';

interface SavedReview {
  rating: number;
  comment: string;
  savedAt: string;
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

export function RatingSection() {
  const [savedReview, setSavedReview] = useState<SavedReview | null>(
    loadSavedReview,
  );
  const [rating, setRating] = useState<number>(savedReview?.rating ?? 0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>(savedReview?.comment ?? '');
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(
    null,
  );
  const [readyToSend, setReadyToSend] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSurfaceMove = (event: MouseEvent<HTMLFormElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
    el.style.setProperty('--spot', '1');
  };

  const handleSurfaceLeave = (event: MouseEvent<HTMLFormElement>) => {
    event.currentTarget.style.setProperty('--spot', '0');
  };

  const displayedRating = hoverRating || rating;

  const reviewText = useMemo(() => {
    const lines = [
      'Hello Happy Dining, I would like to share my review.',
      `Rating: ${rating}/5 stars${RATING_LABELS[rating] ? ` (${RATING_LABELS[rating]})` : ''}`,
    ];
    if (comment.trim()) {
      lines.push(`Comment: ${comment.trim()}`);
    }
    return lines.join('\n');
  }, [rating, comment]);

  const whatsappReviewUrl = `https://wa.me/${RESTAURANT.whatsappNumber}?text=${encodeURIComponent(
    reviewText,
  )}`;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rating) {
      setMessage({
        text: 'Please select a star rating before sending your review.',
        isError: true,
      });
      return;
    }

    const next: SavedReview = {
      rating,
      comment: comment.trim(),
      savedAt: new Date().toLocaleDateString('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    };
    setSavedReview(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable; keep session state
    }

    setReadyToSend(true);
    setMessage({
      text: 'Your review is ready! Tap "Send on WhatsApp" below to share it with our team.',
      isError: false,
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reviewText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage({
        text: 'Copy was blocked by your browser. Please use the WhatsApp button.',
        isError: false,
      });
    }
  };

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
          <form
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
              {[1, 2, 3, 4, 5].map((value) => {
                const active = value <= displayedRating;
                const isSelectedExact = rating === value;
                return (
                  <button
                    key={value}
                    type="button"
                    data-motion-item
                    role="radio"
                    aria-checked={isSelectedExact}
                    aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                    onMouseEnter={() => setHoverRating(value)}
                    onFocus={() => setHoverRating(value)}
                    onBlur={() => setHoverRating(0)}
                    onClick={() => {
                      setRating(value);
                      setReadyToSend(false);
                      setMessage(null);
                    }}
                    onKeyDown={(event) => {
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
                      setReadyToSend(false);
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-transparent transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:scale-115 hover:bg-[#9a4f36]/[0.09] hover:shadow-[0_8px_18px_-10px_rgba(154,79,54,0.45)] active:scale-95 focus-visible:border-[#9a4f36]"
                  >
                    <Star
                      key={`${value}-${isSelectedExact ? 'sel' : 'unsel'}`}
                      className={`h-7 w-7 transition-[color,fill,transform] duration-200 ${
                        isSelectedExact ? 'animate-star-pop' : ''
                      } ${
                        active
                          ? 'fill-[#9a4f36] text-[#9a4f36]'
                          : 'fill-transparent text-[#b9afa4]'
                      }`}
                      strokeWidth={1.6}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-sm font-medium text-[#4f4740]">
                {displayedRating > 0
                  ? `${displayedRating} out of 5 · ${RATING_LABELS[displayedRating]}`
                  : 'Select a rating'}
              </span>
            </div>
          </fieldset>

          <label className="motion-field mt-6 flex flex-col gap-1.5">
            <span className="text-sm font-medium text-[#2b2622]">
              Your comment{' '}
              <span className="text-xs font-normal text-[#655e57]">
                Optional
              </span>
            </span>
            <textarea
              rows={3}
              value={comment}
              onChange={(event) => {
                setComment(event.target.value);
                setReadyToSend(false);
              }}
              placeholder="Tell us what you enjoyed or how we can improve..."
              className="motion-input rounded-md border border-[#2b2622]/15 bg-white px-3.5 py-2.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
            />
          </label>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="motion-btn-sheen inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#3b2c25] px-6 py-2.5 text-sm font-medium text-[#faf8f3] transition-[background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#9a4f36] hover:shadow-[0_12px_24px_-12px_rgba(154,79,54,0.55)] active:translate-y-0 whitespace-nowrap shrink-0"
            >
              Prepare review
            </button>

            {readyToSend && rating > 0 && (
              <div className="animate-view-swap flex flex-wrap items-center gap-3">
                <a
                  href={whatsappReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="motion-btn-sheen inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#9a4f36] px-5 py-2.5 text-sm font-medium text-white transition-[background-color,transform,box-shadow] hover:-translate-y-0.5 hover:bg-[#7d3e29] hover:shadow-[0_12px_22px_-12px_rgba(125,62,41,0.55)] active:translate-y-0 whitespace-nowrap shrink-0"
                >
                  Send on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-sm font-medium text-[#4f4740] hover:text-[#2b2622] whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-[#9a4f36]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy text
                    </>
                  )}
                </button>
              </div>
            )}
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
          </form>
        </Reveal>
      </div>
    </section>
  );
}
