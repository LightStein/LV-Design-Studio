import { describe, expect, it } from 'vitest';
import { alongLabel, COUNT_HEAD, countByLayer, countRows, deviceTypeName, drawnTable, lblDefault, lengthLabel, lengthSum, parseEvery, segmentAt, sumLines, sumRows, toTsv, trayTags, SUM_HEAD } from './cadLengthTools';
import { trayLabel } from './cadSketch';
import { textWidth } from './cadText';
import type { Project, SketchItem } from '../types';

function project(extra: Partial<Project> = {}): Project {
  const cable = { demandFactor: 1, powerFactor: 0.9, cableCsaMm2: 35, cores: 4 as const, breakerRatingA: 100, breakerIcuKa: 36, loadKw: 10 };
  return {
    name: 'T', voltageV: 415, frequencyHz: 50, ambientC: 45, vdLimitPct: 4, updatedAt: '',
    boards: [{ id: 'MDB', name: 'M', sourceKva: 1000, sourceImpedancePct: 5 }, { id: 'DB-GF1', name: 'D', upstreamId: 'MDB' }],
    feeders: [
      { ...cable, id: 'F1', boardId: 'MDB', name: 'To DB-GF1', lengthM: 42, feedsBoardId: 'DB-GF1' },
      { ...cable, id: 'F2', boardId: 'MDB', name: 'Chiller', lengthM: 61, cadVerticalM: 2 }
    ],
    ...extra
  };
}
const tray = (id: string, pts: [number, number][]): SketchItem => ({ id, kind: 'pline', layer: 'E-TRAY', pts, tray: { widthMm: 300, service: 'Power' } });
const route = (id: string, feederId: string, pts: [number, number][]): SketchItem => ({ id, kind: 'pline', layer: 'E-CABLE', pts, cable: { feederId } });
const ln = (id: string, layer: string, pts: [number, number][]): SketchItem => ({ id, kind: 'line', layer, pts });

