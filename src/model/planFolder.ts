import { floorList, type Floor } from './levels';
import { planFloors, planOfLevel, replacePlan, withLevelPlan } from './cadPlans';
import type { Project } from '../types';

/** Plans from a folder: the architect's folder of one drawing per level, matched to the levels by the file names alone
 * (no file is read), and the revisions among them. Pure; the dialog and the tree's "newer file" mark use it. */

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const stripExt = (file: string) => file.replace(/\.(dwg|dxf)$/i, '');
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9À-ɏ]+/).filter(Boolean);

export interface Revision { stem: string; rev?: string; order: number }

/** The file name without its revision mark (R03, Rev C, REV-02, _r2, P01, a trailing "(1)"), and the mark with a number
 * to compare: a higher order is the newer revision of the same stem (letters count A = 1, B = 2…). */
export function revisionOf(file: string): Revision {
  let name = stripExt(file.trim()).replace(/\s*\(\d+\)$/, '');
  const mark = (re: RegExp): RegExpExecArray | null => { const m = re.exec(name); if (m) name = name.slice(0, m.index); return m; };
  const m = mark(/[\s_.-]*rev(?:ision)?[\s_.-]*([a-z]|\d+)$/i) ?? mark(/[\s_.-]+r(\d+)$/i) ?? mark(/[\s_.-]+p(\d\d)$/i);
  const stem = words(name).join(' ');
  if (!m) return { stem, order: 0 };
  const rev = m[1];
  return { stem, rev: rev.toUpperCase(), order: /^\d+$/.test(rev) ? parseInt(rev, 10) : rev.toLowerCase().charCodeAt(0) - 96 };
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const GROUND = new Set(['g', 'gf', 'grd', 'ground', '00', '0', 'l00']);
const ROOF = new Set(['r', 'rf', 'roof', 'rooftop']);
const MEZZ = new Set(['m', 'mez', 'mezz', 'mezzanine']);
const TYPICAL = new Set(['typ', 'typical']);

interface Node { floor: Floor; /** Numbers of the upper floors it stands for (a typical group has several). */ nums: number[]; typical: boolean }

/** A token as a floor number: "l01", "1f", "f1", "01", "level1" → 1 (prefix and suffix tell the kind of level). */
function numbered(t: string): { pre: string; n: number; suf: string } | undefined {
  const m = /^([a-z]*?)0*(\d+)([a-z]*)$/.exec(t);
  if (m) return { pre: m[1], n: parseInt(m[2], 10), suf: m[3] };
  const o = ORDINALS.indexOf(t);
  return o >= 0 ? { pre: '', n: o + 1, suf: '' } : undefined;
}
const UPPER_PRE = new Set(['', 'l', 'f', 'lvl', 'level', 'floor', 'fl']);
const UPPER_SUF = new Set(['', 'f', 'fl']);

/** The levels (one node per plan level) with the floor numbers each stands for. */
function nodesOf(p: Project): Node[] {
  const all = floorList(p.building);
  return planFloors(p).map((floor) => {
    const group = all.filter((f) => f.ref.building === floor.ref.building && f.ref.level === floor.ref.level);
    const nums = group.map((f) => /^L(\d+)$/.exec(f.tag)).filter((m): m is RegExpExecArray => !!m).map((m) => parseInt(m[1], 10));
    return { floor, nums, typical: group.length > 1 };
  });
}

/** Which of the nodes a token names. */
function named(n: Node, t: string): boolean {
  const tag = n.floor.tag.toLowerCase();
  if (t === tag) return true;
  const kind = /^([a-z]+)\d*$/.exec(tag)?.[1] ?? '';
  const num = numbered(t);
  if (kind === 'g') return GROUND.has(t);
  if (kind === 'r') return ROOF.has(t);
  if (kind === 'b') return (!!num && (num.pre === 'b' || num.pre === 'bs' || num.pre === 'basement') && !num.suf && `b${num.n}` === tag.replace(/^b0*/, 'b'));
  if (kind === 'p') return (!!num && (num.pre === 'p' || num.pre === 'podium') && !num.suf && `p${num.n}` === tag.replace(/^p0*/, 'p'));
  if (kind === 'm') return (!!num && (num.pre === 'm' || num.pre === 'mez') && !num.suf && `m${num.n}` === tag.replace(/^m0*/, 'm'));
  // Upper floors: l01, 1f, f1, 01, first (not both a prefix and a suffix).
  return kind === 'l' && !!num && UPPER_PRE.has(num.pre) && UPPER_SUF.has(num.suf) && !(num.pre && num.suf) && n.nums.includes(num.n);
}

/** Words that name a kind of level without a number: "basement", "podium", "mezzanine". */
const generic = (n: Node, t: string) => { const k = n.floor.tag[0]; return (k === 'B' && t === 'basement') || (k === 'P' && t === 'podium') || (k === 'M' && MEZZ.has(t)); };

/** The name of a level as words, without its "(L01)" mark: "Plant room" → ["plant", "room"]. */
const nameWords = (f: Floor) => words(f.name.replace(/\s*\([^)]*\)\s*$/, ''));
const hasRun = (ts: string[], run: string[]) => run.length > 0 && ts.some((_, i) => run.every((w, j) => ts[i + j] === w));

