import { useRef, useState } from "react";
import type { WeekPace } from "../lib/pacing";
import { actions, useStore } from "../lib/store";
import { DAY_NAMES, fmtHourLabel, fmtMin, weekdayOfIndex } from "../lib/time";
import {
  isIOS,
  isStandalone,
  notificationsSupported,
  permission,
  requestPermission,
  showSystemNotification,
} from "../lib/notify";
import { buildICS, shareOrDownload } from "../lib/ics";
import { Reveal, SplitText } from "../components/bits";
import { Icon, Seg, Stepper, Switch, toast } from "../components/ui";

export function SettingsView({
  week,
  onShowInstall,
}: {
  week: WeekPace;
  onShowInstall: () => void;
}) {
  const settings = useStore((s) => s.settings);
  const set = actions.updateSettings;
  const [perm, setPerm] = useState(permission());
  const [morning, setMorning] = useState(9);
  const [evening, setEvening] = useState(20.5);
  const fileRef = useRef<HTMLInputElement>(null);
  const totalCap = settings.capacity.reduce((a, b) => a + b, 0) * 60;
  const standalone = isStandalone();

  async function enableNotifications() {
    const p = await requestPermission();
    setPerm(p);
    if (p === "granted") {
      set({ notifications: true });
      await showSystemNotification(
        "Notifications are on",
        "You’ll get a nudge when your week needs attention.",
        "test",
      );
      toast("Notifications enabled");
    } else if (p === "denied") {
      toast("Blocked — allow in iOS Settings › Notifications › Commit");
    } else if (p === "unsupported") {
      toast(
        isIOS() && !standalone
          ? "Add to Home Screen first"
          : "Not supported in this browser",
      );
    }
  }

  async function exportCalendar() {
    const url = location.origin + "/";
    const hm = (h: number) => ({
      hour: Math.floor(h),
      minute: Math.round((h % 1) * 60),
    });
    const ics = buildICS(
      [
        {
          ...hm(morning),
          title: "Commit · plan your day",
          description: "Open Commit to see today’s targets.",
        },
        {
          ...hm(evening),
          title: "Commit · evening check",
          description: "Log what you did and see what’s left for the week.",
        },
      ],
      url,
    );
    const r = await shareOrDownload(
      "commit-reminders.ics",
      ics,
      "text/calendar",
    );
    if (r === "downloaded")
      toast("Open the downloaded file to add it to Calendar");
  }

  async function exportBackup() {
    const d = new Date();
    await shareOrDownload(
      `commit-backup-${d.toISOString().slice(0, 10)}.json`,
      actions.exportJSON(),
      "application/json",
    );
  }

  function importBackup(file: File) {
    file.text().then((txt) => {
      try {
        actions.importJSON(txt);
        toast("Backup restored");
      } catch {
        toast("That file is not a valid backup");
      }
    });
  }

  const order = Array.from({ length: 7 }, (_, i) =>
    weekdayOfIndex(i, settings),
  );
  const hourOpts = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);

  return (
    <div className="view">
      <header>
        <div className="eyebrow">Preferences</div>
        <SplitText text="Settings" className="h1" />
      </header>

      <Reveal>
        <div className="card">
          <div className="row between">
            <span className="h3">Free time per day</span>
            <span
              className="num small"
              style={{
                color:
                  totalCap < week.committed ? "var(--bad)" : "var(--text-2)",
              }}
            >
              {fmtMin(totalCap)} / week
            </span>
          </div>
          <p className="faint small" style={{ margin: "6px 0 12px" }}>
            Hours you can realistically give to your commitments on each day
            (after classes, sleep, meals). Your plan follows these. You’ve
            committed <b className="num">{fmtMin(week.committed)}</b>.
          </p>
          <div className="col" style={{ gap: 6 }}>
            {order.map((wd) => (
              <div key={wd} className="row between">
                <span className="small" style={{ width: 96 }}>
                  {DAY_NAMES[wd]}
                </span>
                <div style={{ width: 170 }}>
                  <Stepper
                    small
                    value={settings.capacity[wd]}
                    max={20}
                    onChange={(v) => {
                      const capacity = [...settings.capacity];
                      capacity[wd] = v;
                      set({ capacity });
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div
            className="row"
            style={{ gap: 8, marginTop: 12, flexWrap: "wrap" }}
          >
            <button
              className="chip-btn"
              onClick={() => {
                const per = Math.round((week.committed / 60 / 7) * 2) / 2;
                set({ capacity: [per, per, per, per, per, per, per] });
              }}
            >
              Even ({(week.committed / 60 / 7).toFixed(1)}h/day)
            </button>
            <button
              className="chip-btn"
              onClick={() =>
                set({ capacity: [10.5, 9.5, 9.5, 9.5, 9.5, 9.5, 12] })
              }
            >
              Lighter weekdays
            </button>
          </div>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="card col" style={{ gap: 14 }}>
          <span className="h3">Planning</span>
          <div className="field">
            <span className="label">Strategy</span>
            <Seg
              value={settings.strategy}
              onChange={(v) => set({ strategy: v })}
              options={[
                { value: "adaptive", label: "Adaptive ✦" },
                { value: "equal", label: "Equal ÷ 7" },
              ]}
            />
            <span className="faint tiny">
              {settings.strategy === "adaptive"
                ? "Recommended. Targets follow your free time and re-balance every day."
                : "Fixed total ÷ 7 per day. Simple, but missed time is never re-planned."}
            </span>
          </div>
          <div className="row between">
            <div className="grow">
              <div className="small" style={{ fontWeight: 600 }}>
                Buffer day
              </div>
              <div className="faint tiny">
                Plan the last day of the week at half load, as a catch-up
                cushion.
              </div>
            </div>
            <Switch
              label="Buffer day"
              on={settings.bufferLastDay}
              onChange={(v) => set({ bufferLastDay: v })}
            />
          </div>
          <div className="field">
            <span className="label">Week starts on</span>
            <Seg
              value={settings.weekStartsOn}
              onChange={(v) => set({ weekStartsOn: v })}
              options={[
                { value: 1, label: "Monday" },
                { value: 0, label: "Sunday" },
                { value: 6, label: "Saturday" },
              ]}
            />
          </div>
          <div className="row" style={{ gap: 10 }}>
            <label className="field grow">
              <span className="label">Day starts</span>
              <select
                className="input"
                value={settings.dayStartHour}
                onChange={(e) => set({ dayStartHour: Number(e.target.value) })}
              >
                {hourOpts(5, 12).map((h) => (
                  <option key={h} value={h}>
                    {fmtHourLabel(h)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span className="label">Day ends</span>
              <select
                className="input"
                value={settings.dayEndHour}
                onChange={(e) => set({ dayEndHour: Number(e.target.value) })}
              >
                {hourOpts(18, 28).map((h) => (
                  <option key={h} value={h}>
                    {fmtHourLabel(h)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <span className="faint tiny">
            Work logged before {fmtHourLabel(settings.rolloverHour)} counts for
            the previous day, so late nights aren’t lost.
          </span>
        </div>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="card col" style={{ gap: 12 }}>
          <span className="h3">Reminders</span>
          {!standalone && (
            <button
              className="nudge info"
              style={{ textAlign: "left" }}
              onClick={onShowInstall}
            >
              <div className="bar" />
              <div>
                <div className="t">Install on your Home Screen</div>
                <div className="b">
                  Needed on iPhone for notifications, the icon badge and
                  full-screen mode. Tap for steps.
                </div>
              </div>
              <Icon name="chevron" size={16} />
            </button>
          )}
          <div className="row between">
            <div className="grow">
              <div className="small" style={{ fontWeight: 600 }}>
                Auto-run Free time
              </div>
              <div className="faint tiny">
                Times your Free time commitment whenever nothing else is
                running, between {fmtHourLabel(settings.dayStartHour)} and{" "}
                {fmtHourLabel(settings.dayEndHour)}. Stops when its weekly hours
                are met.
              </div>
            </div>
            <Switch
              label="Auto-run Free time"
              on={settings.autoFreeTime}
              onChange={(v) => set({ autoFreeTime: v })}
            />
          </div>
          <div className="row between">
            <div className="grow">
              <div className="small" style={{ fontWeight: 600 }}>
                Smart notifications
              </div>
              <div className="faint tiny">
                {perm === "granted"
                  ? "On. Sent when the week gets tight, mid-day if you’re behind, and an evening check."
                  : perm === "denied"
                    ? "Blocked. Allow them in iOS Settings › Notifications › Commit."
                    : notificationsSupported()
                      ? "Get nudged when your committed time outruns the time you have left."
                      : "Install to Home Screen to enable."}
              </div>
            </div>
            {perm === "granted" ? (
              <Switch
                label="Notifications"
                on={settings.notifications}
                onChange={(v) => set({ notifications: v })}
              />
            ) : (
              <button className="btn sm primary" onClick={enableNotifications}>
                <Icon name="bell" size={16} /> Enable
              </button>
            )}
          </div>
          <div className="faint tiny">
            iPhone web apps can only notify while they’re running in the
            background briefly. For guaranteed daily reminders, add two Calendar
            check-ins that open the app:
          </div>
          <div className="row" style={{ gap: 10 }}>
            <label className="field grow">
              <span className="label">Morning</span>
              <select
                className="input"
                value={morning}
                onChange={(e) => setMorning(Number(e.target.value))}
              >
                {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 11].map((h) => (
                  <option key={h} value={h}>
                    {fmtHourLabel(Math.floor(h)).replace(
                      /(am|pm)/,
                      h % 1 ? ":30$1" : "$1",
                    )}
                  </option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span className="label">Evening</span>
              <select
                className="input"
                value={evening}
                onChange={(e) => setEvening(Number(e.target.value))}
              >
                {[17, 18, 19, 19.5, 20, 20.5, 21, 21.5, 22, 23].map((h) => (
                  <option key={h} value={h}>
                    {fmtHourLabel(Math.floor(h)).replace(
                      /(am|pm)/,
                      h % 1 ? ":30$1" : "$1",
                    )}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="btn block" onClick={exportCalendar}>
            <Icon name="calendar" size={18} /> Add daily check-ins to Calendar
          </button>
        </div>
      </Reveal>

      <Reveal delay={0.15}>
        <div className="card col" style={{ gap: 10 }}>
          <span className="h3">Data</span>
          <span className="faint tiny">
            Everything is stored on this device only. Back up now and then.
          </span>
          <div className="row" style={{ gap: 10 }}>
            <button className="btn grow" onClick={exportBackup}>
              <Icon name="download" size={18} /> Backup
            </button>
            <button
              className="btn grow"
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="upload" size={18} /> Restore
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importBackup(f);
                e.target.value = "";
              }}
            />
          </div>
          <button className="btn ghost" onClick={() => actions.loadSample()}>
            Add sample commitments (68 h)
          </button>
          <button
            className="btn danger"
            onClick={() => {
              if (
                confirm(
                  "Erase all tasks, notes and history on this device? This cannot be undone.",
                )
              ) {
                actions.reset();
                toast("All data erased");
              }
            }}
          >
            <Icon name="trash" size={18} /> Erase everything
          </button>
        </div>
      </Reveal>

      <p className="faint tiny" style={{ textAlign: "center", marginTop: 6 }}>
        Commit · works offline · v1.0
      </p>
    </div>
  );
}
