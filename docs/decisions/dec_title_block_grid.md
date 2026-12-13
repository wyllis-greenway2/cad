---
id: dec_title_block_grid
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2741
date: 2026-12-13
depends_on:
  - dec_drawings: the title block is a part of a drawing's sheet; this would replace its fixed boxes
---
# The title block as a grid the person builds (proposed, not built)

`in_2741` asked whether the sheet's data boxes should get more fixed layouts, or a system of rows and columns the person makes (each row with its own column count, column widths dragged, each cell a name and a value, the whole block moved and stretched on the sheet).

**The AI's recommendation (the owner has not answered):** one editable grid, no layout list, **started from a standard set of cells** so nobody begins with a blank page.
- The block is rows of cells. A row has its own number of cells and its own height; a cell has a **name** (label), a **value**, and a width (dragged on its edge). A cell may be typed text or **computed** (scale, sheet n / m, date of today, the project's units, the sheet's projection angle), which is shown and not typed.
- The block as a whole is moved and its width and height stretched on the sheet (snapping to the border corner by default, free when dragged). A new drawing starts from the block of the project (as company, drawn by, material and revision are shared now).
- **What everyone wants is the starting set**, not a rule: title, drawing number, company, drawn by, checked by, approved by, date, revision, material, finish, **units**, **general tolerance** (for example "±0.1 unless stated"), **projection symbol**, scale, sheet n of m, mass. ISO 7200 and ASME Y14.1 name most of these, but a shop adds its own (customer, part number, heat treat), which is the reason for the grid. Standard-ness is in the starting set and in a few computed cells, the layout is free.
- A cell can be marked **shared** (the project's, typed once for every sheet) or the sheet's own, as the four are now.
- Saved in the drawing as data (rows, cell names, values, widths, the block's place), so a change is a step (`dec_modifications_are_steps`) and the export writers (SVG, PDF, DXF) draw it from the same cells.
- Open for the owner: a **template** (save this block as the project's or the user's default for new drawings); whether a cell may span rows; whether a cell may hold a number with units (so it can be read by a bill of materials later).

## Rationale

A list of layouts is a menu that is never long enough and cannot be edited; a grid is one small mechanism that covers every company's block, and the standard boxes are a starting set. The cost is the editing interface (dragging edges, adding and removing rows and cells), which is why the AI asks before building it (rule 9).