describe('LENSUM: lengths by tray, route and layer', () => {
  const trays = [tray('S1', [[0, 0], [24600, 0]]), tray('S2', [[0, 5000], [16300, 5000]])];

  it('adds trays with the same label into one group', () => {
    const sum = lengthSum(project(), trays, 0.001);
    expect(sum.groups).toHaveLength(1);
    expect(sum.groups[0]).toMatchObject({ kind: 'tray', name: 'CT 300 POWER', layer: 'E-TRAY', count: 2 });
    expect(sum.groups[0].drawnM).toBeCloseTo(40.9, 6);
    expect(sumLines(sum, 'mm')).toEqual(['LENSUM  CT 300 POWER (E-TRAY): 2 runs, 40.9 m', 'LENSUM  40.9 m drawn in all (drawing units: mm)']);
  });

  it('gives a route the cable length of the schedule: defaults, and the feeder\'s own vertical', () => {
    const sum = lengthSum(project(), [route('S3', 'F1', [[0, 0], [31200, 0]]), route('S4', 'F2', [[0, 0], [31200, 0]])], 0.001);
    expect(sum.groups.map((g) => g.cableM)).toEqual([43, 39]); // 40.2 × 1.05 = 42.21; (31.2 + 2 + 3) × 1.05 = 38.01
    expect(sumLines(sum, 'mm')[0]).toBe('LENSUM  MDB → DB-GF1 (E-CABLE): route 31.2 m + vertical 6.0 m + terminations 3.0 m, + 5 % waste = cable 43 m');
    expect(sumRows(sum)[sumRows(sum).length - 1]).toEqual(['Total', '', '62.4', '82']);
  });

  it('names a route whose feeder is gone and gives it no cable length', () => {
    const sum = lengthSum(project(), [route('S3', 'GONE', [[0, 0], [10000, 0]])], 0.001);
    expect(sum.groups[0]).toMatchObject({ name: 'GONE (removed)' });
    expect(sum.groups[0].cableM).toBeUndefined();
    expect(sumLines(sum, 'mm')[0]).toBe('LENSUM  GONE (removed) (E-CABLE): route 10.0 m');
    expect(sumRows(sum)[sumRows(sum).length - 1][3]).toBe('—');
  });

  it('adds other lines by layer, in order, and ignores texts and points', () => {
    const text: SketchItem = { id: 'T', kind: 'text', layer: 'E-LIGHT', pts: [[0, 0]], text: 'x' };
    const sum = lengthSum(project(), [ln('A', 'E-LIGHT', [[0, 0], [4400, 0]]), text, ln('B', 'E-LIGHT', [[0, 0], [4000, 0]]), ln('C', 'E-LIGHT', [[0, 0], [4000, 0]]), ln('D', 'E-POWER', [[0, 0], [1000, 0]]), ...trays], 0.001);
    expect(sum.groups.map((g) => g.name)).toEqual(['CT 300 POWER', 'E-LIGHT', 'E-POWER']);
    expect(sumLines(sum, 'mm')).toEqual(['LENSUM  CT 300 POWER (E-TRAY): 2 runs, 40.9 m', 'LENSUM  E-LIGHT: 3 lines, 12.4 m', 'LENSUM  E-POWER: 1 line, 1.0 m', 'LENSUM  54.3 m drawn in all (drawing units: mm)']);
    expect(lengthSum(project(), [text], 1).groups).toEqual([]);
  });

  it('writes rows with a total, and tab-separated text', () => {
    const sum = lengthSum(project(), trays, 0.001);
    const rows = sumRows(sum);
    expect(rows).toEqual([['CT 300 POWER', 'E-TRAY', '40.9', ''], ['Total', '', '40.9', '—']]);
    expect(toTsv(SUM_HEAD, rows)).toBe('Run\tLayer\tDrawn m\tCable m\nCT 300 POWER\tE-TRAY\t40.9\t\nTotal\t\t40.9\t—');
  });
});

describe('drawnTable', () => {
  const rows = [['CT 300 POWER', 'E-TRAY', '40.9', ''], ['Total', '', '40.9', '—']];
  const items = drawnTable('LENGTHS · 1 runs', SUM_HEAD, rows, [1000, 5000], 100, 'LV-ANNO');
  const texts = items.filter((i) => i.kind === 'text');

  it('is all on the given layer, with a rule round every row and a text per filled cell', () => {
    expect(items.every((i) => i.layer === 'LV-ANNO')).toBe(true);
    expect(items.filter((i) => i.kind === 'line').length).toBe(5 + 2 + 3); // 5 row rules (heading, header, 2 rows + bottom), 2 sides, 3 column rules
    expect(texts.length).toBe(1 + 4 + 3 + 3); // heading, header, row 1 without its empty cell, total row without its empty cell
  });

  it('puts numbers against the right of their column and words against the left, going down the page', () => {
    const num = texts.find((t) => t.text === '40.9')!, word = texts.find((t) => t.text === 'E-TRAY')!;
    expect(num.just).toBe('MR'); expect(word.just).toBe('ML');
    expect(texts.find((t) => t.text === 'Run')!.just).toBe('ML');
    expect(texts.find((t) => t.text === 'Total')!.pts[0][1]).toBeLessThan(texts.find((t) => t.text === 'CT 300 POWER')!.pts[0][1]);
    expect(texts[0].pts[0][0]).toBeGreaterThan(1000);
    const first = texts.find((t) => t.text === 'CT 300 POWER')!;
    expect(first.pts[0][0] + textWidth('CT 300 POWER', 100)).toBeLessThan(num.pts[0][0]);
  });
});

