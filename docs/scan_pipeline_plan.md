# Scan to CAD: the pipeline plan (`q_photo_to_cad`)

Status: **the AI's plan, `ai-unreviewed`**. Nothing of it is built unless the table of stages says so. It widens
`docs/photo_to_sketch_plan.md` (one photo of a flat part), which stays as the detail of the flat case.

## The aim

Take whatever the person has (one photo, several, a video), capture what it shows, and then, only as far as they ask, distil it into an
editable CAD body: simple shapes, shared sizes, repeats and symmetry. No special equipment required.

## Rules the whole system keeps

1. **Captures and what was measured from them are never altered.** Every inference is a layer that comes off.
2. **One pipeline.** A flat gasket is the short case of it, not a separate tool. Line art stays its own output (`dec_scan_line_art`).
3. **Large to small, then once back:** outline, features inside it, detail; then details may correct the outline.
4. **Every value says where it came from:** measured (with its error), inferred, guessed, or set by the person. Set outranks all.
5. **One judge.** A model is drawn as each frame would have seen it and compared. A simpler account is taken only if it explains the
   frames about as well, judged against their noise.
6. **Not seen is not empty.** Hidden (a hand) or never filmed says nothing about the shape.
7. **Best effort always.** A poor capture gives a rougher result that says so, not a refusal.

## What is passed along

| Thing | Holds |
|---|---|
| Capture | the photos or frames, and what the device said (lens, motion) when it did |
| Frame | a picture, where the camera was, each pixel as object, not object or hidden, and how sharp |
| Evidence | outlines, inner edges, points and surface slopes, each with its frame and confidence |
| Measured shape | curves (flat) or surface (3D) from the evidence, with gaps left open |
| Model | a tree: a body or outline, its features placed from it, **units** with their placements, relations; each value with its origin |

A **unit** is one shape that appears once or many times, moved, turned, scaled or mirrored. A circle is a unit the system knows; a flower
is one it learns from the frames. Repeats and symmetry are this one mechanism. This tree is what the dials act on, and what becomes CAD.

## The stages

| # | Stage | Takes, gives | First method | Have now | Fails when |
|---|---|---|---|---|---|
| 1 | Capture | the person to photos or video | advice: hard flat table, something printed under it, loops at 2 or 3 heights, turn object and paper together | photo upload (`platform/photo.ts`) | too few views, blur, shine |
| 2 | Pick frames | video to 100 to 200 frames | sharpest of each small turn of view | nothing | all blurred |
| 3 | Find the object | frames and a tap to masks | grow from the tap; follow by motion; cut the table away | plain-background threshold (`phototrace.mjs`) | object like its background; hands |
| 4 | Camera and scale | frames to camera positions, size | track points on the background; scale from a sheet of paper or a typed size | nothing | bare, glossy or moving background |
| 5 | Evidence | frames to outlines, edges, slopes | sub-pixel edges; silhouettes; later shading | edge tracing for one photo | low contrast, glare |
| 6 | Measured shape | evidence to curves or surface | flat: fit lines, arcs, splines. 3D: carve from silhouettes, refine from matched points | line and arc fit, splines (`linetrace.ts`) | hollows (silhouettes miss them), thin parts |
| 7 | Explain | measured shape to the model tree | fit the big form first (extrude, revolve, sweep, loft), then features, then units and symmetry, each through the judge | fixed cleanup rules; repeat prototype (`prototypes/enhance-repeats`) | two accounts fit equally: offer both |
| 8 | Adjust | tree and dials to a chosen result | **Cleanup** sets how much worse a simpler account may be; each inference can be switched off | Cleanup dial | |
| 9 | Make CAD | tree to sketches and steps | ordinary sketch, extrude, revolve, sweep, loft; relief and statues as mesh bodies (`dec_mesh_bodies`); control cage later | sketch output; mesh bodies and sculpt | a form no exact feature holds: mesh |

## Where it runs

- **Experiments:** all on one computer, from uploaded files.
- **Product:** the phone coaches and picks frames; a server does stages 3 to 7; the app shows the tree and does 8 and 9, as routes do
  (`dec_routes_server_side`). One flat photo may stay wholly in the browser, as Scan part does now. There is no server in this repository
  yet. Frames show people's homes: say what is sent, delete it unless they keep it.

## Build order

Each step ends with something to look at. The next starts when the owner says so. Code is tried in `prototypes/` first.

| Step | What | Done when |
|---|---|---|
| A | **Scored test set:** made-up parts of known shape rendered with blur, shadow, glare and tilt, and real photos with caliper sizes, some never tuned on | one command reports size error, false snaps, missed snaps, open outlines, for today's tracer |
| B | **Camera trial** (the biggest unknown, so early): a real phone video of an object on a table to camera positions and a rough surface | we know whether free capture works, how long it takes, and what the advice must say |
| C | **Flat parts on the new tree and judge** (stages 6 to 9, one photo) | beats today's tracer on A, with no rule made for one example |
| D | **Units:** repeats and symmetry on flat things and panels, to clean outlines | the carved panel gives a flower that can be cut; made-up panels score no false symmetry |
| E | **Solids from video:** a mug as a revolve and a swept handle | an editable exact body with sizes near the calipers' |
| F | **Relief:** depth for a panel, from extra angles or side light | a height that is marked measured or guessed, and is right which way round |
| G | **Organic forms:** mesh body from video | a statue or figure opens as a mesh body |
| H | **Phone and server, live coaching** | a stranger scans a part without instructions |

A and B can go side by side. The test set is run when the owner asks, like other tests.

## Risks

- **Camera positions from casual video** may fail on plain tables and shiny things. B settles it before much is built on it.
- **Shiny, clear and plain black objects** will scan badly by any photo method. Say so to the person.
- **Depth from one photo is a guess.**
- **Fitting features to a 3D surface (stage 7)** is the hardest part to make general. A form that does not fit stays a mesh.
- **Fine dimensions** from a phone will be rough; how rough is unknown until A and B.
- **Outside code and models.** Candidates from the AI's memory, **licences not yet read** (rule 10): COLMAP for camera positions (some of
  its parts have stricter terms), Segment Anything for masks, a small depth model. OpenMVS is AGPL, so it is out.

## For the owner to decide

1. May the scanner use pretrained models, and third-party code for camera positions? (The AI suggests yes, licences permitting.)
2. After A and B, flat things first (C, D) or solids first (E)? (The AI suggests flat.)
3. Which three real objects should stand for the goal? (The AI suggests a gasket, the carved panel and a mug.)
