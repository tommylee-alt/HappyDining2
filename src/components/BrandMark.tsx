interface BrandMarkProps {
  tone?: 'light' | 'dark';
}

export function BrandMark({ tone = 'light' }: BrandMarkProps) {
  const isDark = tone === 'dark';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-200 ${
        isDark
          ? 'border-[#e5a88d]/45 bg-[#3b2c25]'
          : 'border-[#9a4f36]/35 bg-[#f3e8df]'
      }`}
    >
      <svg
        viewBox="0 0 32 32"
        className="h-5 w-5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="16"
          cy="7.5"
          r="1.7"
          fill={isDark ? '#e5a88d' : '#9a4f36'}
        />
        <path
          d="M16 9.5v1.6M7.5 19.5a8.5 8.5 0 0 1 17 0M6 20h20"
          stroke={isDark ? '#faf8f3' : '#2b2622'}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 22.8h11c-1 2.4-3 3.4-5.5 3.4s-4.5-1-5.5-3.4Z"
          stroke={isDark ? '#df9c7f' : '#9a4f36'}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
