import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { getLenis } from '../lib/lenis';

/**
 * iOS-style bottom sheet: slides up with GSAP, drag the handle/header down to dismiss.
 * Content scrolls natively (Lenis is paused while a sheet is open).
 */
export function Sheet({
  open,
  onClose,
  title,
  right,
  children,
  full,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  full?: boolean;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    closing.current = false;
    const lenis = getLenis();
    lenis?.stop();
    document.documentElement.style.overflow = 'hidden';
    gsap.fromTo(backdrop.current, { opacity: 0 }, { opacity: 1, duration: 0.35 });
    gsap.fromTo(sheet.current, { yPercent: 100 }, { yPercent: 0, duration: 0.55, ease: 'expo.out' });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
      lenis?.start();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    if (closing.current) return;
    closing.current = true;
    (document.activeElement as HTMLElement | null)?.blur?.();
    gsap.to(backdrop.current, { opacity: 0, duration: 0.3 });
    gsap.to(sheet.current, { yPercent: 100, y: 0, duration: 0.38, ease: 'power3.in', onComplete: () => onCloseRef.current() });
  }

  // Drag to dismiss
  const drag = useRef<{ y0: number; t0: number; dy: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input, textarea')) return;
    drag.current = { y0: e.clientY, t0: performance.now(), dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheet.current) return;
    const dy = Math.max(0, e.clientY - drag.current.y0);
    drag.current.dy = dy;
    gsap.set(sheet.current, { y: dy });
    gsap.set(backdrop.current, { opacity: Math.max(0.2, 1 - dy / 500) });
  };
  const onUp = () => {
    if (!drag.current || !sheet.current) return;
    const { dy, t0 } = drag.current;
    const v = dy / Math.max(1, performance.now() - t0);
    drag.current = null;
    if (dy > 140 || v > 0.6) close();
    else {
      gsap.to(sheet.current, { y: 0, duration: 0.4, ease: 'back.out(1.6)' });
      gsap.to(backdrop.current, { opacity: 1, duration: 0.3 });
    }
  };

  if (!open) return null;
  return createPortal(
    <>
      <div ref={backdrop} className="sheet-backdrop" onClick={close} />
      <div ref={sheet} className={`sheet ${full ? 'full' : ''}`} role="dialog" aria-modal="true">
        <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="sheet-grab">
            <span />
          </div>
          {(title || right) && (
            <div className="sheet-head">
              <div className="grow">{title}</div>
              {right}
            </div>
          )}
        </div>
        <div className="sheet-body" data-lenis-prevent>
          {typeof children === 'function' ? children(close) : children}
        </div>
      </div>
    </>,
    document.body,
  );
}
