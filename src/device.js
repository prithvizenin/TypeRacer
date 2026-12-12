// Desktop-only gate: Type Racer needs a physical keyboard, so phones and
// tablets are blocked outright (no "continue anyway" bypass).
// Pure + injectable so it can be unit-tested with fake environments.

export function detectNonDesktop(env = {}) {
  const {
    userAgent = '',
    maxTouchPoints = 0,
    coarsePointer = false,
    smallScreen = false,
  } = env;

  // Explicit mobile/tablet signals in the UA — blocked even on large screens
  // (e.g. a tablet in landscape, or "desktop site" mode still sends these).
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(userAgent)) return true;

  // iPadOS 13+ reports as a desktop Mac — the only tell is a touch screen
  // with a coarse pointer.
  if (maxTouchPoints > 0 && coarsePointer) return true;

  return false;
}

// Read the real environment in the browser.
export function isNonDesktopDevice() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  let coarsePointer = false;
  let smallScreen = false;
  try {
    coarsePointer = !!window.matchMedia?.('(pointer: coarse)').matches;
    smallScreen = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 900
      || !!window.matchMedia?.('(max-width: 900px)').matches;
  } catch { /* defaults stand */ }
  return detectNonDesktop({
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    coarsePointer,
    smallScreen,
  });
}
