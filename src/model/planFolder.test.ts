import { describe, expect, it } from 'vitest';
import { sampleProject } from '../data/sampleProject';
import { kindFor, levelOfName, matchPlanFolder, newerInFolder, revisionOf, withFolderPlans } from './planFolder';
import type { BuildingLevel, Project } from '../types';

const lv = (id: string, name: string, kind: BuildingLevel['kind'], count?: number): BuildingLevel => ({ id, name, kind, heightM: 4, ...(count ? { count } : {}) });
const tower: Project = {
  ...sampleProject,
  building: {
    buildings: [
      { id: 'A', name: 'Tower A', levels: [lv('B2', 'Basement 2', 'basement'), lv('B1', 'Basement 1', 'basement'), lv('G', 'Ground floor', 'ground'), lv('T', 'Typical', 'typical', 8), lv('R', 'Roof', 'roof')] },
      { id: 'P', name: 'Podium', levels: [lv('PG', 'Ground floor', 'ground'), lv('PM', 'Plant', 'other')] }
    ],
    rooms: []
  },
  cadPlans: []
};
const single: Project = {
  ...tower,
  building: { buildings: [{ id: 'V', name: 'Villa', levels: [lv('G', 'Ground', 'ground'), lv('F1', 'First', 'typical'), lv('F2', 'Second', 'typical'), lv('R', 'Roof', 'roof')] }], rooms: [] }
};
const tag = (p: Project, file: string) => levelOfName(p, file)?.tag;
const where = (p: Project, file: string) => { const f = levelOfName(p, file); return f ? `${f.buildingId}/${f.tag}` : undefined; };

describe('revision of a file name', () => {
  it.each([
    ['GF-ARCH-R03.dwg', 'gf arch', 'R03', 3],
    ['GF-ARCH Rev C.dwg', 'gf arch', 'C', 3],
    ['GF-ARCH_REV-02.dxf', 'gf arch', '02', 2],
    ['GF_ARCH_r2.dwg', 'gf arch', '2', 2],
    ['GF-ARCH-P01.dwg', 'gf arch', '01', 1],
    ['GF-ARCH(1).dwg', 'gf arch', undefined, 0],
    ['GF-ARCH.dwg', 'gf arch', undefined, 0]
  ])('%s', (file, stem, rev, order) => {
    const r = revisionOf(file);
    expect([r.stem, r.rev?.replace(/^R/, ''), r.order]).toEqual([stem, rev?.replace(/^R/, ''), order]);
  });

  it('puts the same stem in order: letters and numbers each count up', () => {
    expect(revisionOf('A Rev B.dwg').order).toBeGreaterThan(revisionOf('A Rev A.dwg').order);
    expect(revisionOf('A-R10.dwg').order).toBeGreaterThan(revisionOf('A-R09.dwg').order);
    expect(revisionOf('A-R10.dwg').stem).toBe(revisionOf('A.dwg').stem);
  });
});

describe('level of a file name', () => {
  it.each([
    ['B1-ARCH-R03.dwg', 'A/B1'], ['B2.dwg', 'A/B2'], ['Basement 2 plan.dwg', 'A/B2'], ['Tower A_B1.dwg', 'A/B1'],
    ['Tower-A-GF-ARCH.dwg', 'A/G'], ['TowerA GROUND.dxf', 'A/G'], ['Tower A 00.dwg', 'A/G'], ['Tower A Ground floor.dwg', 'A/G'],
    ['Tower A L01.dwg', 'A/L01'], ['Tower A L1 ARCH.dwg', 'A/L01'], ['Tower A 1F.dwg', 'A/L01'], ['Tower A first.dwg', 'A/L01'],
    ['Tower A L05-ARCH.dwg', 'A/L01'], ['Tower A TYP-ARCH-R02.dwg', 'A/L01'], ['Tower A typical.dwg', 'A/L01'],
    ['Tower A L02-L08.dwg', 'A/L01'], ['Tower A L2-8.dwg', 'A/L01'], ['Tower A RF.dwg', 'A/R'], ['Tower A Roof.dwg', 'A/R'],
    ['Podium GF.dwg', 'P/G'], ['Podium-MEZ.dwg', 'P/M1'], ['podium mezzanine.dwg', 'P/M1'], ['TOWER A gf.DWG', 'A/G']
  ])('%s is for %s', (file, level) => expect(where(tower, file)).toBe(level));

  it.each([
    ['GF.dwg'], ['Basement.dwg'], ['Tower A L20.dwg'], ['Tower A L2-20.dwg'], ['Tower A site plan.dwg'], ['Tower A B3.dwg'], ['A-101.dwg'], ['Podium Tower A GF.dwg']
  ])('%s is not matched (no level, or more than one)', (file) => expect(levelOfName(tower, file)).toBeUndefined());

  it('matches without a building name when the project has one building', () => {
    expect([tag(single, 'GF-ARCH.dwg'), tag(single, 'ground.dwg'), tag(single, 'L01.dwg'), tag(single, 'first floor.dwg'), tag(single, '2F.dwg'), tag(single, 'RF.dwg'), tag(single, 'ROOF-R2.dwg')])
      .toEqual(['G', 'G', 'L01', 'L01', 'L02', 'R', 'R']);
  });

  it('matches a level named by hand', () => {
    const p: Project = { ...single, building: { ...single.building!, buildings: [{ id: 'V', name: 'Villa', levels: [lv('G', 'Ground', 'ground'), lv('PR', 'Plant room', 'other')] }] } };
    expect(tag(p, 'Villa plant room R1.dwg')).toBe('M1');
  });
});

