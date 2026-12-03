import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OwnerWindow } from './ownerWindow';
import { prepareDetachedDoc } from './detachedDoc';
import { placeOf, savePlace, type DetachedKind, type WindowPlace } from './windowPlace';

/** Draws its children in another window `win` (opened with openDetachedWindow): they stay part of this React tree, so
 * the app's state and handlers work as they do on the page, while the window and document they use are the other's.
 * Closing the window calls `onClosed`; leaving the tree closes the window. Where the window is (and its size) is kept per `kind`,
 * so the next one opens there. */
export default function DetachedWindow({ kind, win, title, onClosed, children }: { kind: DetachedKind; win: Window; title: string; onClosed: () => void; children: ReactNode }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const closed = useRef(onClosed); closed.current = onClosed;
  const titleRef = useRef(title); titleRef.current = title;
  useLayoutEffect(() => {
    const stop = prepareDetachedDoc(document, win.document, titleRef.current);
    const el = win.document.createElement('div');
    el.className = 'dtw-root';
    win.document.body.appendChild(el);
    setRoot(el);
    // Browsers have no move event: the place is read on resize (after a pause), on a 1 s check, and as the window goes.
    let last: WindowPlace | undefined;
    const remember = () => {
      const p = placeOf(win);
      if (!p || (last && last.x === p.x && last.y === p.y && last.w === p.w && last.h === p.h)) return;
      last = p;
      savePlace(kind, p);
    };
    let pause: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => { clearTimeout(pause); pause = setTimeout(remember, 300); };
    const tick = setInterval(remember, 1000);
    win.addEventListener('resize', onResize);
    const gone = () => { remember(); closed.current(); };
    win.addEventListener('pagehide', gone);
    return () => {
      clearTimeout(pause);
      clearInterval(tick);
      win.removeEventListener('resize', onResize);
      win.removeEventListener('pagehide', gone);
      remember();
      stop();
      el.remove();
      try { if (!win.closed) win.close(); } catch { /* already gone */ }
    };
  }, [win, kind]);
  useEffect(() => { if (!win.closed) win.document.title = title; }, [win, title]);
  return root ? createPortal(<OwnerWindow.Provider value={win}>{children}</OwnerWindow.Provider>, root) : null;
}
