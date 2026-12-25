---
id: dec_progressive_open
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1001, in_1002, in_1058, in_3096, in_3097, in_3101, in_3104, in_3106, in_3488
date: 2026-11-18
depends_on:
  - dec_per_body_checks: bodies are kept and described one at a time by their own solid; a model made in pieces uses that, and the history and answers it leaves are the ones that decision bounds
  - dec_gear_standin: a ghost of what is being made, drawn from the commands alone, is that decision's idea; here for every part of a model of many parts apart
  - dec_open_and_survive: opening derives the scene quickly and keeps the last picture; this adds the pieces
  - dec_gear_speed: the 60 second limit and the thread's restart are its rules; each answer of a model made in pieces is a sign that the job is alive
---
# A model of many parts apart is made in pieces, nearest the eye first, with a box for each part not made yet

**Approved (`in_1001`, `in_1002`):** the smallest slice of Phase 1 of `q_progressive_load`.

**The class.** A graph is made in pieces only when it has at least 24 **parts** (a push of a sketch of its own into a body of its own: `extrude`, mode `new`, the first `add`, with its holes; a plain polygon or circle sketch with a frame and a number for its depth) in the chain the graph makes, and **no other kind of step than those that change one such part by what they name** (`in_1058`): a **fillet or chamfer** (`edgeMod`: its edges' faces are named by the step that made them, `x_s_002:end|..`, a step that made a rounded face is followed to the part it changed; an edge without a name by where it is, in the part whose box holds it; edges that go together are not cut), a **hole** (a push that cuts, `cut` or `cutOrAdd`: in the parts its tool's box meets; one that meets none may add a body and is not cut) and a **move along an axis or by a vector** of the body it names (the part's box is taken where it began and where it ends). Anything else in it (a revolve, a loft, a sweep, a turn, a scale, a gear, a pattern, a draft or a sibling figure) means **the whole graph is made whole, as it always was** (`compiler/kernel/pieces.ts` `analyse`, `planPieces`, `ghostsOf`). The independence is what `prototypes/progressive` has shown (groups built alone and in other orders give the same bodies, volumes, boxes and face names; the page-side attribution rule it measured is the one used here, and its one gap, a body moved through another's place, is covered by the swept box).

**The plan.** The parts' boxes are worked out from the sketches and depths alone (the ghosts, where a part ends after its moves); parts whose boxes meet (0.5 mm; a moved part's box is where it began and ends) and parts that one step ties (a hole in two, a fillet's faces) are one piece, built together with the steps that change them, in their order; the pieces are put nearest the eye first (the eye is the camera's place, `engine.eye`, set every frame; it is not part of the question, so the same answer is kept whichever it was).

**In the kernel's thread** (`kernel-pieces.ts`, `kernel-worker.ts`): each piece is made alone (a graph of its own steps), **the first part at once and then an answer of the parts so far** every 200 ms or a fifth of the time spent, whichever is more (`partial: { done, total }`); the answers of the pieces are put together (`compiler/kernel/merge.ts` `mergeAnswers`: the vertices and triangles one after the other with the faces' and corners' numbers moved on, each face and edge saying which body it is of, the volumes added, the boxes joined; its own copy of every buffer, since a sent answer gives its buffers away) and the whole answer is the same as the whole graph's (`test/pieces.test.ts`). The worker lets messages in between answers, and **a newer question stops the job** (`{ cancel: id }`, answered `cancelled`): the parts made stay on the screen and the new question is posted.

**In the page** (`kernel-async.ts`, `interaction/standin.ts`, `ui/view.ts`, `interaction/frame.ts`): an answer so far is the picture at once (`stale` stays set until the last); each answer so far starts the 60 s limit again (a model of more than a minute of pieces is not stopped while they come); **a box is drawn for every part not made yet, from the scene's steps alone, as one mesh**, and goes as its body is made; the working sign says **"Building N of M parts…"**.

**Measured** (the built app in headless Chromium, parts apart, `prototypes/progressive-load/browser.cjs`): 100 parts: boxes drawn after 0.66 s, all parts after 1.9 s (3.6 s before); 300 parts: boxes 1.3 s, all parts **4.4 s (12.9 to 17.5 s before)**; 1000 parts: boxes 4.8 s, all parts **14.6 s (past the 60 s limit before)**; the longest the page was away from a 25 ms timer 0.5 s at 300 parts, 1.4 s at 1000; an edit made half way through 300 parts stopped the job, the edit was made and the 300 parts were there 1.9 s later with the edited depth. **The time to the boxes is the page's own replay of the commands** (0.8 s for 300 parts, 4.1 s for 1000), not the kernel.

**Tests:** `pieces.test.ts` (the plan, the pieces' bodies and volumes, the answers put together, buffers), `kernelpieces.test.ts` (the order, the first part at once, stopping, the page's handling of an answer so far, a newer question, the limit restarted), `pieceghosts.test.ts` (the boxes, the working sign).

