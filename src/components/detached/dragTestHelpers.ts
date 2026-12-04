// For tests: a pointer drag of an element, as the events a mouse sends (the test window has no PointerEvent).
function fire(el: Element, type: string, screenX: number, screenY: number, button = 0) {
  const win = el.ownerDocument.defaultView!;
  el.dispatchEvent(new win.MouseEvent(type, { bubbles: true, cancelable: true, button, screenX, screenY, clientX: screenX, clientY: screenY }));
}

/** Presses on `el`, moves through each point and releases at the last one (the moves come first, then the release). */
export function dragTo(el: Element, from: [number, number], ...to: [number, number][]) {
  fire(el, 'pointerdown', from[0], from[1]);
  to.forEach(([x, y]) => fire(el, 'pointermove', x, y));
  const end = to[to.length - 1] ?? from;
  fire(el, 'pointerup', end[0], end[1]);
}

/** Presses on `el`, moves to the point and stops there (the drag is still on). */
export function dragHold(el: Element, from: [number, number], to: [number, number]) {
  fire(el, 'pointerdown', from[0], from[1]);
  fire(el, 'pointermove', to[0], to[1]);
}

export const release = (el: Element, at: [number, number]) => fire(el, 'pointerup', at[0], at[1]);
