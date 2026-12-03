// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SldTabs from './SldTabs';
import SystemDiagram from '../SystemDiagram';
import EquipmentPalette from '../EquipmentPalette';
import DetachedWindow from '../detached/DetachedWindow';
import { dropTargetAt, getArmedItem, setArmedItem } from '../../diagram/dragItem';
import { evaluateProject } from '../../calc/electrical';
import { sampleProject } from '../../data/sampleProject';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  localStorage.clear();
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals(); setArmedItem(null); });

const noop = () => {};
const show = (over: Partial<Parameters<typeof SldTabs>[0]> = {}) => act(() => root.render(
  <SldTabs mode="system" onMode={noop} boardId="MDB-1" mod="Ctrl+" out={null} onDetach={noop} onDock={noop} {...over} />
));
const rightClick = (label: string) => act(() => {
  [...host.querySelectorAll('[role="tab"]')].find((b) => b.textContent?.startsWith(label))!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 }));
});
const rows = () => [...document.querySelectorAll('.cad-tab-menu [role="menuitem"]')].map((b) => b.textContent);

describe('SLD tabs: moving a tab to its own window', () => {
  it('the tab menu has one row, Move to new window, and a button ends the row for the tab showing', () => {
    const onDetach = vi.fn();
    show({ onDetach, mode: 'board' });
    expect([...host.querySelectorAll('[role="tab"]')].map((b) => b.textContent)).toEqual(['System diagram', 'Board: MDB-1', 'Earthing', 'Riser']);
    rightClick('Earthing');
    expect(rows()).toEqual(['Move to new window']);
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onDetach).toHaveBeenLastCalledWith('earthing');
    expect(document.querySelector('.cad-tab-menu')).toBeNull();
    const b = host.querySelector('button[aria-label="Move Board to a new window"]') as HTMLButtonElement;
    expect(b.title).toBe('Move Board to a new window');
    act(() => b.click());
    expect(onDetach).toHaveBeenLastCalledWith('board');
    expect(host.querySelector('.dtw-dock')).toBeNull();
    expect(host.querySelector('svg[aria-label="Open in its own window"]')).toBeNull();
  });

  it('while a tab is out it carries the mark; its menu puts it back, and no other tab can move out', () => {
    const onDetach = vi.fn(), onDock = vi.fn();
    show({ onDetach, onDock, out: 'system', mode: 'board' });
    const mark = host.querySelector('svg[aria-label="Open in its own window"]')!;
    expect(mark.closest('[role="tab"]')?.textContent).toBe('System diagram');
    expect(mark.getAttribute('width')).toBe('12');
    expect(host.querySelectorAll('svg[aria-label="Open in its own window"]').length).toBe(1);
    rightClick('System diagram');
    expect(rows()).toEqual(['Put back in main window']);
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onDock).toHaveBeenCalledTimes(1);
    rightClick('Riser');
    expect(rows()).toEqual(['Move to new window']);
    expect((document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).disabled).toBe(true);
    expect((host.querySelector('button[aria-label="Move Board to a new window"]') as HTMLButtonElement).disabled).toBe(true);
    expect(onDetach).not.toHaveBeenCalled();
  });

  it('in its own window it shows the one tab and Put back in main window, also on the right-click menu', () => {
    const onDock = vi.fn();
    show({ inWindow: true, mode: 'board', out: 'board', onDock });
    expect([...host.querySelectorAll('[role="tab"]')].map((b) => b.textContent)).toEqual(['Board']);
    const dock = host.querySelector('.dtw-dock') as HTMLButtonElement;
    expect(dock.textContent).toBe('Put back in main window');
    act(() => dock.click());
    rightClick('Board');
    expect(rows()).toEqual(['Put back in main window']);
    act(() => (document.querySelector('.cad-tab-menu [role="menuitem"]') as HTMLButtonElement).click());
    expect(onDock).toHaveBeenCalledTimes(2);
    expect(host.querySelector('button[aria-label^="Move"]')).toBeNull();
  });
});

describe('SLD pieces drawn in a window of their own use that window', () => {
  function otherWindow(): Window & typeof globalThis {
    const f = document.createElement('iframe');
    document.body.appendChild(f);
    return f.contentWindow as Window & typeof globalThis;
  }
  const esc = (w: Window) => new (w as Window & typeof globalThis).KeyboardEvent('keydown', { key: 'Escape', bubbles: true });

  it('the drawing leaves Full screen on Esc pressed in its own window, not in the main one', async () => {
    const w = otherWindow();
    const onToggle = vi.fn();
    const project = { ...sampleProject, id: 'win' };
    await act(async () => root.render(
      <DetachedWindow kind="sld" win={w} title="T" onClosed={noop}>
        <SystemDiagram project={project} calcProject={project} results={evaluateProject(project)} selectedFeederId={null} selectedBoardId={null} onSelectFeeder={noop} onSelectBoard={noop} fullScreen onToggleFullScreen={onToggle} />
      </DetachedWindow>
    ));
    expect(w.document.querySelector('.dtw-root .sysdiag')).not.toBeNull();
    act(() => { window.dispatchEvent(esc(window)); });
    expect(onToggle).not.toHaveBeenCalled();
    act(() => { w.dispatchEvent(esc(w)); });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('an armed library item is disarmed by Esc in the window the strip is in', async () => {
    const w = otherWindow();
    await act(async () => root.render(
      <DetachedWindow kind="sld" win={w} title="T" onClosed={noop}>
        <EquipmentPalette onHint={noop} library={[]} presets={[]} components={[]} onDeletePreset={noop} onEditPreset={noop} onExportPresets={noop} onImportPresets={noop} onEditComponent={noop} onDeleteComponent={noop} />
      </DetachedWindow>
    ));
    act(() => setArmedItem({ kind: 'preset', preset: { id: 'x', name: 'x' } } as never));
    expect(getArmedItem()).not.toBeNull();
    act(() => { window.dispatchEvent(esc(window)); });
    expect(getArmedItem()).not.toBeNull();
    act(() => { w.dispatchEvent(esc(w)); });
    expect(getArmedItem()).toBeNull();
  });

  it('the drop target under a point is looked up in the document given', () => {
    const w = otherWindow();
    const el = w.document.createElement('div');
    el.setAttribute('data-drop', 'bus:MDB-1');
    w.document.body.appendChild(el);
    w.document.elementFromPoint = () => el;
    expect(dropTargetAt(5, 5, w.document)?.target).toEqual({ type: 'bus', boardId: 'MDB-1' });
  });
});