describe('length and line labels', () => {
  const t = tray('S1', [[0, 0], [10000, 0]]);

  it('puts the length beside the live label of a tray, above or below', () => {
    const above = lengthLabel(t, 'above', 0.001, 100)!, below = lengthLabel(t, 'below', 0.001, 100)!, l = trayLabel(t);
    expect(above).toMatchObject({ kind: 'text', layer: 'LV-ANNO', text: '10.0 m', just: 'MC', h: 100 });
    expect(above.pts[0][0]).toBeCloseTo(l.at[0], 9); expect(above.pts[0][1]).toBeCloseTo(l.at[1] + 150, 9);
    expect(below.pts[0][1]).toBeCloseTo(l.at[1] - 150, 9);
  });

  it('reads from the bottom or the right whichever way the run was drawn', () => {
    expect(lengthLabel(tray('S2', [[10000, 0], [0, 0]]), 'above', 0.001, 100)!.rot).toBeUndefined();
    expect(lengthLabel(tray('S3', [[0, 0], [0, 10000]]), 'above', 0.001, 100)!.rot).toBeCloseTo(Math.PI / 2, 9);
    expect(lengthLabel(tray('S4', [[0, 10000], [0, 0]]), 'above', 0.001, 100)!.rot).toBeCloseTo(Math.PI / 2, 9);
    expect(lengthLabel({ id: 'X', kind: 'circle', layer: 'A', pts: [[0, 0]], r: 5 }, 'above', 1, 1)).toBeUndefined();
  });

  it('labels a whole run, not one piece', () => {
    expect(lengthLabel(ln('L', 'E-LIGHT', [[0, 0], [3000, 0], [3000, 4000]]), 'above', 0.001, 100)!.text).toBe('7.0 m');
  });

  it('centres text on a segment, to the side, readable', () => {
    const a = alongLabel([0, 0], [1000, 0], 'X', 'above', 100);
    expect(a.pts[0][0]).toBeCloseTo(500, 9); expect(a.pts[0][1]).toBeCloseTo(80, 9);
    expect(a).toMatchObject({ text: 'X', just: 'MC', layer: 'LV-ANNO' });
    const b = alongLabel([1000, 0], [0, 0], 'X', 'below', 100);
    expect(b.pts[0][1]).toBeCloseTo(-80, 9); expect(b.rot).toBeUndefined();
  });

  it('offers a route\'s cable, a tray\'s label, else nothing', () => {
    const p = project();
    expect(lblDefault(p, route('S5', 'F1', [[0, 0], [1, 0]]))).toBe('4C 35mm² Cu XLPE/SWA/PVC + 1C 16mm² Cu/PVC G/Y AS ECC');
    expect(lblDefault(p, route('S6', 'GONE', [[0, 0], [1, 0]]))).toBe('');
    expect(lblDefault(p, t)).toBe('CT 300 POWER');
    expect(lblDefault(p, ln('L', 'A', [[0, 0], [1, 0]]))).toBe('');
  });
});

describe('segmentAt', () => {
  const pl = ln('P', 'A', [[0, 0], [1000, 0], [1000, 1000]]);
  it('finds the piece nearest the click, the closing one of a closed polyline too', () => {
    expect(segmentAt(pl, [400, 30])).toEqual([[0, 0], [1000, 0]]);
    expect(segmentAt(pl, [990, 700])).toEqual([[1000, 0], [1000, 1000]]);
    expect(segmentAt({ ...pl, kind: 'pline', closed: true }, [400, 500])).toEqual([[1000, 1000], [0, 0]]);
    expect(segmentAt({ id: 'C', kind: 'circle', layer: 'A', pts: [[0, 0]], r: 5 }, [0, 0])).toBeUndefined();
  });
});

