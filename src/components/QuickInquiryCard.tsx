import { useState, type FormEvent } from 'react';
import { Check, Loader2, Mail, MessageCircle, MessageSquareText } from 'lucide-react';
import { logSupportInquiry, type AutoResponseReceipt } from '../lib/api';
import { AutoResponseReceiptCard } from './AutoResponseReceiptCard';

type InquiryPurpose = 'support_received' | 'dietary_inquiry' | 'private_dining';
type NotifyChannel = 'sms' | 'whatsapp' | 'email';

const PURPOSE_OPTIONS: Array<{ id: InquiryPurpose; label: string }> = [
  { id: 'support_received', label: 'General question' },
  { id: 'dietary_inquiry', label: 'Dietary & allergies' },
  { id: 'private_dining', label: 'Group & private dining' },
];

const CHANNEL_OPTIONS: Array<{
  id: NotifyChannel;
  label: string;
  Icon: typeof Mail;
}> = [
  { id: 'sms', label: 'SMS', Icon: MessageSquareText },
  { id: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
  { id: 'email', label: 'Email', Icon: Mail },
];

export function QuickInquiryCard() {
  const [purpose, setPurpose] = useState<InquiryPurpose>('support_received');
  const [channels, setChannels] = useState<NotifyChannel[]>([
    'sms',
    'whatsapp',
    'email',
  ]);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<AutoResponseReceipt[]>([]);
  const [sent, setSent] = useState(false);

  const toggleChannel = (id: NotifyChannel) => {
    setChannels((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) {
      setError('Please write a short note so our team knows how to help.');
      return;
    }
    if (!guestEmail.trim() && !guestPhone.trim()) {
      setError('Add an email address or phone number so we can send your reply.');
      return;
    }
    if (channels.length === 0) {
      setError('Select at least one automatic reply channel (SMS, WhatsApp, or Email).');
      return;
    }

    setError(null);
    setSubmitting(true);

    const activePurposeLabel =
      PURPOSE_OPTIONS.find((opt) => opt.id === purpose)?.label ?? 'Guest inquiry';

    const primaryChannel: NotifyChannel =
      guestPhone.trim() && channels.includes('whatsapp')
        ? 'whatsapp'
        : guestPhone.trim() && channels.includes('sms')
          ? 'sms'
          : 'email';

    const result = await logSupportInquiry({
      channel: primaryChannel,
      purpose,
      subject: activePurposeLabel,
      message: message.trim(),
      guestName: guestName.trim() || undefined,
      guestEmail: guestEmail.trim() || undefined,
      guestPhone: guestPhone.trim() || undefined,
      guestContact: guestEmail.trim() || guestPhone.trim(),
      notifyChannels: channels,
    });

    setReceipts(result);
    setSent(true);
    setSubmitting(false);
    setMessage('');
  };

  return (
    <div className="rounded-xl border border-[#2b2622]/12 bg-[#faf8f3] p-5 shadow-[0_18px_40px_-24px_rgba(43,38,34,0.2)] sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9a4f36]">
            Instant auto-response
          </p>
          <h3 className="font-display mt-1 text-xl font-medium text-[#2b2622] sm:text-2xl">
            Send a quick inquiry
          </h3>
        </div>
        <span className="text-xs text-[#655e57]">SMS · WhatsApp · Email</span>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <fieldset>
          <legend className="text-xs font-medium text-[#4f4740]">Topic</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PURPOSE_OPTIONS.map((option) => {
              const active = purpose === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setPurpose(option.id);
                    setSent(false);
                  }}
                  className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#3b2c25] bg-[#3b2c25] text-[#faf8f3]'
                      : 'border-[#2b2622]/15 bg-white text-[#4f4740] hover:border-[#9a4f36] hover:text-[#9a4f36]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[#4f4740]">Name</span>
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Your name"
              className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm text-[#2b2622] placeholder:text-[#8d847c]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[#4f4740]">Email</span>
            <input
              type="email"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
              placeholder="you@example.com"
              className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm text-[#2b2622] placeholder:text-[#8d847c]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[#4f4740]">
              Phone / WhatsApp
            </span>
            <input
              type="tel"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="+254 ..."
              className="motion-input min-h-[42px] rounded-md border border-[#2b2622]/15 bg-white px-3 text-sm tabular-nums text-[#2b2622] placeholder:text-[#8d847c]"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[#4f4740]">
            Your message *
          </span>
          <textarea
            rows={2}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setError(null);
            }}
            placeholder="Ask about allergens, vegetarian plates, group seating, or opening hours..."
            className="motion-input rounded-md border border-[#2b2622]/15 bg-white px-3 py-2 text-sm text-[#2b2622] placeholder:text-[#8d847c]"
          />
        </label>

        <fieldset>
          <legend className="text-xs font-medium text-[#4f4740]">
            Automatic reply channels
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CHANNEL_OPTIONS.map(({ id, label, Icon }) => {
              const checked = channels.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleChannel(id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    checked
                      ? 'border-[#9a4f36] bg-[#f4e7de] text-[#2b2622]'
                      : 'border-[#2b2622]/15 bg-white text-[#655e57] hover:border-[#2b2622]/35'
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

        {error && (
          <p role="alert" className="text-xs font-medium text-[#8c2f1c]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="motion-btn-sheen inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#2E211C] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] transition-colors hover:bg-[#9a4f36] disabled:opacity-65"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Sending inquiry…' : 'Send inquiry & get instant reply'}
          </button>
          {sent && !error && (
            <span className="text-xs font-medium text-[#3A6B4C]">
              Inquiry logged — confirmation prepared below.
            </span>
          )}
        </div>
      </form>

      {receipts.length > 0 && (
        <AutoResponseReceiptCard
          receipts={receipts}
          tone="light"
          heading="Your automatic acknowledgment"
        />
      )}
    </div>
  );
}
