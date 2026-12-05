import { useState } from 'react';
import type { WeekPace, TaskPace } from '../lib/pacing';
import type { Nudge } from '../lib/nudges';
import { actions, useStore } from '../lib/store';
import { fmtMin, fmtDate, DAY_SHORT } from '../lib/time';
import { haptic } from '../lib/hooks';
import { AnimatedList, CountUp, Reveal, ShinyText, SplitText, SpotlightCard } from '../components/bits';
import { Bar, Icon, Ring, StatusPill } from '../components/ui';

function greeting(now: number) {
  const h = new Date(now).getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function weekNumber(ts: number) {
  const d = new Date(ts);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 864e5 + 1) / 7);
}

export function Today({
  week,
  nudges,
  onOpenTask,
  onAdd,
}: {
  week: WeekPace;
  nudges: Nudge[];
  onOpenTask: (id: string) => void;
  onAdd: () => void;
}) {
  const timer = useStore((s) => s.timer);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const visible = nudges.filter((n) => !dismissed.includes(n.key)).slice(0, 3);
  // Only time that counts toward today's per-task targets fills the ring; extra time on one
  // task lightens that task's coming days but doesn't cover another task's target.
  const onPlan = Math.max(0, week.todayTarget - week.todayRemaining);
  const extra = Math.max(0, week.loggedToday - onPlan);
  const todayPct = week.todayTarget > 0 ? onPlan / week.todayTarget : week.loggedToday > 0 ? 1 : 0;
  const weekPct = week.committed > 0 ? week.logged / week.committed : 0;
  const today = week.days[week.dayIndex];
  const hasTasks = week.tasks.length > 0;
  const next = week.nextUp;

  return (
    <div className="view">
      <header className="row between" style={{ marginBottom: 2, alignItems: 'flex-end' }}>
        <div className="grow">
          <div className="eyebrow">
            {DAY_SHORT[today.weekday]} · {fmtDate(week.now)} · Week {weekNumber(week.now)} · Day {week.dayIndex + 1}/7
          </div>
          <SplitText text={greeting(week.now)} className="h1" />
        </div>
        <AddButton onClick={onAdd} />
      </header>

      {hasTasks && (
        <SpotlightCard>
          <div className="hero">
            <Ring value={todayPct} marker={week.dayFrac}>
              <div className="faint tiny" style={{ fontWeight: 600, letterSpacing: '.08em' }}>
                {week.todayRemaining > 0 ? 'LEFT TODAY' : 'TODAY'}
              </div>
              <CountUp
                className="ring-big"
                value={week.todayRemaining > 0 ? week.todayRemaining : week.loggedToday}
                format={(n) => fmtMin(n, { short: true })}
              />
              <div className="faint tiny num">
                {fmtMin(onPlan, { short: true })} / {fmtMin(week.todayTarget, { short: true })}
              </div>
              {extra >= 5 && <div className="tiny num" style={{ color: 'var(--good)' }}>+{fmtMin(extra, { short: true })} extra</div>}
            </Ring>
            <div className="stats">
              <div className="stat">
                <span className="v num">
                  <CountUp value={week.logged / 60} format={(n) => n.toFixed(1)} />
                  <span className="faint" style={{ fontSize: 15 }}> / {(week.committed / 60).toFixed(week.committed % 60 ? 1 : 0)}h</span>
                </span>
                <span className="l">this week · {Math.round(weekPct * 100)}%</span>
              </div>
              <div>
                <StatusPill status={week.status} />
              </div>
              <div className="stat">
                <span className="v num" style={{ fontSize: 17, color: pressureColor(week.pressure) }}>
                  {Number.isFinite(week.pressure) ? `${Math.round(week.pressure * 100)}%` : '∞'}
                </span>
                <span className="l">of your free time still needed</span>
              </div>
            </div>
          </div>
        </SpotlightCard>
      )}

      {visible.length > 0 && (
        <AnimatedList className="col" deps={[visible.map((v) => v.key).join()]}>
          {visible.map((n) => (
            <div key={n.key} className={`nudge ${n.level}`} onClick={() => n.taskId && onOpenTask(n.taskId)}>
              <div className="bar" />
              <div>
                <div className="t">{n.title}</div>
                <div className="b">{n.body}</div>
              </div>
              <button
                className="x-btn"
                aria-label="Dismiss"
                onClick={(e) => {
                  e.stopPropagation();
                  setDismissed((d) => [...d, n.key]);
                }}
              >
                <Icon name="x" size={16} />
              </button>
            </div>
          ))}
        </AnimatedList>
      )}

      {next && !timer && (
        <Reveal delay={0.1}>
          <SpotlightCard color={next.task.color} onClick={() => onOpenTask(next.task.id)} style={{ cursor: 'pointer' }}>
            <div className="row between">
              <div className="grow">
                <div className="eyebrow">
                  <ShinyText>Up next</ShinyText>
                </div>
                <div className="h2" style={{ marginTop: 4 }}>
                  {next.task.title}
                </div>
                <div className="muted small" style={{ marginTop: 4 }}>
                  {next.todayRemaining > 0
                    ? `${fmtMin(next.todayRemaining)} planned for today`
                    : `${fmtMin(next.remaining)} left this week`}
                </div>
              </div>
              <button
                className="btn primary"
                onClick={(e) => {
                  e.stopPropagation();
                  haptic();
                  actions.startTimer(next.task.id);
                }}
              >
                <Icon name="play" size={16} /> Start
              </button>
            </div>
          </SpotlightCard>
        </Reveal>
      )}

      <div className="section-head">
        <span className="h3">Commitments</span>
        {hasTasks && (
          <span className="faint small num">
            {week.tasks.filter((t) => t.done).length}/{week.tasks.length} done
          </span>
        )}
      </div>

      {!hasTasks ? (
        <div className="card empty">
          <div className="h2">Nothing committed yet</div>
          <p className="muted small">Add what you promise to spend time on each week — e.g. “Personal interest, 9 h”.</p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
            <button className="btn primary" onClick={onAdd}>
              <Icon name="plus" size={18} /> Add commitment
            </button>
            <button className="btn" onClick={() => actions.loadSample()}>
              Try sample week
            </button>
          </div>
        </div>
      ) : (
        <AnimatedList className="col" deps={[week.tasks.length]}>
          {sortForToday(week.tasks).map((p) => (
            <TaskRow key={p.task.id} p={p} expectedFrac={week.expectedFrac} running={timer?.taskId === p.task.id} onOpen={() => onOpenTask(p.task.id)} />
          ))}
        </AnimatedList>
      )}
    </div>
  );
}

