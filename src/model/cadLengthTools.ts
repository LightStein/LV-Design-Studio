import type { Project, SketchItem } from '../types';
import { cableBuildText, feederBuild } from './cableRefs';
import { CAD_LENGTH_DEFAULTS, cableLengthM } from './cadLengths';
import { ANNO } from './cadAnnotate';
import { itemLength } from './cadCrop';
import { cableLabel } from './cadDevices';
import { trayLabel } from './cadSketch';
import { readableAngle, textWidth, type TextJust } from './cadText';

/** Design CAD → lengths and labels (LENSUM, LENTXT, LBL): what a pick of trays, routes and lines adds up to, as lines for
 * the command history, rows for a drawn or copied table, and the texts that carry a length or a label along a line. */

type Pt = [number, number];
type Item = Omit<SketchItem, 'id'>;
export type LabelSide = 'above' | 'below';

export interface LengthGroup {
  kind: 'tray' | 'route' | 'other';
  name: string;
  layer: string;
  /** Pieces (trays: runs; lines: objects). */
  count: number;
  drawnM: number;
  /** Routes: the figures behind the cable length (none for a route whose feeder is gone). */
  routeM?: number; verticalM?: number; terminationM?: number; wastePct?: number; cableM?: number;
}
export interface LengthSum { groups: LengthGroup[]; totalM: number }

const one = (m: number) => m.toFixed(1);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hasLength = (it: SketchItem) => (it.kind === 'line' || it.kind === 'pline' || it.kind === 'arc' || it.kind === 'circle') && itemLength(it) > 0;

/** The objects totalled by tray (its label), by route (one per cable) and by layer; texts and points have no length.
 * `factor` is metres per drawing unit. A route's cable length is the one the cable schedule takes from the plan. */
export function lengthSum(project: Project, items: SketchItem[], factor: number): LengthSum {
  const s = { ...CAD_LENGTH_DEFAULTS, ...project.cadLength };
  const trays = new Map<string, LengthGroup>(), routes = new Map<string, LengthGroup>(), others = new Map<string, LengthGroup>();
  const add = (map: Map<string, LengthGroup>, key: string, make: () => LengthGroup, m: number) => {
    const g = map.get(key) ?? make();
    g.count += 1; g.drawnM += m; map.set(key, g);
  };
  for (const it of items) {
    if (!hasLength(it)) continue;
    const m = itemLength(it) * factor;
    if (it.tray) { const name = trayLabel(it).text; add(trays, name, () => ({ kind: 'tray', name, layer: it.layer, count: 0, drawnM: 0 }), m); }
    else if (it.cable) {
      const id = it.cable.feederId, f = project.feeders.find((x) => x.id === id);
      add(routes, id, () => ({ kind: 'route', name: f ? cableLabel(project, f).split(' · ')[0] : `${id} (removed)`, layer: it.layer, count: 0, drawnM: 0 }), m);
    } else add(others, it.layer, () => ({ kind: 'other', name: it.layer, layer: it.layer, count: 0, drawnM: 0 }), m);
  }
  for (const [id, g] of routes) {
    const f = project.feeders.find((x) => x.id === id);
    if (!f) continue;
    g.routeM = Math.round(g.drawnM * 10) / 10; g.verticalM = f.cadVerticalM ?? s.verticalM; g.terminationM = s.terminationM; g.wastePct = s.wastePct;
    g.cableM = cableLengthM(g.routeM, g.verticalM, s);
  }
  const groups = [...trays.values(), ...routes.values(), ...others.values()];
  return { groups, totalM: groups.reduce((t, g) => t + g.drawnM, 0) };
}

/** The history lines of a sum: one per group, then the total. */
export function sumLines(sum: LengthSum, unitsLabel: string): string[] {
  const out = sum.groups.map((g) => {
    if (g.kind === 'tray') return `LENSUM  ${g.name} (${g.layer}): ${plural(g.count, 'run')}, ${one(g.drawnM)} m`;
    if (g.kind === 'route') {
      return g.cableM === undefined ? `LENSUM  ${g.name} (${g.layer}): route ${one(g.drawnM)} m`
        : `LENSUM  ${g.name} (${g.layer}): route ${one(g.routeM!)} m + vertical ${one(g.verticalM!)} m + terminations ${one(g.terminationM!)} m, + ${g.wastePct} % waste = cable ${g.cableM} m`;
    }
    return `LENSUM  ${g.name}: ${plural(g.count, 'line')}, ${one(g.drawnM)} m`;
  });
  out.push(`LENSUM  ${one(sum.totalM)} m drawn in all (drawing units: ${unitsLabel})`);
  return out;
}

export const SUM_HEAD = ['Run', 'Layer', 'Drawn m', 'Cable m'];
/** The table of a sum: Run, Layer, Drawn m, Cable m, and a Total row (the cable total is the routes' cable lengths). */
export function sumRows(sum: LengthSum): string[][] {
  const cable = sum.groups.filter((g) => g.cableM !== undefined);
  const rows = sum.groups.map((g) => [g.name, g.layer, one(g.drawnM), g.cableM === undefined ? '' : String(g.cableM)]);
  rows.push(['Total', '', one(sum.totalM), cable.length ? String(cable.reduce((t, g) => t + g.cableM!, 0)) : '—']);
  return rows;
}

