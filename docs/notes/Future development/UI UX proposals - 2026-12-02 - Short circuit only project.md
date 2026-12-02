# Short circuit only project on the SLD — proposal (2026-12-02)

Status: **Approved 2026-12-02 as recommended (A–J).** Build step 1 next. Replaces the separate Short circuit sketch page ([[UI UX proposals - 2026-11-26 - Short circuit sketch]]), which the user did not want; its solver `src/calc/scSketch.ts` is kept.
Mockup: `docs/mockups/sc-only-project-mockup.html` + `.png` (1 the start choice, 2 the SLD in short-circuit mode).
Related: [[UI UX proposals - 2026-11-24 - Per-unit fault study, fault points, transformers and cable types]] (step 7 is the voltage per board) and [[UI UX proposals - 2026-11-21 - SLD start at any level]] (built; the start choices this one joins).

## What was asked

Not a separate page. The same SLD canvas the app already has, with options of its own, so someone can open the app and check a short circuit without building the whole project: no panel names, isolators, busbar ratings, breakers, circuits or loads. The app should be ready for only that kind of work.

Reference drawing: Source 11 kV 500 MVA → RMU 11 kV (F1) → TX-1 1000 kVA 11/0.415 kV Dyn11 5 % → MDB-1 415 V (F2) with GEN-1 800 kVA X″d 15 % X′d 25 % in parallel → 4C 240 mm² Cu/XLPE 50 m → SMDB-1 415 V (F3) → TX-2 250 kVA step-up 0.415/0.69 kV → MCC-1 690 V (F4); TX-3 100 kVA step-down 0.415/0.208 kV → DB-IT 208 V. Fault points F1 to F4 and a fault table.

## Today, checked in the code (main, v2.326)

| Question | Today |
|---|---|
| How a project starts | New project is a seven-step dialog (`NewProjectStart` in `src/components/BriefEditor.tsx:198`, `STEPS` at :206). Step 2 holds the start choices, six picture tiles from `StartLevelPicker` (`src/components/StartLevelPicker.tsx:70`, fed by `START_LEVELS` in `src/model/startLevel.ts:13`): Final DB, Sub-main board, Main board LV source, Transformer and main board (default), RMU, 11 kV ring. `applyStartLevel` (`startLevel.ts:42`) rewrites the fresh project from `newProject` (`src/types.ts:1318`: one MDB-1, 415 V, 1000 kVA 5 %, rating 1600 A). A seventh tile, "Short circuit study", fits as one more `StartLevel` plus a flag; the dialog needs no new step. |
| What a board needs for a fault level | Only the supply path. `impedanceToBoard` (`src/calc/electrical.ts:466`) adds source or transformer, then each incomer cable up the tree, plus a parallel generator and running motors (`localSources`, :487). Inputs: transformer kVA, Z %, X/R (`BoardFields.tsx:55-58`), grid source kV and fault level, cable size, length, runs, type. No breaker, busbar rating, isolator, load or circuit enters the impedance. The label "Ik″ x kA" on the SLD comes from it (`SystemDiagram.tsx:545`). |
| What warns when the rest is missing | The to-do list (`src/calc/dashboard.ts:160-203`) is built from the calculation run: circuits failing cable / breaker / voltage drop (:166), earth loop (:168), discrimination (:170-182), breaker Icu below the fault level (:191), busbar Icw not verified (:197-199), PF without a capacitor bank (:195). They are the checks of a full design, not part of a fault level. `DATA REQUIRED` marks come from the specification and lightning documents (`src/docs/specWord.ts`, `lightningReport.ts`), not from the SLD. |
| A scope switch that already exists | The project brief lists the parts in scope (`ScopeId` in `src/model/brief.ts:8`); `splitTodo` (`src/calc/projectReadiness.ts:17`, using `viewInScope`, `src/model/brief.ts:165`) moves findings of out-of-scope studies to an "outside scope" list. The ribbon and the forms do not read it today. |
| Ribbon tabs | Ten: Project, Load schedule, SLD, Design CAD, Sheets, Specification, Stages (four sub-tabs), Documents, BOM / Cost, Standards (`TABS`, `src/components/Ribbon.tsx:444`). A short-circuit-only user needs Project, SLD and the short circuit study and report. The other seven are not needed. |
| Fault work that exists | Fault point tool on the SLD ribbon (`Ribbon.tsx:780`, `FaultMark` in `src/diagram/FaultMark.tsx`, results in `src/calc/faultPoints.ts`: Ik″, peak ip, X/R, p.u., earth current, Icu). Short circuit study and its report section (`src/docs/studyReport.ts:72`, `:194`) with the per-unit tables (step 3). Generator in parallel (`Board.standby.parallel`, `types.ts:454`) and motor contribution (`project.motorContribution`), step 5. Transformer primary voltage and tap (`src/calc/transformerVoltage.ts`, `BoardFields.tsx:60-70`), step 6. The multi-voltage per-unit solver `src/calc/scSketch.ts` (nodal admittance, any network, several voltage levels, `busVoltagesKv`, `solveSketch`). |
| What is missing for the reference drawing | (1) A transformer between two boards: today a transformer is the supply of a main board; a board below it reads the one `project.voltageV` (read in about 160 places outside the tests). TX-2 (415 to 690 V) and TX-3 (415 to 208 V) cannot be drawn. This is step 7 of the 2026-11-24 proposal, not started. (2) A typed X″d and X′d on the parallel generator: `localSources` uses the fixed 15 % (`GENERATOR_XD_SUBTRANSIENT_PCT`); `standby` holds kVA and the parallel flag only. (3) Fault points sit on a board or a cable; none on an RMU or on a transformer's primary. (4) No project-wide "purpose" exists (the name is free: nothing in `types.ts` uses `purpose`). |

