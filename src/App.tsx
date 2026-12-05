import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { actions, getState, hasOwnTasks, useStore } from "./lib/store";
import { useNow, useWeek, haptic } from "./lib/hooks";
import { buildNudges } from "./lib/nudges";
import { pushNudges, setBadge } from "./lib/notify";
import { initLenis, scrollTop } from "./lib/lenis";
import { fmtClock, fmtMin } from "./lib/time";
import { Aurora, ClickSpark } from "./components/bits";
import { Icon, ToastHost, toast } from "./components/ui";
import { Sheet } from "./components/Sheet";
import { Today } from "./views/Today";
import { Week } from "./views/Week";
import { History } from "./views/History";
import { SettingsView } from "./views/SettingsView";
import { TaskWorkspace } from "./views/TaskWorkspace";
import { TaskForm } from "./views/TaskForm";
import { InstallSteps, Onboarding } from "./views/Onboarding";
import type { PaceStatus } from "./lib/types";

type Tab = "today" | "week" | "history" | "settings";
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "today", label: "Today", icon: "home" },
  { id: "week", label: "Week", icon: "week" },
  { id: "history", label: "History", icon: "chart" },
  { id: "settings", label: "Settings", icon: "gear" },
];

const AURORA: Record<PaceStatus, [string, string, string]> = {
  done: ["#2fd39a", "#6a5cff", "#4fd1c5"],
  ahead: ["#6a5cff", "#2bd4c0", "#5ee6a8"],
  "on-track": ["#6a5cff", "#2bd4c0", "#ff6fae"],
  idle: ["#6a5cff", "#2bd4c0", "#ff6fae"],
  behind: ["#7a5cff", "#ffb347", "#ff6fae"],
  "at-risk": ["#ff4d6d", "#7a5cff", "#ff8a3d"],
};