/** Tab-separated text (a header line, then the rows) for pasting into Sheets or Excel. */
export const toTsv = (head: string[], rows: string[][]): string => [head, ...rows].map((r) => r.join('\t')).join('\n');

const isNumeric = (s: string) => /^-?[\d.,]+$/.test(s) || s === '—';
/**
 * A plain ruled table as drawn items: a heading row, the header row, the body (the last row, a total, is just a row).
 * Its top left corner is `at`, the rows go down the page (y up); `h` is the text height. Numbers sit against the right
 * of their column, words against the left. Everything is on `layer`.
 */
export function drawnTable(heading: string, head: string[], rows: string[][], at: Pt, h: number, layer: string): Item[] {
  const pad = 0.6 * h, rh = 1.8 * h, cols = head.length;
  const widths = head.map((c, i) => Math.max(textWidth(c, h), ...rows.map((r) => textWidth(r[i] ?? '', h))) + 2 * pad);
  const headingW = textWidth(heading, h) + 2 * pad;
  const sum = widths.reduce((t, w) => t + w, 0);
  if (headingW > sum) widths[cols - 1] += headingW - sum;
  const W = widths.reduce((t, w) => t + w, 0), x0 = at[0], y0 = at[1], n = rows.length + 2, bottom = y0 - n * rh;
  const xs = widths.reduce<number[]>((a, w) => [...a, a[a.length - 1] + w], [x0]);
  const out: Item[] = [];
  const line = (a: Pt, b: Pt) => out.push({ kind: 'line', layer, pts: [a, b] });
  const text = (s: string, p: Pt, just: TextJust) => { if (s) out.push({ kind: 'text', layer, pts: [p], text: s, h, just }); };
  for (let i = 0; i <= n; i += 1) line([x0, y0 - i * rh], [x0 + W, y0 - i * rh]);
  line([x0, y0], [x0, bottom]); line([x0 + W, y0], [x0 + W, bottom]);
  for (let c = 1; c < cols; c += 1) line([xs[c], y0 - rh], [xs[c], bottom]);
  text(heading, [x0 + pad, y0 - rh / 2], 'ML');
  [head, ...rows].forEach((r, i) => r.forEach((cell, c) => {
    const y = y0 - (i + 1.5) * rh;
    if (i > 0 && isNumeric(cell)) text(cell, [xs[c + 1] - pad, y], 'MR'); else text(cell, [xs[c] + pad, y], 'ML');
  }));
  return out;
}

const normal = (rot: number): Pt => [-Math.sin(rot), Math.cos(rot)];
const beside = (at: Pt, rot: number, side: LabelSide, d: number): Pt => { const n = normal(rot), k = side === 'above' ? d : -d; return [at[0] + n[0] * k, at[1] + n[1] * k]; };
const turned = (rot: number) => (Math.abs(rot) < 1e-12 ? {} : { rot });

/** A run's whole length as text ("40.9 m") beside its label (at the middle of its middle piece, along it, never upside
 * down), 1.5 × h to the side. Only lines, polylines, trays and routes have one. */
export function lengthLabel(it: SketchItem, side: LabelSide, factor: number, h: number): Item | undefined {
  if (it.kind !== 'line' && it.kind !== 'pline') return undefined;
  const l = trayLabel(it), rot = readableAngle(l.rot, 'both');
  return { kind: 'text', layer: ANNO, pts: [beside(l.at, rot, side, 1.5 * h)], text: `${one(itemLength(it) * factor)} m`, h, just: 'MC', ...turned(rot) };
}

/** A text centred along the segment a–b, 0.8 × h to the side, reading from the bottom or the right. */
export function alongLabel(a: Pt, b: Pt, text: string, side: LabelSide, h: number): Item {
  const rot = readableAngle(Math.atan2(b[1] - a[1], b[0] - a[0]), 'both');
  return { kind: 'text', layer: ANNO, pts: [beside([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], rot, side, 0.8 * h)], text, h, just: 'MC', ...turned(rot) };
}

/** What LBL offers first: a route's cable as on the schedule, a tray's label, else nothing. */
export function lblDefault(project: Project, it: SketchItem): string {
  if (it.cable) {
    const f = project.feeders.find((x) => x.id === it.cable!.feederId);
    if (!f) return '';
    return f.cableCsaMm2 && f.cores ? cableBuildText(feederBuild(project, f)) : cableLabel(project, f).split(' · ')[0];
  }
  return it.tray ? trayLabel(it).text : '';
}

/** The piece of a line or polyline nearest to `at` (a closed one has its closing piece too), as its two ends. */
export function segmentAt(it: SketchItem, at: Pt): [Pt, Pt] | undefined {
  if (it.kind !== 'line' && it.kind !== 'pline') return undefined;
  const pts = it.closed && it.pts.length > 2 ? [...it.pts, it.pts[0]] : it.pts;
  let best: [Pt, Pt] | undefined, bestD = Infinity;
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const k = l2 > 0 ? Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / l2)) : 0;
    const d = Math.hypot(at[0] - (a[0] + k * dx), at[1] - (a[1] + k * dy));
    if (d < bestD) { bestD = d; best = [a, b]; }
  }
  return best;
}