describe('TRAYTAG: the label repeated along a run', () => {
  const run = (pts: [number, number][]) => tray('T1', pts);
  it('puts a tag every 6 m, none within 3 m of the live label at the middle', () => {
    const tags = trayTags(run([[0, 0], [30000, 0]]), 6, 0.001, 150);
    expect(tags.map((t) => t.pts[0][0])).toEqual([6000, 24000]); // 12 and 18 are within 3 m of the label at 15; 30 is the end
    for (const t of tags) {
      expect(t).toMatchObject({ kind: 'text', layer: 'LV-ANNO', text: 'CT 300 POWER', h: 150, just: 'MC' });
      expect(t.pts[0][1]).toBeCloseTo(120, 6); // 0.8 h above the line
      expect(t.rot).toBeUndefined();
    }
  });
  it('keeps the tags 3 m or more from the label, and every 4.5 m works', () => {
    expect(trayTags(run([[0, 0], [30000, 0]]), 4.5, 0.001, 150).map((t) => t.pts[0][0])).toEqual([4500, 9000, 22500, 27000]); // 13.5 and 18 are within 3 m of 15
  });
  it('drops a tag whose text would cross a bend', () => {
    const tags = trayTags(run([[0, 0], [12500, 0], [12500, 10000]]), 6, 0.001, 150);
    expect(tags).toHaveLength(1); // 6 m is next to the label at 6.25; 12 m would reach past the bend at 12.5; 18 m is on the second piece
    expect(tags[0].pts[0][1]).toBeCloseTo(5500, 6);
  });
  it('reads from the bottom or the right on a run drawn right to left, and is above it as it reads', () => {
    const tags = trayTags(run([[30000, 0], [0, 0]]), 6, 0.001, 150);
    expect(tags.map((t) => t.pts[0][0]).sort((a, b) => a - b)).toEqual([6000, 24000]);
    for (const t of tags) { expect(Math.abs(t.rot ?? 0)).toBeLessThanOrEqual(Math.PI / 2); expect(t.pts[0][1]).toBeGreaterThan(0); }
  });
  it('gives nothing for a line that is not a tray, a run too short, or a spacing of zero', () => {
    expect(trayTags(ln('L', 'A', [[0, 0], [30000, 0]]), 6, 0.001, 150)).toEqual([]);
    expect(trayTags(run([[0, 0], [5000, 0]]), 6, 0.001, 150)).toEqual([]);
    expect(trayTags(run([[0, 0], [30000, 0]]), 0, 0.001, 150)).toEqual([]);
  });
});

describe('TRAYTAG spacing typed', () => {
  it('takes metres, Enter is the last one, anything else or zero asks again', () => {
    expect(parseEvery('', 6)).toBe(6);
    expect(parseEvery(' 4,5 ', 6)).toBe(4.5);
    expect(parseEvery('8 m', 6)).toBe(8);
    expect(parseEvery('0', 6)).toBeUndefined();
    expect(parseEvery('-3', 6)).toBeUndefined();
    expect(parseEvery('six', 6)).toBeUndefined();
  });
});

describe('COUNT: names, rows, layers', () => {
  it('names a type as the device library does, else by its code', () => {
    expect(deviceTypeName('ltg')).toBe('Light');
    expect(deviceTypeName('s13t')).toBe('Twin socket');
    expect(deviceTypeName('board')).toBe('DB');
    expect(deviceTypeName('smoke-detector')).not.toBe('smoke-detector');
    expect(deviceTypeName('zz-unknown')).toBe('zz-unknown');
  });
  it('sorts rows by count then name and adds a Total', () => {
    expect(countRows(['Line', 'Light', 'Light', 'Circle', 'Light', 'Line'])).toEqual([['Light', '3'], ['Line', '2'], ['Circle', '1'], ['Total', '6']]);
    expect(countRows([])).toEqual([['Total', '0']]);
    expect(toTsv(COUNT_HEAD, countRows(['A', 'A']))).toBe('Item\tCount\nA\t2\nTotal\t2');
  });
  it('writes the layers by name with their counts', () => {
    expect(countByLayer(['E-POWER', 'E-LIGHT', 'E-POWER', ...Array(11).fill('E-LIGHT')])).toBe('E-LIGHT 12, E-POWER 2');
  });
});