export default function App() {
  const [tab, setTab] = useState<Tab>("today");
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const onboarded = useStore((s) => s.onboarded);
  const hasTasks = useStore(hasOwnTasks);
  const [onboardingOpen, setOnboardingOpen] = useState(
    () => !getState().onboarded && !hasOwnTasks(getState()),
  );
  const timer = useStore((s) => s.timer);
  const settings = useStore((s) => s.settings);
  const tasks = useStore((s) => s.tasks);
  const now = useNow(timer ? 15_000 : 30_000);
  const week = useWeek(now);
  const viewRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  const title = (id: string) => tasks.find((t) => t.id === id)?.title ?? "Task";
  const nudges = useMemo(
    () => buildNudges(week, settings, timer, title),
    [week, settings, timer],
  ); // eslint-disable-line react-hooks/exhaustive-deps

  // Free time runs by itself whenever no other commitment is being timed.
  useEffect(() => {
    actions.tickFreeTime(now);
  }, [now, timer, settings]);

  // Smooth scrolling
  useEffect(() => {
    if (scrollerRef.current && mainRef.current)
      initLenis(scrollerRef.current, mainRef.current);
  }, []);

  // Deep link from a notification: /?task=<id>
  useEffect(() => {
    const open = (url: string) => {
      const id = new URL(url, location.origin).searchParams.get("task");
      if (id && getState().tasks.some((t) => t.id === id)) setOpenTask(id);
    };
    open(location.href);
    if (location.search) history.replaceState(null, "", "/");
    const onMsg = (e: MessageEvent) =>
      e.data?.type === "open" && open(e.data.url);
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => navigator.serviceWorker?.removeEventListener("message", onMsg);
  }, []);

  // Notifications + home-screen badge
  useEffect(() => {
    setBadge(week.todayRemaining > 0 ? Math.ceil(week.todayRemaining / 60) : 0);
    const keys = nudges.filter((n) => n.push).map((n) => n.key);
    const fresh = keys.filter((k) => !getState().notified[k]);
    if (fresh.length === 0) return;
    if (document.visibilityState === "visible") {
      // You're looking at it — show in-app only and don't buzz the phone later for the same thing.
      actions.markNotified(fresh);
      return;
    }
    if (!settings.notifications) return;
    pushNudges(nudges, getState().notified).then(
      (sent) => sent.length && actions.markNotified(sent),
    );
  }, [nudges, week.todayRemaining, settings.notifications]);

  // Tab transition
  useLayoutEffect(() => {
    if (!viewRef.current) return;
    gsap.fromTo(
      viewRef.current,
      { opacity: 0, y: 14 },
      {
        opacity: 1,
        y: 0,
        duration: 0.5,
        ease: "power3.out",
        clearProps: "transform",
      },
    );
  }, [tab]);

  const go = (t: Tab) => {
    if (t === tab) {
      scrollTop();
      return;
    }
    haptic();
    scrollTop(true);
    setTab(t);
  };

  useEffect(() => {
    if (onboarded || hasTasks) return;
    setOnboardingOpen(true);
  }, [onboarded, hasTasks]);

  return (
    <>
      <Aurora colors={AURORA[week.tasks.length ? week.status : "idle"]} />
      <ClickSpark />
      <ToastHost />

      <div className="scroller" ref={scrollerRef}>
        <main className="app" ref={mainRef}>
          <div ref={viewRef}>
            {tab === "today" && (
              <Today
                week={week}
                nudges={nudges}
                onOpenTask={setOpenTask}
                onAdd={() => setAdding(true)}
              />
            )}
            {tab === "week" && (
              <Week
                week={week}
                onOpenTask={setOpenTask}
                onAdd={() => setAdding(true)}
              />
            )}
            {tab === "history" && <History week={week} />}
            {tab === "settings" && (
              <SettingsView
                week={week}
                onShowInstall={() => setInstallOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      {timer && (
        <TimerBar
          onOpen={() => setOpenTask(timer.taskId)}
          title={title(timer.taskId)}
          startedAt={timer.startedAt}
        />
      )}

      <TabBar tab={tab} go={go} />

      <Sheet open={!!openTask} onClose={() => setOpenTask(null)} full>
        {(close) =>
          openTask && (
            <TaskWorkspace taskId={openTask} week={week} close={close} />
          )
        }
      </Sheet>

      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title={<span className="h2">New commitment</span>}
      >
        {(close) => <TaskForm close={close} />}
      </Sheet>

      <Sheet open={onboardingOpen} onClose={() => setOnboardingOpen(false)}>
        {(close) => <Onboarding close={close} onAdd={() => setAdding(true)} />}
      </Sheet>

      <Sheet
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        title={<span className="h2">Add to Home Screen</span>}
      >
        {(close) => (
          <div className="col" style={{ gap: 16 }}>
            <InstallSteps />
            <button className="btn primary block" onClick={close}>
              Got it
            </button>
          </div>
        )}
      </Sheet>
    </>
  );
}

function TabBar({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
  const ind = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const el = inner.current?.querySelector<HTMLElement>(
        `[data-tab="${tab}"]`,
      );
      if (!el || !ind.current) return;
      const props = { x: el.offsetLeft + 8, width: el.offsetWidth - 16 };
      if (animate)
        gsap.to(ind.current, { ...props, duration: 0.55, ease: "expo.out" });
      else gsap.set(ind.current, props);
    };
    place(true);
    const onResize = () => place(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [tab]);
  return (
    <nav className="tabbar">
      <div className="tabbar-inner" ref={inner}>
        <div ref={ind} className="tab-indicator" />
        {TABS.map((t) => (
          <button
            key={t.id}
            data-tab={t.id}
            className={`tab ${tab === t.id ? "active" : ""}`}
            onClick={() => go(t.id)}
          >
            <Icon name={t.icon} size={22} />
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function TimerBar({
  title,
  startedAt,
  onOpen,
}: {
  title: string;
  startedAt: number;
  onOpen: () => void;
}) {
  const now = useNow(1000);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    gsap.fromTo(
      ref.current,
      { y: 40, opacity: 0, scale: 0.96 },
      { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: "back.out(1.7)" },
    );
  }, []);
  const elapsed = now - startedAt;
  return (
    <div ref={ref} className="timer-bar" onClick={onOpen} role="button">
      <span className="pulse" />
      <div className="grow">
        <div
          className="small"
          style={{
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {title}
        </div>
        <div className="faint tiny">Focusing · tap for workspace</div>
      </div>
      <span className="clock num">{fmtClock(elapsed)}</span>
      <button
        className="play-btn running"
        aria-label="Stop timer"
        onClick={(e) => {
          e.stopPropagation();
          haptic();
          const m = Math.round(elapsed / 60000);
          actions.stopTimer();
          toast(m >= 1 ? `${fmtMin(m)} logged` : "Too short to log");
        }}
      >
        <Icon name="stop" size={16} />
      </button>
    </div>
  );
}
