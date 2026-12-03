import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OwnerWindow } from './ownerWindow';
import { prepareDetachedDoc } from './detachedDoc';

/** Draws its children in another window `win` (opened with openDetachedWindow): they stay part of this React tree, so
 * the app's state and handlers work as they do on the page, while the window and document they use are the other's.
 * Closing the window calls `onClosed`; leaving the tree closes the window. */
export default function DetachedWindow({ win, title, onClosed, children }: { win: Window; title: string; onClosed: () => void; children: ReactNode }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const closed = useRef(onClosed); closed.current = onClosed;
  const titleRef = useRef(title); titleRef.current = title;
  useLayoutEffect(() => {
    const stop = prepareDetachedDoc(document, win.document, titleRef.current);
    const el = win.document.createElement('div');
    el.className = 'dtw-root';
    win.document.body.appendChild(el);
    setRoot(el);
    const gone = () => closed.current();
    win.addEventListener('pagehide', gone);
    return () => {
      win.removeEventListener('pagehide', gone);
      stop();
      el.remove();
      try { if (!win.closed) win.close(); } catch { /* already gone */ }
    };
  }, [win]);
  useEffect(() => { if (!win.closed) win.document.title = title; }, [win, title]);
  return root ? createPortal(<OwnerWindow.Provider value={win}>{children}</OwnerWindow.Provider>, root) : null;
}
