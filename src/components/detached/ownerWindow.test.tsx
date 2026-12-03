// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docOf, isButton, isEl, isFromWin, isHtmlEl, isInput, isTextArea, OwnerWindow, useOwnerDocument, useOwnerWindow, winOf } from './ownerWindow';
import { prepareDetachedDoc } from './detachedDoc';
import DetachedWindow from './DetachedWindow';
import { loadPlace } from './windowPlace';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { document.body.innerHTML = ''; document.head.innerHTML = ''; document.documentElement.removeAttribute('data-theme'); document.documentElement.removeAttribute('class'); });

/** A second window (realm): an iframe's. */
function otherWindow(): Window & typeof globalThis {
  const f = document.createElement('iframe');
  document.body.appendChild(f);
  return f.contentWindow as Window & typeof globalThis;
}
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('owner window checks', () => {
  it('recognise an element of any window; the page\'s own instanceof does not', () => {
    const w = otherWindow();
    const here = document.createElement('input'), there = w.document.createElement('input');
    expect(isHtmlEl(here)).toBe(true);
    expect(isHtmlEl(there)).toBe(true);
    expect(there instanceof HTMLElement).toBe(false); // why the checks exist
    expect(isInput(there)).toBe(true);
    expect(isTextArea(there)).toBe(false);
    expect(isEl(w.document.createElementNS('http://www.w3.org/2000/svg', 'svg'))).toBe(true);
    expect(isButton(w.document.createElement('button'))).toBe(true);
    expect(isHtmlEl(w.document.createElementNS('http://www.w3.org/2000/svg', 'svg'))).toBe(false);
    for (const x of [null, undefined, {}, 'a', 3, window]) expect(isHtmlEl(x)).toBe(false);
  });

  it('find the window of an event or node', () => {
    const w = otherWindow();
    const el = w.document.createElement('div');
    w.document.body.appendChild(el);
    expect(winOf(el)).toBe(w);
    expect(docOf(el)).toBe(w.document);
    let ev: Event | undefined;
    el.addEventListener('click', (e) => { ev = e; });
    el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    expect(winOf(ev)).toBe(w);
    expect(isFromWin(ev!, w)).toBe(true);
    expect(isFromWin(ev!, window)).toBe(false);
    expect(isFromWin(ev!, null)).toBe(false);
    expect(winOf(null)).toBe(window);
  });
});

describe('prepareDetachedDoc', () => {
  it('copies the styles with absolute links, the theme and the title, and mirrors later changes until stopped', async () => {
    const w = otherWindow();
    document.head.innerHTML = '<style id="a">.x{color:red}</style><link rel="stylesheet" href="/assets/app.css"><meta name="m" content="1">';
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('data-palette', 'graphite');
    const stop = prepareDetachedDoc(document, w.document, 'Design CAD — Villa');
    expect(w.document.title).toBe('Design CAD — Villa');
    expect(w.document.querySelector('meta[charset]')).not.toBeNull();
    expect(w.document.head.querySelector('style')?.textContent).toBe('.x{color:red}');
    const link = w.document.head.querySelector('link[rel="stylesheet"]') as HTMLLinkElement;
    expect(link.href).toBe(new URL('/assets/app.css', document.baseURI).href);
    expect(w.document.head.querySelector('meta[name="m"]')).toBeNull();
    expect(w.document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(w.document.documentElement.getAttribute('data-palette')).toBe('graphite');

    document.documentElement.setAttribute('data-theme', 'light');
    const s = document.createElement('style'); s.textContent = '.y{top:0}'; document.head.appendChild(s);
    (document.getElementById('a') as HTMLStyleElement).textContent = '.x{color:blue}';
    await tick();
    expect(w.document.documentElement.getAttribute('data-theme')).toBe('light');
    expect([...w.document.head.querySelectorAll('style')].map((x) => x.textContent)).toEqual(['.x{color:blue}', '.y{top:0}']);
    s.remove();
    await tick();
    expect(w.document.head.querySelectorAll('style').length).toBe(1);

    stop();
    document.documentElement.setAttribute('data-theme', 'dark');
    await tick();
    expect(w.document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});

describe('DetachedWindow', () => {
  it('draws its children in the other window, hands them that window, tells when it is closed, and closes it when removed', async () => {
    const w = otherWindow();
    const closeSpy = vi.spyOn(w, 'close');
    const onClosed = vi.fn();
    const seen: Window[] = [];
    function Probe() { const ow = useOwnerWindow(); seen.push(ow); const d = useOwnerDocument(); return <b id="probe">{d === w.document ? 'there' : 'here'}</b>; }
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<DetachedWindow kind="cad" win={w} title="T" onClosed={onClosed}><Probe /></DetachedWindow>); });
    expect(w.document.querySelector('.dtw-root #probe')?.textContent).toBe('there');
    expect(document.getElementById('probe')).toBeNull();
    expect(seen.every((x) => x === w)).toBe(true);
    expect(w.document.title).toBe('T');
    await act(async () => { root.render(<DetachedWindow kind="cad" win={w} title="T2" onClosed={onClosed}><Probe /></DetachedWindow>); });
    expect(w.document.title).toBe('T2');
    w.dispatchEvent(new w.Event('pagehide'));
    expect(onClosed).toHaveBeenCalledTimes(1);
    await act(async () => { root.unmount(); });
    expect(closeSpy).toHaveBeenCalled();
    expect(w.document.querySelector('.dtw-root')).toBeNull();
  });

  it('saves the window place on resize (after a pause), on the 1 s check, and as it goes', async () => {
    localStorage.clear();
    vi.useFakeTimers();
    try {
      const w = otherWindow();
      const set = (x: number, y: number, ow: number, oh: number) => { for (const [k, v] of Object.entries({ screenX: x, screenY: y, innerWidth: ow, innerHeight: oh, outerWidth: ow + 10, outerHeight: oh + 80 })) Object.defineProperty(w, k, { value: v, configurable: true }); };
      set(30, 40, 1000, 700);
      const host = document.createElement('div'); document.body.appendChild(host);
      const root = createRoot(host);
      await act(async () => { root.render(<DetachedWindow kind="sld" win={w} title="T" onClosed={() => {}}><i /></DetachedWindow>); });
      expect(loadPlace('sld')).toBeUndefined();
      set(30, 40, 1100, 720);
      w.dispatchEvent(new w.Event('resize'));
      vi.advanceTimersByTime(200);
      expect(loadPlace('sld')).toBeUndefined();
      vi.advanceTimersByTime(150);
      expect(loadPlace('sld')).toEqual({ x: 30, y: 40, w: 1100, h: 720 });
      set(-1500, 60, 1100, 720); // moved: no event, found by the check
      vi.advanceTimersByTime(1000);
      expect(loadPlace('sld')).toEqual({ x: -1500, y: 60, w: 1100, h: 720 });
      expect(loadPlace('cad')).toBeUndefined();
      set(5, 6, 900, 600);
      w.dispatchEvent(new w.Event('pagehide'));
      expect(loadPlace('sld')).toEqual({ x: 5, y: 6, w: 900, h: 600 });
      await act(async () => { root.unmount(); });
    } finally { vi.useRealTimers(); localStorage.clear(); }
  });

  it('outside a window the owner is the page', () => {
    function P() { const ow = useOwnerWindow(); return <i>{ow === window ? 'main' : 'other'}</i>; }
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<P />));
    expect(host.textContent).toBe('main');
    act(() => root.render(<OwnerWindow.Provider value={otherWindow()}><P /></OwnerWindow.Provider>));
    expect(host.textContent).toBe('other');
    act(() => root.unmount());
  });
});
