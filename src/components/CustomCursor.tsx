import { useEffect, useRef, useState } from 'react';

type CursorMode = 'default' | 'pointer' | 'view' | 'drag' | 'hidden';

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<CursorMode>('default');
  const [pressed, setPressed] = useState(false);
  const [visible, setVisible] = useState(false);

  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const target = useRef({ x: -100, y: -100 });
  const pos = useRef({ x: -100, y: -100 });
  const dotPos = useRef({ x: -100, y: -100 });

  useEffect(() => {
    const canUseCursor =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine) and (hover: hover)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!canUseCursor) return;
    setEnabled(true);
    document.documentElement.classList.add('has-custom-cursor');

    let rafId = 0;

    const animate = () => {
      pos.current.x += (target.current.x - pos.current.x) * 0.16;
      pos.current.y += (target.current.y - pos.current.y) * 0.16;
      dotPos.current.x += (target.current.x - dotPos.current.x) * 0.44;
      dotPos.current.y += (target.current.y - dotPos.current.y) * 0.44;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${pos.current.x.toFixed(1)}px, ${pos.current.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${dotPos.current.x.toFixed(1)}px, ${dotPos.current.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }

      const settled =
        Math.abs(target.current.x - pos.current.x) < 0.15 &&
        Math.abs(target.current.y - pos.current.y) < 0.15 &&
        Math.abs(target.current.x - dotPos.current.x) < 0.1 &&
        Math.abs(target.current.y - dotPos.current.y) < 0.1;

      rafId = settled ? 0 : window.requestAnimationFrame(animate);
    };

    const kick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const resolveMode = (el: EventTarget | null): CursorMode => {
      if (!(el instanceof Element)) return 'default';
      if (
        el.closest(
          'input, textarea, select, [contenteditable="true"], [data-cursor="native"]',
        )
      ) {
        return 'hidden';
      }
      if (el.closest('[data-cursor="drag"]')) return 'drag';
      if (el.closest('[data-cursor="view"]')) return 'view';
      if (el.closest('a, button, label[for], [role="button"], [role="radio"]')) {
        return 'pointer';
      }
      return 'default';
    };

    const onMove = (event: MouseEvent) => {
      target.current.x = event.clientX;
      target.current.y = event.clientY;
      setVisible(true);
      setMode(resolveMode(event.target));
      kick();
    };

    const onLeave = () => setVisible(false);
    const onDown = () => setPressed(true);
    const onUp = () => setPressed(false);

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('mousedown', onDown, { passive: true });
    window.addEventListener('mouseup', onUp, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      document.documentElement.classList.remove('has-custom-cursor');
    };
  }, []);

  if (!enabled) return null;

  const isDrag = mode === 'drag';
  const isView = mode === 'view';
  const show = visible && mode !== 'hidden';

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className={`pointer-events-none fixed left-0 top-0 z-[100] flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color,opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          !show ? 'opacity-0' : 'opacity-100'
        } ${
          isDrag
            ? 'h-12 w-12 border-[#3b2c25]/70 bg-[#faf8f3]/88 text-[#2b2622] shadow-md backdrop-blur-sm'
            : isView
              ? 'h-11 w-11 border-[#9a4f36] bg-[#faf8f3]/82 text-[#9a4f36] shadow-sm backdrop-blur-[2px]'
              : mode === 'pointer'
                ? 'h-9 w-9 border-[#9a4f36] bg-[#9a4f36]/10'
                : 'h-7 w-7 border-[#2b2622]/32 bg-transparent'
        } ${pressed ? 'scale-90' : ''}`}
      >
        {isDrag && (
          <span className="flex items-center gap-0.5 text-[11px] font-semibold tracking-tight leading-none">
            <span aria-hidden="true">‹</span>
            <span aria-hidden="true">›</span>
          </span>
        )}
        {isView && (
          <span aria-hidden="true" className="text-[13px] font-medium leading-none">
            ↗
          </span>
        )}
      </div>

      <div
        ref={dotRef}
        aria-hidden="true"
        className={`pointer-events-none fixed left-0 top-0 z-[101] h-1.5 w-1.5 rounded-full bg-[#9a4f36] transition-opacity duration-150 ${
          !show || isDrag || isView ? 'opacity-0' : 'opacity-100'
        }`}
      />
    </>
  );
}
