import Lenis from 'lenis';
import gsap from 'gsap';

let instance: Lenis | null = null;

/** One Lenis instance for the whole app, driven by GSAP's ticker. */
export function initLenis(wrapper: HTMLElement, content: HTMLElement): Lenis {
  if (instance) return instance;
  // Scroll inside the app's own container (not the document) so the tab bar can never be dragged off-screen on iOS.
  instance = new Lenis({ wrapper, content, duration: 1.1, smoothWheel: true, syncTouch: false });
  gsap.ticker.add((t) => instance?.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  return instance;
}

export function getLenis(): Lenis | null {
  return instance;
}

export function scrollTop(immediate = false) {
  if (instance) instance.scrollTo(0, { immediate });
  else document.querySelector('.scroller')?.scrollTo(0, 0);
}
