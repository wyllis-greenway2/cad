# Video to 3D model (`dec_scan_fresh_link`)

The camera page of the app: it films an empty marked page, then the object on it, sends the two videos to the server that serves the app and brings the model made there into the work. All of it is in this folder; `main.ts` calls `createScanVideo` and nothing else.

- `compiler/turn.ts`: how far the card turned between two pictures. `compiler/coverage.ts`: the dome's cells and what to tell the person. `compiler/sheet.ts`: the printable sheet.
- `platform/capture.ts`: camera, tilt, recording, and the talk with the server.
- `compiler/clean.ts`, `compiler/fair.ts` and `compiler/edges.ts`: the cleanup of a finished scan (flat faces, round parts; the smoothing for any shape; the flat faces' borders drawn clean), run on `worker.ts` by `thread.ts`.
- `compiler/stl.ts`: a made model, for looking at. `ui/capturepage.ts`: the left window and the camera view, made as the app's other tools are. `ui/coach.ts`: its moving pictures.
- The server's side is `app/scanserver.ts`; it runs the processing of `prototypes/scan-fresh/fit` as a program of its own (nothing of it is imported).

To take it out: delete this folder and `app/scanserver.ts`, the lines of `main.ts` and `vite.config.ts` that name them, and `scanvideo` in `tools/check_layers.py`.

Videos filmed beforehand can be given instead (`dec_scan_upload`): the empty page's and the object's, under **Upload videos**.
