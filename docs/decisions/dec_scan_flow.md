---
id: dec_scan_flow
kind: decision
status: accepted
origin: human
human_input: in_4199
date: 2027-01-01
depends_on:
  - dec_scan_fresh_link: these are the screens of that scan; another way of scanning needs other screens
alternative_to:
---
# The video scan's way through: its own view, a sheet that is checked, then the object

The video scan opens in the camera's view (full screen where the browser allows), not in the left window: Back where the History icon stands,
"?" where XYZ stands, no XYZ or Normal to. The first page shows the three steps with a moving picture (print the sheet, place the object, turn
the sheet); the sheet's page saves it and leads to how to make one by hand; the camera outlines the sheet and its marks and says whether it is
good enough; then the object is put down and filmed. No page size is asked for. A finished scan's picture in the list is its model.

Added by the AI and **not reviewed by the owner**: "Scan anyway" after 8 s without a good sheet (so that a scan is never blocked, `dec_scan_feedback`);
the sheet offered in A4 and Letter only (the real size is read from those); the make-your-own page asks for a light, four-cornered sheet, because the
processing finds no other surface; a straight-down view is asked for at the end of filming; the detector's thresholds (`compiler/findsheet.ts`), set
without a real camera; the wording and translations.

## Rationale

The owner's direction after using it on the phone (`in_4199`).

**Moving guidance on the real sheet (`in_4205`).** While the object is filmed, the sheet is looked for in the live picture and a finger dragging a
ring is drawn lying on it (`ui/turncue.ts`), on the page only, never in the recorded film. The AI's: when it shows (at the start, and when a turn
is wanted), the look of it, and the ring at the foot of the picture where the sheet is not seen.
