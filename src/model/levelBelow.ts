import { planScale } from './cadUnits';
import { planFloors, planOfLevel } from './cadPlans';
import type { Floor, LevelRef } from './levels';
import type { Project } from '../types';

/** Show level below: the plan of the level under the one shown, drawn in grey like a reference and lined up by the base
 * points (src/model/cadPlans.ts `withPlanBase`), to place risers, shafts and the DBs above each other. 2D only. */

/** The level under `floor` in its building (bottom to top, a typical group as one level), if there is one. */
export function levelBelowOf(p: Project, floor: Floor | undefined): Floor | undefined {
  if (!floor) return undefined;
  const all = planFloors(p).filter((f) => f.buildingId === floor.buildingId);
  const i = all.findIndex((f) => f.key === floor.key);
  return i > 0 ? all[i - 1] : undefined;
}

/** Where the plan below sits on the plan shown: its own units turned into this plan's, moved so that its base point lands
 * on this plan's. With a base point missing on either level the two origins are laid together and `missing` names the
 * level without one. */
export function belowPlacement(p: Project, here: { level: LevelRef; file: string; units?: number }, below: { level: LevelRef; file: string; units?: number }): { at: [number, number]; scale: number; missing?: 'here' | 'below' } {
  const h = planScale(p, here.file, here.units).factor, b = planScale(p, below.file, below.units).factor;
  const scale = +(b / h).toPrecision(12);
  const hb = planOfLevel(p, here.level)?.base, bb = planOfLevel(p, below.level)?.base;
  if (!hb || !bb) return { at: [0, 0], scale, missing: !bb ? 'below' : 'here' };
  return { at: [hb.x - bb.x * scale, hb.y - bb.y * scale], scale };
}
