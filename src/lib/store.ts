import { useSyncExternalStore } from 'react';
import type { AppState, ChecklistItem, Settings, Task } from './types';
import { MIN } from './time';

const KEY = 'commit:v1';

export const TASK_COLORS = [
  '#8b7bff', // violet
  '#4fd1c5', // teal
  '#ff8a65', // coral
  '#f6c453', // amber
  '#6ea8ff', // blue
  '#ff6fae', // pink
  '#7ee081', // green
  '#c084fc', // lilac
];

export const DEFAULT_SETTINGS: Settings = {
  weekStartsOn: 1,
  // Sun … Sat — 70 h of free time against a 68 h commitment.
  capacity: [10.5, 9.5, 9.5, 9.5, 9.5, 9.5, 12],
  strategy: 'adaptive',
  bufferLastDay: true,
  dayStartHour: 8,
  dayEndHour: 24,
  rolloverHour: 4,
  notifications: false,
};

function initialState(): AppState {
  return {
    version: 1,
    tasks: [],
    sessions: [],
    settings: { ...DEFAULT_SETTINGS, capacity: [...DEFAULT_SETTINGS.capacity] },
    timer: null,
    notified: {},
    onboarded: false,
  };
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID().slice(0, 12);
  return Math.random().toString(36).slice(2, 14);
}

function sanitize(raw: unknown): AppState {
  const base = initialState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppState>;
  const settings = { ...base.settings, ...(r.settings ?? {}) };
  if (!Array.isArray(settings.capacity) || settings.capacity.length !== 7) settings.capacity = base.settings.capacity;
  return {
    version: 1,
    tasks: Array.isArray(r.tasks)
      ? r.tasks.map((t, i) => ({
          id: String(t.id ?? uid()),
          title: String(t.title ?? 'Untitled'),
          color: t.color ?? TASK_COLORS[i % TASK_COLORS.length],
          committedMin: Number(t.committedMin) || 0,
          notes: t.notes ?? '',
          checklist: Array.isArray(t.checklist) ? t.checklist : [],
          doneWeeks: Array.isArray(t.doneWeeks) ? t.doneWeeks : [],
          createdAt: Number(t.createdAt) || Date.now(),
          archived: Boolean(t.archived),
          order: Number.isFinite(t.order) ? t.order : i,
        }))
      : [],
    sessions: Array.isArray(r.sessions)
      ? r.sessions.filter((s) => s && s.taskId && Number.isFinite(s.start) && Number.isFinite(s.minutes))
      : [],
    settings,
    timer: r.timer && r.timer.taskId && Number.isFinite(r.timer.startedAt) ? r.timer : null,
    notified: r.notified && typeof r.notified === 'object' ? r.notified : {},
    onboarded: Boolean(r.onboarded),
  };
}

function load(): AppState {
  try {
    const txt = localStorage.getItem(KEY);
    return txt ? sanitize(JSON.parse(txt)) : initialState();
  } catch {
    return initialState();
  }
}

let state: AppState = typeof localStorage !== 'undefined' ? load() : initialState();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 120);
}

export function flush() {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable — keep running in memory */
  }
}

function set(next: AppState | ((s: AppState) => AppState)) {
  state = typeof next === 'function' ? next(state) : next;
  persist();
  listeners.forEach((l) => l());
}

