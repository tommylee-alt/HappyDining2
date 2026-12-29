import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  MessageCircle,
  MessageSquareText,
} from 'lucide-react';
import type { AutoResponseReceipt } from '../lib/api';
import { RESTAURANT } from '../data/restaurant';

interface AutoResponseReceiptCardProps {
  receipts: AutoResponseReceipt[];
  tone?: 'light' | 'dark';
  heading?: string;
}

const CHANNEL_META: Record<
  AutoResponseReceipt['channel'],
  { label: string; Icon: typeof Mail }
> = {
  sms: { label: 'SMS', Icon: MessageSquareText },
  whatsapp: { label: 'WhatsApp', Icon: MessageCircle },
  email: { label: 'Email', Icon: Mail },
};

function buildQuickLink(receipt: AutoResponseReceipt): { href: string; label: string } | null {
  const digits = RESTAURANT.whatsappNumber;
  if (receipt.channel === 'whatsapp') {
    return {
      href: `https://wa.me/${digits}?text=${encodeURIComponent(receipt.renderedBody)}`,
      label: 'Open WhatsApp',
    };
  }
  if (receipt.channel === 'sms') {
    return {
      href: `sms:${RESTAURANT.phoneHref.replace('tel:', '')}?body=${encodeURIComponent(receipt.renderedBody)}`,
      label: 'Open SMS',
    };
  }
  if (receipt.channel === 'email') {
    const subject = receipt.subject || 'Happy Dining Nairobi';
    return {
      href: `mailto:${RESTAURANT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(receipt.renderedBody)}`,
      label: 'Open Email',
    };
  }
  return null;
}

export function AutoResponseReceiptCard({
  receipts,
  tone = 'light',
  heading = 'Automatic confirmations prepared',
}: AutoResponseReceiptCardProps) {
  const [expandedId, setExpandedId] = useState<number | null>(receipts[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  if (!receipts.length) return null;

  const isDark = tone === 'dark';

  async function handleCopy(receipt: AutoResponseReceipt) {
    try {
      await navigator.clipboard.writeText(receipt.renderedBody);
      setCopiedId(receipt.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard may be restricted in some preview frames
    }
  }

  return (
    <div
      className={`mt-4 rounded-xl border p-3.5 text-left ${
        isDark
          ? 'border-[#FAF7F2]/18 bg-[#251A15]/80 text-[#FAF7F2]'
          : 'border-[#2E211C]/12 bg-[#FAF7F2] text-[#2B2622]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${
            isDark ? 'text-[#DFBA7B]' : 'text-[#9a4f36]'
          }`}
        >
          {heading}
        </p>
        <span
          className={`text-[11px] tabular-nums ${
            isDark ? 'text-[#C9BBB0]' : 'text-[#655e57]'
          }`}
        >
          {receipts.length} {receipts.length === 1 ? 'channel' : 'channels'}
        </span>
      </div>

      <ul className="mt-2.5 space-y-2">
        {receipts.map((receipt) => {
          const { label, Icon } = CHANNEL_META[receipt.channel];
          const isOpen = expandedId === receipt.id;
          const isSent = receipt.status === 'sent' && receipt.deliveryMode === 'live_provider';
          const isFailed = receipt.status === 'failed';
          const statusLabel = isSent
            ? 'Sent'
            : isFailed
              ? 'Send retry needed'
              : 'Queued · ready';
          const quickLink = buildQuickLink(receipt);

          return (
            <li
              key={receipt.id}
              className={`overflow-hidden rounded-lg border ${
                isDark
                  ? 'border-[#FAF7F2]/12 bg-[#FAF7F2]/[0.04]'
                  : 'border-[#2E211C]/10 bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : receipt.id)}
                className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-black/[0.02]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isDark ? 'text-[#DFBA7B]' : 'text-[#9a4f36]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[12.5px] font-medium">
                    {label}
                    {receipt.recipient ? ` · ${receipt.recipient}` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                      isSent
                        ? isDark
                          ? 'bg-[#3A6B4C]/35 text-[#CDEBD6]'
                          : 'bg-[#E6F4EA] text-[#1E5631]'
                        : isFailed
                          ? isDark
                            ? 'bg-[#9a4f36]/35 text-[#FADBD1]'
                            : 'bg-[#FDECE7] text-[#8E351F]'
                          : isDark
                            ? 'bg-[#DFBA7B]/18 text-[#F2DCAD]'
                            : 'bg-[#F4EFE4] text-[#6B4F28]'
                    }`}
                  >
                    {statusLabel}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  )}
                </span>
              </button>

              {isOpen && (
                <div
                  className={`border-t px-3 py-2.5 text-[12px] leading-relaxed ${
                    isDark
                      ? 'border-[#FAF7F2]/10 text-[#EAE2D6]'
                      : 'border-[#2E211C]/8 text-[#4f4740]'
                  }`}
                >
                  {receipt.subject && (
                    <p className="mb-1 text-[11.5px] font-semibold opacity-90">
                      Subject: {receipt.subject}
                    </p>
                  )}
                  <p className="whitespace-pre-line break-words">{receipt.renderedBody}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(receipt)}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        isDark
                          ? 'border-[#FAF7F2]/20 text-[#FAF7F2] hover:bg-white/10'
                          : 'border-[#2E211C]/15 text-[#2B2622] hover:bg-[#f4f0e8]'
                      }`}
                    >
                      {copiedId === receipt.id ? (
                        <>
                          <Check className="h-3 w-3 text-[#C99A55]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          Copy text
                        </>
                      )}
                    </button>
                    {quickLink && (
                      <a
                        href={quickLink.href}
                        target={receipt.channel === 'whatsapp' ? '_blank' : undefined}
                        rel={receipt.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
                        className={`inline-flex min-h-[32px] items-center rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          isDark
                            ? 'bg-[#DFBA7B]/20 text-[#F2DCAD] hover:bg-[#DFBA7B]/30'
                            : 'bg-[#2E211C] text-[#FAF7F2] hover:bg-[#9a4f36]'
                        }`}
                      >
                        {quickLink.label}
                      </a>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {receipts.some((r) => r.deliveryMode === 'queued_preview' && r.status !== 'failed') && (
        <p
          className={`mt-2 text-[11px] leading-snug ${
            isDark ? 'text-[#C9BBB0]' : 'text-[#655e57]'
          }`}
        >
          Saved in our outbox as queued previews. Use the quick links above to send straight from your device anytime.
        </p>
      )}
    </div>
  );
}
