import { useMemo } from 'react';
import { pastWeeks, type WeekPace } from '../lib/pacing';
import { useStore } from '../lib/store';
import { fmtDate, fmtMin, fmtTimeOfDay } from '../lib/time';
import { AnimatedList, CountUp, Reveal, SplitText } from '../components/bits';
import { Ring } from '../components/ui';

export function History({ week }: { week: WeekPace }) {
  const tasks = useStore((s) => s.tasks);
  const sessions = useStore((s) => s.sessions);
  const settings = useStore((s) => s.settings);
  const weeks = useMemo(() => pastWeeks(tasks, sessions, settings, week.now, 12), [tasks, sessions, settings, week.now]);

  const allTime = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sessions) m.set(s.taskId, (m.get(s.taskId) ?? 0) + s.minutes);
    return tasks
      .map((t) => ({ t, min: m.get(t.id) ?? 0 }))
      .filter((x) => x.min > 0)
      .sort((a, b) => b.min - a.min);
  }, [tasks, sessions]);
  const total = allTime.reduce((a, x) => a + x.min, 0);
  const maxAll = Math.max(1, ...allTime.map((x) => x.min));

  let streak = 0;
  for (const w of weeks) {
    if (w.pct >= 0.9) streak++;
    else break;
  }

  const recent = useMemo(() => [...sessions].sort((a, b) => b.start - a.start).slice(0, 15), [sessions]);
  const title = (id: string) => tasks.find((t) => t.id === id);

  return (
    <div className="view">
      <header>
        <div className="eyebrow">Progress</div>
        <SplitText text="History" className="h1" />
      </header>

      <Reveal>
        <div className="card">
          <div className="row between">
            <div className="stat">
              <span className="v num">
                <CountUp value={total / 60} format={(n) => `${Math.round(n)}h`} />
              </span>
              <span className="l">tracked all-time</span>
            </div>
            <div className="stat" style={{ textAlign: 'center' }}>
              <span className="v num">{streak}</span>
              <span className="l">week streak ≥90%</span>
            </div>
            <div className="stat" style={{ textAlign: 'right' }}>
              <span className="v num">{sessions.length}</span>
              <span className="l">sessions</span>
            </div>
          </div>
        </div>
      </Reveal>

      <div className="section-head">
        <span className="h3">Past weeks</span>
      </div>
      {weeks.length === 0 ? (
        <div className="card empty muted small">Your finished weeks will appear here.</div>
      ) : (
        <AnimatedList className="col" deps={[weeks.length]}>
          {weeks.map((w) => (
            <div key={w.weekKey} className="card tight">
              <div className="row" style={{ gap: 14 }}>
                <Ring value={w.pct} size={56} stroke={6} color={w.pct >= 0.9 ? 'var(--good)' : w.pct >= 0.6 ? 'var(--warn)' : 'var(--bad)'}>
                  <span className="num tiny" style={{ fontWeight: 700 }}>
                    {Math.round(w.pct * 100)}%
                  </span>
                </Ring>
                <div className="grow">
                  <div className="h3">Week of {fmtDate(w.weekStart)}</div>
                  <div className="muted small num">
                    {fmtMin(w.logged)} of {fmtMin(w.committed)}
                  </div>
                  <div className="row" style={{ gap: 4, marginTop: 8, flexWrap: 'wrap' }}>
                    {w.perTask.map((p) => (
                      <span
                        key={p.taskId}
                        title={`${p.title}: ${fmtMin(p.logged)} / ${fmtMin(p.committed)}`}
                        style={{
                          width: 18,
                          height: 6,
                          borderRadius: 3,
                          background: p.done ? p.color : `${p.color}44`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </AnimatedList>
      )}

      {allTime.length > 0 && (
        <>
          <div className="section-head">
            <span className="h3">All-time by commitment</span>
          </div>
          <div className="card">
            {allTime.map(({ t, min }) => (
              <div key={t.id} style={{ marginBottom: 12 }}>
                <div className="row between small">
                  <span>{t.title}</span>
                  <span className="muted num">{fmtMin(min)}</span>
                </div>
                <div className="meter" style={{ height: 6, marginTop: 6 }}>
                  <div style={{ width: `${(min / maxAll) * 100}%`, background: t.color }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {recent.length > 0 && (
        <>
          <div className="section-head">
            <span className="h3">Recent sessions</span>
          </div>
          <div className="card tight">
            {recent.map((s) => {
              const t = title(s.taskId);
              return (
                <div key={s.id} className="list-row small">
                  <span style={{ width: 8, height: 8, borderRadius: 4, background: t?.color ?? '#666', flex: 'none' }} />
                  <span className="grow">{t?.title ?? 'Deleted'}</span>
                  <span className="faint num">
                    {fmtDate(s.start, { weekday: 'short', month: 'short', day: 'numeric' })} {fmtTimeOfDay(s.start)}
                  </span>
                  <span className="num" style={{ fontWeight: 600, minWidth: 52, textAlign: 'right' }}>
                    {fmtMin(s.minutes, { short: true })}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
