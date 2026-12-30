# Guided phone capture (moved into the app)

The capture page that was tried here is now part of the app, `app/src/scanvideo/` (⋯ → Scan Part → Video to 3D model), with its server's side in `app/scanserver.ts` (`dec_scan_fresh_link`). The git history holds the trial's page.

This folder keeps only `captures/`: what phones send (videos and a `report.json` of what the camera page did), one folder per scan, with the processing's work and `work/model.stl` beside them. Not kept in git.

Learned here: record the camera's own track at a low frame rate (drawing it through a canvas gave 4 pictures a second); do not pause the recording (the page is lost across each gap); say the step and fill a dome, so that no one has to count passes.
