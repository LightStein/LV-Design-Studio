import { STATUS_TEXT } from '../calc/statusText';
import ExcelJS from 'exceljs';
import { routeSettings, SPACING_LABEL, trayQuantities, type TrayResult, odsSource } from '../calc/cableTray';
import { revisionStamp } from '../model/revisions';
import type { Project, TrayPlan } from '../types';
import { fig, Figure } from '../util/format';
import { lineNumbers } from './traySection';
import { t } from '../i18n';

/** Cable tray schedule workbook: one sheet with every route and its
 * cables (from → to), and a summary sheet with the tray sizes and the
 * tray quantities. */

const FONT = 'Arial';
const thin: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
const BORDER: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin };
const GREY = 'FFE9EDF3';
const r1 = (v: number) => Math.round(v * 10) / 10;

function row(ws: ExcelJS.Worksheet, values: (string | number | Figure | '—' | null)[], o: { bold?: boolean; fill?: string; border?: boolean } = {}) {
  const r = ws.addRow(values.map((v) => (v instanceof Figure ? v.value : v)));
  r.eachCell({ includeEmpty: true }, (c, i) => {
    if (i > values.length) return;
    c.style = {
      font: { name: FONT, size: 9, bold: !!o.bold },
      alignment: { vertical: 'middle', horizontal: typeof c.value === 'number' ? 'center' : 'left', wrapText: true },
      ...(o.border === false ? {} : { border: { ...BORDER } }),
      ...(o.fill ? { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } } } : {})
    };
    const v = values[i - 1];
    if (v instanceof Figure) c.numFmt = v.numFmt;
  });
  return r;
}

