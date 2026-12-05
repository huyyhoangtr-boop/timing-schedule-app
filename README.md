# Commit — weekly time commitments

A home-screen web app (PWA) for keeping weekly time promises such as *“Personal interest: 9 h”*.
Add commitments, get an adaptive plan for today, track time with a focus timer, keep notes and a checklist per task,
and get warned early when the week no longer fits.

Built with React 19, Vite, GSAP, Lenis and motion components in the style of React Bits
(SplitText, CountUp, SpotlightCard, Aurora, ClickSpark, ShinyText, AnimatedList).
Works offline. All data stays on your device (localStorage), with backup and restore in Settings.

## Why not just 68 h ÷ 7?

Splitting evenly asks for **9 h 43 m every day**, whatever happened yesterday. It breaks on the first busy day and
never re-plans. Commit uses an **adaptive plan** instead:

| | Equal ÷ 7 | Adaptive (default) |
|---|---|---|
| Daily target | Fixed 9.7 h | Weighted by the free hours you set per weekday |
| Missed time | Lost | Spread over the days that remain, every morning |
| Got ahead | No effect | Following days get lighter |
| Across tasks | — | Each task gets a fair share of what *it* has left, so all finish together |
| Slack | None | Last day planned at half load as a catch-up buffer |
| Feasibility | Unknown until Sunday | **Time pressure** = time left to do ÷ free time left. Over 85 % = tight, over 100 % = impossible, flagged early |
| Daily cap | — | Never plans more for a day than that day’s free time |

Today’s target = what’s left at the start of today × today’s free time ÷ free time from today to the end of the week.
It stays fixed during the day, so logging time moves you toward it instead of shifting it.

You can switch to the equal split in Settings if you want to compare.

## Smart reminders

- **In-app nudges**: morning brief, behind at mid-day, evening wrap-up, tight week, impossible week, tasks at risk,
  a timer left running, and a note when you hit today’s target.
- **System notifications** (iOS 16.4+ once installed to the Home Screen): Settings › Enable. They are sent when the
  app is running but not on screen. iOS pauses web apps soon after you leave them, so these are best-effort.
- **Icon badge**: hours left today, shown on the Home Screen icon.
- **Calendar check-ins** (reliable): Settings › *Add daily check-ins to Calendar* adds a recurring morning and evening
  alert to the iPhone Calendar that brings you back to the app.

Notifications that arrive with the app fully closed need a push server (`public/sw-extra.js` already handles `push`
events). That would be the next step.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pacing engine unit tests
npm run build      # production build in dist/
npm run preview    # serve the build (service worker active) on :4173
```

## Deploy (free) and install on iPhone

Option A: Vercel
```bash
npx vercel          # first time: log in, accept defaults
npx vercel --prod
```

Option B: Netlify
Run `npm run build`, then drag the `dist/` folder onto https://app.netlify.com/drop.
Or connect a Git repository; `netlify.toml` is included.

Then on the iPhone:
1. Open the deployed `https://…` URL in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open **Commit** from the Home Screen → Settings → **Enable** notifications, and add the Calendar check-ins.

HTTPS is required for the service worker and notifications. Both hosts provide it.

## Project layout

```
src/lib/pacing.ts      adaptive planning engine (pure, tested)
src/lib/nudges.ts      turns the plan into messages and notifications
src/lib/time.ts        week and day math (week start, 4 am rollover, working-day window)
src/lib/store.ts       state + localStorage persistence + actions
src/lib/notify.ts      notifications, badge, install detection
src/lib/ics.ts         calendar reminder export
src/components/bits.tsx  React Bits–style motion components (GSAP)
src/views/*            Today, Week, History, Settings, task workspace, add form, onboarding
public/sw-extra.js     notification click and push handling inside the service worker
scripts/gen-icons.mjs  renders public/favicon.svg into the PNG app icons
```
