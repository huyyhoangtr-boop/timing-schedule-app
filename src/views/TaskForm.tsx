import { useEffect, useRef, useState } from 'react';
import { actions, TASK_COLORS, useStore } from '../lib/store';
import { fmtMin } from '../lib/time';
import { Icon, Stepper } from '../components/ui';

export function TaskForm({ close, onCreated }: { close: () => void; onCreated?: (id: string) => void }) {
  const tasks = useStore((s) => s.tasks);
  const settings = useStore((s) => s.settings);
  const [title, setTitle] = useState('');
  const [hours, setHours] = useState(5);
  const [color, setColor] = useState(TASK_COLORS[tasks.length % TASK_COLORS.length]);
  const [notes, setNotes] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 450);
    return () => clearTimeout(t);
  }, []);

  const committed = tasks.filter((t) => !t.archived).reduce((a, t) => a + t.committedMin, 0);
  const capacity = settings.capacity.reduce((a, b) => a + b, 0) * 60;
  const after = committed + hours * 60;
  const over = after > capacity;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim() || hours <= 0) return;
    const id = actions.addTask({ title, committedMin: hours * 60, color, notes });
    actions.setOnboarded();
    close();
    onCreated?.(id);
  };

  return (
    <form className="col" style={{ gap: 18 }} onSubmit={submit}>
      <label className="field">
        <span className="label">What are you committing to?</span>
        <input
          ref={input}
          className="input"
          placeholder="e.g. Personal interest"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          enterKeyHint="next"
          maxLength={60}
        />
      </label>

      <div className="field">
        <span className="label">Hours per week</span>
        <Stepper value={hours} onChange={setHours} step={0.5} min={0.5} max={80} />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {[2, 3, 5, 7, 9, 10, 14, 20].map((h) => (
            <button type="button" key={h} className={`chip-btn num ${hours === h ? 'active' : ''}`} onClick={() => setHours(h)}>
              {h}h
            </button>
          ))}
        </div>
        <span className="faint tiny num">
          ≈ {fmtMin((hours * 60) / 7)} a day on average. Total committed becomes {fmtMin(after)} of {fmtMin(capacity)} free time
          {over && <b style={{ color: 'var(--bad)' }}> — more than you have</b>}.
        </span>
      </div>

      <div className="field">
        <span className="label">Color</span>
        <div className="swatches">
          {TASK_COLORS.map((c) => (
            <button
              type="button"
              key={c}
              className={`swatch ${c === color ? 'on' : ''}`}
              style={{ background: c }}
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>

      <label className="field">
        <span className="label">First notes (optional)</span>
        <textarea
          className="textarea"
          style={{ minHeight: 90 }}
          placeholder="What specifically will you do?"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <button type="submit" className="btn primary block" disabled={!title.trim()}>
        <Icon name="plus" size={18} /> Commit {hours}h / week
      </button>
    </form>
  );
}
