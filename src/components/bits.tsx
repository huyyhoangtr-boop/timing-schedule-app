/**
 * Motion components in the spirit of React Bits (reactbits.dev): SplitText, CountUp,
 * ShinyText, SpotlightCard, Aurora, ClickSpark, AnimatedList and a confetti burst.
 * Re-implemented with GSAP and tuned for phones (cheap CSS where possible, no WebGL).
 */
import { useEffect, useRef, type CSSProperties, type ReactNode, type HTMLAttributes } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

/* ───────── SplitText ───────── */
export function SplitText({
  text,
  className,
  delay = 0,
  stagger = 0.022,
  as: Tag = 'h1',
}: {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
  as?: 'h1' | 'h2' | 'div' | 'span';
}) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const chars = ref.current?.querySelectorAll('.split-char');
      if (!chars?.length) return;
      gsap.fromTo(
        chars,
        { yPercent: 110, opacity: 0, rotate: 6 },
        { yPercent: 0, opacity: 1, rotate: 0, duration: 0.8, ease: 'expo.out', stagger, delay },
      );
    },
    { scope: ref, dependencies: [text] },
  );
  const words = text.split(' ');
  return (
    <Tag ref={ref as never} className={className} aria-label={text}>
      {words.map((w, wi) => (
        <span className="split-word" key={wi} aria-hidden>
          {Array.from(w).map((c, ci) => (
            <span className="split-char" key={ci}>
              {c}
            </span>
          ))}
          {wi < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  );
}

/* ───────── CountUp ───────── */
export function CountUp({
  value,
  format = (n) => String(Math.round(n)),
  duration = 1.1,
  className,
  style,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const current = useRef({ v: 0 });
  const fmt = useRef(format);
  fmt.current = format;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tween = gsap.to(current.current, {
      v: value,
      duration,
      ease: 'power3.out',
      onUpdate: () => {
        el.textContent = fmt.current(current.current.v);
      },
    });
    return () => {
      tween.kill();
    };
  }, [value, duration]);
  return (
    <span ref={ref} className={`num ${className ?? ''}`} style={style}>
      {format(current.current.v)}
    </span>
  );
}

/* ───────── ShinyText ───────── */
export function ShinyText({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={`shiny ${className ?? ''}`}>{children}</span>;
}

/* ───────── SpotlightCard ───────── */
export function SpotlightCard({
  children,
  className,
  color,
  style,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div
      ref={ref}
      className={`card spotlight ${className ?? ''}`}
      onPointerMove={move}
      onPointerDown={move}
      style={{ ...(color ? ({ '--spot': `${color}33` } as CSSProperties) : {}), ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ───────── Aurora ───────── */
export function Aurora({ colors }: { colors: [string, string, string] }) {
  return (
    <div
      className="aurora"
      aria-hidden
      style={{ '--a1': colors[0], '--a2': colors[1], '--a3': colors[2] } as CSSProperties}
    >
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <div className="grain" />
    </div>
  );
}

/* ───────── ClickSpark ───────── */
export function ClickSpark({ color = '#b3a8ff', count = 8, radius = 22 }: { color?: string; count?: number; radius?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    type Spark = { x: number; y: number; a: number; t0: number };
    let sparks: Spark[] = [];
    let raf = 0;
    const draw = (t: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      sparks = sparks.filter((s) => {
        const p = (t - s.t0) / 420;
        if (p >= 1) return false;
        const e = 1 - Math.pow(1 - p, 3);
        const d = e * radius;
        const len = 9 * (1 - e);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x + d * Math.cos(s.a), s.y + d * Math.sin(s.a));
        ctx.lineTo(s.x + (d + len) * Math.cos(s.a), s.y + (d + len) * Math.sin(s.a));
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
      raf = sparks.length ? requestAnimationFrame(draw) : 0;
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('button, [data-spark]')) return;
      const t0 = performance.now();
      for (let i = 0; i < count; i++) sparks.push({ x: e.clientX, y: e.clientY, a: (2 * Math.PI * i) / count, t0 });
      if (!raf) raf = requestAnimationFrame(draw);
    };
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(raf);
    };
  }, [color, count, radius]);
  return <canvas ref={canvas} className="spark-canvas" aria-hidden />;
}

/* ───────── AnimatedList ───────── */
export function AnimatedList({
  children,
  className,
  stagger = 0.05,
  deps = [],
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  deps?: unknown[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const items = ref.current ? Array.from(ref.current.children) : [];
      if (!items.length) return;
      gsap.fromTo(
        items,
        { y: 18, opacity: 0, scale: 0.98 },
        { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'power3.out', stagger, clearProps: 'transform' },
      );
    },
    { scope: ref, dependencies: deps },
  );
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/* ───────── FadeIn (generic mount reveal) ───────── */
export function Reveal({ children, delay = 0, y = 16, className }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.fromTo(ref.current, { y, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'power3.out', delay, clearProps: 'transform' });
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/* ───────── Confetti burst ───────── */
const CONFETTI = ['#8b7bff', '#5ee6a8', '#ffc65c', '#ff6fae', '#7fb2ff', '#ffffff'];
export function celebrate(x = innerWidth / 2, y = innerHeight / 2.4, n = 46) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.background = CONFETTI[i % CONFETTI.length];
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    const angle = Math.random() * Math.PI * 2;
    const dist = 80 + Math.random() * 180;
    gsap
      .timeline({ onComplete: () => el.remove() })
      .to(el, {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist - 120,
        rotate: Math.random() * 720 - 360,
        duration: 0.7,
        ease: 'power3.out',
      })
      .to(el, { y: `+=${260 + Math.random() * 200}`, opacity: 0, rotate: '+=180', duration: 1.1, ease: 'power1.in' });
  }
}
