import type { ReactNode } from 'react';

interface SectionHeaderProps {
  kicker: string;
  title: ReactNode;
  aside?: ReactNode;
  align?: 'split' | 'stack';
}

export function SectionHeader({
  kicker,
  title,
  aside,
  align = 'split',
}: SectionHeaderProps) {
  if (align === 'stack') {
    return (
      <div className="max-w-xl" data-motion-stagger>
        <p
          data-motion-item
          className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
        >
          {kicker}
        </p>
        <h2 className="font-display mt-2.5 text-[clamp(2rem,3.4vw,3rem)] font-medium leading-[1.1] tracking-tight text-[#2b2622] text-balance">
          <span className="mask-line">
            <span className="gsap-mask-reveal block">{title}</span>
          </span>
        </h2>
        {aside && (
          <div
            data-motion-item
            className="mt-4 text-[15px] leading-relaxed text-[#655e57]"
          >
            {aside}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end"
      data-motion-stagger
    >
      <div className="max-w-xl">
        <p
          data-motion-item
          className="text-[13px] font-medium tracking-wide text-[#9a4f36]"
        >
          {kicker}
        </p>
        <h2 className="font-display mt-2.5 text-[clamp(2rem,3.4vw,3rem)] font-medium leading-[1.1] tracking-tight text-[#2b2622] text-balance">
          <span className="mask-line">
            <span className="gsap-mask-reveal block">{title}</span>
          </span>
        </h2>
      </div>
      {aside && (
        <div
          data-motion-item
          className="max-w-xs text-[15px] leading-relaxed text-[#655e57] lg:text-right"
        >
          {aside}
        </div>
      )}
    </div>
  );
}