/** "basement 2" → "b2", "level 3" → "l3": a kind of level and its number as one word. */
function joined(ts: string[]): string[] {
  const PRE: Record<string, string> = { basement: 'b', podium: 'p', level: 'l', floor: 'l', lvl: 'l', mezzanine: 'm', mez: 'm', mezz: 'm' };
  const out: string[] = [];
  for (let i = 0; i < ts.length; i++) {
    const pre = PRE[ts[i]];
    if (pre && /^\d+$/.test(ts[i + 1] ?? '')) { out.push(pre + ts[i + 1]); i++; } else out.push(ts[i]);
  }
  return out;
}

/** The level a drawing file is the plan of, by its name: the tag or name of the level (B1, GF, L01, 1F, first, roof,
 * a typical range such as L02-L09 or TYP), with the building named when there are several. Nothing when no level or
 * more than one fits. */
export function levelOfName(p: Project, file: string): Floor | undefined {
  const nodes = nodesOf(p);
  if (!nodes.length) return undefined;
  const raw = stripExt(file);
  const stem = revisionOf(file).stem;
  let ts = joined(words(stem));

  // The building, when there are several: named by its name or id; its words are not level words then.
  let pool = nodes;
  const buildings = [...new Map(nodes.map((n) => [n.floor.buildingId, n.floor.buildingName])).entries()];
  if (buildings.length > 1) {
    const squash = (x: string) => words(x).join('');
    const hit = buildings.filter(([id, name]) => hasRun(ts, words(name)) || ts.includes(id.toLowerCase()) || (squash(name).length > 2 && squash(stem).includes(squash(name))));
    if (hit.length === 1) {
      pool = nodes.filter((n) => n.floor.buildingId === hit[0][0]);
      const bw = new Set(words(hit[0][1]));
      ts = ts.filter((t) => !bw.has(t) || nodes.some((n) => n.floor.tag.toLowerCase() === t));
    }
  }

  const found = new Map<string, Node>();
  // A range of floors, "L02-L09" or "L2-9": the typical group holding both ends.
  const range = /(?:^|[^a-z0-9])l0*(\d+)\s*(?:-|_|to|\s)\s*l?0*(\d+)(?![0-9])/i.exec(raw);
  if (range) {
    const a = parseInt(range[1], 10), b = parseInt(range[2], 10);
    for (const n of pool) if (n.typical && n.nums.includes(a) && n.nums.includes(b)) found.set(n.floor.key, n);
    return found.size === 1 ? [...found.values()][0].floor : undefined; // a range no typical group holds is not guessed
  }
  if (ts.some((t) => TYPICAL.has(t))) {
    const t = pool.filter((n) => n.typical);
    return t.length === 1 ? t[0].floor : undefined;
  }
  for (const t of ts) for (const n of pool) if (named(n, t)) found.set(n.floor.key, n);
  if (!found.size) for (const t of ts) for (const n of pool) if (generic(n, t)) found.set(n.floor.key, n);
  if (!found.size) for (const n of pool) if (hasRun(ts, nameWords(n.floor))) found.set(n.floor.key, n);
  return found.size === 1 ? [...found.values()][0].floor : undefined;
}

