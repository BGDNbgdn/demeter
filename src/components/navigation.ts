/**
 * Moving between pages smoothly. Uses the View Transitions API (iOS 18+): the browser takes a picture of the old page
 * and animates it into the new one, which is far smoother than animating the live frosted-glass layers.
 * Older browsers simply switch page.
 */
import { useCallback, useLayoutEffect } from 'react';
import { useLocation, useNavigate, type NavigateOptions } from 'react-router-dom';

/** The pages in tab order (Kitchen's three views sit together). Also the swipe order. */
export const SWIPE_ORDER = ['/', '/foods', '/recipes', '/fridge', '/pantry', '/cooked', '/plan', '/shop', '/history', '/settings'];

/** 'fwd' = the new page is to the right of the old one, 'back' = to the left, 'fade' = no direction. */
export function direction(from: string, to: string): 'fwd' | 'back' | 'fade' {
  const level = (p: string): number => {
    if (p.startsWith('/recipes/')) return SWIPE_ORDER.indexOf('/recipes') + 0.5; // the editor sits "after" the list
    if (p === '/review') return SWIPE_ORDER.indexOf('/history') + 0.5;
    return SWIPE_ORDER.indexOf(p);
  };
  const a = level(from); const b = level(to);
  if (a < 0 || b < 0 || a === b) return 'fade';
  return b > a ? 'fwd' : 'back';
}

type Doc = Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } };
let rendered: (() => void) | null = null;

/** Call once inside the router: tells a running transition that the new page is on screen. */
export function useNavigationRendered() {
  const { pathname } = useLocation();
  useLayoutEffect(() => { rendered?.(); rendered = null; }, [pathname]);
}

/** `go('/plan')` = navigate with a transition. */
export function useGo() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback((to: string, options?: NavigateOptions) => {
    if (to === pathname) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const doc = document as Doc;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce || document.visibilityState !== 'visible') { void navigate(to, options); return; }
    document.documentElement.dataset.nav = direction(pathname, to);
    const t = doc.startViewTransition(() => new Promise<void>(resolve => {
      rendered = resolve;
      window.setTimeout(resolve, 700); // never leave the screen frozen
      void navigate(to, options);
    }));
    void t.finished.finally(() => { delete document.documentElement.dataset.nav; });
  }, [navigate, pathname]);
}
