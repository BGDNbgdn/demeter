import { useCallback, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../utils/cn';
import { IconButton } from './Button';
import { lockScroll } from './scrollLock';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Full-screen on small screens (used for search & editors). */
  tall?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  headerRight?: ReactNode;
  zIndex?: number;
}

const EXIT_MS = 230;

/**
 * Sheets are removed from React the moment they close. To let them slide away smoothly, a lifeless copy
 * takes their place for a quarter of a second and animates out.
 */
function playExit(node: HTMLElement) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const ghost = node.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('role');
  ghost.removeAttribute('aria-modal');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('inert', '');
  ghost.classList.add('sheet-exit');
  ghost.querySelectorAll('[autofocus]').forEach(el => el.removeAttribute('autofocus'));
  ghost.querySelectorAll('video').forEach(v => v.remove());
  ghost.querySelectorAll('.anim-sheet, .anim-fade').forEach(el => el.classList.remove('anim-sheet', 'anim-fade'));
  document.body.appendChild(ghost);
  window.setTimeout(() => ghost.remove(), EXIT_MS);
}

/** Bottom sheet (modal). Closes on backdrop tap or Escape. */
export function Sheet({ open, onClose, title, tall, children, footer, headerRight, zIndex = 50 }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    return lockScroll();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const root = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const mountedAt = performance.now();
    return () => { if (performance.now() - mountedAt > 150) playExit(node); };
  }, []);
  if (!open) return null;
  return createPortal(
    <div ref={root} className="fixed inset-x-0 flex items-end justify-center" style={{ zIndex, top: 'var(--vvt, 0px)', height: 'var(--vvh, 100dvh)' }} role="dialog" aria-modal="true">
      <div data-backdrop className="absolute inset-0 anim-fade" style={{ background: 'var(--overlay)' }} onClick={onClose} />
      <div
        data-panel
        className={cn(
          'relative w-full max-w-xl sheet-glass anim-sheet flex flex-col rounded-t-[32px]',
          tall ? 'h-[calc(var(--vvh,100dvh)-env(safe-area-inset-top)-12px)]' : 'max-h-[calc(var(--vvh,100dvh)*0.92)]',
        )}
      >
        <div className="flex items-center gap-2 pl-5 pr-2 pt-2 min-h-[56px] shrink-0">
          <div className="absolute left-1/2 top-2 -translate-x-1/2 h-1 w-10 rounded-full bg-surface3" />
          <h2 className="flex-1 min-w-0 text-[19px] font-semibold leading-tight line-clamp-3 pt-2">{title}</h2>
          <div className="pt-1">{headerRight}</div>
          <IconButton icon="x" label="Close" tone="glass" onClick={onClose} className="mt-1" />
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4 scrollbar-none">{children}</div>
        {footer && <div className="shrink-0 px-5 pt-3 pb-safe border-t border-line"><div className="pb-3">{footer}</div></div>}
        {!footer && <div className="pb-safe" />}
      </div>
    </div>,
    document.body,
  );
}
