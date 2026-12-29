import { useEffect } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { DishImage } from './DishImage';

export interface InspectableDish {
  name: string;
  description: string;
  price: string;
  meta: string;
  image: string;
  alt: string;
}

interface DishModalProps {
  dish: InspectableDish | null;
  isNoted: boolean;
  onClose: () => void;
  onAddNote: (name: string) => void;
}

export function DishModal({
  dish,
  isNoted,
  onClose,
  onAddNote,
}: DishModalProps) {
  useEffect(() => {
    if (!dish) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dish, onClose]);

  if (!dish) return null;

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#2b2622]/60 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dish-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-in relative max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-[#2b2622]/10 bg-[#faf8f3] text-[#2b2622] shadow-[0_28px_70px_rgba(43,38,34,0.28)]"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dish details"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#2b2622]/10 bg-[#faf8f3]/92 text-[#2b2622] backdrop-blur-sm transition-colors hover:bg-[#3b2c25] hover:text-[#faf8f3]"
        >
          <X className="h-5 w-5" />
        </button>

        <DishImage
          src={dish.image}
          alt={dish.alt}
          fallbackTitle={dish.name}
          className="aspect-[16/10] w-full shrink-0"
          loading="eager"
        />

        <div className="p-5 sm:p-7">
          <div className="flex items-center justify-between gap-4 text-xs text-[#655e57]">
            <span>{dish.meta}</span>
            <span className="tabular-nums text-sm font-semibold text-[#9a4f36]">
              {dish.price}
            </span>
          </div>

          <h3
            id="dish-modal-title"
            className="font-display mt-2 text-2xl font-medium text-[#2b2622]"
          >
            {dish.name}
          </h3>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[#4f4740]">
            {dish.description}
          </p>

          <p className="mt-4 text-xs text-[#655e57]">
            Let our team know about any allergies or dietary preferences when
            reserving your table.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onAddNote(dish.name)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md px-5 py-2.5 text-sm font-medium transition-colors ${
                isNoted
                  ? 'bg-[#3b2c25] text-[#faf8f3]'
                  : 'bg-[#9a4f36] text-[#faf8f3] hover:bg-[#7d3e29]'
              }`}
            >
              {isNoted ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={2.4} />
                  Noted for reservation
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Note for reservation
                </>
              )}
            </button>
            <a
              href="#reservation"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#2b2622]/20 px-4 py-2.5 text-sm font-medium text-[#2b2622] transition-colors hover:border-[#9a4f36] hover:text-[#9a4f36]"
            >
              Go to booking
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
