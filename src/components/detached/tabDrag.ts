// Dragging a tab out of its window to detach it, and back onto the main window's tab row. Pure helpers: the windows are
// passed in as plain numbers so they can be tested without a browser.

/** A point on the screen, in pixels (a pointer event's screenX / screenY). */
export interface ScreenPoint { x: number; y: number }
/** A rectangle in the page of a window (an element's getBoundingClientRect). */
export interface PageRect { left: number; top: number; right: number; bottom: number }
/** What is read of a window: where it is on the screen, its outer size (frame included) and its inner size (page only). */
export type WindowFrame = Pick<Window, 'screenX' | 'screenY' | 'outerWidth' | 'outerHeight' | 'innerWidth' | 'innerHeight'>;

/** The pointer must move this far (px) before a press on a tab is a drag, not a click. */
export const DRAG_THRESHOLD = 8;
/** A release this far (px) below the tab row, inside the window, also detaches. */
export const DETACH_BELOW = 40;
/** A window opened by a drag has its top-left this far (px) up and left of the release point. */
export const GRAB_OFFSET: ScreenPoint = { x: 40, y: 20 };

/** True once the pointer is `DRAG_THRESHOLD` px or more from where it went down. */
export const passedThreshold = (dx: number, dy: number): boolean => Math.hypot(dx, dy) >= DRAG_THRESHOLD;

/** The screen position of a point of a window's page. The frame (title bar, borders) is the outer size less the inner size:
 * the borders share the width, the rest of the height is above the page. A window with no frame has none to add. */
export function pageToScreen(w: WindowFrame, x: number, y: number): ScreenPoint {
  const side = Math.max(0, (w.outerWidth - w.innerWidth) / 2), top = Math.max(0, w.outerHeight - w.innerHeight - side);
  return { x: w.screenX + side + x, y: w.screenY + top + y };
}

/** True when the screen point is outside the window (its outer rectangle). */
export function outsideWindow(w: WindowFrame, at: ScreenPoint): boolean {
  return at.x < w.screenX || at.x > w.screenX + w.outerWidth || at.y < w.screenY || at.y > w.screenY + w.outerHeight;
}

/** True when a tab released at this screen point detaches: outside its window, or more than `DETACH_BELOW` px below the tab row. */
export function releaseDetaches(w: WindowFrame, row: PageRect, at: ScreenPoint): boolean {
  return outsideWindow(w, at) || at.y > pageToScreen(w, 0, row.bottom).y + DETACH_BELOW;
}

/** True when the screen point is over a tab row of window `w` (the row's rectangle, in that window's page). */
export function overRow(w: WindowFrame, row: PageRect, at: ScreenPoint): boolean {
  const a = pageToScreen(w, row.left, row.top), b = pageToScreen(w, row.right, row.bottom);
  return at.x >= a.x && at.x <= b.x && at.y >= a.y && at.y <= b.y;
}

/** The place for a window opened at a release point: its top-left a little up and left of the pointer. */
export const placeAt = (at: ScreenPoint): ScreenPoint => ({ x: Math.round(at.x - GRAB_OFFSET.x), y: Math.round(at.y - GRAB_OFFSET.y) });

const rectOf = (r: DOMRect): PageRect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

/** True when the screen point is over the element `row` of the page of window `w`; false when there is no row. */
export function overElement(w: Window, row: Element | null | undefined, at: ScreenPoint): boolean {
  return !!row && overRow(w, rectOf(row.getBoundingClientRect()), at);
}

/** True when a tab released at the screen point leaves window `w` (see `releaseDetaches`) from the tab row `row`. */
export function leavesFrom(w: Window, row: Element | null | undefined, at: ScreenPoint): boolean {
  return releaseDetaches(w, row ? rectOf(row.getBoundingClientRect()) : { left: 0, top: 0, right: 0, bottom: 0 }, at);
}
