# UI UX proposal – CAD lengths, labels and count (2026-12-02)

Status: **Approved 2026-12-02** ("Go ahead": D1–D4 as recommended). Being built: PR 1 LENSUM, LENTXT, LBL; PR 2 TRAYTAG and COUNT. **PR 1 built (v2.332).** **PR 2 built (v2.339).**

Batch 3 of the drafting commands proposal (9 Nov 2026), redrawn on the app of 2 Dec 2026 (v2.326).

Mockup: `docs/mockups/cad-lengths-labels-count-mockup.html` (image: `cad-lengths-labels-count-mockup.png`).

![Design CAD: lengths, labels and count (batch 3)](../../mockups/cad-lengths-labels-count-mockup.png)

## What the app does today

| | Today | Batch 3 adds |
|---|---|---|
| Tray labels | A tray is drawn on `E-TRAY` as one line broken at its middle for a live label `CT 300 POWER` (width, service in capitals, then ` · <route>` once a route is assigned). It shows on screen, on plan sheets (one per shown piece) and in DXF and DWG. | TRAYTAG repeats the label along each run; LBL writes text along a segment. The live label stays. |
| Route labels | A cable route on `E-CABLE` shows a live label at its middle, the feeder (`MDB → DB-GF1`). Plan sheets write its cable and size along it. A feeder's cable text is e.g. `4C 16mm² Cu XLPE/SWA/PVC`. | LBL puts the cable text along a chosen segment. |
| Lengths | Quick measure and the right-click header show the length of what is picked. Sheet legends total each tray label in metres. Lengths from the plan set feeder cable lengths: (route + vertical + terminations) × (1 + waste), rounded up to a whole metre. | LENSUM lists lengths by group, with the cable length of each route. LENTXT writes each run's drawn length on the plan. |
| Counts | COUNT writes one line: `COUNT  Picked: <parts> — 21 in all` (or `In view:`), naming device types by their codes (`ltg`, `s13t`). Sheet legends count each symbol, by name. | COUNT names device types as the device library does (`Light`, `Twin socket`), not by their codes `ltg`, `s13t` as today; then offers Layer, Table and Copy. |

## The five commands

| Command (aliases) | Prompts | What it writes | PR |
|---|---|---|---|
| C1 **LENSUM** | `Select lines, polylines, trays or routes:` → Enter → results → `[Write at a point/Copy/Done] <Done>:` | One result line per group in the history (tray label with layer and runs, route with drawn and cable length, layer for plain lines), then the total. Write at a point: a drawn table (lines and texts on LV-ANNO). Copy: the same table, tab-separated. | 1 |
| C2 **LENTXT**, LABELLEN | `Select trays, routes, lines or polylines:` → `[Above/Below] <Above>:` | Each run's drawn length (`24.6 m`, one decimal) at its middle, beside the live label, aligned with the run and readable. | 1 |
| C3 **LBL**, LINELABEL | `Select a line or a segment:` → `Text <…>:` → `[Above/Below] <Above>:` → `Select the next segment or Enter:` | The text along that segment, centred, readable. Default text: a route's cable text, a tray's label; elsewhere none. | 1 |
| C4 **TRAYTAG** | `Select trays:` → `Every <6 m>:` | The tray's label repeated along each run at the spacing, above the line, none within 3 m of the live label, and none that would run past a bend. Ends with `<n> tags on <k> runs`. | 2 |
| C6 **COUNT**, BCOUNT (extended) | First line as today, but with device names (`Light`, `Twin socket`) instead of codes → `[Layer/Table/Copy] <Done>:` | Layer: the same count by layer. Table: a drawn table at a clicked point. Copy: tab-separated. Enter keeps today's behaviour. | 2 |

## Right-click

- `Tray tools ▸` (Offset, Break, Fillet, Reverse direction, Quick measure) gains, after a separator: `Length labels (LENTXT)`, `Tags along… (TRAYTAG)`, `Label… (LBL)`, `Sum lengths (LENSUM)`.
- `Route tools ▸` gains `Length labels (LENTXT)`, `Cable label… (LBL)`, `Sum lengths (LENSUM)`.
- Lines and polylines get `Length labels`, `Label…` and `Sum lengths` in their own tools list.
- `Count` stays where it is.

## What changes, what stays

- **Changes:** the five commands (COUNT extended, and it names device types as the device library does, Light, Twin socket, not by their codes ltg, s13t as today); the right-click items; drawn texts and tables on LV-ANNO.
- **Stays:** the live tray and route labels; sheets and their legends; Quick measure; the ribbon; COUNT's first line. Plots and PDFs stay black-and-white.
- Texts and tables are plain drawn text and lines on LV-ANNO: on screen in LV-ANNO's colour (the sketch colour unless set), black on printed sheets, saved to DXF and DWG like any text. They do not follow later changes in the model; linked tags that do are batch 4 (DTAG).

## How it would be built (after approval)

Two PRs.

1. LENSUM, LENTXT, LBL and a shared drawn-table helper.
2. TRAYTAG and COUNT's Layer, Table and Copy, with COUNT naming device types as the device library does (Light, Twin socket) in place of their codes.

Pure functions in a new `src/model/cadLengthTools.ts` with unit tests; commands in `cadCommands.ts`; prompts and steps in `CadPage.tsx`; menu items in `cadDrawnObjectMenu.ts`; a version and a What's new entry per PR.

## Decisions

- **D1. Build batch 3 as shown**, matched to today's live labels and lengths: yes (recommended), or strike commands (TRAYTAG and COUNT's table are the least needed, since sheets already label each tray piece and count each symbol in the legend). **Approved.**
- **D2. Where results show:** the command history, with Copy for Sheets or Excel and a drawn table on request (recommended), or a new results window. **Approved.**
- **D3. Ribbon:** none for now: typed commands and right-click (recommended), or a Lengths button in Measure and view and a Label button in Cables and boards. **Approved.**
- **D4. LENSUM on routes:** show the cable length the schedule takes from the plan (route + vertical + terminations + waste, rounded up) beside the drawn length (recommended), or the drawn length only. Trays: drawn length only. **Approved.**
