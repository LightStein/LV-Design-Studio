import { describe, expect, it } from 'vitest';
import { DETACH_BELOW, leavesFrom, outsideWindow, overRow, pageToScreen, passedThreshold, placeAt, releaseDetaches, type WindowFrame } from './tabDrag';
import { featuresFor, savePlace } from './windowPlace';

const win = (o: Partial<WindowFrame> = {}): WindowFrame => ({ screenX: 100, screenY: 50, outerWidth: 1000, outerHeight: 700, innerWidth: 1000, innerHeight: 700, ...o });
const row = { left: 0, top: 10, right: 800, bottom: 40 };

describe('tabDrag', () => {
  it('a drag starts after 8 px of movement in any direction, not before', () => {
    expect(passedThreshold(0, 0)).toBe(false);
    expect(passedThreshold(7, 0)).toBe(false);
    expect(passedThreshold(5, 5)).toBe(false); // 7.07
    expect(passedThreshold(8, 0)).toBe(true);
    expect(passedThreshold(0, -8)).toBe(true);
    expect(passedThreshold(6, 6)).toBe(true); // 8.49
  });

  it('a point is outside the window when it is beyond the outer rectangle on the screen', () => {
    const w = win();
    expect(outsideWindow(w, { x: 500, y: 300 })).toBe(false);
    expect(outsideWindow(w, { x: 100, y: 50 })).toBe(false); // the corner is inside
    expect(outsideWindow(w, { x: 1100, y: 750 })).toBe(false);
    expect(outsideWindow(w, { x: 99, y: 300 })).toBe(true);
    expect(outsideWindow(w, { x: 1101, y: 300 })).toBe(true);
    expect(outsideWindow(w, { x: 500, y: 49 })).toBe(true);
    expect(outsideWindow(w, { x: 500, y: 751 })).toBe(true);
    expect(outsideWindow(win({ screenX: -1920 }), { x: -1000, y: 300 })).toBe(false); // a second screen on the left
  });

  it('a window frame moves the page down and right of the window position', () => {
    const framed = win({ innerWidth: 984, innerHeight: 653 }); // 8 px borders, 39 px title
    expect(pageToScreen(win(), 10, 20)).toEqual({ x: 110, y: 70 });
    expect(pageToScreen(framed, 10, 20)).toEqual({ x: 118, y: 50 + 39 + 20 });
  });

  it('a release detaches outside the window, or more than 40 px below the tab row', () => {
    const w = win();
    expect(releaseDetaches(w, row, { x: 300, y: 50 + 40 })).toBe(false); // on the row
    expect(releaseDetaches(w, row, { x: 300, y: 50 + 40 + DETACH_BELOW })).toBe(false); // exactly 40 px below the row
    expect(releaseDetaches(w, row, { x: 300, y: 50 + 40 + DETACH_BELOW + 1 })).toBe(true);
    expect(releaseDetaches(w, row, { x: 300, y: 30 })).toBe(true); // above the window
    expect(releaseDetaches(w, row, { x: 5000, y: 100 })).toBe(true);
    // With a frame the row is lower on the screen, so the limit moves with it.
    const framed = win({ innerWidth: 984, innerHeight: 653 });
    expect(releaseDetaches(framed, row, { x: 300, y: 50 + 39 + 40 + 40 + 1 })).toBe(true);
    expect(releaseDetaches(framed, row, { x: 300, y: 50 + 39 + 40 + 40 })).toBe(false);
  });

  it('the row hit test is the row rectangle on the screen, frame offset included', () => {
    const w = win();
    expect(overRow(w, row, { x: 100 + 400, y: 50 + 25 })).toBe(true);
    expect(overRow(w, row, { x: 100 + 801, y: 50 + 25 })).toBe(false);
    expect(overRow(w, row, { x: 100 + 400, y: 50 + 9 })).toBe(false);
    expect(overRow(w, row, { x: 100 + 400, y: 50 + 41 })).toBe(false);
    const framed = win({ innerWidth: 984, innerHeight: 653 });
    // The same point is above the row once the title bar pushes the page down.
    expect(overRow(framed, row, { x: 100 + 8 + 400, y: 50 + 39 + 25 })).toBe(true);
    expect(overRow(framed, row, { x: 100 + 400, y: 50 + 25 })).toBe(false);
    expect(overRow(framed, row, { x: 100 + 7, y: 50 + 39 + 25 })).toBe(false); // left of the row
  });

  it('the row helpers read an element; no row means no hit', () => {
    const el = { getBoundingClientRect: () => ({ ...row, x: 0, y: 10, width: 800, height: 30, toJSON: () => '' }) } as unknown as Element;
    const w = win() as unknown as Window;
    expect(leavesFrom(w, el, { x: 300, y: 50 + 40 + 41 })).toBe(true);
    expect(leavesFrom(w, el, { x: 300, y: 50 + 40 + 10 })).toBe(false);
    expect(leavesFrom(w, null, { x: 300, y: 50 + 41 })).toBe(true); // no row: the row counts as a line at the top
  });

  it('a window opens with its top-left 40 px left and 20 px above the release point', () => {
    expect(placeAt({ x: 1000, y: 500 })).toEqual({ x: 960, y: 480 });
    expect(placeAt({ x: 10.4, y: 5 })).toEqual({ x: -30, y: -15 }); // a second screen on the left or above is fine
  });

  it('the release point replaces the place but the remembered size stays', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    const opener = { screenX: 100, screenY: 50 };
    expect(featuresFor('cadplan', opener, s, { x: 960, y: 480 })).toBe('width=1280,height=820,left=960,top=480');
    savePlace('cadplan', { x: 5, y: 6, w: 900, h: 600 }, s);
    expect(featuresFor('cadplan', opener, s, { x: 960.4, y: 480 })).toBe('width=900,height=600,left=960,top=480');
    expect(featuresFor('cadplan', opener, s)).toBe('width=900,height=600,left=5,top=6');
  });
});
