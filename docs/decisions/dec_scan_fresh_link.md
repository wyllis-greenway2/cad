---
id: dec_scan_fresh_link
kind: decision
status: accepted
origin: human
human_input: in_3762, in_3962
date: 2026-12-27
depends_on:
alternative_to:
---
# Video to 3D model is a page of the app, and the model it makes comes into the work

The ⋯ list (Scan Part, Video to 3D model) opens a camera page inside the app (`app/src/scanvideo/`), drawn with the app's own look. It films the empty page and then the object, sends both to the server that serves the app, and the model made there is added to the work as a mesh body (`in_3962`). The server's side (`app/scanserver.ts`) exists on the dev server and in the built copy that `BUILD=1` previews, and in no other build; it runs the processing of `prototypes/scan-fresh/fit` as a program of its own, and the app imports nothing from the prototype. The person is not asked for the paper size: the sheet's shape is measured from the empty page. The camera page has no report button of its own: faults go into what the app's Support window attaches.

## Rationale

The owner films with a phone and wants the part in the app without moving files. Processing on the server that already serves the app needs no other service. It is the trial's processing: before the app is served to others it has to be rewritten or reviewed (rule 9) and given a place to run.
