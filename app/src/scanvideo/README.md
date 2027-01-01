# Video to 3D model (`dec_scan_fresh_link`)

The camera page of the app: it films an empty marked page, then the object on it, sends the two videos to the server that serves the app and brings the model made there into the work. All of it is in this folder; `main.ts` calls `createScanVideo` and nothing else.

- The way through (`dec_scan_flow`): the first page, the sheet's pages, the camera looking for a sheet, the empty sheet's film, the object put down, the object's film.
- `ui/turncue.ts`: the finger that turns the sheet, drawn where the sheet is seen while the object is filmed.
- `compiler/findsheet.ts`: is a sheet in the camera's picture, and has it marks enough. `compiler/modelpicture.ts`: a scan's picture in the list, from its model.
- `compiler/turn.ts`: how far the card turned between two pictures. `compiler/coverage.ts`: the dome's cells and what to tell the person. `compiler/sheet.ts`: the printable sheet.
- `platform/capture.ts`: camera, tilt, recording, and the talk with the server.
- `compiler/clean.ts`, `compiler/fair.ts` and `compiler/edges.ts`: the cleanup of a finished scan (flat faces, round parts; the smoothing for any shape; the flat faces' borders drawn clean), run on `worker.ts` by `thread.ts`.
- `compiler/stl.ts`: a made model, for looking at. `ui/capturepage.ts`: the left window and the camera view, made as the app's other tools are. `ui/coach.ts`: its moving pictures.
- The server's side is `app/scanserver.ts`; it runs the processing of `prototypes/scan-fresh/fit` as a program of its own (nothing of it is imported).

To take it out: delete this folder and `app/scanserver.ts`, the lines of `main.ts` and `vite.config.ts` that name them, and `scanvideo` in `tools/check_layers.py`.

**What could be better.** The processing writes codes to `work/notes.json` (`{"notes": ["dark", ...]}`, most important first) and, from the empty page's video alone (`fit/notes.py bare`, run as it arrives), `work/notes_bare.json`. `start.ts` has the one sentence for each code. The empty page's advice is shown while the object is put down; a finished scan shows its own in the list and the cleanup window, with a warning for `rough` and `fallback`; a failed scan shows its own in the list. Nothing waits for or is blocked by any of it.

Videos filmed beforehand can be given instead (`dec_scan_upload`): the empty page's and the object's, under **Upload videos**.