function sortForToday(tasks: TaskPace[]) {
  return [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.task.order - b.task.order);
}

export function pressureColor(p: number) {
  if (!Number.isFinite(p) || p > 1) return 'var(--bad)';
  if (p > 0.85) return 'var(--warn)';
  return 'var(--good)';
}

function TaskRow({ p, expectedFrac, running, onOpen }: { p: TaskPace; expectedFrac: number; running: boolean; onOpen: () => void }) {
  return (
    <div className={`task-row ${p.done ? 'is-done' : ''}`} onClick={onOpen} role="button" tabIndex={0} data-spark>
      <span className="accent" style={{ background: p.task.color }} />
      <div className="grow">
        <div className="row" style={{ gap: 8 }}>
          <span className="task-title">{p.task.title}</span>
          {p.done && (
            <span style={{ color: 'var(--good)' }}>
              <Icon name="check" size={16} stroke={3} />
            </span>
          )}
        </div>
        <div className="task-meta num">
          <span>
            {fmtMin(p.logged, { short: true })} / {fmtMin(p.committed, { short: true })}
          </span>
          {!p.done && p.todayRemaining > 0 && (
            <span style={{ color: p.task.color }}>· {fmtMin(p.todayRemaining, { short: true })} today</span>
          )}
          {!p.done && p.todayRemaining <= 0 && p.todayTarget > 0 && <span style={{ color: 'var(--good)' }}>· today ✓</span>}
          {!p.done && <StatusPill status={p.status} />}
        </div>
        <Bar value={p.pct} color={p.task.color} expected={p.done ? undefined : expectedFrac} />
      </div>
      {!p.done && (
        <button
          className={`play-btn ${running ? 'running' : ''}`}
          aria-label={running ? 'Stop timer' : 'Start timer'}
          onClick={(e) => {
            e.stopPropagation();
            haptic();
            if (running) actions.stopTimer();
            else actions.startTimer(p.task.id);
          }}
        >
          <Icon name={running ? 'stop' : 'play'} size={16} />
        </button>
      )}
    </div>
  );
}

export function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="add-btn" aria-label="Add commitment" onClick={onClick}>
      <Icon name="plus" size={22} stroke={2.4} />
    </button>
  );
}