## Proposal

### 1. A start choice, "Short circuit study"

- A seventh tile in the New project start step, beside the six, with a small picture (Source, RMU, transformer, board with F marks).
- It creates a normal project (same file, same `Project` type) with `project.purpose = 'shortCircuit'`, on the SLD canvas, with a Source already placed (11 kV, fault level to type) feeding one board. Nothing else is created: no circuits, no loads.
- The tile skips the parts of New project that do not apply (parties, scope, deliverables, project folder): name and Create only. The brief is made with the scope "SLD" and "Studies".

### 2. Same canvas, same symbols, same editing

The SLD, the right-click menus, the equipment strip drops, copy / move / rename, undo and the print sheet stay as they are. Only what is asked of the user changes.

| Form | Shown in a short circuit project | Hidden |
|---|---|---|
| Board | Name, voltage (see 4), the source data of its transformer: kVA, Z %, X/R, vector group, primary kV, tap; the generator on it: kVA, X″d, X′d, in parallel | Rated current, busbar rating and Icw, incomer device (breaker, isolator, ACB), relays, existing installation, ELCB, enclosure, manufacturer, location, IP, load schedule |
| Source (grid) | Voltage, fault level in MVA or kA, X/R | Authority, operator, supply notes |
| Feeder (cable) | Cable type, size, length, runs | Breaker, load, power factor, starter, circuit type, tray, installation method, fire rating |
| Motor | kW, starter (for the contribution) | Everything else |

- The to-do lines, readiness marks, warnings and `DATA REQUIRED` marks of the hidden fields are off: the project's to-do list shows only fault-study items (Source without a fault level, a board not fed, a cable without a length, voltages that do not match across a transformer).
- Cable data defaults (Cu / XLPE, multicore) come from the project's cable-data-by-type switch, on in new projects.

### 3. Results on the drawing and a fault table

