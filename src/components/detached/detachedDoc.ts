// Helpers for a window the app opens for one of its pages (Design CAD, an SLD tab): opening it, and giving its blank document the
// app's styles and theme. Pure document work, so it can be tested with any two documents.

import { featuresFor, type DetachedKind } from './windowPlace';

export type { DetachedKind };

/** Opens the blank window, at `at` when a tab was dragged out. Call it straight from a click: the browser allows the pop-up only then. Null when refused. */
export function openDetachedWindow(kind: DetachedKind, opener: Window = window, at?: { x: number; y: number }): Window | null {
  return opener.open('', `lvds-detached-${kind}`, featuresFor(kind, opener, undefined, at));
}

const THEME_ATTRS = ['data-theme', 'data-palette', 'class'];

function copyAttrs(src: Element, dst: Element) {
  for (const a of THEME_ATTRS) {
    const v = src.getAttribute(a);
    if (v === null) dst.removeAttribute(a); else if (dst.getAttribute(a) !== v) dst.setAttribute(a, v);
  }
}

const isStyleNode = (n: Node): n is Element => n.nodeType === 1 && ((n as Element).localName === 'style' || ((n as Element).localName === 'link' && (n as Element).getAttribute('rel') === 'stylesheet'));

function cloneStyle(n: Element, dst: Document): Element {
  const c = dst.createElement(n.localName);
  for (const a of Array.from(n.attributes)) c.setAttribute(a.name, a.name === 'href' ? (n as HTMLLinkElement).href : a.value);
  if (n.localName === 'style') c.textContent = n.textContent;
  return c;
}

/** Writes a minimal document into `dst` (title, charset, the styles of `src`), gives it the theme of `src`, and keeps
 * both in step while `src` changes (the theme from Preferences, a style a hot reload swaps). Returns what stops that. */
export function prepareDetachedDoc(src: Document, dst: Document, title: string): () => void {
  dst.documentElement.setAttribute('lang', src.documentElement.getAttribute('lang') || 'en');
  if (!dst.head) dst.documentElement.insertBefore(dst.createElement('head'), dst.documentElement.firstChild);
  if (!dst.body) dst.documentElement.appendChild(dst.createElement('body'));
  dst.head.replaceChildren();
  const meta = dst.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  dst.head.appendChild(meta);
  const t = dst.createElement('title');
  t.textContent = title;
  dst.head.appendChild(t);
  const copies = new Map<Node, Element>();
  const add = (n: Element, before?: Node | null) => { const c = cloneStyle(n, dst); copies.set(n, c); dst.head.insertBefore(c, before ?? null); };
  for (const n of Array.from(src.head.childNodes)) if (isStyleNode(n)) add(n);
  copyAttrs(src.documentElement, dst.documentElement);
  dst.body.style.margin = '0';

  const Mo = (src.defaultView as unknown as { MutationObserver: typeof MutationObserver }).MutationObserver;
  const html = new Mo(() => copyAttrs(src.documentElement, dst.documentElement));
  html.observe(src.documentElement, { attributes: true, attributeFilter: THEME_ATTRS });
  const head = new Mo((records) => {
    for (const r of records) {
      if (r.type === 'childList' && r.target !== src.head) {
        // A style's text was replaced (a hot reload): its copy follows.
        const c = copies.get(r.target);
        if (c && r.target.nodeType === 1) c.textContent = r.target.textContent;
      } else if (r.type === 'childList') {
        for (const n of Array.from(r.removedNodes)) { const c = copies.get(n); if (c) { c.remove(); copies.delete(n); } }
        for (const n of Array.from(r.addedNodes)) if (isStyleNode(n) && !copies.has(n)) add(n);
      } else {
        // A style's text changed (a hot reload): its copy follows.
        const host = r.target.nodeType === 1 ? r.target : r.target.parentNode;
        const c = host ? copies.get(host) : undefined;
        if (c && host && host.nodeType === 1 && (host as Element).localName === 'style') c.textContent = host.textContent;
      }
    }
  });
  head.observe(src.head, { childList: true, subtree: true, characterData: true });
  return () => { html.disconnect(); head.disconnect(); };
}
