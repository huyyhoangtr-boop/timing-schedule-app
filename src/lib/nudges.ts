import type { WeekPace } from './pacing';
import type { ActiveTimer, Settings } from './types';
import { fmtMin, DAY_NAMES, MIN } from './time';

export type NudgeLevel = 'info' | 'good' | 'warn' | 'critical';

export interface Nudge {
  /** Stable dedupe key: a system notification is sent at most once per key. */
  key: string;
  level: NudgeLevel;
  title: string;
  body: string;
  taskId?: string;
  /** Whether this nudge may become a system notification. */
  push: boolean;
}

const LEVEL_RANK: Record<NudgeLevel, number> = { critical: 0, warn: 1, info: 2, good: 3 };

/**
 * Turn the current pace into a short list of human messages.
 * Pure: depends only on its inputs, so it is easy to test and cheap to call every minute.
 */
export function buildNudges(p: WeekPace, settings: Settings, timer: ActiveTimer | null, taskTitle: (id: string) => string): Nudge[] {
  const out: Nudge[] = [];
  const day = `${p.weekKey}:${p.dayIndex}`;
  const inWindow = p.dayFrac > 0 && p.dayFrac < 1;
  const activeTasks = p.tasks.filter((t) => t.committed > 0);

  if (activeTasks.length === 0) {
    out.push({
      key: 'empty',
      level: 'info',
      title: 'Commit to something',
      body: 'Add a task and the hours you promise it each week. Tap + below.',
      push: false,
    });
    return out;
  }

  if (p.status === 'done') {
    out.push({
      key: `week-done:${p.weekKey}`,
      level: 'good',
      title: 'Week complete',
      body: `Every commitment met — ${fmtMin(p.logged)} of focused work. Anything more is a bonus.`,
      push: true,
    });
    return out;
  }

  // 1. Feasibility — the most important signal.
  if (p.pressure > 1) {
    out.push({
      key: `pressure-over:${day}`,
      level: 'critical',
      title: 'Not enough time left this week',
      body: `${fmtMin(p.remaining)} still committed, only ~${fmtMin(p.remainingCapacity)} of free time left. Lower a commitment or open up more hours — decide now, not on the last day.`,
      push: true,
    });
  } else if (p.pressure > 0.85 && p.remaining > 60) {
    out.push({
      key: `pressure-tight:${day}`,
      level: 'warn',
      title: 'Week is getting tight',
      body: `${fmtMin(p.remaining)} left in ~${fmtMin(p.remainingCapacity)} of free time (${Math.round(p.pressure * 100)}% of it). Protect your next blocks.`,
      push: true,
    });
  }

  // 2. Morning brief.
  if (inWindow && p.dayFrac < 0.3 && p.todayTarget > 0) {
    const top = [...p.tasks]
      .filter((t) => t.todayRemaining >= 5)
      .sort((a, b) => b.todayRemaining - a.todayRemaining)
      .slice(0, 3)
      .map((t) => `${t.task.title} ${fmtMin(t.todayRemaining, { short: true })}`)
      .join(' · ');
    out.push({
      key: `brief:${day}`,
      level: 'info',
      title: `${DAY_NAMES[p.days[p.dayIndex].weekday]}: ${fmtMin(p.todayTarget)} planned`,
      body: top || 'Light day — you are ahead.',
      push: true,
    });
  }

  // 3. Behind on today, mid-day.
  const expectedToday = p.todayTarget * p.dayFrac;
  if (inWindow && p.dayFrac >= 0.45 && p.dayFrac < 0.8 && p.todayRemaining > 30 && p.loggedToday < expectedToday * 0.6) {
    out.push({
      key: `today-behind:${day}`,
      level: 'warn',
      title: 'Half the day is gone',
      body: `${fmtMin(p.loggedToday)} of ${fmtMin(p.todayTarget)} done. ${p.nextUp ? `Start with ${p.nextUp.task.title} — ${fmtMin(p.nextUp.todayRemaining)} for today.` : ''}`,
      taskId: p.nextUp?.task.id,
      push: true,
    });
  }

  // 4. Evening wrap-up.
  if (p.dayFrac >= 0.8 && p.dayFrac < 1 && p.todayRemaining >= 15) {
    const after = p.remainingWorkDays;
    out.push({
      key: `evening:${day}`,
      level: 'warn',
      title: `${fmtMin(p.todayRemaining)} left for today`,
      body:
        after > 0
          ? `Whatever is not done tonight moves to the next ${after} day${after > 1 ? 's' : ''}. One more block?`
          : 'Last day of the week — this is the final call.',
      taskId: p.nextUp?.task.id,
      push: true,
    });
  }

  // 5. Cost of skipping today (only when it materially hurts).
  if (inWindow && p.todayRemaining > 30 && p.dayIndex < 6 && p.skipTodayCost > p.equalDaily * 1.15) {
    out.push({
      key: `skip-cost:${day}`,
      level: 'info',
      title: 'Why today matters',
      body: `Skip today and the next ${p.remainingWorkDays} day${p.remainingWorkDays > 1 ? 's' : ''} need ${fmtMin(p.skipTodayCost)} each.`,
      push: false,
    });
  }

  // 6. Tasks at risk.
  const risky = p.tasks.filter((t) => t.status === 'at-risk');
  if (risky.length > 0 && p.dayIndex > 0) {
    out.push({
      key: `risk:${day}`,
      level: 'warn',
      title: risky.length === 1 ? `${risky[0].task.title} is falling behind` : `${risky.length} commitments falling behind`,
      body: risky
        .slice(0, 3)
        .map((t) => `${t.task.title}: ${fmtMin(t.logged)} of ${fmtMin(t.committed)}`)
        .join(' · '),
      taskId: risky[0].task.id,
      push: true,
    });
  }

  // 7. Last day.
  if (p.dayIndex === 6 && p.remaining > 0 && p.pressure <= 1) {
    out.push({
      key: `last-day:${p.weekKey}`,
      level: 'warn',
      title: 'Last day of the week',
      body: `${fmtMin(p.remaining)} to close out every commitment.`,
      push: true,
    });
  }

  // 8. Forgotten timer.
  if (timer) {
    const running = (p.now - timer.startedAt) / MIN;
    if (running > 150) {
      out.push({
        key: `timer:${timer.startedAt}`,
        level: 'info',
        title: 'Timer still running',
        body: `${taskTitle(timer.taskId)} has been running for ${fmtMin(running)}. Still at it?`,
        taskId: timer.taskId,
        push: true,
      });
    }
  }

  // 9. Positive reinforcement.
  if (p.todayTarget > 0 && p.todayRemaining <= 0) {
    out.push({
      key: `today-done:${day}`,
      level: 'good',
      title: "Today's target hit",
      body:
        p.remaining > 0
          ? `Extra time now makes the rest of the week lighter (${fmtMin(p.remaining)} left in total).`
          : 'All commitments covered.',
      push: true,
    });
  } else if (p.status === 'ahead' && p.dayIndex > 0) {
    out.push({
      key: `ahead:${day}`,
      level: 'good',
      title: 'Ahead of pace',
      body: `${fmtMin(p.logged - p.expected)} ahead of where you need to be. Keep the streak.`,
      push: false,
    });
  }

  void settings;
  return out.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level]);
}
