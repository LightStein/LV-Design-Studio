import { describe, expect, it } from 'vitest';
import { sampleProject } from '../data/sampleProject';
import { belowPlacement, levelBelowOf } from './levelBelow';
import { planFloors, replacePlan, withLevelPlan, withPlanBase } from './cadPlans';
import type { Project } from '../types';

const lv = (id: string, name: string, kind: 'ground' | 'typical') => ({ id, name, kind, heightM: 4 });
const base: Project = {
  ...sampleProject, cadPlans: [],
  building: { buildings: [{ id: 'A', name: 'Tower A', levels: [lv('G', 'Ground', 'ground'), lv('F1', 'First', 'typical'), lv('F2', 'Second', 'typical')] }, { id: 'B', name: 'Annex', levels: [lv('AG', 'Annex ground', 'ground')] }], rooms: [] }
};
const [G, F1, F2, AG] = planFloors(base);

describe('level below', () => {
  it('is the previous level of the same building, none for the lowest', () => {
    expect([levelBelowOf(base, F2)?.key, levelBelowOf(base, F1)?.key, levelBelowOf(base, G), levelBelowOf(base, AG), levelBelowOf(base, undefined)]).toEqual([F1.key, G.key, undefined, undefined, undefined]);
  });

  it('moves the plan below so that the base points meet, after turning its units into this plan\'s', () => {
    let p = withLevelPlan(base, 'g.dxf', G.ref, 4); // millimetres
    p = withLevelPlan(p, 'f1.dxf', F1.ref, 6); // metres
    p = withPlanBase(withPlanBase(p, G.ref, { x: 2000, y: 3000 }), F1.ref, { x: 1.5, y: 2 });
    // Here (First, metres) over below (Ground, millimetres): 1 mm = 0.001 m.
    const r = belowPlacement(p, { level: F1.ref, file: 'f1.dxf', units: 6 }, { level: G.ref, file: 'g.dxf', units: 4 });
    expect(r.scale).toBeCloseTo(0.001, 9);
    expect(r.at[0]).toBeCloseTo(1.5 - 2000 * 0.001, 9);
    expect(r.at[1]).toBeCloseTo(2 - 3000 * 0.001, 9);
    expect(r.missing).toBeUndefined();
    // The other way round: the base of the plan below is metres, this plan's millimetres.
    const q = belowPlacement(p, { level: G.ref, file: 'g.dxf', units: 4 }, { level: F1.ref, file: 'f1.dxf', units: 6 });
    expect(q.scale).toBe(1000);
    expect(q.at).toEqual([2000 - 1.5 * 1000, 3000 - 2 * 1000]);
  });

  it('lays the origins together and names the level without a base point', () => {
    let p = withLevelPlan(withLevelPlan(base, 'g.dxf', G.ref, 6), 'f1.dxf', F1.ref, 6);
    const here = { level: F1.ref, file: 'f1.dxf', units: 6 }, below = { level: G.ref, file: 'g.dxf', units: 6 };
    expect(belowPlacement(p, here, below)).toEqual({ at: [0, 0], scale: 1, missing: 'below' });
    p = withPlanBase(p, G.ref, { x: 1, y: 1 });
    expect(belowPlacement(p, here, below).missing).toBe('here');
  });
});

describe('base point of a plan', () => {
  it('is kept by the plan, set and taken off one undo step each, and ignored for a level with no plan', () => {
    let p = withLevelPlan(base, 'g.dxf', G.ref, 6);
    p = withPlanBase(p, G.ref, { x: 5, y: 6 });
    expect(p.cadPlans).toEqual([{ building: 'A', level: 'G', file: 'g.dxf', units: 6, base: { x: 5, y: 6 } }]);
    expect(withPlanBase(p, G.ref, undefined).cadPlans).toEqual([{ building: 'A', level: 'G', file: 'g.dxf', units: 6 }]);
    expect(withPlanBase(base, F2.ref, { x: 1, y: 1 })).toBe(base);
  });

  it('stays when the plan is replaced by its next revision', () => {
    let p = withPlanBase(withLevelPlan(base, 'g R1.dxf', G.ref, 6), G.ref, { x: 5, y: 6 });
    p = replacePlan(p, 'g R2.dxf', G.ref, 6).project;
    expect(p.cadPlans).toEqual([{ building: 'A', level: 'G', file: 'g R2.dxf', units: 6, base: { x: 5, y: 6 } }]);
  });
});