**Not done (and why):** the replay in slices, and the replay is not yet sliced between frames (`transformFigure` and `movePart` now take the quick replay of `dec_open_and_survive`, found equal to the slow one over every fixture at every 3 commands; `deleteParts` inside a batch gave other scenes in a fixture, so it and the other commands still take the slow way); turns and scales (the box of a part turned is not a translation of its box); revolves, lofts, sweeps and gears as parts; parts that touch (one piece: a long chain is made as one); parts with fillets, holes, moves, gears and other kinds (the table `docs/progressive-levels.md` and the harness say what has to be known about each first); picking a ghost; the memory over thousands of pieces (the answers are kept as made until the last); the page taking in each answer so far costs the page about as much as a frame (not separated).

## Pieces with fillets, holes and moves (`in_1058`)

An assembly made with the app's own operations (every third part rounded, every fifth with a hole, two moved along the row): in the kernel, Node, **60 parts 1.45 s whole against 0.73 s in pieces, 120 parts 4.2 against 1.6 s, 250 parts 28.2 against 4.3 s (6.6 times)**; in the built app **120 parts all made 4.8 s after the call, 250 parts 14.0 s** (the kernel's thread alone is 4.3 s of that: the page's replay of 361 steps with moves takes 4 s, since a history with a move in it takes the slow way of `dec_open_and_survive`). The answers put together equal the whole's (bodies, volumes, boxes, face names, faces, triangles), and a move that brings a part onto its neighbour makes them one piece (`test/pieces.test.ts`). The boxes before the replay (`ghostsFromProject`) now allow fillets and holes in the saved text (they do not change where a part stands); a project with a move in it has its boxes after the replay.

## Boxes before the replay (`in_1058`)

A project opened from a file (the Open row, Restore session) is read for its parts **before** its commands are replayed: `compiler/projectghosts.ts` `ghostsFromProject` (the saved text in, a box for each part out, in 6 ms for 300 parts and 22 ms for 1000, nothing derived or solved); the boxes are set as the view's ghosts, **one frame is painted**, and then the commands are replayed (`main.ts` `openProjectText`), which takes 0.6 s for 300 parts and 3.4 s for 1000 and freezes the page while it does; `adopt` puts the scene's own ghosts in their place. Only for a project of at least 24 pushes of sketches on the base plane with nothing else in it (a move, a delete, a fillet, a sketch on another plane, an arc or a spline side: no boxes, since they could be wrong). Checked in the built app with the browser's own screencast: **a frame with the boxes was on the screen 121 ms after the call to open a 1000 part project; the replay then held the page 3.4 s**; the boxes are the scene's later ghosts part by part (`test/projectghosts.test.ts`). **Not done:** the replay itself in slices between frames, so that the page also answers the person while it is replayed.

## Rationale

The measured cost of a model of many parts was the square of the parts (the chain of steps made onto the one before), the time to a first picture the whole of that, and the limit of the kernel's 60 seconds; a model made piece by piece costs a line, shows what is made as it goes and ghosts for the rest, and a question that overtakes it stops it. The class is the one the tests have shown to be independent; everything else is untouched.

## The view stays live while a project is loaded (`in_3096`, `in_3097`)

The owner's rule: the world view does not freeze while a large model loads; the person can look about while preview boxes fill with parts. Built toward it:
- **The sign is drawn before the work** (opening and importing): a wait asked for on a busy thread was never painted.
- **A project is read in slices** of about 30 ms (`replaySteps`), the page drawn between. While it is read the person may look about and change nothing (`interaction/loading.ts` `WHILE_READING`): the model on the page is still the one being left.
- **Boxes come from the file**: a project is kept and saved with the box of each body shown (`boxes`), so any project saved from now on has its preview, whatever it is made of. They stand until the kernel has answered. An older file of plain parts still has them from its commands.

**Not done:** filling in part by part for hand-made models (their pushes carry no `new`, so they are made whole); STEP and other imports (no boxes, one job); the picture of a big answer is still taken in on the page's thread; a single step that is itself slow still holds the page.


**Where the wait sign is (`in_3101`):** every wait's ring and words stand in the upper middle of the page, not in the bottom line (where `in_2817` had put them), which was easy to miss. There is still one sign for every wait.

**What would change the project waits for the read (`in_3488`; the AI's choice).** Restore of the copy kept from last time, and the tutorial's bar and buttons, pressed while a file is being read or imported, are done when the read has ended, so the read does not put itself over what was asked for (`createReadGate`, `interaction/loading.ts`).

## Shapes pulled by hand are pieces too (`in_3104`)

A push made in the app carries no `new`; the graph says `cutOrAdd`. Such a push that meets (within 0.5 mm) no part made before it is now a part of its own, so a model sketched and pulled by hand is made piece by piece like any other (24 parts or more). One that meets a part changes it, and that part's box then covers what may have been added, so a later shape against the addition goes with it. This replaces "so very likely never apply to hand-modelled projects" (handoff 2655) and the "Not done" line above about hand-made models.

## A few heavy bodies show one at a time (`in_3106`)

The 24-part floor is for pieces; a model of a few bodies that each take long (eight IGES imports) gave nothing until the end. Such a model, when it is not of the pieces' kind, is now worked out up to each step that makes a body of its own (an import, a new body) and what there is by then is shown, in the history's order, not nearest first (`evaluateByBody`). A quick model is not shown on the way. Preview boxes need the project to have been saved with them.

