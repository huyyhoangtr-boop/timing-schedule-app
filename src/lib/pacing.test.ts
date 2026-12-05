import { describe, expect, it } from 'vitest';
import { computeWeek, pastWeeks } from './pacing';
import { buildNudges } from './nudges';
import { dayFraction, dayIndex, weekKey } from './time';
import type { Session, Settings, Task } from './types';

const base: Settings = {
  weekStartsOn: 1,
  capacity: [10, 10, 10, 10, 10, 10, 10],
  strategy: 'adaptive',
  bufferLastDay: false,
  dayStartHour: 8,
  dayEndHour: 24,
  rolloverHour: 4,
  notifications: false,
  autoFreeTime: false,
};

// 2026-11-30 is a Monday.
const roomy: Settings = { ...base, capacity: [12, 12, 12, 12, 12, 12, 12] };

const at = (day: number, h: number, m = 0) => new Date(2026, 10, 30 + day, h, m).getTime();

function task(id: string, hours: number, extra: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    color: '#fff',
    committedMin: hours * 60,
    notes: '',
    checklist: [],
    doneWeeks: [],
    createdAt: at(-30, 0),
    archived: false,
    order: 0,
    ...extra,
  };
}

const sess = (taskId: string, start: number, minutes: number): Session => ({ id: `${taskId}-${start}`, taskId, start, minutes });

describe('time math', () => {
  it('uses the rollover hour so late-night work counts for the previous day', () => {
    expect(dayIndex(at(0, 10), base)).toBe(0); // Mon 10:00
    expect(dayIndex(at(1, 2), base)).toBe(0); // Tue 02:00 → still Monday
    expect(dayIndex(at(1, 5), base)).toBe(1); // Tue 05:00
    expect(dayIndex(at(7, 3), base)).toBe(6); // next Mon 03:00 → still Sunday
    expect(weekKey(at(7, 3), base)).toBe('2026-11-30');
    expect(weekKey(at(7, 5), base)).toBe('2026-12-07');
  });

  it('measures how much of the working window has passed', () => {
    expect(dayFraction(at(0, 7), base)).toBe(0);
    expect(dayFraction(at(0, 16), base)).toBeCloseTo(0.5);
    expect(dayFraction(at(1, 1), base)).toBe(1);
  });

  it('respects a Sunday week start', () => {
    const s = { ...base, weekStartsOn: 0 };
    expect(dayIndex(at(6, 12), s)).toBe(0); // Sunday Dec 6 is the first day
    expect(weekKey(at(0, 12), s)).toBe('2026-11-29');
  });
});

