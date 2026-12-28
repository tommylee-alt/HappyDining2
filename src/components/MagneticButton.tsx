import { useEffect, useRef, type ReactNode } from 'react';

interface MagneticButtonProps {
  children: ReactNode;
  className?: string;
  strength?: number;
}

export function MagneticButton({
  children,
  className = '',
  strength = 0.28,
}: MagneticButtonProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const current = useRef({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  const enabledRef = useRef(false);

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
    current.current.x += (target.current.x - current.current.x) * 0.18;
    current.current.y += (target.current.y - current.current.y) * 0.18;

    if (wrapperRef.current) {
      wrapperRef.current.style.transform = `translate3d(${current.current.x.toFixed(2)}px, ${current.current.y.toFixed(2)}px, 0)`;
    }

    const done =
      Math.abs(target.current.x - current.current.x) < 0.05 &&
      Math.abs(target.current.y - current.current.y) < 0.05;

    if (!done) {
      rafRef.current = window.requestAnimationFrame(tick);
    } else {
      rafRef.current = 0;
    }
  };

  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!enabledRef.current || !wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    target.current.x = (event.clientX - cx) * strength;
    target.current.y = (event.clientY - cy) * strength;
    if (!rafRef.current) rafRef.current = window.requestAnimationFrame(tick);
  };

  const handleLeave = () => {
    if (!enabledRef.current) return;
    target.current.x = 0;
    target.current.y = 0;
    if (!rafRef.current) rafRef.current = window.requestAnimationFrame(tick);
  };

  return (
    <div
      ref={wrapperRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`inline-block will-change-transform ${className}`}
    >
      {children}
    </div>
  );
}
