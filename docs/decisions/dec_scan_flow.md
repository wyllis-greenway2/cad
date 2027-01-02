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

**A scan's own window (`in_4206`).** After filming or sending, the scan opens in the left window beside the world view, with the app's wait sign while
it is made, the rough model when there is one, then the finished model and its cleanup. "Back to scans" gives the list, newest first, where a tap on
a row opens that scan again. The AI's: before there is a model the work stays in the world view; the list's "Show" and "Clean up" buttons are gone.

**The camera's screen (`in_4211`).** No "Step 1 of 2" label. What is said is the app's white message pill. Light, steady and sharp are icons beside
Finish that open to their word and turn amber or red, with a message. The dome has a larger face on top for the view straight down, filled like the
others, with the arrows leading there. The AI's: the icons, the thresholds between amber and red, how long a warning stays, two pictures to fill
the top.

**The list (`in_4214`).** A row is the thumbnail, the name and, while the model is made, a progress bar; the whole row opens the scan. The name is
changed as a body's is in the History menu (double click or tap) and is kept by the server.

**Filming, further (`in_4217`).** The dome and the height arrows point to the real up however the phone is held. The turn is asked for as "Keep
rotating the sheet and part." The dome's top face is a little smaller. Restart, while the object is filmed, asks once, keeps the empty sheet's film
and goes back to putting the object down. The AI's: the screen's direction is held while filming where the browser allows; the lowest height counts
up to 38 degrees (was 30); the turn is judged with more tolerance for the far marks of a low view.
