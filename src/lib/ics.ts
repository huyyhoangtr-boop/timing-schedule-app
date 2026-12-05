/**
 * Calendar reminders. Web apps on iOS cannot schedule notifications while closed
 * (that needs a push server), but the Calendar app can — reliably, offline, forever.
 * We export recurring daily check-ins that open the app, where the plan is always fresh.
 */

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function floating(d: Date) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

function utc(d: Date) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export interface Reminder {
  hour: number;
  minute: number;
  title: string;
  description: string;
}

export function buildICS(reminders: Reminder[], appUrl: string, now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Commit//Weekly commitments//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  reminders.forEach((r, i) => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), r.hour, r.minute);
    if (start.getTime() < now.getTime()) start.setDate(start.getDate() + 1);
    const end = new Date(start.getTime() + 10 * 60_000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:commit-${i}-${start.getTime()}@commit.app`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${floating(start)}`,
      `DTEND:${floating(end)}`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:${esc(r.title)}`,
      `DESCRIPTION:${esc(`${r.description}\n\n${appUrl}`)}`,
      `URL:${appUrl}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(r.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export async function shareOrDownload(filename: string, content: string, mime: string): Promise<'shared' | 'downloaded'> {
  const file = new File([content], filename, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
