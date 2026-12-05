export type Strategy = 'adaptive' | 'equal';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  doneAt?: number;
}

export interface Task {
  id: string;
  title: string;
  color: string;
  /** Weekly commitment in minutes. */
  committedMin: number;
  /** Free-form workspace notes: what specifically to do. */
  notes: string;
  checklist: ChecklistItem[];
  /** Week keys (YYYY-MM-DD of logical week start) in which the task was marked done by hand. */
  doneWeeks: string[];
  createdAt: number;
  archived: boolean;
  order: number;
}

export interface Session {
  id: string;
  taskId: string;
  /** Epoch ms when the session started. */
  start: number;
  minutes: number;
  note?: string;
}

export interface ActiveTimer {
  taskId: string;
  startedAt: number;
}

export interface Settings {
  /** 0 = Sunday … 6 = Saturday. */
  weekStartsOn: number;
  /** Hours available for committed work, indexed by weekday 0 = Sunday … 6 = Saturday. */
  capacity: number[];
  strategy: Strategy;
  /** Plan the last day of the week at half weight so it acts as a catch-up buffer. */
  bufferLastDay: boolean;
  /** Hour (local) your working day starts, used to measure "how much of today has passed". */
  dayStartHour: number;
  /** Hour your working day ends; may exceed 24 (e.g. 25 = 1 am). */
  dayEndHour: number;
  /** Sessions before this hour count toward the previous day. */
  rolloverHour: number;
  notifications: boolean;
  /** Run the built-in Free time commitment whenever no other timer is running (inside the day window). */
  autoFreeTime: boolean;
}

export interface AppState {
  version: 1;
  tasks: Task[];
  sessions: Session[];
  settings: Settings;
  timer: ActiveTimer | null;
  /** dedupe keys of nudges that already produced a system notification */
  notified: Record<string, number>;
  onboarded: boolean;
  /** dayKey on which the user stopped auto Free time by hand — it stays off for the rest of that day. */
  freeSnooze?: string;
}

export type PaceStatus = 'done' | 'ahead' | 'on-track' | 'behind' | 'at-risk' | 'idle';
