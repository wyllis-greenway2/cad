# What the CAD modeler alone needs to be ready for production

The AI's proposal (`in_1853`), not a decision. It is about **the modeler in `next/` only**. The accounts, subscriptions, server storage and the generic platform come later (`in_1853`; the plan for them is `docs/business/launch_plan.md`, `dec_platform_generic`). Read from `gap_audit.md`, `roadmap.md`, `docs/licenses.md` and `next/src`; nothing was run. "Ready" here means: a hobbyist (`dec_mvp_no_routes`, the believed first customer, `q_first_customer_and_route`) can make a real part, never loses it, and can take it out; and we could put it in front of 20 to 50 people. It does not mean finished.

## What "production" means before the platform exists

The modeler can ship alone as a **static web app that saves to a file on the person's computer** (the `cad-document` file, `next/src/engine/document.ts`), with browser storage only as a safety copy. That is a real **closed beta**, and it is what the human wants: real users, real numbers (`in_1853`). It departs from `dec_server_is_home` (the server is the home) for the beta only, and the app must **say plainly that the file on the person's disk is the home until accounts exist**. Nothing the platform adds later should need the editor to change, which is the job of section H.

## A. Enough of the modeling (the cut line is the human's call)

`gap_audit.md` lists 12 missing abilities, 4 partial, 2 only in the engine. My proposed tiers for a hobbyist (3D printing, robotics, enclosures, brackets, wheels, gears-by-hand):

- **Must (a common part cannot be made without it):** hole; hollow (shell); revolve; mirror and pattern of a body; boolean as a tool (add, subtract, intersect); the relations **equal** and **concentric**, and the **polygon**; **named parameters** (`dec_named_parameters`: this is what "parametric" means to a user, and a sketch of a bracket whose size lives in one number is the pitch); **edit an earlier step** (`dec_insert_step`, `dec_history_navigation`: the engine side is not yet read); **measuring** and a **bodies list**.
- **Should (soon after launch is fine):** sweep and loft (engine step kinds exist; they need pick types for a path and a profile list); sketch offset, mirror and repeat; spline; scale; select similar; looks (solid, see-through); cross section.
- **Later:** variable fillet and two distances, direct shape edit, the cut tool, groups, touch drawing. Touch is only partly there (`gesture.ts`); a tablet user will find it rough, which the launch can say.

The way to build the Must group is `dec_operation_packaging` (provisional, waiting for the human): an operation is a table entry, not a new controller. The first slice, hollow and a two-distance chamfer, tests it. **Approve it or change it first**; it decides how fast the rest goes.

## B. It must not lose or corrupt work (the heart of "production")

1. **A save and an open that never corrupt:** canonical text, one step a line (done); add a write-then-rename or a checksum, and an open that says in words what is wrong (the open checks are said to exist; verify they never throw a blank page).
2. **Autosave and crash recovery:** `next/` has no autosave of the document (only a render setting is kept in browser storage). A closed tab, a kernel crash or a power loss must bring the work back on the next visit. This is the single most important missing piece for the beta.
3. **File versions:** `cad-document` is version 1. **Before a single file is in the wild, write the rule:** every later change must open every earlier file, with a fixture file for each version and a test that opens them. Cheap now, painful later. The migration code is the one place the human should expect to keep for years.
4. **Stable references** (`dec_stable_references`, accepted): the roadmap says names are still positions, and edges are found by position. In a parametric model, **editing an early step is what breaks later steps**; this is where users will meet "my fillet disappeared". The repair path (`dec_stable_reference_mechanism`, and the reference repair row in `dec_work_placement`) is how a failure becomes a suggestion instead of a dead end. I could not tell from the files how much of it is built; it needs a read, then a test with a real edit-the-first-step case. It is the likeliest large item.
5. **Failure is a message, never a blank screen:** a rebuild that fails shows which step and why, in words, and the last good state stays (the engine host already sits behind a worker; check a worker that dies is restarted and the work kept).
6. **The size limit** (`absurd` in `engine/kernel/kernel.ts` refuses a part past about 10 m; the roadmap asks the human to decide the limit and say it in the message).
7. **Undo and redo that never lose the present** (built; check it with autosave and the file).

## C. Taking files in and out (the file-rescue pitch and the way out)

