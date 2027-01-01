---
id: dec_scan_reopen
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4066, in_4232, in_4234
date: 2026-12-31
depends_on:
  - dec_scan_menu: the scans this opens again are the ones that screen offers
---
# A scan can be opened again from History

The person asked for scans that can be edited afterwards as gears are (`in_4040`) and approved this first step (`in_4066`), starting with Image to 3D impression.

- The part added is the same mesh step as before; the step also keeps the scan (the photo and every setting).
- A pencil on its History row opens the scan again. Done replaces that step's mesh; Cancel, or Done with nothing changed, leaves it.
- A new, unfinished panel is set aside meanwhile.

The AI's choices: keeping the photo in the project (a shared project file then holds the picture); not keeping the depth, so it is read again on each opening; no new kind of step.

Cross Impression (Views to 3D model) opens again the same way, with all its pictures (the overnight plan, the AI's work, not reviewed).

**Your scans** (under the cards on the Scan Part screen): every Sketch, Impression and Cross Impression is also kept in the browser (IndexedDB), apart from any project. **No work is lost (`in_4234`, the owner):** each makes its entry without Done. The scan in hand is kept a moment after each change, and at once when its window is shut or cancelled, another picture is taken, or the page is hidden (`createScanKeeper`).
Choosing one opens it; Done adds a part to whatever project is open. Removing asks once. The owner said scans are their own thing; the rest of this paragraph is the AI's.

Sketch opens again only from Your scans, where Make sketch draws a new one: replacing a sketch that may already be extruded could break the model.

Not covered: scans made before this; Full Model; keeping the list anywhere but this browser.

## Rationale

The person wants to go back into a scan and change it without starting over.
