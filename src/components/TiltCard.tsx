import { useEffect, useRef, type ReactNode } from 'react';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  cursorType?: 'view' | 'pointer' | 'default';
}

export function TiltCard({
  children,
  className = '',
  maxTilt = 7,
  cursorType = 'default',
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const enabledRef = useRef(false);

  const target = useRef({ rx: 0, ry: 0, sx: 50, sy: 50, sheen: 0 });
  const current = useRef({ rx: 0, ry: 0, sx: 50, sy: 50, sheen: 0 });

  useEffect(() => {
    enabledRef.current =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine) and (hover: hover)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const tick = () => {
    current.current.rx += (target.current.rx - current.current.rx) * 0.14;
    current.current.ry += (target.current.ry - current.current.ry) * 0.14;
    current.current.sx += (target.current.sx - current.current.sx) * 0.18;
    current.current.sy += (target.current.sy - current.current.sy) * 0.18;
    current.current.sheen += (target.current.sheen - current.current.sheen) * 0.14;

    if (cardRef.current) {
      const shX = (-current.current.ry * 1.4).toFixed(1);
      const shY = (14 + current.current.rx * 1.1).toFixed(1);
      const alpha = (0.14 * current.current.sheen).toFixed(3);
      cardRef.current.style.transform = `perspective(950px) rotateX(${current.current.rx.toFixed(2)}deg) rotateY(${current.current.ry.toFixed(2)}deg) translate3d(0, ${current.current.sheen > 0.04 ? (-4 * current.current.sheen).toFixed(2) : 0}px, 0)`;
      cardRef.current.style.boxShadow =
        current.current.sheen > 0.03
          ? `${shX}px ${shY}px 32px -12px rgba(43, 38, 34, ${alpha})`
          : 'none';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = current.current.sheen.toFixed(3);
      sheenRef.current.style.background = `radial-gradient(360px circle at ${current.current.sx.toFixed(1)}% ${current.current.sy.toFixed(1)}%, rgba(255, 250, 242, 0.28), transparent 62%)`;
    }

    const done =
      Math.abs(target.current.rx - current.current.rx) < 0.03 &&
      Math.abs(target.current.ry - current.current.ry) < 0.03 &&
      Math.abs(target.current.sheen - current.current.sheen) < 0.01;

    if (!done) {
      rafRef.current = window.requestAnimationFrame(tick);
    } else {
      rafRef.current = 0;
    }
  };

  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!enabledRef.current || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    target.current.ry = (nx - 0.5) * maxTilt * 2;
    target.current.rx = -(ny - 0.5) * maxTilt * 2;
    target.current.sx = nx * 100;
    target.current.sy = ny * 100;
    target.current.sheen = 1;
    if (!rafRef.current) rafRef.current = window.requestAnimationFrame(tick);
  };

  const handleLeave = () => {
    if (!enabledRef.current) return;
    target.current.rx = 0;
    target.current.ry = 0;
    target.current.sheen = 0;
    if (!rafRef.current) rafRef.current = window.requestAnimationFrame(tick);
  };

  return (
    <div
      ref={cardRef}
      {...(cursorType !== 'default' ? { 'data-cursor': cursorType } : {})}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative will-change-transform ${className}`}
    >
      {children}
      <div
        ref={sheenRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] opacity-0"
      />
    </div>
  );
}