export function getState() {
  return state;
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

// Sync between tabs / when the app is reopened.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

const mapTask = (s: AppState, id: string, fn: (t: Task) => Task): AppState => ({
  ...s,
  tasks: s.tasks.map((t) => (t.id === id ? fn(t) : t)),
});

export const actions = {
  addTask(input: { title: string; committedMin: number; color?: string; notes?: string }): string {
    const id = uid();
    set((s) => ({
      ...s,
      tasks: [
        ...s.tasks,
        {
          id,
          title: input.title.trim() || 'Untitled',
          color: input.color ?? TASK_COLORS[s.tasks.length % TASK_COLORS.length],
          committedMin: Math.max(0, Math.round(input.committedMin)),
          notes: input.notes ?? '',
          checklist: [],
          doneWeeks: [],
          createdAt: Date.now(),
          archived: false,
          order: s.tasks.reduce((m, t) => Math.max(m, t.order), -1) + 1,
        },
      ],
    }));
    return id;
  },

  updateTask(id: string, patch: Partial<Omit<Task, 'id'>>) {
    set((s) => mapTask(s, id, (t) => ({ ...t, ...patch })));
  },

  deleteTask(id: string) {
    set((s) => ({
      ...s,
      tasks: s.tasks.filter((t) => t.id !== id),
      sessions: s.sessions.filter((x) => x.taskId !== id),
      timer: s.timer?.taskId === id ? null : s.timer,
    }));
  },

  moveTask(id: string, dir: -1 | 1) {
    set((s) => {
      const sorted = [...s.tasks].filter((t) => !t.archived).sort((a, b) => a.order - b.order);
      const i = sorted.findIndex((t) => t.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= sorted.length) return s;
      const a = sorted[i];
      const b = sorted[j];
      return {
        ...s,
        tasks: s.tasks.map((t) => (t.id === a.id ? { ...t, order: b.order } : t.id === b.id ? { ...t, order: a.order } : t)),
      };
    });
  },

  toggleDoneWeek(id: string, wk: string) {
    set((s) =>
      mapTask(s, id, (t) => ({
        ...t,
        doneWeeks: t.doneWeeks.includes(wk) ? t.doneWeeks.filter((w) => w !== wk) : [...t.doneWeeks, wk],
      })),
    );
  },

  addChecklist(id: string, text: string) {
    const item: ChecklistItem = { id: uid(), text: text.trim(), done: false };
    if (!item.text) return;
    set((s) => mapTask(s, id, (t) => ({ ...t, checklist: [...t.checklist, item] })));
  },

  toggleChecklist(id: string, itemId: string) {
    set((s) =>
      mapTask(s, id, (t) => ({
        ...t,
        checklist: t.checklist.map((c) =>
          c.id === itemId ? { ...c, done: !c.done, doneAt: !c.done ? Date.now() : undefined } : c,
        ),
      })),
    );
  },

  editChecklist(id: string, itemId: string, text: string) {
    set((s) =>
      mapTask(s, id, (t) => ({ ...t, checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, text } : c)) })),
    );
  },

  removeChecklist(id: string, itemId: string) {
    set((s) => mapTask(s, id, (t) => ({ ...t, checklist: t.checklist.filter((c) => c.id !== itemId) })));
  },

  clearDoneChecklist(id: string) {
    set((s) => mapTask(s, id, (t) => ({ ...t, checklist: t.checklist.filter((c) => !c.done) })));
  },

  /** Start a timer on a task. A timer already running on another task is stopped and logged first. */
  startTimer(taskId: string, now = Date.now()) {
    set((s) => {
      const logged = s.timer ? closeTimer(s, now) : s;
      return { ...logged, timer: { taskId, startedAt: now } };
    });
  },

  stopTimer(now = Date.now()) {
    set((s) => ({ ...closeTimer(s, now), timer: null }));
  },

  discardTimer() {
    set((s) => ({ ...s, timer: null }));
  },

  logTime(taskId: string, minutes: number, start = Date.now() - minutes * MIN, note?: string) {
    if (!(minutes > 0)) return;
    set((s) => ({
      ...s,
      sessions: [...s.sessions, { id: uid(), taskId, start, minutes: Math.round(minutes), note }],
    }));
  },

  deleteSession(id: string) {
    set((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
  },

  updateSettings(patch: Partial<Settings>) {
    set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  },

  markNotified(keys: string[], now = Date.now()) {
    set((s) => {
      const notified = { ...s.notified };
      for (const k of keys) notified[k] = now;
      // keep the map small: drop entries older than 21 days
      for (const [k, t] of Object.entries(notified)) if (now - t > 21 * 864e5) delete notified[k];
      return { ...s, notified };
    });
  },

  setOnboarded() {
    set((s) => ({ ...s, onboarded: true }));
  },

  loadSample() {
    const sample: [string, number][] = [
      ['Personal interest', 9],
      ['Deep study', 20],
      ['Side project', 12],
      ['Skill practice', 10],
      ['Language', 7],
      ['Exercise', 5],
      ['Reading', 5],
    ];
    set((s) => ({
      ...s,
      onboarded: true,
      tasks: [
        ...s.tasks,
        ...sample.map(([title, h], i) => ({
          id: uid(),
          title,
          color: TASK_COLORS[(s.tasks.length + i) % TASK_COLORS.length],
          committedMin: h * 60,
          notes: '',
          checklist: [],
          doneWeeks: [],
          createdAt: Date.now(),
          archived: false,
          order: s.tasks.length + i,
        })),
      ],
    }));
  },

  exportJSON(): string {
    return JSON.stringify(state, null, 2);
  },

  importJSON(text: string) {
    const parsed = sanitize(JSON.parse(text));
    set({ ...parsed, onboarded: true });
  },

  reset() {
    set(initialState());
  },
};

function closeTimer(s: AppState, now: number): AppState {
  if (!s.timer) return s;
  const minutes = Math.round((now - s.timer.startedAt) / MIN);
  if (minutes < 1) return s;
  return {
    ...s,
    sessions: [
      ...s.sessions,
      { id: uid(), taskId: s.timer.taskId, start: s.timer.startedAt, minutes: Math.min(minutes, 16 * 60) },
    ],
  };
}