- **There:** STEP (named products, no colour, schema choice), STL, 3MF, OBJ, BREP, SVG, DXF, FreeCAD `.FCStd`, IGES (on a rebuilt kernel), file sniffing, mesh repair and reduce (`dec_exchange_gaps`, the old prototype; **check that all of it exists in `next/` and not only in `app/`**: the gap audit covers modeling, not the file menu's reach).
- **Not proven:** `.FCStd` was only checked against a layout built from the wiki, not a file FreeCAD wrote (the human was asked to try one); IGES depends on a 25 MB kernel build made on the human's machine.
- **Import doctor** (`dec_import_doctor`, accepted): the pitch rests on it, so it is a launch item, even in its first form (says what is wrong with a file and fixes the common faults).
- **Export must always work, even at the end of a trial** (`prin_work_never_hostage`): the exits stay in the browser (`dec_server_is_home` rule 6).

## D. Speed and size in the real world

- **First load.** The kernel's WebAssembly is **25 MB** (`app/vendor/occt/`). Served with compression it is far smaller, but a first visit is the first impression: it needs a progress screen, a cache that keeps it (so the second visit is instant) and a measured load time on an ordinary phone and laptop. A person who waits 30 seconds on a first visit does not return.
- **The render ladder** (`dec_render_ladder`, provisional): steps 2 to 4 are built, and the measurements were made **with no GPU**, ratios only (`render_measurements.md`). A real GPU, a real mid-range laptop and one phone must be measured before a frame budget is claimed.
- **Memory:** a very large import should say no kindly rather than kill the tab (the render measurements saw a whole-scene mesh fail at 5,000 parts).

## E. The shell around the editor

- **A Licenses screen** (none exists in `next/`; `docs/licenses.md` says to ship one; OpenCASCADE's notice and the LGPL care apply): required, small.
- **First run:** an empty page is hostile to someone who has never used CAD. A sample part that opens with its steps visible, three short hints, a "make a box" path, and a help page. This is the cheapest thing that changes whether the first 50 people understand what they have.
- **Keys:** none exist (`in_131`: "to be chosen later"). Decide a small set (undo, redo, delete, tool letters or none) before launch, since people will press them.
- **About and version, a send-feedback link, units and settings** that persist.
- **Error and use reporting:** a crash report with no document content (privacy: `prin_work_never_hostage` and the privacy page), and an opt-in count of the few events that answer `q_first_customer_and_route` (which tools are used, where people quit).
- **Touch and small screens:** say what is supported at launch (a laptop or desktop with a mouse is the honest answer), and let a tablet open and view.

## F. Real checks that no session has done (the unknowns)

The tests so far run in **Chromium only, on a machine with no GPU** (`in_1774`, `in_1786`, `in_1788`). Before the beta:

1. **Browsers:** Chrome, Edge, Firefox and Safari (desktop), and Safari on an iPad. Each differs on WebGL2 limits, WebAssembly memory, workers and file save. Safari is the likeliest to break and has the most hobbyists on Macs. Decide the supported list and say it on the page.
2. **Real files:** an STL from Printables, a STEP from a vendor, an IGES, a FreeCAD file; ten each, the human's, not made by us.
3. **A real person's first hour:** five hobbyists, no help, recorded. It finds what no test does.
4. **A soak:** a long session of editing, undo, save, reopen, with the worker's memory watched.
5. **The tests** are scaffolding (`in_1614`); what must survive is the list in `artifacts_to_preserve.md`. A testing session before each release, run by the human's request only.

## G. Packaging and release

A static build on a CDN with long caching for the kernel and short for the page; versioned releases and a one-step roll back; a page that explains what the beta is and is not; a domain and an address for support; a security header set (no third-party scripts, so the document never leaves the machine). The beta needs no server beyond static hosting plus an error and event endpoint.

## H. The seams, so the platform can be added later without touching the editor

Five small things, all cheap now and costly later (`dec_modules_model`, `dec_platform_generic`, `roadmap.md` "Hooks in `next/`"):

1. **One document store interface** (`open`, `save`, `list`, `delete`) behind the file menu. Today it has two implementations, a file on disk and the browser's safety copy; a server store is a third later. The `cad-document` carries a document id and the app's name and schema version.
2. **One "is this allowed?" function**, taking a feature name and returning true for now. No tool tests a plan's name.
3. **A metering hook** that counts a server-able job and is off for now.
4. **An account slot** in the menu (empty today).
5. **Heavy work behind the host interface** (the kernel host already has a node and a web side; a server host is a third that speaks the same messages), so a large import can move to a server without the editor knowing (`inv_kernel_boundary`, `dec_work_placement`).

## Suggested order

1. Human: the cut line (A), and the packaging decision (`dec_operation_packaging`).
2. B2, B3, B1 (autosave, the version rule, safe save): small, and they protect everything built after.
3. B4 and the stable-reference read, with the edit-the-first-step test: the biggest unknown; do it early so the answer is known.
4. The Must operations (A), a few at a time through the packaging gate.
5. C and E: import doctor, Licenses, first run, keys.
6. D and F: the real-GPU, real-browser and real-file checks, then five first-hour sessions.
7. H and G, then a closed beta of 20 to 50 on local files.

I cannot give honest days: the packaging gate's first slice is what gives the rate for A, and the stable-reference read is what sizes B4. After those two, the rest can be sized.
