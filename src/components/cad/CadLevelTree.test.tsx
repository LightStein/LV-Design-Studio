// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleProject } from '../../data/sampleProject';
import { levelTree } from '../../model/levelTree';
import type { Project } from '../../types';
import CadLevelTree, { elevationText, type LevelTreeProps } from './CadLevelTree';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
beforeEach(() => { localStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });

const lv = (id: string, name: string) => ({ id, name, kind: 'ground' as const, heightM: 4 });
const project = (towers = 1): Project => ({
  ...sampleProject, lvPoints: undefined, elvDevices: undefined, cadSketch: undefined, cadPlanLinks: undefined, drawingSet: undefined,
  boards: sampleProject.boards.map((b) => ({ ...b, level: undefined, planPoint: undefined })),
  building: {
    buildings: [{ id: 'A', name: 'Tower A', levels: [lv('GF', 'Ground'), lv('L1', 'First')] }, ...(towers > 1 ? [{ id: 'B', name: 'Podium', levels: [lv('P1', 'Podium 1')] }] : [])],
    rooms: [{ id: 'R1', buildingId: 'A', levelId: 'GF', name: 'Lobby', type: 'office', areaM2: 40, outline: [[0, 0], [10, 0], [10, 4], [0, 4]] }]
  },
  cadPlans: [{ building: 'A', level: 'GF', file: 'gf.dxf', units: 6 }]
});
const render = (p: Project, over: Partial<LevelTreeProps> = {}) => {
  const props: LevelTreeProps = {
    project: p, tree: levelTree(p), shownKey: undefined, layouts: [], busy: false, canOpen: () => true, isOpen: () => false,
    onOpen: vi.fn(), onLocate: vi.fn(), onShow: vi.fn(), onLayout: vi.fn(), onCheck: vi.fn(), onContext: vi.fn(), ...over
  };
  act(() => root.render(<CadLevelTree {...props} />));
  return props;
};
const rows = () => [...document.querySelectorAll('button.cad-lyr:not(.cad-lt-item):not(.cad-lt-bhead)')] as HTMLButtonElement[];
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(name)) as HTMLButtonElement;

describe('level tree', () => {
  it('writes the elevation with its sign', () => {
    expect([elevationText(4.5), elevationText(0), elevationText(-4.5)]).toEqual(['+4.50 m', '0.00 m', '−4.50 m']);
  });

  it('lists the levels with elevation, plan file and status, and shows no building row for one building', () => {
    render(project());
    expect(rows().map((b) => b.textContent)).toEqual(['G Ground0.00 mgf.dxf', 'G First+4.00 mno planopen…']);
    expect(document.querySelector('.cad-lt-bhead')).toBeNull();
  });

  it('opens a plan on click, asks to locate a plan whose folder is unknown, and marks the shown level', () => {
    const p = render(project(), { canOpen: () => false });
    act(() => rows()[0].click());
    expect(p.onLocate).toHaveBeenCalledOnce();
    expect(rows()[0].textContent).toContain('Locate…');
    act(() => rows()[1].click());
    expect(p.onOpen).toHaveBeenCalledOnce();
    const q = render(project(), { shownKey: levelTree(project()).buildings[0].levels[0].key });
    expect(rows()[0].getAttribute('aria-current')).toBe('true');
    expect(rows()[0].disabled).toBe(true);
    expect(q.onOpen).not.toHaveBeenCalled();
  });

  it('folds buildings when there are several, and keeps what is unfolded on this computer', () => {
    render(project(2));
    expect([...document.querySelectorAll('.cad-lt-bhead')].map((b) => b.textContent)).toEqual(['▾ Tower A', '▾ Podium']);
    act(() => button('Podium').click());
    expect(rows().map((b) => b.textContent?.slice(0, 2))).toEqual(['G ', 'G ']);
    act(() => button('Podium').click());
    act(() => (document.querySelector('[aria-label="What is on G Ground"]') as HTMLButtonElement).click());
    expect(document.body.textContent).toContain('Rooms 1');
    expect(JSON.parse(localStorage.getItem('lvds.cad.levelTree')!)).toContain(`l:${levelTree(project(2)).buildings[0].levels[0].key}`);
    act(() => root.unmount());
    root = createRoot(host);
    render(project(2));
    expect(document.body.textContent).toContain('Rooms 1');
  });

  it('shows a room on the plan and lists the sheets and Check level of the shown level', () => {
    const p = project();
    const key = levelTree(p).buildings[0].levels[0].key;
    const props = render(p, { shownKey: key, layouts: [{ id: 'dwg:A', name: 'Layout A' }], toLook: 3 });
    act(() => (document.querySelector('[aria-label="What is on G Ground"]') as HTMLButtonElement).click());
    act(() => button('Rooms (1)').click());
    act(() => button('Lobby').click());
    expect(props.onShow).toHaveBeenCalledWith(expect.objectContaining({ key }), expect.objectContaining({ file: 'gf.dxf', label: expect.stringContaining('Lobby') }));
    act(() => button('Layout A').click());
    expect(props.onLayout).toHaveBeenCalledWith('dwg:A');
    expect(button('Check level').textContent).toBe('Check level3 to look at');
    act(() => button('Check level').click());
    expect(props.onCheck).toHaveBeenCalledOnce();
  });

  it('asks for the right-click menu on a level row', () => {
    const props = render(project());
    act(() => { rows()[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 12, clientY: 34 })); });
    expect(props.onContext).toHaveBeenCalledWith(expect.objectContaining({ file: 'gf.dxf' }), { x: 12, y: 34 });
  });

  it('marks a level whose folder holds a newer revision of its plan', () => {
    render(project(), { newer: (n) => (n.file ? 'gf R2.dxf' : undefined) });
    expect(rows()[0].textContent).toBe('G Ground0.00 mgf.dxf! newer file in folder');
    expect(rows()[0].querySelector('[title]')?.getAttribute('title')).toBe('gf R2.dxf is a newer revision of gf.dxf');
    expect(rows()[1].textContent).toContain('open…');
  });
});
