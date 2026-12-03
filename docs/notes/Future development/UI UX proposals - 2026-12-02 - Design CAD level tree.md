# Design CAD level tree — proposal (2026-12-02)

Status: Approved 2026-12-02: decisions A–F with the recommended answers (A tree in the Plans list, B everything under each level, C Plans from a folder, D (a) ask for split files, E base point + Show level below, F one row per typical group). Build: steps 1–3; step 4 not planned.
Related: [[CAD industrial 2D tools and BIM-ready data - brainstorm - 2026-11-08]] (2D only: no 3D, no elevations, until a BIM link exists).

## What was asked

Can Design CAD have a level tree in the side palette, like a model browser in BIM tools? Also: the architect often sends a separate CAD file for each level. How should the app manage that?

## Today, checked in the code

- **One file per level already works.** `project.cadPlans` (`src/model/cadPlans.ts`) records which drawing is each level's plan: `{ building, level, file, units }`. One file is the plan of one level. Opening it sets that level, and rooms and devices go to it.
- Levels come only from Building information (`src/model/levels.ts` `floorList`). A typical group's first floor stands for the whole group (`planFloors`).
- **File → Plans** (`src/components/cad/cadFileMenu.ts`) lists every level with its file: you can open it, open a drawing for a level that has none, set **Level** for the open drawing, or **Replace plan…** with the architect's next revision. What was drawn over the old plan moves to the new one, and devices stay on the level.
- The Drawing side panel (`CadPage.tsx`, "Plans" section) already shows a **flat list**: one row per level, the file name, and "open" or "no plan".
- Per level, the project already stores rooms (Building information), boards (`Board.level`, `planPoint`), LV points and ELV devices (`level`), wiring, tray runs, layouts (`planViewports`, level of each sheet) and Check level findings (`levelCheck.ts`).
- The project keeps only the file name. Each computer remembers the folder (`cadState.ts` `pathOfPlan`). A plan whose folder this computer does not know is greyed out.
- External references (`cadRefs.ts`) attach other drawings to the open plan, such as a structural or MEP background.

So the files-per-level part is mostly in place. What is missing is a clear overview of every level, bringing in many files at once, lining levels up with each other, and handling one file that holds all the levels.

## Proposal

### 1. The level tree (in place of the flat Plans list)

The "Plans" section of the Drawing side panel becomes a folding tree. The panel and its place stay the same, with no new dock and no new window.

```
Plans                                   7 of 9 levels
▾ Tower A
  ▾ B1  Basement            −4.50 m     B1-ARCH-R03.dwg     ●
      Rooms 14 · Boards 2 · Devices 186 · Sheets 3
  ▸ GF  Ground floor         0.00 m     GF-ARCH-R03.dwg     open
  ▸ L1  First floor         +4.50 m     L01-ARCH-R02.dwg    ! newer file in folder
  ▸ L2–L9  Typical ×8       +8.50 m     TYP-ARCH-R02.dwg
  ▸ RF  Roof               +38.50 m     no plan — open…
▸ Podium
```

- **Building → Level → what is on that level.** Levels are ordered bottom to top, as in Building information, with tag, name, elevation and plan file.
- **Status at the end of the row:** open (in a tab), not open, no plan, folder not known on this computer (Locate…), or a newer file with the same name pattern found in the folder.
- **Under a level (folded by default):** the plan file and its references; Rooms (n); Boards (n); Devices by service: Lighting, Power, ELV; Cable routes and tray runs; Sheets (the level's layouts); and Check level with the number of items to look at.
- **Click a level** to open its plan, or switch to its tab. **Click a room, board or sheet** to open the plan, zoom to the item and select it, or open the sheet's layout tab.
- **Right-click a level:** Open plan, Choose plan…, Replace plan… (next revision), Remove plan link, Show in folder, Check level, New sheet for this level. Each one is an existing tool. Only the tree's menu is new.
- A typical group shows as one row ("L2–L9 Typical ×8"), matching how plans work today.

### 2. Many files at once: "Plans from a folder…"

When the architect sends a folder with one DWG per level:

1. In Plans, choose **Plans from a folder…** and pick the folder.
2. The app reads only the file names and matches each one to a level by tag or name: `B1`, `GF`/`G`/`00`, `L01`/`1F`/`FIRST`, `RF`/`ROOF`, typical ranges such as `L02-L09`/`TYP`. The building is matched by name when there is more than one.
3. A table shows **File · Matched level · New / Same / Replaces (revision)**, each row with a level picker. Files that match no level are left unticked.
4. **Apply** is one undo step. It calls `withLevelPlan` for new levels and `replacePlan` for revisions, so drawn work and layer settings move to the new revision and devices stay, as Replace plan does now.

The same check runs when the project opens: if the folder holds a file that looks like a newer revision of a level's plan (same level match, higher revision), the tree shows "! newer file in folder". Nothing changes until the user uses Replace.

### 3. Lining the levels up

Separate files per level often have different origins, so shafts and risers do not line up between levels.

- Per plan, a **base point**: pick the same grid intersection (for example grid A/1) on each level. It is stored as an offset on the plan (`CadPlan.base?: { x, y }`). For a level whose origin is already right, nothing needs to be done.
- **Show level below** as a greyed underlay, read like a reference and moved by the base points, to place risers, shafts and the DBs above each other. It is read-only and does not print unless turned on for a sheet.
- The riser and the floor-to-floor lengths keep using the elevations from Building information, as today.

### 4. One file with all levels side by side (later, on decision)

Some architects send one DWG with every floor drawn next to the others. Two ways to handle it:

- **(a) Ask for split files.** Nothing changes in the app. The tree shows the file on one level and warns that it looks like more than one floor.
- **(b) A level as a region of the file:** draw a box round each floor and give it a level and a base point. This breaks today's rule "a file is the plan of one level". Drawn work, layer settings and plan links are kept per file name (`cadSketch`, `cadLayerStyle`, `cadPlanLinks`), so they would need a file + level key, with a project migration. This is a bigger change of its own.

Recommended: (a) now, (b) only if it comes up often.

## Steps (after approval)

| Step | What | Data change |
|---|---|---|
| 1 | Level tree in place of the flat Plans list: buildings, levels, file, status, the counts under each level, click to open or zoom, right-click menu | none (read from what is stored) |
| 2 | Plans from a folder… with name matching, and the "newer file in folder" check | none (`withLevelPlan` / `replacePlan`) |
| 3 | Base point per plan, and Show level below as underlay | `CadPlan.base?` (optional field, older apps ignore it) |
| 4 | Only if decision D is (b): one file with many levels as regions | file + level key, migration |

Each step is one PR with unit tests for the model functions: tree rows from a project, file-name matching, base-point offset.

## Decisions

- **A. Where:** turn the existing Plans list in the Drawing side panel into the tree (recommended), or add a separate "Levels" tab in the properties dock.
- **B. Under each level:** everything listed in 1, folded by default (recommended), or only plan files and references.
- **C. Plans from a folder:** yes with name matching and a confirm table (recommended), or keep one file at a time.
- **D. One file with all floors:** (a) ask for split files (recommended), or (b) regions per level.
- **E. Line levels up:** base point + Show level below (recommended), or leave it for now.
- **F. Typical floors:** one row per typical group as now (recommended), or a row for every floor of the group, all on the same plan.
