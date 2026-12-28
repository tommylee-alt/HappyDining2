import { useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { Check, Copy, Loader2, Mail, Phone, X } from 'lucide-react';
import {
  RESTAURANT,
  TABLE_OPTIONS,
  formatDisplayDate,
  formatDisplayTime,
  getLocalDateString,
} from '../data/restaurant';
import { Reveal } from './Reveal';
import { MagneticButton } from './MagneticButton';

interface ReservationSectionProps {
  notedDishes: string[];
  onRemoveDishNote: (dishName: string) => void;
  onClearDishNotes: () => void;
}

export function ReservationSection({
  notedDishes,
  onRemoveDishNote,
  onClearDishNotes,
}: ReservationSectionProps) {
  const minDate = useMemo(() => getLocalDateString(), []);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('19:00');
  const [guests, setGuests] = useState('2');
  const [phone, setPhone] = useState('');
  const [table, setTable] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const handleSurfaceMove = (event: MouseEvent<HTMLElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
    el.style.setProperty('--spot', '1');
  };

  const handleSurfaceLeave = (event: MouseEvent<HTMLElement>) => {
    event.currentTarget.style.setProperty('--spot', '0');
  };

  const handleTierMove = (event: MouseEvent<HTMLLabelElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--tx', `${x.toFixed(1)}%`);
    el.style.setProperty('--ty', `${y.toFixed(1)}%`);
    el.style.setProperty('--tspot', '1');
  };

  const handleTierLeave = (event: MouseEvent<HTMLLabelElement>) => {
    event.currentTarget.style.setProperty('--tspot', '0');
  };

  const selectedHours = useMemo(() => {
    if (!date) {
      return {
        min: '09:00',
        max: '22:00',
        hint: 'Mon–Fri 9am–9pm · Sat–Sun 10am–10pm',
      };
    }
    const parsed = new Date(`${date}T00:00:00`);
    const day = parsed.getDay();
    const isWeekend = day === 0 || day === 6;
    return isWeekend
      ? { min: '10:00', max: '22:00', hint: 'Weekend hours: 10am – 10pm' }
      : { min: '09:00', max: '21:00', hint: 'Weekday hours: 9am – 9pm' };
  }, [date]);

  const step1Done =
    name.trim().length > 0 && email.trim().length > 0 && phone.trim().length > 0;
  const step2Done = date.length > 0 && time.length > 0 && Number(guests) >= 1;
  const step3Touched = table.length > 0 || notes.trim().length > 0 || notedDishes.length > 0;
  const completedRequiredSteps = Number(step1Done) + Number(step2Done);

  const combinedNotes = useMemo(() => {
    const parts: string[] = [];
    if (notedDishes.length > 0) {
      parts.push(`Dishes of interest: ${notedDishes.join(', ')}`);
    }
    if (notes.trim()) {
      parts.push(notes.trim());
    }
    return parts.join('\n');
  }, [notedDishes, notes]);

  const whatsappText = useMemo(() => {
    const lines = ['Hello Happy Dining, I would like to request a reservation.'];
    if (name.trim()) lines.push(`Name: ${name.trim()}`);
    if (email.trim()) lines.push(`Email: ${email.trim()}`);
    if (phone.trim()) lines.push(`Phone: ${phone.trim()}`);
    if (date) lines.push(`Date: ${formatDisplayDate(date)}`);
    if (time) lines.push(`Time: ${formatDisplayTime(time)}`);
    if (guests) lines.push(`Guests: ${guests}`);
    if (table) lines.push(`Table preference: ${table}`);
    if (combinedNotes) lines.push(`Additional notes: ${combinedNotes}`);
    return lines.join('\n');
  }, [name, email, phone, date, time, guests, table, combinedNotes]);

  const whatsappUrl = useMemo(
    () =>
      `https://wa.me/${RESTAURANT.whatsappNumber}?text=${encodeURIComponent(
        whatsappText,
      )}`,
    [whatsappText],
  );

  const isBookingComplete = step1Done && step2Done;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity() || submitting) return;

    setSubmitting(true);
    setStatusMessage(null);

    const formData = new FormData();
    formData.append('_subject', 'Happy Dining reservation request');
    formData.append('name', name.trim());
    formData.append('email', email.trim());
    formData.append('date', date);
    formData.append('time', time);
    formData.append('guests', guests);
    formData.append('phone', phone.trim());
    if (table) formData.append('table', table);
    if (combinedNotes) formData.append('notes', combinedNotes);

    try {
      const response = await fetch(RESTAURANT.formspreeAction, {
        method: 'POST',
        body: formData,
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(
          `The reservation service returned an error (${response.status}).`,
        );
      }

      setStatusMessage({
        text: 'Thank you! Your reservation request has been submitted. Our team will contact you shortly to confirm availability.',
        isError: false,
      });
      setName('');
      setEmail('');
      setDate('');
      setTime('19:00');
      setGuests('2');
      setPhone('');
      setTable('');
      setNotes('');
      onClearDishNotes();
    } catch (error) {
      const message =
        error instanceof TypeError
          ? 'Unable to connect to the reservation service. Please check your internet connection.'
          : error instanceof Error
            ? error.message
            : 'An unexpected error occurred.';
      setStatusMessage({
        text: `Your reservation could not be submitted. ${message} You can also call ${RESTAURANT.phoneDisplay}.`,
        isError: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      setStatusMessage({
        text: 'Copy was blocked by your browser. You can still send via WhatsApp or Formspree.',
        isError: false,
      });
    }
  };

  return (
    <section
      id="reservation"
      className="gsap-section-curve relative bg-[#3b2c25] py-20 text-[#faf8f3] lg:py-28"
    >
      <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
        {/* Left intro column */}
        <div className="flex flex-col justify-between lg:col-span-5" data-motion-stagger>
          <div>
            <p
              data-motion-item
              className="text-[13px] font-medium tracking-wide text-[#df9c7f]"
            >
              Make a reservation
            </p>
            <h2 className="font-display mt-2.5 text-[clamp(2.25rem,3.6vw,3.35rem)] font-medium leading-[1.08] tracking-tight text-[#faf8f3] text-balance">
              <span className="mask-line">
                <span className="gsap-mask-reveal block">Save your</span>
              </span>
              <span className="mask-line">
                <span className="gsap-mask-reveal block">
                  <em className="italic text-[#e5a88d]">table.</em>
                </span>
              </span>
            </h2>
            <p
              data-motion-item
              className="mt-5 max-w-md text-[15.5px] leading-relaxed text-[#e4dad1]"
            >
              Enter your preferred date, time, party size, and contact details.
              Send with Formspree or WhatsApp and our team will reply through
              your chosen channel.
            </p>

            {/* Step overview / live summary */}
            <div className="mt-8 rounded-lg border border-white/15 bg-[#2f231d] p-5 transition-[border-color,box-shadow] duration-300 hover:border-[#e5a88d]/45 hover:shadow-[0_18px_36px_-18px_rgba(0,0,0,0.5)]">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-medium tracking-wide text-[#df9c7f]">
                  Request summary
                </p>
                <span className="tabular-nums text-xs text-[#c9bbb0]">
                  {completedRequiredSteps} of 2 required steps
                </span>
              </div>

              {/* Clean progress bar */}
              <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full origin-left bg-[#df9c7f] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ transform: `scaleX(${completedRequiredSteps / 2})` }}
                />
              </div>

              <dl className="mt-4 space-y-2.5 text-sm text-[#f0e8e0]">
                <div className="flex items-center justify-between gap-4 rounded px-1.5 py-0.5 transition-colors hover:bg-white/[0.04]">
                  <dt className="text-[#c9bbb0]">01. Guest</dt>
                  <dd className="truncate font-medium">
                    {name.trim() || 'Pending details'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 rounded px-1.5 py-0.5 transition-colors hover:bg-white/[0.04]">
                  <dt className="text-[#c9bbb0]">02. Visit</dt>
                  <dd className="tabular-nums text-right font-medium">
                    {date
                      ? `${formatDisplayDate(date)} · ${formatDisplayTime(time)}`
                      : 'Choose date & time'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 rounded px-1.5 py-0.5 transition-colors hover:bg-white/[0.04]">
                  <dt className="text-[#c9bbb0]">Party size</dt>
                  <dd className="tabular-nums font-medium">
                    {guests || '—'} {Number(guests) === 1 ? 'guest' : 'guests'}
                  </dd>
                </div>
                {table && (
                  <div className="flex items-center justify-between gap-4 rounded px-1.5 py-0.5 transition-colors hover:bg-white/[0.04]">
                    <dt className="text-[#c9bbb0]">03. Table</dt>
                    <dd className="tabular-nums text-right font-medium">
                      {table}
                    </dd>
                  </div>
                )}
                {notedDishes.length > 0 && (
                  <div className="border-t border-white/10 pt-3">
                    <dt className="text-xs text-[#c9bbb0]">
                      Dishes you&apos;d like to try
                    </dt>
                    <dd className="mt-2 flex flex-wrap gap-1.5">
                      {notedDishes.map((dishName) => (
                        <button
                          key={dishName}
                          type="button"
                          onClick={() => onRemoveDishNote(dishName)}
                          aria-label={`Remove ${dishName} from reservation notes`}
                          className="group inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-xs text-[#faf8f3] transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-[#9a4f36]"
                        >
                          {dishName}
                          <X className="h-3 w-3 opacity-80 transition-transform duration-200 group-hover:rotate-90 group-hover:opacity-100" />
                        </button>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <div className="mt-10 border-t border-white/12 pt-6">
            <p className="text-xs text-[#c9bbb0]">
              Call or email the restaurant
            </p>
            <div className="mt-3 flex flex-col gap-2.5">
              <a
                href={RESTAURANT.phoneHref}
                className="inline-flex items-center gap-2.5 text-[15px] font-medium text-[#faf8f3] transition-colors hover:text-[#e5a88d]"
              >
                <Phone className="h-4 w-4 text-[#df9c7f]" aria-hidden="true" />
                <span className="tabular-nums">{RESTAURANT.phoneDisplay}</span>
              </a>
              <a
                href={`mailto:${RESTAURANT.email}`}
                className="inline-flex items-center gap-2.5 text-[15px] font-medium text-[#faf8f3] transition-colors hover:text-[#e5a88d]"
              >
                <Mail className="h-4 w-4 text-[#df9c7f]" aria-hidden="true" />
                <span className="break-all">{RESTAURANT.email}</span>
              </a>
            </div>
          </div>
        </div>

        {/* Right form organized into 3 clean numbered steps */}
        <Reveal delay={100} className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            onMouseMove={handleSurfaceMove}
            onMouseLeave={handleSurfaceLeave}
            className="motion-form-surface rounded-xl bg-[#faf8f3] p-6 text-[#2b2622] shadow-[0_28px_64px_-24px_rgba(16,10,7,0.45)] sm:p-8 lg:p-10"
          >
            {/* Step 01 */}
            <div className="border-b border-[#2b2622]/10 pb-7">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-xl font-medium text-[#2b2622] sm:text-2xl">
                  01. Guest details
                </h3>
                <span className="text-xs text-[#655e57]">
                  {step1Done ? 'Complete' : 'Required'}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="motion-field flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Your name *
                  </span>
                  <input
                    name="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="e.g. Alex Wanjiku"
                    required
                    className="motion-input min-h-[44px] rounded-md border border-[#2b2622]/18 bg-white px-3.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
                  />
                </label>

                <label className="motion-field flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Email address *
                  </span>
                  <input
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                    className="motion-input min-h-[44px] rounded-md border border-[#2b2622]/18 bg-white px-3.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
                  />
                </label>

                <label className="motion-field flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Phone number *
                  </span>
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 ..."
                    required
                    className="motion-input min-h-[44px] rounded-md border border-[#2b2622]/18 bg-white px-3.5 text-[15px] tabular-nums text-[#2b2622] placeholder:text-[#8d847c]"
                  />
                </label>
              </div>
            </div>

            {/* Step 02 */}
            <div className="border-b border-[#2b2622]/10 py-7">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-xl font-medium text-[#2b2622] sm:text-2xl">
                  02. Date, time &amp; party
                </h3>
                <span className="text-xs text-[#655e57]">
                  {step2Done ? 'Complete' : 'Required'}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="motion-field flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Date *
                  </span>
                  <input
                    name="date"
                    type="date"
                    min={minDate}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="motion-input min-h-[44px] rounded-md border border-[#2b2622]/18 bg-white px-3.5 text-[15px] tabular-nums text-[#2b2622]"
                  />
                </label>

                <label className="motion-field flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Time *
                  </span>
                  <input
                    name="time"
                    type="time"
                    min={selectedHours.min}
                    max={selectedHours.max}
                    step={900}
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    required
                    className="motion-input min-h-[44px] rounded-md border border-[#2b2622]/18 bg-white px-3.5 text-[15px] tabular-nums text-[#2b2622]"
                  />
                </label>

                <label className="motion-field flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[#2b2622]">
                    Guests *
                  </span>
                  <input
                    name="guests"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                    placeholder="e.g. 2"
                    required
                    className="motion-input min-h-[44px] rounded-md border border-[#2b2622]/18 bg-white px-3.5 text-[15px] tabular-nums text-[#2b2622] placeholder:text-[#8d847c]"
                  />
                </label>
              </div>
              <p className="mt-2.5 text-xs text-[#655e57]">
                {selectedHours.hint}
              </p>
            </div>

            {/* Step 03 */}
            <div className="pt-7">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-xl font-medium text-[#2b2622] sm:text-2xl">
                  03. Table &amp; notes
                </h3>
                <span className="text-xs text-[#655e57]">
                  {step3Touched ? 'Added' : 'Optional'}
                </span>
              </div>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium text-[#2b2622]">
                  Choose your table{' '}
                  <span className="text-xs font-normal text-[#655e57]">
                    (Estimated prices)
                  </span>
                </legend>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {TABLE_OPTIONS.map((option) => {
                    const selected = table === option.value;
                    const tierTone =
                      option.id === 'vip'
                        ? selected
                          ? 'border-[#3b2c25] bg-[#3b2c25] text-[#faf8f3]'
                          : 'border-[#3b2c25]/25 bg-[#f4efe8] text-[#2b2622] hover:border-[#3b2c25]/55'
                        : option.id === 'classic'
                          ? selected
                            ? 'border-[#9a4f36] bg-[#f4e7de] text-[#2b2622]'
                            : 'border-[#9a4f36]/22 bg-[#fbf7f2] text-[#2b2622] hover:border-[#9a4f36]/50'
                          : selected
                            ? 'border-[#9a4f36] bg-[#f4e9e1] text-[#2b2622]'
                            : 'border-[#2b2622]/15 bg-white text-[#2b2622] hover:border-[#2b2622]/35';

                    return (
                      <label
                        key={option.id}
                        data-tier={option.id}
                        data-selected={selected ? 'true' : 'false'}
                        onMouseMove={handleTierMove}
                        onMouseLeave={handleTierLeave}
                        className={`motion-tier-card flex cursor-pointer flex-col justify-between rounded-lg border p-4 focus-within:ring-2 focus-within:ring-[#9a4f36] focus-within:ring-offset-2 ${tierTone}`}
                      >
                        <input
                          type="radio"
                          name="table"
                          value={option.value}
                          checked={selected}
                          onChange={() => setTable(option.value)}
                          className="sr-only"
                        />
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="block font-display text-lg font-medium">
                              {option.label}
                            </span>
                            <span
                              className={`mt-0.5 block text-xs ${
                                option.id === 'vip' && selected
                                  ? 'text-[#dfd3c8]'
                                  : 'text-[#655e57]'
                              }`}
                            >
                              {option.subtitle}
                            </span>
                          </div>
                          {selected && (
                            <span
                              aria-hidden="true"
                              className={`animate-star-pop inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                option.id === 'vip'
                                  ? 'bg-[#e5a88d] text-[#2c211c]'
                                  : 'bg-[#9a4f36] text-white'
                              }`}
                            >
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                            </span>
                          )}
                        </div>
                        <span
                          className={`mt-4 block tabular-nums text-sm font-semibold ${
                            option.id === 'vip' && selected
                              ? 'text-[#e5a88d]'
                              : 'text-[#9a4f36]'
                          }`}
                        >
                          {option.price}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <label className="motion-field mt-6 flex flex-col gap-1.5">
                <span className="text-sm font-medium text-[#2b2622]">
                  Anything else we should know?
                </span>
                <textarea
                  name="notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="A birthday? Dietary needs? Let us know."
                  className="motion-input rounded-md border border-[#2b2622]/18 bg-white px-3.5 py-2.5 text-[15px] text-[#2b2622] placeholder:text-[#8d847c]"
                />
              </label>
            </div>

            {/* Actions */}
            <div className="mt-7 border-t border-[#2b2622]/10 pt-6">
              <p className="text-sm text-[#655e57]">
                This submits a reservation request — our team will confirm your
                table once reviewed. Choose how you&apos;d like to send it:
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <MagneticButton strength={0.2}>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="motion-btn-sheen inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-[#3b2c25] px-6 py-2.5 text-sm font-medium text-[#faf8f3] transition-[background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-[#9a4f36] hover:shadow-[0_12px_24px_-12px_rgba(154,79,54,0.55)] active:translate-y-0 active:scale-[0.97] disabled:opacity-65 whitespace-nowrap shrink-0"
                  >
                    {submitting && (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    {submitting ? 'Sending...' : 'Send with Formspree'}
                  </button>
                </MagneticButton>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    if (!isBookingComplete) {
                      event.preventDefault();
                      setStatusMessage({
                        text: 'Please complete steps 01 and 02 (name, email, phone, date, time, and guest count) before opening WhatsApp.',
                        isError: true,
                      });
                    } else {
                      setStatusMessage({
                        text: 'Your reservation details are ready in WhatsApp. Review the message and tap Send.',
                        isError: false,
                      });
                    }
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-md border border-[#2b2622]/20 bg-white px-5 py-2.5 text-sm font-medium text-[#2b2622] transition-[border-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#9a4f36] hover:text-[#9a4f36] hover:shadow-[0_10px_20px_-14px_rgba(43,38,34,0.3)] active:translate-y-0 whitespace-nowrap shrink-0"
                >
                  Send via WhatsApp
                </a>

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="group inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-sm font-medium text-[#655e57] transition-[color,background-color] hover:bg-[#eee8dd]/70 hover:text-[#2b2622] whitespace-nowrap shrink-0"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="h-4 w-4 text-[#9a4f36]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
                      Copy details
                    </>
                  )}
                </button>
              </div>

              {statusMessage && (
                <div
                  key={statusMessage.text}
                  role="status"
                  aria-live="polite"
                  className={`mt-4 flex items-start gap-3 rounded-md px-4 py-3.5 text-sm leading-relaxed ${
                    statusMessage.isError
                      ? 'animate-error-shake bg-[#fae9e5] text-[#7c2e1c]'
                      : 'animate-item-in bg-[#eee8dd] text-[#2b2622]'
                  }`}
                >
                  {!statusMessage.isError && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="animate-check-draw mt-0.5 h-5 w-5 shrink-0 text-[#9a4f36]"
                      fill="none"
                    >
                      <path
                        d="M5 13l4.5 4.5L19 7"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                  <p>{statusMessage.text}</p>
                </div>
              )}
            </div>
          </form>
        </Reveal>
      </div>
    </section>
  );
}
