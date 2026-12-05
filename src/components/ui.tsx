import { useEffect, useRef, useState, type ReactNode } from 'react';
import gsap from 'gsap';
import type { PaceStatus } from '../lib/types';
import { STATUS_LABEL } from '../lib/pacing';

/* ───────── Icons ───────── */
const paths: Record<string, ReactNode> = {
  plus: <path d="M12 5v14M5 12h14" />,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none" />,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" stroke="none" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  home: (
    <>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 10v9h12v-9" />
    </>
  ),
  week: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  chart: <path d="M5 19V11M10 19V6M15 19v-5M20 19V9" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  bell: (
    <>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </>
  ),
  trash: <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  note: <path d="M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h5" />,
  bolt: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  archive: <path d="M4 5h16v4H4zM5 9v10h14V9M10 13h4" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  upload: <path d="M12 20V9M7 14l5-5 5 5M5 4h14" />,
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4M8 14h3" />
    </>
  ),
  share: <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />,
};

export function Icon({ name, size = 20, stroke = 2 }: { name: keyof typeof paths | string; size?: number; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[name]}
    </svg>
  );
}

/* ───────── Ring ───────── */
export function Ring({
  value,
  size = 148,
  stroke = 12,
  color = 'url(#ringGrad)',
  track = 'rgba(255,255,255,0.07)',
  marker,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  /** optional expected-progress tick, 0..1 */
  marker?: number;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const circle = useRef<SVGCircleElement>(null);
  const v = Math.max(0, Math.min(1, value));
  useEffect(() => {
    if (!circle.current) return;
    gsap.to(circle.current, { strokeDashoffset: c * (1 - v), duration: 1.2, ease: 'power3.out' });
  }, [v, c]);
  const m = marker != null ? Math.max(0, Math.min(1, marker)) : null;
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c3b9ff" />
            <stop offset="55%" stopColor="#8b7bff" />
            <stop offset="100%" stopColor="#4fd1c5" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle
          ref={circle}
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c}
          style={{ opacity: v > 0.003 ? 1 : 0, transition: 'opacity .3s' }}
        />
        {m != null && m > 0 && m < 1 && (
          <line
            x1={size / 2 + (r - stroke / 2 - 2) * Math.cos(2 * Math.PI * m)}
            y1={size / 2 + (r - stroke / 2 - 2) * Math.sin(2 * Math.PI * m)}
            x2={size / 2 + (r + stroke / 2 + 2) * Math.cos(2 * Math.PI * m)}
            y2={size / 2 + (r + stroke / 2 + 2) * Math.sin(2 * Math.PI * m)}
            stroke="rgba(255,255,255,0.8)"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        )}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

/* ───────── Progress bar ───────── */
export function Bar({ value, color, expected }: { value: number; color: string; expected?: number }) {
  const fill = useRef<HTMLDivElement>(null);
  const v = Math.max(0, Math.min(1, value));
  useEffect(() => {
    if (fill.current) gsap.to(fill.current, { scaleX: v, duration: 1, ease: 'power3.out' });
  }, [v]);
  return (
    <div className="bar-track">
      <div ref={fill} className="bar-fill" style={{ width: '100%', transform: 'scaleX(0)', background: color }} />
      {expected != null && expected > 0.01 && expected < 0.99 && (
        <div className="bar-expected" style={{ left: `calc(${expected * 100}% - 1px)` }} title="Where you should be by now" />
      )}
    </div>
  );
}

export function StatusPill({ status }: { status: PaceStatus }) {
  return (
    <span className={`pill ${status}`}>
      <span className="dot" />
      {STATUS_LABEL[status]}
    </span>
  );
}

/* ───────── Stepper ───────── */
export function Stepper({
  value,
  onChange,
  step = 0.5,
  min = 0,
  max = 100,
  format = (v: number) => `${v}h`,
  small,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
  small?: boolean;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.round(v / step) * step));
  return (
    <div className={`stepper ${small ? 'sm' : ''}`}>
      <button type="button" aria-label="Decrease" onClick={() => onChange(clamp(value - step))}>
        −
      </button>
      <div className="val num">{format(value)}</div>
      <button type="button" aria-label="Increase" onClick={() => onChange(clamp(value + step))}>
        +
      </button>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button type="button" key={String(o.value)} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ───────── Toast ───────── */
let pushToast: ((msg: string) => void) | null = null;
export function toast(msg: string) {
  pushToast?.(msg);
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    pushToast = (m) => {
      setMsg(m);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 2400);
    };
    return () => {
      pushToast = null;
      clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    if (msg && ref.current) gsap.fromTo(ref.current, { y: -30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'back.out(2)' });
  }, [msg]);
  if (!msg) return null;
  return (
    <div ref={ref} className="toast" role="status">
      {msg}
    </div>
  );
}
