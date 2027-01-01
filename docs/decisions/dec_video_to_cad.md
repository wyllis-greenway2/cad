---
id: dec_video_to_cad
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_4153, in_4177, in_4180, in_4195, in_4203
date: 2027-01-01
depends_on:
  - dec_mesh_to_cad: its recipes are shown as rows of Make CAD and built by Make CAD's own code; a change to the recipe or the panel changes this
  - dec_scan_fresh_link: it reads that scanner's cutouts and camera places and is started by its server; a change to what the scanner writes changes this
alternative_to:
---
# Video to CAD: recipes read from the video's outlines, offered as rows of Make CAD

**Stages 2 and 3 built (`in_4203`), not run: the server starts the program and Make CAD shows its rows.** **Stage 1 built (`in_4195`), check A passed: `app/scancad/`, the program alone; nothing starts it yet.** The build plan is `docs/video_to_cad_plan.md`; this entry holds what is decided.

After a video scan's mesh is made, a second program reads the same cutouts and camera places and writes up to two
recipes for the part, one turned and one pulled. Make CAD shows them as "From the video" rows beside the rows read
from the mesh. No new tool, no ring item.

**Approved by the owner (`in_4180`), as the plan's six defaults:**
1. `app/scanserver.ts` and `app/src/scanvideo/start.ts` may be changed for this (about 25 lines and 1 line), by the builder, after telling the scanner's session.
2. The Python lives in `app/scancad/`, rewritten from `prototypes/video-cad/` with review, run as a program of its own.
3. The person picks turned or pulled: both rows are shown with how well each lies on the cutouts, the better first.
4. The scanner's world being large (1.25 % then, 0.54 % measured again, `in_4181`) is corrected here, from the sheet's edges.
5. The cutouts are not taken in by 0.4 pixel until real scans are measured.
6. Hollows and holes the cutouts do not show are not invented; the row says the inside is a guess.

**The AI's own, not reviewed:** everything else in the plan (file layout, the `/cad` answer, placing, order of rows, the checks and their pass numbers).

**Known limits:** every number comes from rendered videos, one per part; a part that is neither turned nor pulled still gets rows (the mug reads as a solid pulled part).

## Rationale

Asked in `in_4153` (CAD made directly from what the video scan sees). On twelve rendered videos with a known true part, measured again on the later scanner (`in_4181`), the recipes stand 0.4 to 0.8 mm from it where the scanner's mesh stands 0.6 to 3.3 mm (`prototypes/video-cad/README.md`). Joining Make CAD keeps one place where a scan becomes a CAD part.
