// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CadTabs from './CadTabs';
import type { CadState } from './cadState';
import type { Project } from '../../types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });

const view = { file: 'gf.dwg', info: { format: 'DWG' } };
const cadWith = (n: number) => ({ drawings: Array.from({ length: n }, () => view), view: n ? view : null, tabOf: () => view, levelOf: () => '', isDirty: () => false }) as unknown as CadState;
const project = { id: 'p', name: 'P' } as unknown as Project;
const show = (over: Partial<Parameters<typeof CadTabs>[0]> = {}, n = 1) => act(() => root.render(<CadTabs cad={cadWith(n)} project={project} busy={false} onOpen={vi.fn()} onClose={vi.fn()} {...over} />));
const rightClick = () => act(() => { document.querySelector('.cad-tab')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })); });
const rows = () => [...document.querySelectorAll('.cad-tab-menu [role="menuitem"]')].map((b) => b.textContent);

describe('CadTabs: its own window', () => {
  it('in the main window the tab menu starts with Move to new window and a button ends the row', () => {
    const onDetach = vi.fn();
    show({ onDetach });
    rightClick();
    expect(rows()).toEqual(['Move to new window', 'Close', 'Close others', 'Close all']);
    expect(document.querySelector('.cad-tab-menu hr')).not.toBeNull();
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onDetach).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.cad-tab-menu')).toBeNull();
    const b = document.querySelector('button[aria-label="Move Design CAD to a new window"]') as HTMLButtonElement;
    expect(b.title).toBe('Move Design CAD to a new window');
    act(() => b.click());
    expect(onDetach).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.dtw-dock')).toBeNull();
  });

  it('in its own window the menu starts with Put back and the row has a Put back button, even with no drawing open', () => {
    const onDock = vi.fn();
    show({ onDock });
    rightClick();
    expect(rows()).toEqual(['Put back in main window', 'Close', 'Close others', 'Close all']);
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onDock).toHaveBeenCalledTimes(1);
    const dock = document.querySelector('.dtw-dock') as HTMLButtonElement;
    expect(dock.textContent).toBe('Put back in main window');
    act(() => dock.click());
    expect(onDock).toHaveBeenCalledTimes(2);
    show({ onDock }, 0);
    expect(document.querySelector('.cad-tabs')).not.toBeNull();
    expect(document.querySelectorAll('.cad-tab').length).toBe(0);
    expect(document.querySelector('.dtw-dock')).not.toBeNull();
    expect(document.querySelector('[aria-label="Open a drawing"]')).not.toBeNull();
  });

  it('a drawing\'s menu in the main window moves that drawing out, and the end button still moves the whole page', () => {
    const onMoveOut = vi.fn(), onDetach = vi.fn();
    show({ onMoveOut, onDetach });
    rightClick();
    expect(rows()).toEqual(['Move to new window', 'Close', 'Close others', 'Close all']);
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onMoveOut).toHaveBeenCalledWith(view);
    expect(onDetach).not.toHaveBeenCalled();
    act(() => (document.querySelector('button[aria-label="Move Design CAD to a new window"]') as HTMLButtonElement).click());
    expect(onDetach).toHaveBeenCalledTimes(1);
  });

  it('in the window of a drawing the menu starts with Move to main window and the row has no window buttons', () => {
    const onMoveBack = vi.fn();
    show({ onMoveBack });
    rightClick();
    expect(rows()).toEqual(['Move to main window', 'Close', 'Close others', 'Close all']);
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onMoveBack).toHaveBeenCalledWith(view);
    expect(document.querySelector('.dtw-out, .dtw-dock')).toBeNull();
  });

  it('in the whole-page window the menu offers both moving the drawing out and putting the page back', () => {
    show({ onMoveOut: vi.fn(), onDock: vi.fn() });
    rightClick();
    expect(rows()).toEqual(['Move to new window', 'Put back in main window', 'Close', 'Close others', 'Close all']);
  });

  it('with neither, nothing changes: the menu has only the close rows and no row shows without a drawing', () => {
    show();
    rightClick();
    expect(rows()).toEqual(['Close', 'Close others', 'Close all']);
    show({}, 0);
    expect(host.innerHTML).toBe('');
  });
});
