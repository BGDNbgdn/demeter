/**
 * Freeze the page behind a modal without losing your place.
 *
 * `overflow: hidden` is not enough on iPhone: focusing a field inside the sheet scrolls the page underneath,
 * so after closing you end up somewhere else. Pinning the body at its current offset and restoring that offset
 * afterwards keeps you exactly where you were. Nested sheets are counted.
 */
let count = 0;
let savedY = 0;

export function lockScroll(): () => void {
  if (count++ === 0) {
    savedY = window.scrollY;
    const s = document.body.style;
    s.position = 'fixed';
    s.top = `-${savedY}px`;
    s.left = '0';
    s.right = '0';
    s.overflow = 'hidden';
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--count > 0) return;
    const s = document.body.style;
    s.position = ''; s.top = ''; s.left = ''; s.right = ''; s.overflow = '';
    window.scrollTo(0, savedY);
  };
}

/** If the page navigates while a sheet is open, forget the old offset so the new page starts where it should. */
export function forgetScrollPosition() {
  savedY = 0;
}

/**
 * Run an update that adds or removes content ABOVE `anchor` without the anchor moving on screen
 * (e.g. tapping a chip that adds a row higher up the page).
 */
export function keepInPlace(anchor: Element, update: () => void) {
  const before = anchor.getBoundingClientRect().top;
  update();
  const delta = anchor.getBoundingClientRect().top - before;
  if (Math.abs(delta) > 0.5) window.scrollBy(0, delta);
}