describe('plans from a folder', () => {
  const files = (...names: string[]) => names.map((file) => ({ file, path: `/arch/${file}` }));

  it('proposes new plans, leaves unmatched files and says which level each is for', () => {
    const rows = matchPlanFolder(tower, files('Tower A B1.dwg', 'Tower A GF.dwg', 'Tower A TYP.dwg', 'Site plan.dwg'));
    expect(rows.map((r) => [r.file, r.floor?.tag, r.kind])).toEqual([['Tower A B1.dwg', 'B1', 'new'], ['Tower A GF.dwg', 'G', 'new'], ['Tower A TYP.dwg', 'L01', 'new'], ['Site plan.dwg', undefined, 'none']]);
  });

  it('marks a file that is already the plan, and one that replaces another plan of its level', () => {
    const p: Project = { ...tower, cadPlans: [{ building: 'A', level: 'G', file: 'Tower A GF R01.dwg' }, { building: 'A', level: 'R', file: 'old roof.dwg' }] };
    const rows = matchPlanFolder(p, files('Tower A GF R01.dwg', 'Tower A Roof.dwg'));
    expect(rows.map((r) => [r.kind, r.replaces])).toEqual([['same', undefined], ['replaces', 'old roof.dwg']]);
  });

  it('uses the newest revision of a level and leaves the older ones', () => {
    const p: Project = { ...tower, cadPlans: [{ building: 'A', level: 'G', file: 'Tower A GF R01.dwg' }] };
    const rows = matchPlanFolder(p, files('Tower A GF R01.dwg', 'Tower A GF R03.dwg', 'Tower A GF R02.dwg'));
    expect(rows.map((r) => [r.file, r.kind, r.replaces])).toEqual([['Tower A GF R01.dwg', 'none', undefined], ['Tower A GF R03.dwg', 'replaces', 'Tower A GF R01.dwg'], ['Tower A GF R02.dwg', 'none', undefined]]);
  });

  it('does not take an older revision of the plan for a replacement', () => {
    const p: Project = { ...tower, cadPlans: [{ building: 'A', level: 'G', file: 'Tower A GF R03.dwg' }] };
    expect(matchPlanFolder(p, files('Tower A GF R02.dwg'))[0].kind).toBe('none');
  });

  it('finds the levels whose folder holds a newer revision of their plan', () => {
    const p: Project = { ...tower, cadPlans: [{ building: 'A', level: 'G', file: 'GF-ARCH-R02.dwg' }, { building: 'A', level: 'R', file: 'RF-ARCH-R05.dwg' }, { building: 'A', level: 'B1', file: 'B1-ARCH.dwg' }] };
    const got = newerInFolder(p, files('GF-ARCH-R02.dwg', 'GF-ARCH-R03.dwg', 'GF-ARCH-R04.dwg', 'RF-ARCH-R04.dwg', 'B1-ARCH-R01.dwg', 'GF-STRUCT-R09.dwg'));
    expect(got.map((x) => [x.levelKey, x.file])).toEqual([['A/B1/0', 'B1-ARCH-R01.dwg'], ['A/G/0', 'GF-ARCH-R04.dwg']]);
  });

  it('applies new plans and revisions in one go, drawn work moving to the revision', () => {
    const p: Project = { ...tower, cadPlans: [{ building: 'A', level: 'G', file: 'GF R01.dwg' }], cadSketch: [{ file: 'GF R01.dwg', items: [{ id: 'S1', kind: 'line', layer: 'X', pts: [[0, 0], [1, 1]] }] }] };
    const gf = levelOfName(tower, 'Tower A GF.dwg')!, roof = levelOfName(tower, 'Tower A RF.dwg')!;
    expect(kindFor(p, 'GF R01.dwg', gf).kind).toBe('same');
    const r = withFolderPlans(p, [{ file: 'GF R02.dwg', floor: gf }, { file: 'RF.dwg', floor: roof }]);
    expect([r.set, r.replaced]).toEqual([1, 1]);
    expect(r.project.cadPlans?.map((x) => x.file).sort()).toEqual(['GF R02.dwg', 'RF.dwg']);
    expect(r.project.cadSketch?.map((x) => x.file)).toEqual(['GF R02.dwg']);
  });
});
