import type { ActiveTimer, PaceStatus, Session, Settings, Task } from './types';
import { dayFraction, dayIndex, dayOfWeek, dayStart, weekKey, weekStart, weekdayOfIndex, MIN } from './time';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  The pacing model
 * ─────────────────────────────────────────────────────────────────────────────
 *  Naive plan ("equal"): total commitment ÷ 7, every day, regardless of what
 *  happened. 68 h → 9.7 h every single day. A missed hour is never re-planned,
 *  real-life days are not equal, and there is no slack when something goes wrong.
 *
 *  Adaptive plan (default):
 *   1. Capacity-weighted — each weekday has the hours you actually have free.
 *      Busy days get less, free days get more.
 *   2. Re-planned every morning — today's target = what is still left ×
 *      (today's capacity ÷ capacity of today + the days that remain).
 *      Fall behind and the gap is spread over the rest of the week automatically;
 *      get ahead and the following days get lighter.
 *   3. Proportional per task — every task gets the same share of what *it* has left,
 *      so all commitments finish together instead of the easy ones first.
 *   4. Buffer day — the last day is planned at half weight, so the plan aims to
 *      finish early and keeps a catch-up cushion for the unexpected.
 *   5. Pressure — remaining committed hours ÷ remaining free hours. Above ~85 % the
 *      week is getting tight; above 100 % it is mathematically impossible, and the
 *      app tells you early enough to act (cut scope or find time).
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface TaskPace {
  task: Task;
  committed: number;
  logged: number;
  loggedToday: number;
  loggedBeforeToday: number;
  remaining: number;
  manualDone: boolean;
  done: boolean;
  todayTarget: number;
  todayRemaining: number;
  expected: number;
  status: PaceStatus;
  pct: number;
}

export interface DayPlan {
  index: number;
  weekday: number;
  date: number;
  capacity: number; // minutes
  ideal: number; // minutes, plan as of the start of the week
  planned: number; // minutes, current plan (today/future) or actual (past)
  actual: number; // minutes
  isToday: boolean;
  isPast: boolean;
}

export interface WeekPace {
  now: number;
  weekKey: string;
  weekStart: number;
  dayIndex: number;
  dayFrac: number;
  weights: number[];
  tasks: TaskPace[];
  committed: number;
  logged: number;
  remaining: number;
  loggedToday: number;
  todayTarget: number;
  todayRemaining: number;
  expectedFrac: number;
  expected: number;
  status: PaceStatus;
  /** minutes of capacity left this week (from now) */
  remainingCapacity: number;
  /** remaining ÷ remainingCapacity — >1 means impossible */
  pressure: number;
  /** total weekly capacity in minutes */
  totalCapacity: number;
  days: DayPlan[];
  /** naive plan: committed ÷ 7 */
  equalDaily: number;
  /** minutes per remaining working day needed if today is skipped */
  skipTodayCost: number;
  remainingWorkDays: number;
  /** projected end-of-week total at the current rate */
  projected: number;
  nextUp: TaskPace | null;
}

const STATUS_RANK: Record<PaceStatus, number> = {
  'at-risk': 0,
  behind: 1,
  'on-track': 2,
  idle: 3,
  ahead: 4,
  done: 5,
};

export function liveSessions(sessions: Session[], timer: ActiveTimer | null, now: number): Session[] {
  if (!timer) return sessions;
  const minutes = Math.min(16 * 60, Math.max(0, (now - timer.startedAt) / MIN));
  return [...sessions, { id: '__live__', taskId: timer.taskId, start: timer.startedAt, minutes }];
}

export function weekWeights(settings: Settings): number[] {
  const caps = Array.from({ length: 7 }, (_, i) => settings.capacity[weekdayOfIndex(i, settings)] ?? 0);
  if (settings.strategy === 'equal') return [1, 1, 1, 1, 1, 1, 1];
  const w = caps.map((c, i) => (i === 6 && settings.bufferLastDay ? c * 0.5 : c));
  return w.some((x) => x > 0) ? w : [1, 1, 1, 1, 1, 1, 1];
}

function sum(a: number[], from = 0, to = a.length) {
  let s = 0;
  for (let i = from; i < to; i++) s += a[i];
  return s;
}

function statusFor(logged: number, expected: number, committed: number, done: boolean): PaceStatus {
  if (done) return 'done';
  if (committed <= 0) return 'idle';
  const gap = logged - expected;
  const tol = Math.max(20, committed * 0.08);
  if (gap >= tol) return 'ahead';
  if (gap >= -tol) return 'on-track';
  if (gap < -Math.max(60, committed * 0.25)) return 'at-risk';
  return 'behind';
}

/** Share of "what is left" that should be done on day `d`. */
function shareFor(weights: number[], d: number): number {
  const rest = sum(weights, d);
  if (rest > 0) return weights[d] / rest;
  return 1 / (7 - d);
}

export function computeWeek(
  tasks: Task[],
  allSessions: Session[],
  settings: Settings,
  timer: ActiveTimer | null,
  now: number,
): WeekPace {
  const wkStart = weekStart(now, settings);
  const wk = weekKey(now, settings);
  const d = dayIndex(now, settings);
  const todayStart = dayStart(now, settings);
  const nextWeek = dayOfWeek(wkStart, 7, settings);
  const frac = dayFraction(now, settings);
  const weights = weekWeights(settings);
  const capMin = Array.from({ length: 7 }, (_, i) => (settings.capacity[weekdayOfIndex(i, settings)] ?? 0) * 60);
  const totalW = sum(weights);
  const expectedFrac = totalW > 0 ? Math.min(1, (sum(weights, 0, d) + weights[d] * frac) / totalW) : 0;
  const share = shareFor(weights, d);

  const sessions = liveSessions(allSessions, timer, now).filter((s) => s.start >= wkStart && s.start < nextWeek);
  const active = tasks.filter((t) => !t.archived).sort((a, b) => a.order - b.order);

  const dayActual = new Array(7).fill(0);
  for (const s of sessions) {
    if (!active.some((t) => t.id === s.taskId)) continue;
    const i = dayIndex(s.start, settings);
    dayActual[i] += s.minutes;
  }

  const paces: TaskPace[] = active.map((task) => {
    let logged = 0;
    let loggedToday = 0;
    for (const s of sessions) {
      if (s.taskId !== task.id) continue;
      logged += s.minutes;
      if (s.start >= todayStart) loggedToday += s.minutes;
    }
    const committed = task.committedMin;
    const loggedBeforeToday = logged - loggedToday;
    const manualDone = task.doneWeeks.includes(wk);
    const done = manualDone || (committed > 0 && logged >= committed);
    const remaining = done ? 0 : Math.max(0, committed - logged);
    const remainingAtDayStart = manualDone ? 0 : Math.max(0, committed - loggedBeforeToday);
    const todayTarget =
      settings.strategy === 'equal'
        ? Math.min(remainingAtDayStart, committed / 7)
        : remainingAtDayStart * share;
    const todayRemaining = done ? 0 : Math.max(0, todayTarget - loggedToday);
    const expected = committed * expectedFrac;
    return {
      task,
      committed,
      logged,
      loggedToday,
      loggedBeforeToday,
      remaining,
      manualDone,
      done,
      todayTarget,
      todayRemaining,
      expected,
      status: statusFor(logged, expected, committed, done),
      pct: committed > 0 ? Math.min(1, logged / committed) : manualDone ? 1 : 0,
    };
  });

  // Never plan more for today than the free time today actually has. Anything that doesn't fit
  // shows up as time pressure (and a warning) instead of an impossible target.
  if (settings.strategy === 'adaptive' && capMin[d] > 0) {
    const raw = sum(paces.map((p) => p.todayTarget));
    if (raw > capMin[d]) {
      const k = capMin[d] / raw;
      for (const p of paces) {
        p.todayTarget *= k;
        p.todayRemaining = p.done ? 0 : Math.max(0, p.todayTarget - p.loggedToday);
      }
    }
  }

  const committed = sum(paces.map((p) => p.committed));
  const logged = sum(paces.map((p) => p.logged));
  const remaining = sum(paces.map((p) => p.remaining));
  const loggedToday = sum(paces.map((p) => p.loggedToday));
  const todayTarget = sum(paces.map((p) => p.todayTarget));
  const todayRemaining = sum(paces.map((p) => p.todayRemaining));
  const expected = committed * expectedFrac;
  const allDone = paces.length > 0 && paces.every((p) => p.done || p.committed === 0);
  const creditedLogged = sum(paces.map((p) => (p.done ? p.committed : Math.min(p.logged, p.committed))));

  const remainingCapacity = capMin[d] * (1 - frac) + sum(capMin, d + 1);
  const pressure = remaining <= 0 ? 0 : remainingCapacity <= 0 ? Infinity : remaining / remainingCapacity;

  // Plan for the remaining days after today.
  const remainingAfterToday = sum(
    paces.map((p) =>
      p.manualDone ? 0 : Math.max(0, p.committed - p.loggedBeforeToday - Math.max(p.todayTarget, p.loggedToday)),
    ),
  );
  const futureW = sum(weights, d + 1);
  const days: DayPlan[] = Array.from({ length: 7 }, (_, i) => {
    const ideal = settings.strategy === 'equal' ? committed / 7 : totalW > 0 ? (committed * weights[i]) / totalW : 0;
    let planned: number;
    if (i < d) planned = dayActual[i];
    else if (i === d) planned = todayTarget;
    else if (settings.strategy === 'equal') planned = Math.min(committed / 7, remainingAfterToday);
    else
      planned = Math.min(
        capMin[i] > 0 ? capMin[i] : Infinity,
        futureW > 0 ? (remainingAfterToday * weights[i]) / futureW : remainingAfterToday / (6 - d),
      );
    return {
      index: i,
      weekday: weekdayOfIndex(i, settings),
      date: dayOfWeek(wkStart, i, settings),
      capacity: capMin[i],
      ideal,
      planned,
      actual: dayActual[i],
      isToday: i === d,
      isPast: i < d,
    };
  });

  const workDaysAfter = capMin.slice(d + 1).filter((c) => c > 0).length || 6 - d;
  const remainingAtStart = sum(paces.map((p) => (p.manualDone ? 0 : Math.max(0, p.committed - p.loggedBeforeToday))));
  const skipTodayCost = workDaysAfter > 0 ? remainingAtStart / workDaysAfter : remainingAtStart;
  const projected = expectedFrac > 0.04 ? Math.min(committed * 2, creditedLogged / expectedFrac) : committed;

  const candidates = paces.filter((p) => !p.done && p.committed > 0);
  candidates.sort(
    (a, b) =>
      b.todayRemaining - a.todayRemaining ||
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      b.remaining - a.remaining,
  );
  const nextUp = candidates[0] ?? null;

  return {
    now,
    weekKey: wk,
    weekStart: wkStart,
    dayIndex: d,
    dayFrac: frac,
    weights,
    tasks: paces,
    committed,
    logged: creditedLogged,
    remaining,
    loggedToday,
    todayTarget,
    todayRemaining,
    expectedFrac,
    expected,
    status: allDone ? 'done' : statusFor(logged, expected, committed, false),
    remainingCapacity,
    pressure,
    totalCapacity: sum(capMin),
    days,
    equalDaily: committed / 7,
    skipTodayCost,
    remainingWorkDays: workDaysAfter,
    projected,
    nextUp,
  };
}

export interface WeekSummary {
  weekKey: string;
  weekStart: number;
  committed: number;
  logged: number;
  pct: number;
  perTask: { taskId: string; title: string; color: string; committed: number; logged: number; done: boolean }[];
}

/** Summaries for previous weeks, newest first. Uses current commitments as the baseline. */
export function pastWeeks(tasks: Task[], sessions: Session[], settings: Settings, now: number, count = 12): WeekSummary[] {
  const currentStart = weekStart(now, settings);
  const out: WeekSummary[] = [];
  const earliest = sessions.reduce((m, s) => Math.min(m, s.start), Infinity);
  for (let k = 1; k <= count; k++) {
    const start = dayOfWeek(currentStart, -7 * k, settings);
    const end = dayOfWeek(currentStart, -7 * (k - 1), settings);
    if (end <= earliest) break;
    const wk = weekKey(start, settings);
    const perTask = tasks
      .map((t) => {
        const logged = sessions
          .filter((s) => s.taskId === t.id && s.start >= start && s.start < end)
          .reduce((a, s) => a + s.minutes, 0);
        const done = t.doneWeeks.includes(wk) || (t.committedMin > 0 && logged >= t.committedMin);
        const existed = t.createdAt < end && !t.archived;
        return { taskId: t.id, title: t.title, color: t.color, committed: t.committedMin, logged, done, existed };
      })
      .filter((p) => p.logged > 0 || p.existed || p.done)
      .map(({ existed: _e, ...p }) => p);
    const committed = perTask.reduce((a, p) => a + p.committed, 0);
    const credited = perTask.reduce((a, p) => a + (p.done ? p.committed : Math.min(p.logged, p.committed)), 0);
    const logged = perTask.reduce((a, p) => a + p.logged, 0);
    out.push({ weekKey: wk, weekStart: start, committed, logged, pct: committed > 0 ? credited / committed : 0, perTask });
  }
  return out;
}

export const STATUS_LABEL: Record<PaceStatus, string> = {
  done: 'Done',
  ahead: 'Ahead',
  'on-track': 'On track',
  behind: 'Behind',
  'at-risk': 'At risk',
  idle: 'No target',
};
