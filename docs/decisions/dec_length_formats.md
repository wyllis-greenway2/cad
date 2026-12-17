---
id: dec_length_formats
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3020, in_3021, in_3022
date: 2026-12-17
depends_on:
  - dec_settings_page: the format is a row of its Numbers section and is read through the one place the number system is converted
  - dec_feature_tolerances_decimals: the Decimals choice applies to the decimal formats; the fractional ones round to a fraction instead
  - dec_drawings: a sheet may have a format of its own, kept in the drawing and drawn on its dimensions
alternative_to:
---
# Length formats: decimal, fractional inches, feet and inches; in the model and, separately, on each drawing sheet

**The owner's questions and answer (`in_3020`, `in_3022`).** "do you think we should offer standard formats for inches or feet etc? like fractional inches rounded to the nearest 1/16 or 1/32 and formatted in fractions and with \" symbols or ' if feet? I think this would be needing for the drawings area, and maybe for the model too ... I kind of feel like we should have a display format in the drawing menu as well that would be specific format for that sheet." Approved with "yes record it that way and build it please".

**Decided.**
- **Settings, Numbers, Length format:** **Decimal** (as the number system says, at the Decimals choice), **Fractional inches** (`1 3/8"`, `3/8"`, `0"`) and **Feet and inches** (`5'-3 1/2"`, `1'-0"`; under a foot as inches only). The two with fractions round to the nearest 1/8, 1/16, 1/32 or 1/64 of an inch (**Smallest fraction**, 1/16 at first), written in lowest terms.
- **They are inch formats.** Choosing one puts the number system in inches (so a plain number typed means what the box shows); choosing millimetres puts the format back to decimal.
- **The model shows them too:** number bubbles, the History's steps, the tape and measure notes, messages. The model stays in millimetres, exactly: only what is shown changes.
- **A box that is read back is never in fractions.** A number box opened for typing or Enter shows decimal inches (as the Decimals choice already insists: a box must not be coarser than what it holds), so Enter alone cannot round a size to 1/16.
- **Typing a length reads** `1 3/8`, `1 3/8"`, `1+3/8`, `3/8"`, `5'`, `5'3`, `5'-3 1/2"`, `-2'` as well as `2in`, `20mm`, `3"`; a foot mark or a space-separated fraction is always inches, whatever the number system.
- **Each drawing sheet may have a Dimension format of its own** (Sheet section of the Drawings window): Same as Settings (at first), Millimetres, Inches (decimal), Fractional inches, Feet and inches, with its smallest fraction. It is kept in the drawing (`Drawing.style`) and is what the sheet's dimensions, in the window and in the SVG, PDF and DXF, say. The paper size is its own choice and does not follow the format.

**Not said by the owner (the AI's choices, for the owner to confirm or change).**
1. The smallest fractions offered (1/8 to 1/64) and 1/16 as the first.
2. A fractional length is not marked as rounded (no "about" sign, no exact value on hover): the model's exact size is in the Decimals box, and the tape and the dimension boxes show decimals when typed into. A mark or a hover is open.
3. The fraction is in lowest terms (`3/8`, not `6/16`), as drawings are written.
4. Messages that say a limit or a value the app sets itself (the Clearance steps, the least size of a figure) stay decimal in inches even in a fractional format: a fraction to 1/16 would hide a tenth of a millimetre.
5. Areas stay decimal (square inches), and angles are as they were.
6. Dual dimensioning (inch with millimetres in brackets) and tolerances are not built.

## Rationale

A part drawn in millimetres is made in inches or feet by many shops, and a drawing is the thing that leaves the screen: its dimensions must be written the way the people who read it write them. One writer of a length (`formatLength`) serves the model and the sheet, so the two cannot disagree about rounding. Keeping fractions out of anything that is read back is the same rule the Decimals choice already follows, for the same reason.