export interface FolderRow {
  file: string;
  path: string;
  floor?: Floor;
  /** new: the level has no plan; same: already its plan; replaces: the level has another plan; none: not used (no level,
   * or an older revision than another file of the level). */
  kind: 'new' | 'same' | 'replaces' | 'none';
  replaces?: string;
}

/** Each file of the folder with the level it is for and what applying it does. For a level with several files the
 * newest revision is used; the others are left (kind none) with their level shown. */
export function matchPlanFolder(p: Project, files: { file: string; path: string }[]): FolderRow[] {
  const levels = files.map((f) => ({ ...f, floor: levelOfName(p, f.file), rev: revisionOf(f.file) }));
  const best = new Map<string, (typeof levels)[number]>();
  for (const x of levels) {
    if (!x.floor) continue;
    const b = best.get(x.floor.key);
    if (!b || x.rev.order > b.rev.order || (x.rev.order === b.rev.order && x.file.localeCompare(b.file) > 0)) best.set(x.floor.key, x);
  }
  return levels.map((x): FolderRow => {
    const row = { file: x.file, path: x.path, ...(x.floor ? { floor: x.floor } : {}) };
    if (!x.floor || best.get(x.floor.key) !== x) return { ...row, kind: 'none' };
    const plan = planOfLevel(p, x.floor.ref)?.file;
    if (!plan) return { ...row, kind: 'new' };
    if (same(plan, x.file)) return { ...row, kind: 'same' };
    const cur = revisionOf(plan);
    if (cur.stem === x.rev.stem && x.rev.order <= cur.order) return { ...row, kind: 'none' }; // an older revision of the plan
    return { ...row, kind: 'replaces', replaces: plan };
  });
}

/** The levels whose folder holds a newer revision of their plan (same name, higher revision): level key and file. */
export function newerInFolder(p: Project, files: { file: string }[]): { levelKey: string; file: string }[] {
  const out: { levelKey: string; file: string }[] = [];
  for (const floor of planFloors(p)) {
    const plan = planOfLevel(p, floor.ref)?.file;
    if (!plan) continue;
    const cur = revisionOf(plan);
    let top: { file: string; order: number } | undefined;
    for (const f of files) {
      const r = revisionOf(f.file);
      if (r.stem === cur.stem && r.order > cur.order && (!top || r.order > top.order)) top = { file: f.file, order: r.order };
    }
    if (top) out.push({ levelKey: floor.key, file: top.file });
  }
  return out;
}

/** What a file does as the plan of a level the user chose for it. */
export function kindFor(p: Project, file: string, floor: Floor | undefined): Pick<FolderRow, 'kind' | 'replaces'> {
  const plan = floor ? planOfLevel(p, floor.ref)?.file : undefined;
  if (!floor) return { kind: 'none' };
  if (!plan) return { kind: 'new' };
  return same(plan, file) ? { kind: 'same' } : { kind: 'replaces', replaces: plan };
}

/** The project with the chosen files as the plans of their levels, in order: new ones are set, the ones that replace
 * a plan move what was drawn over the old plan to the new one (Replace plan). */
export function withFolderPlans(p: Project, rows: { file: string; floor: Floor }[]): { project: Project; set: number; replaced: number } {
  let next = p, set = 0, replaced = 0;
  for (const r of rows) {
    const k = kindFor(next, r.file, r.floor).kind;
    if (k === 'new') { next = withLevelPlan(next, r.file, r.floor.ref); set++; }
    else if (k === 'replaces') { next = replacePlan(next, r.file, r.floor.ref).project; replaced++; }
  }
  return { project: next, set, replaced };
}
