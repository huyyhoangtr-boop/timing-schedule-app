import { useEffect, useRef, useState } from "react";
import type { WeekPace } from "../lib/pacing";
import { actions, FREE_TIME_ID, TASK_COLORS, useStore } from "../lib/store";
import { fmtClock, fmtDate, fmtMin, fmtTimeOfDay, MIN } from "../lib/time";
import { haptic, useNow } from "../lib/hooks";
import { celebrate, CountUp } from "../components/bits";
import { Icon, Ring, StatusPill, Stepper, toast } from "../components/ui";

export function TaskWorkspace({
  taskId,
  week,
  close,
}: {
  taskId: string;
  week: WeekPace;
  close: () => void;
}) {
  const task = useStore((s) => s.tasks.find((t) => t.id === taskId));
  const timer = useStore((s) => s.timer);
  const sessions = useStore((s) => s.sessions);
  const pace = week.tasks.find((t) => t.task.id === taskId);
  const running = timer?.taskId === taskId;
  const now = useNow(running ? 1000 : 30_000);
  const [newItem, setNewItem] = useState("");
  const [custom, setCustom] = useState(false);
  const [customMin, setCustomMin] = useState(45);
  const [notes, setNotes] = useState(task?.notes ?? "");
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const wasDone = useRef(pace?.done ?? false);

  // Debounced autosave for notes
  useEffect(() => {
    if (!task || notes === task.notes) return;
    const t = setTimeout(() => actions.updateTask(taskId, { notes }), 400);
    return () => clearTimeout(t);
  }, [notes, task, taskId]);

  // Autosize notes
  useEffect(() => {
    const el = notesRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(140, el.scrollHeight)}px`;
  }, [notes]);

  // Celebrate when the weekly commitment is reached
  useEffect(() => {
    if (pace?.done && !wasDone.current) {
      celebrate();
      haptic(20);
    }
    wasDone.current = pace?.done ?? false;
  }, [pace?.done]);

  if (!task || !pace) return null;

  const weekSessions = sessions
    .filter((s) => s.taskId === taskId && s.start >= week.weekStart)
    .sort((a, b) => b.start - a.start);
  const doneItems = task.checklist.filter((c) => c.done).length;

  const log = (m: number) => {
    haptic();
    actions.logTime(taskId, m);
    toast(`+${fmtMin(m)} logged`);
  };

  return (
    <div className="col" style={{ gap: 16 }}>
      {/* Header */}
      <div className="col" style={{ gap: 10 }}>
        <input
          className="title-input"
          value={task.title}
          onChange={(e) =>
            actions.updateTask(taskId, { title: e.target.value })
          }
          aria-label="Task name"
        />
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <StatusPill status={pace.status} />
          <span className="pill num">{fmtMin(pace.committed)} / week</span>
          {!pace.done && pace.todayRemaining > 0 && (
            <span className="pill num" style={{ color: task.color }}>
              {fmtMin(pace.todayRemaining)} today
            </span>
          )}
        </div>
      </div>

      {/* Progress + timer */}
      <div className="card" style={{ borderColor: `${task.color}44` }}>
        <div className="hero">
          <Ring
            value={pace.pct}
            size={120}
            stroke={10}
            color={task.color}
            marker={pace.done ? undefined : week.expectedFrac}
          >
            <CountUp
              className="ring-big"
              style={{ fontSize: 24 }}
              value={pace.pct * 100}
              format={(n) => `${Math.round(n)}%`}
            />
            <span className="faint tiny num">
              {fmtMin(pace.logged, { short: true })}/
              {fmtMin(pace.committed, { short: true })}
            </span>
          </Ring>
          <div className="col" style={{ gap: 10 }}>
            {running ? (
              <>
                <div className="row" style={{ gap: 8 }}>
                  <span className="pulse" />
                  <span className="clock num">
                    {fmtClock(now - timer!.startedAt)}
                  </span>
                </div>
                <button
                  className="btn primary"
                  onClick={() => {
                    haptic();
                    const m = Math.round((Date.now() - timer!.startedAt) / MIN);
                    actions.stopTimer();
                    toast(m >= 1 ? `${fmtMin(m)} logged` : "Too short to log");
                  }}
                >
                  <Icon name="stop" size={16} /> Stop & log
                </button>
              </>
            ) : (
              <button
                className="btn primary"
                onClick={() => {
                  haptic();
                  actions.startTimer(taskId);
                }}
              >
                <Icon name="play" size={16} /> Start focus
              </button>
            )}
            <div className="faint tiny">
              {pace.done
                ? "Commitment met this week."
                : `${fmtMin(pace.remaining)} left this week`}
            </div>
          </div>
        </div>

        <div
          className="row"
          style={{ gap: 8, marginTop: 14, flexWrap: "wrap" }}
        >
          <span className="faint tiny" style={{ width: "100%" }}>
            Did it without the timer? Log it:
          </span>
          {[15, 30, 60, 90].map((m) => (
            <button key={m} className="chip-btn num" onClick={() => log(m)}>
              +{fmtMin(m, { short: true })}
            </button>
          ))}
          <button
            className={`chip-btn ${custom ? "active" : ""}`}
            onClick={() => setCustom((c) => !c)}
          >
            Custom
          </button>
        </div>
        {custom && (
          <div className="row" style={{ gap: 10, marginTop: 10 }}>
            <div className="grow">
              <Stepper
                value={customMin}
                step={5}
                min={5}
                max={600}
                onChange={setCustomMin}
                format={(v) => fmtMin(v)}
                small
              />
            </div>
            <button
              className="btn sm primary"
              onClick={() => {
                log(customMin);
                setCustom(false);
              }}
            >
              Log
            </button>
          </div>
        )}
      </div>

      {/* Mark done */}
      {pace.done && !pace.manualDone ? (
        <div
          className="btn block"
          style={{
            color: "var(--good)",
            borderColor: "rgba(94,230,168,.35)",
            cursor: "default",
          }}
        >
          <Icon name="check" size={18} stroke={2.6} /> {fmtMin(pace.committed)}{" "}
          met — extra time is a bonus
        </div>
      ) : (
        <button
          className={`btn block ${pace.manualDone ? "" : "primary"}`}
          style={
            pace.manualDone
              ? { color: "var(--good)", borderColor: "rgba(94,230,168,.35)" }
              : undefined
          }
          onClick={() => {
            haptic(15);
            if (!pace.manualDone) {
              celebrate();
              toast("Marked done for this week");
            }
            actions.toggleDoneWeek(taskId, week.weekKey);
          }}
        >
          <Icon name="check" size={18} stroke={2.6} />
          {pace.manualDone
            ? "Done this week · tap to undo"
            : "Mark done for this week"}
        </button>
      )}

      {/* Notes */}
      <div className="field">
        <div className="row between">
          <span className="label">
            <Icon name="note" size={14} /> Notes — what specifically to do
          </span>
          <span className="faint tiny">autosaved</span>
        </div>
        <textarea
          ref={notesRef}
          className="textarea"
          placeholder={
            "Goals, resources, ideas…\ne.g. Finish chapter 3 of the book, sketch 2 portraits"
          }
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => actions.updateTask(taskId, { notes })}
        />
      </div>

      {/* Checklist */}
      <div className="field">
        <div className="row between">
          <span className="label">
            Checklist{" "}
            {task.checklist.length > 0 && (
              <span className="faint num">
                · {doneItems}/{task.checklist.length}
              </span>
            )}
          </span>
          {doneItems > 0 && (
            <button
              className="btn ghost sm"
              onClick={() => actions.clearDoneChecklist(taskId)}
            >
              Clear done
            </button>
          )}
        </div>
        <div className="card tight" style={{ paddingTop: 6, paddingBottom: 6 }}>
          {task.checklist.map((c) => (
            <div key={c.id} className={`check ${c.done ? "on" : ""}`}>
              <button
                className={`checkbox ${c.done ? "on" : ""}`}
                aria-label={c.done ? "Mark not done" : "Mark done"}
                onClick={() => {
                  haptic();
                  actions.toggleChecklist(taskId, c.id);
                }}
              >
                {c.done && <Icon name="check" size={14} stroke={3.2} />}
              </button>
              <input
                className="txt"
                value={c.text}
                onChange={(e) =>
                  actions.editChecklist(taskId, c.id, e.target.value)
                }
              />
              <button
                className="x-btn"
                aria-label="Remove item"
                onClick={() => actions.removeChecklist(taskId, c.id)}
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
          <form
            className="check"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newItem.trim()) return;
              actions.addChecklist(taskId, newItem);
              setNewItem("");
            }}
          >
            <span className="checkbox" style={{ borderStyle: "dashed" }}>
              <Icon name="plus" size={12} />
            </span>
            <input
              className="txt"
              placeholder="Add a step…"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              enterKeyHint="done"
            />
            {newItem.trim() ? (
              <button type="submit" className="btn sm primary">
                Add
              </button>
            ) : (
              <span />
            )}
          </form>
        </div>
      </div>

      {/* Commitment & color */}
      <div className="card col" style={{ gap: 12 }}>
        <div className="row between">
          <span className="small" style={{ fontWeight: 600 }}>
            Weekly commitment
          </span>
          <div style={{ width: 170 }}>
            <Stepper
              small
              value={task.committedMin / 60}
              max={80}
              onChange={(v) =>
                actions.updateTask(taskId, { committedMin: Math.round(v * 60) })
              }
            />
          </div>
        </div>
        <div className="swatches">
          {TASK_COLORS.map((c) => (
            <button
              key={c}
              className={`swatch ${c === task.color ? "on" : ""}`}
              style={{ background: c }}
              aria-label={`Color ${c}`}
              onClick={() => actions.updateTask(taskId, { color: c })}
            />
          ))}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button
            className="btn sm grow"
            onClick={() => actions.moveTask(taskId, -1)}
          >
            <Icon name="up" size={16} /> Move up
          </button>
          <button
            className="btn sm grow"
            onClick={() => actions.moveTask(taskId, 1)}
          >
            <Icon name="down" size={16} /> Move down
          </button>
        </div>
      </div>

      {/* Sessions */}
      <div className="field">
        <span className="label">This week’s sessions</span>
        <div className="card tight">
          {weekSessions.length === 0 ? (
            <div className="faint small">No time logged yet this week.</div>
          ) : (
            weekSessions.map((s) => (
              <div key={s.id} className="list-row small">
                <Icon name="clock" size={14} />
                <span className="grow num">
                  {fmtDate(s.start, { weekday: "short", day: "numeric" })} ·{" "}
                  {fmtTimeOfDay(s.start)}
                </span>
                <span className="num" style={{ fontWeight: 600 }}>
                  {fmtMin(s.minutes)}
                </span>
                <button
                  className="x-btn"
                  aria-label="Delete session"
                  onClick={() => {
                    actions.deleteSession(s.id);
                    toast("Session removed");
                  }}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Danger zone */}
      <div className="row" style={{ gap: 10 }}>
        <button
          className="btn grow"
          onClick={() => {
            actions.updateTask(taskId, { archived: true });
            if (running) actions.stopTimer();
            toast("Archived — history kept");
            close();
          }}
        >
          <Icon name="archive" size={18} /> Archive
        </button>
        {taskId !== FREE_TIME_ID && (
          <button
            className="btn danger grow"
            onClick={() => {
              if (
                confirm(
                  `Delete “${task.title}” and all its logged time? This cannot be undone.`,
                )
              ) {
                close();
                setTimeout(() => actions.deleteTask(taskId), 400);
              }
            }}
          >
            <Icon name="trash" size={18} /> Delete
          </button>
        )}
      </div>
    </div>
  );
}
