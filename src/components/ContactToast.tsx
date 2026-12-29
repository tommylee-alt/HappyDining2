import { useEffect } from 'react';
import { MessageCircle, MessageSquareText, X } from 'lucide-react';
import { RESTAURANT } from '../data/restaurant';

export type ContactChannel = 'whatsapp' | 'email' | 'phone' | 'sms';

export interface ContactToastState {
  channel: ContactChannel;
  id: number;
}

interface ContactToastProps {
  toast: ContactToastState | null;
  onDismiss: () => void;
}

const CHANNEL_COPY: Record<ContactChannel, string> = {
  whatsapp: 'Opening WhatsApp chat with Happy Dining…',
  email: 'Drafting your email to our team…',
  phone: `Ready to call ${RESTAURANT.phoneDisplay}…`,
  sms: `Opening SMS to ${RESTAURANT.phoneDisplay}…`,
};

export function ContactToast({ toast, onDismiss }: ContactToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="animate-toast-enter fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 overflow-hidden rounded-full border border-[#FAF7F2]/20 bg-[#2E211C] text-[#FAF7F2] shadow-[0_22px_50px_-16px_rgba(24,16,12,0.58)]"
    >
      <div className="flex items-center gap-3 px-4 py-3 sm:gap-3.5 sm:px-5">
        {/* Unique micro-animated icon per contact channel */}
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center">
          {toast.channel === 'whatsapp' && (
            <>
              <span
                aria-hidden="true"
                className="animate-wa-ring-1 pointer-events-none absolute inset-0 rounded-full border border-[#DFBA7B]/65"
              />
              <span
                aria-hidden="true"
                className="animate-wa-ring-2 pointer-events-none absolute inset-0 rounded-full border border-[#DFBA7B]/45"
              />
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF7F2]/10 text-[#DFBA7B]">
                <MessageCircle className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
              </span>
            </>
          )}

          {toast.channel === 'sms' && (
            <span className="animate-sms-bubble relative flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF7F2]/10 text-[#DFBA7B]">
              <MessageSquareText className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
            </span>
          )}

          {toast.channel === 'email' && (
            <span className="animate-envelope-send relative flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF7F2]/10 text-[#DFBA7B]">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 overflow-visible"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="6"
                  width="18"
                  height="12"
                  rx="2"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path
                  d="M3.5 7l8.5 6 8.5-6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="animate-envelope-flap"
                />
              </svg>
            </span>
          )}

          {toast.channel === 'phone' && (
            <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF7F2]/10 text-[#DFBA7B]">
              <svg
                viewBox="0 0 24 24"
                className="animate-phone-ring h-4 w-4"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          )}
        </span>

        <p className="min-w-0 flex-1 truncate text-[13px] font-medium tracking-[0.01em] text-[#FAF7F2] sm:text-[13.5px]">
          {CHANNEL_COPY[toast.channel]}
        </p>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#C9BBB0] transition-colors hover:bg-white/10 hover:text-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBA7B]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Thin gold progress hairline shrinking along bottom edge */}
      <div className="h-[2px] w-full bg-white/10" aria-hidden="true">
        <div className="animate-toast-progress h-full w-full bg-[#DFBA7B]" />
      </div>
    </div>
  );
}
