---
id: dec_title_block_grid
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2741, in_2742, in_2744, in_2746
date: 2026-12-13
depends_on:
  - dec_drawings: the title block is a part of a drawing's sheet; this would replace its fixed boxes
---
# The title block as a grid the person builds

`in_2741` asked whether the sheet's data boxes should get more fixed layouts, or a system of rows and columns the person makes (each row with its own column count, column widths dragged, each cell a name and a value, the whole block moved and stretched on the sheet).

**The AI's recommendation, approved by `in_2742` ("yes build the title block grid as written"):** one editable grid, no layout list, **started from a standard set of cells** so nobody begins with a blank page.
- The block is rows of cells. A row has its own number of cells and its own height; a cell has a **name** (label), a **value**, and a width (dragged on its edge). A cell may be typed text or **computed** (scale, sheet n / m, date of today, the project's units, the sheet's projection angle), which is shown and not typed.
- The block as a whole is moved and its width and height stretched on the sheet (snapping to the border corner by default, free when dragged). A new drawing starts from the block of the project (as company, drawn by, material and revision are shared now).
- **What everyone wants is the starting set**, not a rule: title, drawing number, company, drawn by, checked by, approved by, date, revision, material, finish, **units**, **general tolerance** (for example "±0.1 unless stated"), **projection symbol**, scale, sheet n of m, mass. ISO 7200 and ASME Y14.1 name most of these, but a shop adds its own (customer, part number, heat treat), which is the reason for the grid. Standard-ness is in the starting set and in a few computed cells, the layout is free.
- A cell can be marked **shared** (the project's, typed once for every sheet) or the sheet's own, as the four are now.
- Saved in the drawing as data (rows, cell names, values, widths, the block's place), so a change is a step (`dec_modifications_are_steps`) and the export writers (SVG, PDF, DXF) draw it from the same cells.
- Open for the owner: a **template** (save this block as the project's or the user's default for new drawings); whether a cell may span rows; whether a cell may hold a number with units (so it can be read by a bill of materials later).

## Rationale

A list of layouts is a menu that is never long enough and cannot be edited; a grid is one small mechanism that covers every company's block, and the standard boxes are a starting set. The cost is the editing interface (dragging edges, adding and removing rows and cells), which is why the AI asks before building it (rule 9).

## Built (`in_2742`; typecheck only, nothing run)

- **Data and maths:** `operation/titlegrid.ts` (pure): `BlockGrid` (width, rows from the top, an optional place), rows (height, cells), cells (id, name, value, width as a share of the row, kind, shared); the starting set (`defaultGrid`, four rows: title; company, drawn by, checked by, approved by, date; drawing no., material, finish, revision, mass; units, general tolerance, projection, scale, sheet), the boxes (`gridBox`, `gridCells`), the edits (`setCell`, `addCell`, `removeCell`, `addRow`, `removeRow`, `anchored`) and the drag of a handle (`dragGrid`). `Drawing.grid` is absent until the first change: then `gridOf` reads the starting set with the first six values from the old `block`, so existing projects open unchanged (but the block is 47 mm high now, not 36, and a view placed in that band may touch it).
- **Computed cells:** scale, sheet n / m, units (inch on an ANSI sheet) and projection angle (words, not the symbol). Kinds are chosen in the panel.
- **Shared cells** (company, drawn by, checked by, approved by, material, revision and the general tolerance at first; any cell can be switched): typing one sets it on every sheet that has the cell (`shareBlock` now takes any cell id); a new sheet carries the structure, the shared values and today's date, and empties the rest.
- **On the sheet, directly (`in_2744`, which replaces the panel's build mode):** no switch and no menu. A **cell lit by the pointer** shows its tools in its top right corner (as many as fit): the **trash** (deletes the cell; the last cell of a row takes the row with it), the **grip** (drags the whole block), **∀** (typed once, the same on every sheet, or this sheet's) and **ƒ** (what the cell shows, stepping through typed, scale, sheet n / m, units, projection). A click on the **name** (the strip at the top of the cell) changes it; a click on the **value** types in it; a **press and drag on any cell moves the whole block**. An **edge lit** shows a **plus**: on the edge between two cells and at the end of a row it adds a cell, on a row's top edge and under the block it adds a row. Edges are also dragged: between cells to trade widths, a row's top edge to change its height, the block's left edge to change its width; the block snaps back to the corner when let go near it. Every change is one step; a drag shows as it goes. The panel keeps only **Block to the corner** and **Standard block**.
- **Export:** SVG, PDF and DXF draw the block from the same cells (`blockCells`); label and text shrink to fit a narrow cell.
- **Not built, still open:** a template (the block saved as the project's or the user's default), a cell that spans rows, a cell holding a number with units, the projection symbol. A block put elsewhere reserves no room for the views.

## Update (`in_2746`; typecheck only, nothing run): the tools and the links
- **The tools of a lit cell**, all icons of the app's own set (`ui/icons.ts`, passed to `sheetSvg` as `icon`; a file has none of them): a **plus** at the right edge (adds a cell after it) and at the bottom edge (adds a row below), a **trash** at the left edge, and the **data type** at the top (its icon is the kind's: text, scale, note for sheet n / m, dimension for units, project for the projection angle; a press steps to the next kind). Nothing is added above or to the left: add after the one before. The ∀ and ƒ glyphs are gone. The one icon the set lacks is a plain plus: it is the set's cross turned 45 degrees.
- **One grab handle for the whole block** (the set's move icon) shows above its top left corner whenever the pointer is over any part of the block; a press and drag on any cell still moves the block.
- **Links are by the field's name** (`fieldKey`: white space taken out, lower case; "Drawn by" and "drawnby" are one field). A field is linked or not on every sheet at once (`linkBlock`: every typed cell of that key on every sheet). Typing in a linked cell sets every cell of that key (`shareBlock`, keyed by `fieldKey`). Linking makes all of them say what the cell pressed says. Renaming a cell to another key leaves the link. A computed cell has no link.
- **In the name box** (a click on a cell's name) an icon (link or unlink) links the field or breaks the link at once.
- **The strip in the bottom bar** (`ui/fieldnote.ts`) says what happened and offers the next step: after typing in a linked field, `Field "X" on all N sheets updated to "v"` with **Break link** (and the link icon in that name flashes); in an unlinked one, `Field "X" updated to "v" in this cell only` with **Link matching field names**; after linking or unlinking, `All sheets with field name "X" will update together / independently` with the other button. It goes after 14 seconds.
