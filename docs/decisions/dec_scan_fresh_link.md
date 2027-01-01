---
id: dec_scan_fresh_link
kind: decision
status: accepted
origin: human
human_input: in_3762, in_3963, in_3971, in_3975, in_3979, in_4107, in_4108, in_4112, in_4116, in_4118, in_4122, in_4130, in_4144, in_4150
date: 2026-12-27
depends_on:
alternative_to:
---
# Video to 3D model is a page of the app, and the model it makes comes into the work

The ⋯ list (Scan Part, Video to 3D model) opens a camera page inside the app (`app/src/scanvideo/`), drawn with the app's own look. It films the empty page and then the object, sends both to the server that serves the app, and the model made there is added to the work as a mesh body (`in_3963`). The server's side (`app/scanserver.ts`) exists on the dev server and in the built copy that `BUILD=1` previews, and in no other build; it runs the processing of `prototypes/scan-fresh/fit` as a program of its own, and the app imports nothing from the prototype. It opens on the list of the scans the server keeps: how each is being made, add it, try it again, or start a new one (`in_3971`). A new one has two named steps, the board and the object; a short tutorial with moving pictures stands before each until it is dismissed, and "?" brings it back; small helpers (turn, up, down, light, steady, sharp) stay. The controls are the app's own. A sheet with markings can be saved to print. The person is not asked for the paper size unless the page is neither A4 nor Letter, and then only for its long side, which sets the real size: the sheet's shape is measured from the empty page. The camera page has no report button of its own: faults go into what the app's Support window attaches.

The object's video is sent while it is filmed and the page is found in it as it arrives, and the rough model made on the way is shown turning in the list before the final one is ready (`in_3975`).

It is a tool of the app, not a page over it (`in_3979`): the list and the preparing stand in the left window beside the world view, where a rough or finished scan is shown before it is added; the camera's picture lies where a drawing's sheet does, under every button and window. This replaces the small turning picture in the list.

**Cleanup, then CAD (`in_4107`, `in_4108`, the person):** for now the work is the object on the paper: a good body first, Impression detail later. Two stages. **Mesh cleanup** keeps close to the scanned surface and perfects only what the surface itself says (flat, round, smooth); no shape is assumed, so no flat base by rule. **Turn into a CAD model** is a separate, different cleanup. Controls, defaults and method are not decided.

**Mesh cleanup, built (`in_4112`).** A finished scan opens on a cleanup panel before it is added: **Stay within** (how far any point may move from the scan; set from its noise, about 1 mm), **Smooth**, **Flat faces**, **Make round**, **Show raw**, **Colour what was changed**. It is worked from the scan each time (`scanvideo/compiler/clean.ts`), on a thread. The method and every number in it are the AI's, not reviewed. Flat and round are taken only where the surface is very nearly so.

**After the first use (`in_4116`).** **Stay within** is a share of the object's largest length (0 to 4%, the millimetres said beside it), starting from the scan's noise. Flat and round parts are shown in the selection's teal over the body's own look. Fixed, the AI's: a higher setting now also smooths wider lumps, and no longer switches Make round off.

**The cleanup uses Sculpt's Smooth form (`in_4118`).** It goes over the whole body, reaching further for a larger one; ridges are made crisp only where a flat face meets them; rounding is blended in widely; **Stay within** starts at 2% or more. The choice among the tools and every number are the AI's, from renders of one mug scan and four test shapes.

**The cleanup is generic (`in_4122`, the person: it works on any shape, round parts are an extra where they are detected, the other parts are cleaned too, and the limit is adjustable and reported).** This replaces the Smooth form of `in_4118`. Built, the method and every number the AI's: `compiler/fair.ts` finds the surface nearest the scan that bends most evenly (bumps narrower than **Smooth bumps up to** go), smooths a thin part over less, holds flat faces flat with sharp borders; Make round runs after it. **Stay within** is in millimetres, 0 to 10 (more for a large object), and the panel says how far points moved and what share is held at the limit.

**Edges drawn clean (`in_4130`, the person asked for a way to clean the ragged edges of the top and base).** Built, the method and every number the AI's (`compiler/edges.ts`): the border of each flat face is made a circle where it all but is one, straight between its corners where it all but is straight, and evenly curving otherwise. The walls ease into the drawn border gradually (`in_4136`, the person saw a line left on the wall under the rim): the shift fades with the distance from the border, over 8 mm or more, instead of stopping after a few rows of triangles.

**Stress test on filmed parts of known shape (`in_4144`, `in_4150`, the person: test widely and fix what is found; true size and shape first; when it cannot be good, say so).** The films and scores are `prototypes/scan-stress`. Changed in the processing, the method and every number the AI's: the sheet's shape and the lens are read from the page's right angles (a fixed lens guess read A4 as 1.36 and put cameras 25 mm off); the sheet is found under tinted light; the empty page's print says what is bare and what is covered, which the edge step uses; a sheet whose print is too small or noisy is placed by its corners; the final carve is stricter, keeps the black frame padding out and trims the top less; tall parts keep their height. A film in which the sheet cannot be found now ends with a sentence saying what to change. **Not solved:** hollows seen only from above are filled in; parts thinner than about 5 mm may be lost; white paper on a white table.

## Rationale

The owner films with a phone and wants the part in the app without moving files. Processing on the server that already serves the app needs no other service. It is the trial's processing: before the app is served to others it has to be rewritten or reviewed (rule 9) and given a place to run.