describe('adaptive plan', () => {
  it('splits by capacity on day one', () => {
    const w = computeWeek([task('a', 70)], [], base, null, at(0, 9));
    expect(w.todayTarget).toBeCloseTo(600); // 70h × 10/70
    expect(w.equalDaily).toBeCloseTo(600);
  });

  it('weights busy and free days differently', () => {
    const s = { ...base, capacity: [14, 6, 6, 6, 6, 6, 14] }; // weekends free
    const mon = computeWeek([task('a', 50)], [], s, null, at(0, 9));
    expect(mon.todayTarget).toBeCloseTo((50 * 60 * 6) / 58);
    const sat = mon.days[5];
    expect(sat.ideal).toBeCloseTo((50 * 60 * 14) / 58);
  });

  it('keeps a buffer on the last day', () => {
    const w = computeWeek([task('a', 70)], [], { ...roomy, bufferLastDay: true }, null, at(0, 9));
    expect(w.todayTarget).toBeCloseTo((70 * 60 * 12) / 78);
    expect(w.days[6].planned).toBeLessThan(w.days[5].planned);
  });

  it('re-plans the remaining week after a missed day', () => {
    const w = computeWeek([task('a', 70)], [], roomy, null, at(1, 9));
    expect(w.todayTarget).toBeCloseTo((70 * 60) / 6);
    expect(w.status).toBe('behind');
    const thu = computeWeek([task('a', 70)], [], base, null, at(3, 9));
    expect(thu.status).toBe('at-risk');
  });

  it('keeps today’s target stable as you log time today', () => {
    const before = computeWeek([task('a', 70)], [], base, null, at(0, 9));
    const after = computeWeek([task('a', 70)], [sess('a', at(0, 9), 120)], base, null, at(0, 12));
    expect(after.todayTarget).toBeCloseTo(before.todayTarget);
    expect(after.todayRemaining).toBeCloseTo(before.todayTarget - 120);
  });

  it('lightens the rest of the week when you get ahead', () => {
    const normal = computeWeek([task('a', 70)], [], base, null, at(0, 9));
    const ahead = computeWeek([task('a', 70)], [sess('a', at(0, 9), 900)], base, null, at(0, 23));
    expect(ahead.days[1].planned).toBeLessThan(normal.days[1].planned);
  });

  it('gives each task a share proportional to what it has left', () => {
    const w = computeWeek([task('a', 14), task('b', 7)], [sess('a', at(0, 9), 420)], base, null, at(1, 9));
    const a = w.tasks.find((t) => t.task.id === 'a')!;
    const b = w.tasks.find((t) => t.task.id === 'b')!;
    expect(a.todayTarget).toBeCloseTo(420 / 6);
    expect(b.todayTarget).toBeCloseTo(420 / 6);
  });

  it('counts the running timer live', () => {
    const w = computeWeek([task('a', 10)], [], base, { taskId: 'a', startedAt: at(0, 9) }, at(0, 10));
    expect(w.loggedToday).toBeCloseTo(60);
  });

  it('ignores sessions from other weeks', () => {
    const w = computeWeek([task('a', 10)], [sess('a', at(-3, 12), 300)], base, null, at(0, 9));
    expect(w.logged).toBe(0);
  });
});

describe('equal plan (the naive baseline)', () => {
  it('always targets committed ÷ 7', () => {
    const s: Settings = { ...base, strategy: 'equal' };
    const w = computeWeek([task('a', 68)], [], s, null, at(3, 9));
    expect(w.todayTarget).toBeCloseTo((68 * 60) / 7);
  });
});

describe('completion and pressure', () => {
  it('marks a task done by hand', () => {
    const t = task('a', 10, { doneWeeks: ['2026-11-30'] });
    const w = computeWeek([t], [], base, null, at(2, 9));
    expect(w.tasks[0].done).toBe(true);
    expect(w.remaining).toBe(0);
    expect(w.status).toBe('done');
  });

  it('marks a task done when hours are met', () => {
    const w = computeWeek([task('a', 2)], [sess('a', at(0, 9), 120)], base, null, at(0, 12));
    expect(w.tasks[0].status).toBe('done');
  });

  it('never plans more for today than today’s free time', () => {
    const w = computeWeek([task('a', 60), task('b', 30)], [], base, null, at(5, 9)); // Saturday
    expect(w.todayTarget).toBeCloseTo(600);
    const a = w.tasks.find((t) => t.task.id === 'a')!;
    expect(a.todayTarget).toBeCloseTo(400);
    expect(w.days[6].planned).toBeLessThanOrEqual(600);
  });

  it('flags an impossible week', () => {
    const s = { ...base, capacity: [2, 2, 2, 2, 2, 2, 2] };
    const w = computeWeek([task('a', 30)], [], s, null, at(3, 9));
    expect(w.pressure).toBeGreaterThan(1);
    const n = buildNudges(w, s, null, () => 'a');
    expect(n[0].level).toBe('critical');
  });

  it('nudges in the evening when today is unfinished', () => {
    const w = computeWeek([task('a', 70)], [], base, null, at(0, 22));
    const n = buildNudges(w, base, null, () => 'a');
    expect(n.some((x) => x.key.startsWith('evening:'))).toBe(true);
  });

  it('summarises past weeks', () => {
    const weeks = pastWeeks([task('a', 10)], [sess('a', at(-7, 12), 300)], base, at(0, 9));
    expect(weeks[0].weekKey).toBe('2026-11-23');
    expect(weeks[0].pct).toBeCloseTo(0.5);
  });
});