- Each board prints Ik″ and ip beside its name (the same layer as today's Ik″ label, turned on); each fault point mark F1, F2… prints its Ik″ in kA beside the flag.
- A fault table panel below the canvas (collapsible): point, place, kV, Ik″ 3-phase, ip, X/R, p.u. Z, and for the minimum fault the Ik at the far end. It is the existing short circuit study table (step 3 and 4 of the 2026-11-24 proposal), shown in place instead of opened as a report. Selecting a row selects the mark on the canvas.
- No Run button: fault results are read live from the drawing, as the SLD labels already are.

### 4. Several voltages: TX-2 and TX-3 of the reference

Two ways. Either build step 7 first (a voltage per board and the in-line transformer for every study), or let the short circuit project use the kept solver on the SLD network.

| | Step 7 first | Solver on the SLD network (recommended) |
|---|---|---|
| What is built | `project.voltageV` becomes a per-board voltage in about 160 places: design current, voltage drop, sizing, earth loop, reports | A small adapter: boards, feeders, in-line transformers, generators and sources of the SLD become a `ScSketch` (buses, transformers, cables, generators, sources) and `solveSketch` returns the fault points and the table |
| Risk | Large; touches every study of a full project | Small; the full-project studies are not touched |
| Time to the reference drawing | Last | First |
| Fault numbers | Same solver in the end | The solver tested against the board-by-board study where both describe the same network (`src/calc/scSketch.test.ts`) |

Recommended: the solver on the SLD network. A board gets an optional `voltageV` and an in-line transformer item (a new SLD item between two boards, the equipment strip's Transformer dropped on a feeder), used by the short circuit solver only. Step 7 can follow later for full projects. The two share the transformer data (kVA, Z %, X/R, vector group, primary and secondary kV, tap), so nothing is entered twice.

### 5. Ribbon and equipment strip

- Ribbon tabs shown: **Project** (save, open, print, settings), **SLD**, and **Short circuit** (the study and its report). Hidden: Load schedule, Design CAD, Sheets, Specification, Stages, Documents, BOM / Cost, Standards. Nothing is deleted; Turn into a full project brings them back.
- SLD tab: the groups that edit the drawing stay (clipboard, view, fault layers); the Fault point tool stays.
- Equipment strip limited to: Source, Transformer, Board (busbar), Cable, Generator, Motor, In-line transformer, Fault point. The panel types (DB, SMDB, MCC, EDB), meters, breakers, isolators, capacitor banks, UPS and PV are not offered.
- Print: the existing short circuit report (black and white, per-unit tables and fault table) and the SLD sheet with Ik″ labels and the fault marks, black and white. No new report format.

### 6. Turn into a full project

- In Project settings, one button: "Turn into a full project". It sets `purpose` back to normal. Everything drawn stays; the hidden fields, ribbon tabs and strip items appear, with their to-do lines (every board without a rating, circuit without a breaker). This replaces the "Send to SLD" button of the sketch page: the drawing already is the SLD.
- A drawing with more than one voltage level (an in-line transformer) turns into a full project only after step 7 exists; until then the button explains this and stays off.

## Decisions

| # | Question | Recommended |
|---|---|---|
| A | Where the start choice sits | A seventh tile in the New project start step, last in the row, the six existing ones unchanged |
| B | Field name | `project.purpose?: 'shortCircuit'`; absent means a full project, so no file changes and no migration |
| C | Which fields are hidden | The table in 2: breaker, isolator, busbar rating, relays, loads, circuits, schedule, enclosure; and their to-do lines, warnings and `DATA REQUIRED` marks |
| D | Which ribbon tabs stay | Project, SLD, Short circuit; the other seven hidden until Turn into a full project |
| E | How in-line transformers come in | The solver `scSketch.ts` on the SLD network now; step 7 (voltage per board in every study) later and separately |
| F | Opened in normal mode later | Yes, through Turn into a full project; allowed at once for one voltage level, after step 7 for several |
| G | Generator X″d and X′d | Typed on the generator (defaults 15 % and 25 %), also in a full project, where today a fixed 15 % is used |
| H | Fault point places | Add the RMU and a transformer's primary, so F1 of the reference is possible |
| I | Print | The existing short circuit report plus the SLD sheet with fault marks, black and white; no new format |
| J | The old Short circuit sketch page | Removed in PR 836 (v2.327); saved sketches are dropped when an older file opens; the solver `scSketch.ts` is kept |

## Build order

One PR each, version raised by one per step.

1. Generator X″d and X′d typed (decision G), fault points on an RMU and a transformer primary (H); no screen change except two fields.
2. `project.purpose` and the start tile; the board, source and feeder forms reduced; the to-do lines of the hidden fields off. Tests: the same project in both purposes gives the same Ik″. Added 2026-12-02 (user): the ribbon Fault point tool also places marks on an RMU and a transformer primary; the standby generator X′d is used for a minimum fault with the standby set alone (no supply).
3. Ribbon reduced and the equipment strip limited; Turn into a full project (single voltage).
4. Fault table panel and the Ik″ / ip labels on the drawing; print of the report and the SLD sheet.
5. In-line transformer item and a voltage per board for the short circuit path; the adapter to `solveSketch`; the reference drawing as a sample project and a test of F1 to F4.
6. (Done in PR 836: the Short circuit sketch page is removed.)
7. Later, separately: step 7 of the 2026-11-24 proposal (voltage per board in every study), which allows Turn into a full project for several voltage levels.
