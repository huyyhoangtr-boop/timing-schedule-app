import type { Nudge } from './nudges';

export function isStandalone(): boolean {
  return (
    (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;
}

export function permission(): NotificationPermission | 'unsupported' {
  return notificationsSupported() ? Notification.permission : 'unsupported';
}

/** Must be called from a tap (iOS requires a user gesture). */
export async function requestPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showSystemNotification(title: string, body: string, tag: string, url = '/') {
  if (permission() !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      await reg.showNotification(title, {
        body,
        tag,
        icon: '/pwa-192.png',
        badge: '/pwa-192.png',
        data: { url },
      });
      return true;
    }
    new Notification(title, { body, tag, icon: '/pwa-192.png' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Send system notifications for nudges that have not been pushed before.
 * Returns the keys that were sent so the caller can remember them.
 */
export async function pushNudges(nudges: Nudge[], already: Record<string, number>): Promise<string[]> {
  const fresh = nudges.filter((n) => n.push && !already[n.key]);
  if (fresh.length === 0 || permission() !== 'granted') return [];
  // At most two at a time, most important first — never spam.
  const batch = fresh.slice(0, 2);
  for (const n of batch) {
    await showSystemNotification(n.title, n.body, n.key.split(':')[0], n.taskId ? `/?task=${n.taskId}` : '/');
  }
  // Mark everything fresh as handled so low-priority leftovers don't fire later out of context.
  return fresh.map((n) => n.key);
}

/** Home-screen icon badge (iOS 16.4+ for installed web apps). Shows hours left today. */
export function setBadge(count: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    /* unsupported */
  }
}
