import type { WeekPace } from '../lib/pacing';
import { useStore } from '../lib/store';
import { DAY_SHORT, fmtDate, fmtMin } from '../lib/time';
import { AnimatedList, CountUp, Reveal, SplitText } from '../components/bits';
import { Bar, StatusPill } from '../components/ui';
import { AddButton, pressureColor } from './Today';

export function Week({ week, onOpenTask, onAdd }: { week: WeekPace; onOpenTask: (id: string) => void; onAdd: () => void }) {
  const settings = useStore((s) => s.settings);
  const max = Math.max(60, ...week.days.map((d) => Math.max(d.capacity, d.planned, d.actual, d.ideal)));
  const end = week.days[6].date;
  const capShort = week.totalCapacity < week.committed;
  const p = week.pressure;
  const remainingDays = 7 - week.dayIndex;
  const adaptivePerDay = remainingDays > 0 ? week.remaining / Math.max(1, remainingDays - week.dayFrac) : 0;

  return (
    <div className="view">
      <header className="row between" style={{ alignItems: 'flex-end' }}>
        <div className="grow">
          <div className="eyebrow">
            {fmtDate(week.weekStart)} – {fmtDate(end)}
          </div>
          <SplitText text="This week" className="h1" />
        </div>
        <AddButton onClick={onAdd} />
      </header>

      <Reveal>
        <div className="card">
          <div className="row between">
            <div className="stat">
              <span className="v num">
                <CountUp value={week.logged / 60} format={(n) => `${n.toFixed(1)}h`} />
              </span>
              <span className="l">logged of {fmtMin(week.committed)}</span>
            </div>
            <div className="stat" style={{ textAlign: 'right' }}>
              <span className="v num">{fmtMin(week.remaining, { short: true })}</span>
              <span className="l">still to do</span>
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="row between small" style={{ marginBottom: 6 }}>
              <span className="muted">Time pressure</span>
              <span className="num" style={{ color: pressureColor(p), fontWeight: 650 }}>
                {Number.isFinite(p) ? `${Math.round(p * 100)}%` : '∞'}
              </span>
            </div>
            <div className="meter">
              <div
                style={{
                  width: `${Math.min(100, (Number.isFinite(p) ? p : 1) * 100)}%`,
                  background: `linear-gradient(90deg, var(--good), ${pressureColor(p)})`,
                  transition: 'width 1s var(--ease)',
                }}
              />
            </div>
            <div className="faint tiny" style={{ marginTop: 6 }}>
              {fmtMin(week.remaining)} left ÷ {fmtMin(week.remainingCapacity)} of free time remaining. Under 85% is comfortable; over 100% can’t be done.
            </div>
          </div>
          {week.expectedFrac > 0.05 && week.committed > 0 && (
            <div className="row between small" style={{ marginTop: 12 }}>
              <span className="muted">At this pace you’ll finish with</span>
              <span className="num" style={{ fontWeight: 650 }}>
                {Math.min(100, Math.round((week.projected / week.committed) * 100))}%
              </span>
            </div>
          )}
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="card">
          <div className="row between">
            <span className="h3">Daily plan</span>
            <span className="faint small">{settings.strategy === 'adaptive' ? 'Adaptive' : 'Equal split'}</span>
          </div>
          <div className="week-chart">
            {week.days.map((d) => {
              const showPlan = !d.isPast;
              return (
                <div key={d.index} className={`day-col ${d.isToday ? 'today' : ''}`}>
                  <div className="dv num">{fmtMin(d.isPast ? d.actual : Math.max(d.planned, d.actual), { short: true })}</div>
                  <div className="day-bar">
                    <div className="cap" style={{ height: `${(d.capacity / max) * 100}%` }} />
                    {showPlan && <div className="plan" style={{ height: `${(d.planned / max) * 100}%` }} />}
                    <div className="act" style={{ height: `${(d.actual / max) * 100}%`, transition: 'height 1s var(--ease)' }} />
                  </div>
                  <div className="dl">{DAY_SHORT[d.weekday].slice(0, 2)}</div>
                </div>
              );
            })}
          </div>
          <div className="legend" style={{ marginTop: 12 }}>
            <span>
              <i style={{ background: 'linear-gradient(180deg,#a99dff,#6f5cff)' }} />
              Done
            </span>
            <span>
              <i style={{ background: 'repeating-linear-gradient(-45deg, rgba(139,123,255,.5) 0 3px, rgba(139,123,255,.2) 3px 6px)' }} />
              Planned
            </span>
            <span>
              <i style={{ background: 'rgba(255,255,255,.08)', border: '1px dashed rgba(255,255,255,.2)' }} />
              Free time
            </span>
          </div>
          {capShort && (
            <div className="nudge critical" style={{ marginTop: 12 }}>
              <div className="bar" />
              <div>
                <div className="t">Commitments exceed your free time</div>
                <div className="b">
                  {fmtMin(week.committed)} committed vs {fmtMin(week.totalCapacity)} available. Adjust free time in Settings or lower a commitment.
                </div>
              </div>
              <span />
            </div>
          )}
        </div>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="card">
          <span className="h3">Why adaptive beats an equal split</span>
          <div className="compare" style={{ marginTop: 12 }}>
            <div>
              <div className="faint tiny" style={{ fontWeight: 600 }}>
                EQUAL ÷ 7
              </div>
              <div className="h2 num" style={{ marginTop: 4 }}>
                {fmtMin(week.equalDaily, { short: true })}
              </div>
              <div className="faint tiny">every day, fixed</div>
            </div>
            <div className="hl">
              <div className="tiny" style={{ fontWeight: 600, color: 'var(--accent-2)' }}>
                ADAPTIVE · TODAY
              </div>
              <div className="h2 num" style={{ marginTop: 4 }}>
                {fmtMin(week.todayTarget, { short: true })}
              </div>
              <div className="faint tiny">then ~{fmtMin(adaptivePerDay, { short: true })}/day avg</div>
            </div>
          </div>
          <ul className="muted small" style={{ paddingLeft: 18, margin: '12px 0 0', display: 'grid', gap: 6 }}>
            <li>
              <b>Fits your real days.</b> Targets follow the free hours you set per weekday, so a packed Tuesday asks less than a free Saturday.
            </li>
            <li>
              <b>Re-plans every day.</b> Miss an hour and it’s spread across the days left; get ahead and tomorrow gets lighter.
            </li>
            <li>
              <b>Finishes everything together.</b> Each commitment gets a fair share of what <i>it</i> has left, so the hard ones aren’t pushed to Sunday.
            </li>
            <li>
              <b>Built-in buffer.</b> {settings.bufferLastDay ? 'The last day is planned at half load' : 'Turn on the buffer day in Settings'} so one bad day doesn’t break the week.
            </li>
            <li>
              <b>Early warnings.</b> Time pressure tells you on Wednesday — not Sunday night — when the week no longer fits.
            </li>
          </ul>
        </div>
      </Reveal>

      <div className="section-head">
        <span className="h3">By commitment</span>
        <span className="faint small">needed per day from now</span>
      </div>
      <AnimatedList className="col" deps={[week.tasks.length]}>
        {week.tasks.map((t) => {
          const daysLeft = Math.max(0.5, remainingDays - week.dayFrac);
          return (
            <div key={t.task.id} className="card tight" onClick={() => onOpenTask(t.task.id)} style={{ cursor: 'pointer' }}>
              <div className="row between">
                <div className="row grow" style={{ gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 4, background: t.task.color, flex: 'none' }} />
                  <span className="task-title" style={{ fontSize: 15 }}>
                    {t.task.title}
                  </span>
                </div>
                <StatusPill status={t.status} />
              </div>
              <Bar value={t.pct} color={t.task.color} expected={t.done ? undefined : week.expectedFrac} />
              <div className="row between small num" style={{ marginTop: 8 }}>
                <span className="muted">
                  {fmtMin(t.logged, { short: true })} / {fmtMin(t.committed, { short: true })}
                </span>
                <span className="muted">{t.done ? 'complete' : `${fmtMin(t.remaining / daysLeft, { short: true })}/day`}</span>
              </div>
            </div>
          );
        })}
      </AnimatedList>
    </div>
  );
}
