import { describe, expect, it } from 'vitest';
import { sampleProject } from '../data/sampleProject';
import { childRows, countsLine, deviceRows, levelTree } from './levelTree';
import type { Project, SketchItem } from '../types';

const lv = (id: string, name: string, extra: object = {}) => ({ id, name, kind: 'ground' as const, heightM: 4, ...extra });
const base: Project = {
  ...sampleProject, lvPoints: undefined, elvDevices: undefined, cadSketch: undefined, cadPlanLinks: undefined, drawingSet: undefined,
  boards: sampleProject.boards.map((b) => ({ ...b, level: undefined, planPoint: undefined })),
  building: {
    buildings: [
      { id: 'A', name: 'Tower A', levels: [lv('GF', 'Ground'), lv('TY', 'Typical', { kind: 'typical', count: 3 }), lv('RF', 'Roof')] },
      { id: 'P', name: 'Podium', levels: [lv('P1', 'Podium 1')] }
    ],
    rooms: [
      { id: 'R1', buildingId: 'A', levelId: 'GF', name: 'Lobby', type: 'office', areaM2: 40.04, outline: [[0, 0], [10, 0], [10, 4], [0, 4]] },
      { id: 'R2', buildingId: 'A', levelId: 'GF', name: 'Store', type: 'store', areaM2: 12 },
      { id: 'R3', buildingId: 'A', levelId: 'TY', name: 'Office', type: 'office', areaM2: 80 }
    ]
  },
  cadPlans: [{ building: 'A', level: 'GF', file: 'gf.dxf', units: 6 }]
};

describe('level tree', () => {
  it('lists buildings and levels bottom to top, a typical group as one row', () => {
    const t = levelTree(base);
    expect(t.buildings.map((b) => b.name)).toEqual(['Tower A', 'Podium']);
    const a = t.buildings[0].levels;
    expect(a).toHaveLength(3);
    expect(a[1].typical?.count).toBe(3);
    expect(a[1].label).toMatch(/Typical ×3$/);
    expect(a[0].file).toBe('gf.dxf');
    expect(a[2].file).toBeUndefined();
    expect(t).toMatchObject({ withPlan: 1, total: 4 });
  });

  it('counts what is on each level, lighting apart from power', () => {
    const feederId = base.feeders[0].id;
    const route: SketchItem = { id: 'S1', kind: 'pline', layer: 'E-CABLE', pts: [[0, 0], [1, 0]], cable: { feederId } };
    const tray: SketchItem = { id: 'S2', kind: 'pline', layer: 'E-TRAY', pts: [[0, 0], [1, 0]], tray: { widthMm: 300 } };
    const p: Project = {
      ...base,
      boards: base.boards.map((b, i) => (i === 0 ? { ...b, level: { building: 'A', level: 'TY', index: 2 } } : b)),
      lvPoints: [
        { id: 'P1', type: 'ltg', feederId, buildingId: 'A', levelId: 'GF', x: 1, y: 1 },
        { id: 'P2', type: 'ltg', feederId, buildingId: 'A', levelId: 'GF', x: 2, y: 1 },
        { id: 'P3', type: 's13', feederId, buildingId: 'A', levelId: 'GF', x: 3, y: 1 }
      ],
      elvDevices: [{ id: 'E1', type: 'camera', buildingId: 'A', levelId: 'GF', x: 1, y: 1 }] as Project['elvDevices'],
      cadSketch: [{ file: 'GF.dxf', items: [route, tray] }],
      cadPlanLinks: [{ file: 'gf.dxf', routes: { '1A': feederId, '2B': 'x' } }],
      drawingSet: { sheets: [{ id: 's', number: '', title: 'Plan', kind: 'plan', buildingId: 'A', levelId: 'GF', boards: [], size: 'auto' }] } as unknown as Project['drawingSet']
    };
    const gf = levelTree(p).buildings[0].levels[0].counts;
    expect(gf).toEqual({ rooms: 2, boards: 0, lighting: 2, power: 1, elv: 1, routes: 2, trays: 1, sheets: 1 });
    expect(levelTree(p).buildings[0].levels[1].counts.boards).toBe(1);
    expect(countsLine(gf)).toBe('Rooms 2 · Devices 4 · Routes 2 · Trays 1 · Sheets 1');
    expect(deviceRows(gf)).toEqual([['Lighting', 2], ['Power', 1], ['ELV', 1]]);
  });

  it('gives each room with an outline a target to zoom to, and a placed board its own', () => {
    const b = base.boards[0];
    const p: Project = { ...base, boards: base.boards.map((x) => (x === b ? { ...x, level: { building: 'A', level: 'GF' }, planPoint: { x: 5, y: 5 } } : x)) };
    const node = levelTree(p).buildings[0].levels[0];
    const rows = childRows(p, node);
    expect(rows.rooms.map((r) => [r.label, !!r.target])).toEqual([['Lobby', true], ['Store', false]]);
    expect(rows.rooms[0].target).toMatchObject({ file: 'gf.dxf', kind: 'devices' });
    expect(rows.boards).toHaveLength(1);
    expect(rows.boards[0].target).toMatchObject({ kind: 'board', keys: [`board:${b.id}`] });
    expect(rows.boards[0].detail).toBe('placed');
  });
});