function title(ws: ExcelJS.Worksheet, project: Project, text: string, cols: number) {
  const rowTitle = ws.addRow([`${project.name} — ${text}`]);
  rowTitle.getCell(1).font = { name: FONT, size: 12, bold: true };
  ws.mergeCells(rowTitle.number, 1, rowTitle.number, cols);
  ws.headerFooter = {
    oddHeader: `&R&"Arial"&9${revisionStamp(project)}`,
    oddFooter: `&L&"Arial"&8${project.name.replace(/&/g, '&&')}&R&"Arial"&8${t('Page')} &P ${t('of')} &N`
  };
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

const trayText = (r: TrayResult) => `${r.tiers > 1 ? `${r.tiers} × ` : ''}${r.widthMm} × ${r.depthMm}`;

export function buildTrayWorkbook(project: Project, plan: TrayPlan, results: TrayResult[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'LV Design Studio';
  const s = { ...plan.settings };

  // Schedule: each route, its cables, its tray.
  const ws = wb.addWorksheet(t('Tray schedule'));
  ws.columns = [{ width: 6 }, { width: 16 }, { width: 24 }, { width: 26 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }];
  title(ws, project, `${t('Cable tray schedule')} (${s.trayType})`, 9);
  for (const r of results) {
    const e = routeSettings(plan, r.route);
    ws.addRow([]);
    const h = row(ws, [`${t('ROUTE')} ${r.route.name}`, `${t('From')}: ${r.route.from ?? '—'}`, `${t('To')}: ${r.route.to ?? '—'}`, `${t('Length')}: ${r.route.lengthM ?? '—'} m`, '', '', '', '', ''], { bold: true, fill: GREY });
    ws.mergeCells(h.number, 4, h.number, 9);
    row(ws, [t('No.'), t('From (panel)'), t('To'), t('Cable'), t('Path'), t('No. of cables'), t('OD (mm)'), t('kg/m'), 'Σ D (mm)'], { bold: true, fill: GREY });
    const nums = lineNumbers(r.lines);
    for (const l of r.lines) {
      row(ws, [nums.get(l.id) ?? '', l.from, l.to, `${l.description}${l.feederId && !l.ecc ? ` (${l.feederId})` : ''}${l.missing ? ` — ${l.missing}` : ''}`, l.ecc ? '' : l.path ?? `${r.route.name}`, l.qty, r1(l.odMm), fig.weight(l.kgPerM), r1(l.qty * l.odMm)]);
    }
    const basis = e.method === 'spacing'
      ? `Single layer, spacing ${SPACING_LABEL[e.spacing]}${e.spacing === 'mm' ? ` ${e.spacingMm} mm` : ''}: Σ D ${r1(r.sumOdMm)} + spacing ${r1(r.clearanceMm)} = ${r1(r.occupiedMm)} mm`
      : `Fill ${e.fillPct} % of ${e.depthMm} mm depth: cable area ${Math.round(r.cableAreaMm2)} mm² → ${r1(r.occupiedMm)} mm`;
    const b = row(ws, ['', `${basis}; + ${e.sparePct} % ${t('spare')} → ${t('required')} ${r1(r.requiredMm)} mm`, '', '', '', '', '', '', ''], { border: false });
    ws.mergeCells(b.number, 2, b.number, 9);
    const selRow = row(ws, ['', `${t('SELECTED TRAY:')} ${trayText(r)} mm${r.manual ? ` (${t('chosen')})` : ''} — ${t('spare')} ${Math.round(r.sparePctActual)} %, ${t('cable weight')} ${fig.weight(r.kgPerM)} ${t('kg/m')}, ${t('grouping factor')} ${r.groupFactor.toFixed(2)}, ${t('bend radius')} ≥ ${r.bendMm} mm${r.notes.length ? ` — ${r.notes.join('; ')}` : ''}`, '', '', '', '', '', '', ''], { bold: true, border: false });
    ws.mergeCells(selRow.number, 2, selRow.number, 9);
  }

  // Summary and quantities.
  const sum = wb.addWorksheet(t('Summary'));
  sum.columns = [{ width: 8 }, { width: 20 }, { width: 20 }, { width: 22 }, { width: 8 }, { width: 12 }, { width: 16 }, { width: 9 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }];
  title(sum, project, t('Cable tray summary'), 12);
  sum.addRow([]);
  row(sum, [t('Route'), t('From'), t('To'), t('Panels (cables from)'), t('Cables'), t('Required width (mm)'), t('Tray W × D (mm)'), t('Spare %'), t('Grouping'), t('Weight (kg/m)'), t('Length (m)'), t('Status')], { bold: true, fill: GREY });
  for (const r of results) {
    row(sum, [r.route.name, r.route.from ?? '', r.route.to ?? '', r.panels.join(', '), r.cableCount, Math.round(r.requiredMm), r.cableCount ? trayText(r) : '—', Math.round(r.sparePctActual), fig.ratio(r.groupFactor), fig.weight(r.kgPerM), r.route.lengthM ?? null, t(STATUS_TEXT[r.status])]);
  }
  sum.addRow([]);
  row(sum, ['', `${t('Tray BOQ')} — ${s.trayType}`], { bold: true, border: false });
  row(sum, ['', t('Size W × D (mm)'), t('Tray (m, all tiers)'), t('Bends'), t('Tees'), t('Reducers'), t('Risers'), t('Supports'), t('Coupler sets'), ...(s.covers ? [t('Cover (m)')] : []), t('Bend radius ≥ (mm)'), t('Routes')], { bold: true, fill: GREY });
  for (const q of trayQuantities(results, s)) row(sum, ['', q.size, Math.round(q.lengthM), q.bends, q.tees, q.reducers, q.risers, q.supports, q.couplers, ...(s.covers ? [Math.round(q.coverM)] : []), q.bendRadiusMm || '—', q.routes.join(', ')]);
  sum.addRow([]);
  const note = sum.addRow(['', `Basis: default spare ${s.sparePct} %, ${s.method === 'spacing' ? `single layer, spacing ${SPACING_LABEL[s.spacing]}` : `fill ${s.fillPct} %`}, depth ${s.depthMm} mm, max width ${s.maxWidthMm} mm${s.includeEcc ? ', separate 1C ECC with each feeder' : ''}. Cable diameters: ${odsSource(plan)}.`]);
  note.getCell(2).font = { name: FONT, size: 8, italic: true };
  sum.mergeCells(note.number, 2, note.number, 12);
  return wb;
}
