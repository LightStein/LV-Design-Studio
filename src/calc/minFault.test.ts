import { describe, expect, it } from 'vitest';
import { C_MAX, cableImpedance, faultCurrentKA, impedanceToBoard, mainSourceImpedance } from './electrical';
import { minFaultAtBoardKa, minImpedanceToBoard } from './minFault';
import type { Board, Feeder, Project } from '../types';

const incomer: Feeder = { id: 'F1', boardId: 'MDB', name: 'To SMDB', feedsBoardId: 'SMDB', loadKw: 0, demandFactor: 1, powerFactor: 0.9, lengthM: 50, cableCsaMm2: 240, cores: 4, breakerRatingA: 400, breakerIcuKa: 50 };
const motor: Feeder = { id: 'M1', boardId: 'SMDB', name: 'Pump', loadKw: 90, demandFactor: 1, powerFactor: 0.85, lengthM: 20, cableCsaMm2: 50, cores: 4, breakerRatingA: 200, breakerIcuKa: 36, loadType: 'motor' };
const project = (over: Partial<Project> = {}): Project => ({
  name: 'T', voltageV: 400, frequencyHz: 50, ambientC: 40, vdLimitPct: 4, updatedAt: '',
  gridSources: [{ id: 'G1', name: 'Ring', kv: 11, faultMva: 500 }],
  boards: [{ id: 'MDB', name: 'M', sourceKva: 1000, sourceImpedancePct: 6 }, { id: 'SMDB', name: 'S', upstreamId: 'MDB' }],
  feeders: [incomer], ...over
});
const kaOf = (z: { r: number; x: number }, c: number) => (c * 400) / Math.sqrt(3) / Math.hypot(z.r, z.x) / 1000;

describe('minimum 3-phase fault per board', () => {
  it('main board: the same source and transformer as the maximum, at c min 0.95', () => {
    const p = project();
    expect(minFaultAtBoardKa(p, 'MDB')).toBeCloseTo(faultCurrentKA(impedanceToBoard(p, 'MDB'), 400) * 0.95 / C_MAX, 9);
  });
  it('sub-board: the incoming cable R at 80 °C (× 1.24), X unchanged', () => {
    const p = project();
    const zt = mainSourceImpedance(p, p.boards[0]), zc = cableImpedance(240, 50, 1);
    const want = kaOf({ r: zt.r + zc.r * 1.24, x: zt.x + zc.x }, 0.95);
    expect(minFaultAtBoardKa(p, 'SMDB')).toBeCloseTo(want, 9);
    expect(minFaultAtBoardKa(p, 'SMDB')!).toBeLessThan(faultCurrentKA(impedanceToBoard(p, 'SMDB'), 400) * 0.95 / C_MAX);
  });
  it('running motors and a set in parallel are left out', () => {
    const plain = minFaultAtBoardKa(project(), 'SMDB');
    const boards: Board[] = [{ id: 'MDB', name: 'M', sourceKva: 1000, sourceImpedancePct: 6, standby: { kva: 500, parallel: true } }, { id: 'SMDB', name: 'S', upstreamId: 'MDB' }];
    const busy = project({ motorContribution: true, boards, feeders: [incomer, motor] });
    expect(faultCurrentKA(impedanceToBoard(busy, 'SMDB'), 400)).toBeGreaterThan(faultCurrentKA(impedanceToBoard(project(), 'SMDB'), 400));
    expect(minFaultAtBoardKa(busy, 'SMDB')).toBeCloseTo(plain!, 9);
  });
  it('a generator supply with a sustained current of 3 × rated: 0.95 × 3 × In at its terminals', () => {
    const p = project({ boards: [{ id: 'MDB', name: 'M', supply: { kind: 'generator', ratedKva: 500, sustainedMultiple: 3 } }], feeders: [] });
    const iRated = 500_000 / (Math.sqrt(3) * 400) / 1000;
    expect(minFaultAtBoardKa(p, 'MDB')).toBeCloseTo(0.95 * 3 * iRated, 6);
  });
  it('an LV supply with a typed minimum fault level gives exactly that level at the supply point', () => {
    const p = project({ boards: [{ id: 'MDB', name: 'M', supply: { faultKa: 25, faultKaMin: 12 } }], feeders: [] });
    expect(minFaultAtBoardKa(p, 'MDB')).toBeCloseTo(12, 9);
    const noMin = project({ boards: [{ id: 'MDB', name: 'M', supply: { faultKa: 25 } }], feeders: [] });
    expect(minFaultAtBoardKa(noMin, 'MDB')).toBeCloseTo(25 * 0.95 / C_MAX, 9);
  });
  it('no result on an assumed source, a missing incomer or a missing board', () => {
    expect(minFaultAtBoardKa(project({ boards: [{ id: 'MDB', name: 'M' }, { id: 'SMDB', name: 'S', upstreamId: 'MDB' }] }), 'SMDB')).toBeUndefined();
    expect(minImpedanceToBoard(project({ feeders: [] }), 'SMDB').missing).toBe('no incomer feeder from MDB to SMDB');
    expect(minFaultAtBoardKa(project(), 'GONE')).toBeUndefined();
  });
});
