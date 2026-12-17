---
id: dec_dimension_tolerance
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3034, in_3036, in_3038
date: 2026-12-17
depends_on:
  - dec_drawings: a tolerance is a mark on a dimension of a sheet, kept in the drawing
  - dec_length_formats: it is written in the sheet's number system and format
alternative_to:
---
# Tolerances on drawings: a general tolerance cell, and one written beside a dimension

**The owner (`in_3034`, `in_3036`, `in_3038`).** Tolerances are a display value, not something in the exact kernel; the title block already has a General tolerance cell ("there is already a tolerance field box you can put in the data boxes"): that stands (the AI had said there was none: wrong, it is in the starting grid of `titlegrid.ts`). "okay lets build 9 and 12".

**Decided.**
- **General tolerance** stays the title block's text cell.
- **A dimension's own tolerance** (`Dimension.tol`, millimetres): select a dimension on the sheet, right click, **Tolerance**: none, ± (four sizes, in the sheet's units), + only, or − only. Written beside the measure: `16.03 mm ±0.1` or `+0.2/−0.1`; the exports have it as they have the dimension.
- **Display only:** it changes nothing of the model, the kernel or the constraints.
- **Not said by the owner (the AI's choice):** the sizes offered. **Not built:** typing any tolerance, limits written as two numbers, fits (H7/g6), and a tolerance of an angle.

## Rationale
The general cell covers the common case; a number beside one measure is how other programs write the exception.
