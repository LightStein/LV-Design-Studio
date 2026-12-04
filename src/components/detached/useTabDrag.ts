import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { passedThreshold, type ScreenPoint } from './tabDrag';

/** What a drag of a tab ends with: where the pointer was released on the screen. */
export type TabDrop = ScreenPoint;

/** Pointer drag of a tab (pointer capture, so it follows the pointer out of the window and works the same in the app and
 * the browser). Returns the onPointerDown for a tab. Nothing counts as a drag until the pointer has moved 8 px, so a
 * click and a right-click stay as they are; Esc cancels. The cursor shows as grabbing on the owner window's body while
 * dragging. `onDrop` gets the item and the release point on the screen. */
export function useTabDrag<T>(ow: Window, onDrop: (item: T, at: TabDrop) => void): (e: ReactPointerEvent<HTMLElement>, item: T) => void {
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  return useCallback((e, item) => {
    if (e.button !== 0 || stop.current) return;
    const el = e.currentTarget, id = e.pointerId, from = { x: e.screenX, y: e.screenY };
    const body = ow.document.body;
    let active = false;
    const end = (hit?: TabDrop) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      ow.removeEventListener('keydown', key, true);
      stop.current = null;
      try { el.releasePointerCapture?.(id); } catch { /* not captured */ }
      if (active) {
        body.style.removeProperty('cursor');
        // The click that follows a drag does not select the tab.
        const swallow = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
        el.addEventListener('click', swallow, { capture: true, once: true });
        ow.setTimeout(() => el.removeEventListener('click', swallow, true), 0);
        if (hit) drop.current(item, hit);
      }
    };
    const move = (ev: PointerEvent) => {
      if (!active && passedThreshold(ev.screenX - from.x, ev.screenY - from.y)) { active = true; body.style.cursor = 'grabbing'; }
    };
    const up = (ev: PointerEvent) => end({ x: ev.screenX, y: ev.screenY });
    const cancel = () => end();
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); end(); } };
    try { el.setPointerCapture?.(id); } catch { /* the pointer is gone */ }
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    ow.addEventListener('keydown', key, true);
    stop.current = () => end();
  }, [ow]);
}
