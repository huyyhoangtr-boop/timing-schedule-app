import Lenis from 'lenis';
import gsap from 'gsap';

let instance: Lenis | null = null;

/** One Lenis instance for the whole app, driven by GSAP's ticker. */
export function initLenis(): Lenis {
  if (instance) return instance;
  instance = new Lenis({ duration: 1.1, smoothWheel: true, syncTouch: false });
  gsap.ticker.add((t) => instance?.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  return instance;
}

export function getLenis(): Lenis | null {
  return instance;
}

export function scrollTop(immediate = false) {
  if (instance) instance.scrollTo(0, { immediate });
  else window.scrollTo(0, 0);
}
