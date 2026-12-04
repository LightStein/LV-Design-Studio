// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCad, useCadDocs, type CadDocs, type CadState } from './cadState';
import { pickerDocument, setPickerDocument, type CadView } from '../../engines/cad/cadEngine';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });

const named = (file: string) => ({ file, path: `/p/${file}`, bytes: new Uint8Array([file.length]), info: { format: 'DXF', layers: [], segments: 0 }, close: vi.fn() }) as unknown as CadView;

let docs: CadDocs, a: CadState, b: CadState, setBShown: (v: boolean) => void;
/** One store with a page in window 'a' and (while `bShown`) another in window 'b'. */
function Both() {
  docs = useCadDocs('p1');
  a = useCad(docs, 'a');
  const [bShown, setB] = useState(true);
  setBShown = setB;
  return bShown ? <Second docs={docs} /> : null;
}
function Second({ docs: d }: { docs: CadDocs }) { b = useCad(d, 'b'); return null; }

describe('Design CAD: the drawings shared, the page state per window', () => {
  it('shares the drawings and the command log, and keeps each window\'s tool, panels and selection to itself', () => {
    act(() => root.render(<Both />));
    const v = named('gf.dxf');
    act(() => a.open(v));
    expect(b.drawings).toEqual([v]);
    expect(b.view).toBe(v);
    act(() => { a.setTool('line'); a.setSelected('x'); b.setShowLayers(false); b.setLayout('S1'); });
    expect(a.tool).toBe('line');
    expect(b.tool).toBe('none');
    expect(a.selected).toBe('x');
    expect(b.selected).toBeNull();
    expect(a.showLayers).toBe(true);
    expect(b.showLayers).toBe(false);
    expect(a.layout).toBeNull();
    expect(b.layout).toBe('S1');
    expect(a.actions).not.toBe(b.actions);
    expect(a.pending).not.toBe(b.pending);
    act(() => b.say('hello'));
    expect(a.history).toContain('hello');
    expect(a.slot).toBe('a');
    expect(b.slot).toBe('b');
  });

  it('a tab shown ends the selection in every window, and a drawing opened fits every window', () => {
    act(() => root.render(<Both />));
    const v1 = named('a.dxf'), v2 = named('b.dxf');
    act(() => a.open(v1));
    act(() => { a.setSelected('p'); b.setSelected('q'); });
    const fitA = a.fitKey, fitB = b.fitKey;
    act(() => a.open(v2));
    expect(a.selected).toBeNull();
    expect(b.selected).toBeNull();
    expect(a.fitKey).toBe(fitA + 1);
    expect(b.fitKey).toBe(fitB + 1);
    act(() => a.setSelected('p'));
    act(() => a.show(v2)); // already shown: nothing changes
    expect(a.selected).toBe('p');
    act(() => a.show(v1));
    expect(a.selected).toBeNull();
  });

  it('closing a drawing clears its changed mark', () => {
    act(() => root.render(<Both />));
    const v = named('gf.dxf');
    act(() => a.open(v));
    act(() => b.markDirty('GF.dxf'));
    expect(a.isDirty('gf.dxf')).toBe(true);
    act(() => b.close([v]));
    expect(a.isDirty('gf.dxf')).toBe(false);
    expect(a.drawings).toEqual([]);
  });

  it('one window going away leaves the drawings open; the store going closes each once', () => {
    act(() => root.render(<Both />));
    const v1 = named('a.dxf'), v2 = named('b.dxf');
    act(() => { a.open(v1); a.open(v2); });
    act(() => setBShown(false));
    expect(v1.close).not.toHaveBeenCalled();
    expect(v2.close).not.toHaveBeenCalled();
    expect(a.drawings).toEqual([v1, v2]);
    act(() => root.unmount());
    expect(v1.close).toHaveBeenCalledTimes(1);
    expect(v2.close).toHaveBeenCalledTimes(1);
    root = createRoot(host);
  });

  it('opening another project closes the drawings of all windows', () => {
    act(() => root.render(<Both />));
    const v = named('gf.dxf');
    act(() => a.open(v));
    act(() => a.projectOpened('p1'));
    expect(a.drawings).toEqual([v]);
    act(() => a.projectOpened('p2'));
    expect(b.drawings).toEqual([]);
    expect(v.close).toHaveBeenCalledTimes(1);
  });
});

describe('the web file picker', () => {
  afterEach(() => { setPickerDocument(null, 'a'); setPickerDocument(null, 'b'); });
  it('opens in the window last set, and one page leaving leaves the other\'s window', () => {
    const da = document.implementation.createHTMLDocument('a'), db = document.implementation.createHTMLDocument('b');
    expect(pickerDocument()).toBeNull();
    setPickerDocument(da, 'a');
    setPickerDocument(db, 'b');
    expect(pickerDocument()).toBe(db);
    setPickerDocument(da, 'a'); // window a focused
    expect(pickerDocument()).toBe(da);
    setPickerDocument(null, 'b'); // b closes: a's picker stays
    expect(pickerDocument()).toBe(da);
    setPickerDocument(null, 'a');
    expect(pickerDocument()).toBeNull();
  });
  it('after the window last used closes, the other one is used', () => {
    const da = document.implementation.createHTMLDocument('a'), db = document.implementation.createHTMLDocument('b');
    setPickerDocument(da, 'a');
    setPickerDocument(db, 'b');
    setPickerDocument(null, 'b');
    expect(pickerDocument()).toBe(da);
  });
});
