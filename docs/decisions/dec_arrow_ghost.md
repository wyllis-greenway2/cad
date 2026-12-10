---
id: dec_arrow_ghost
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2297, in_2298, in_2299, in_2301, in_2302, in_2303, in_2304, in_2305, in_2306, in_2307, in_2309, in_2312, in_2315, in_2352, in_2356, in_2377, in_2378, in_2382, in_2384, in_2385, in_2386
date: 2026-12-09
depends_on:
  - dec_drag_preview_without_kernel: says what is drawn while a handle is dragged is "never an estimate"; this entry adds an estimate drawn until the kernel's answer replaces it, so that rule has to be amended (see Conflicts)
  - dec_gear_standin: its rule 2 draws an estimate so that nobody can take it for the part; this entry asks for the opposite look, so one of the two changes (see Conflicts)
  - dec_speed_rules: rough and lite answers and the newest-wins queue; the ghost is drawn while those are awaited
  - dec_hollow_ways_first: the hollow wall's kernel time falls once a body is known, which lowers how often a hollow ghost is seen
---
# A ghost comes from the operation's own arrow, for every operation, and the kernel's answer replaces it

**Asked (`in_2297`, `in_2301`):** the hollow preview on `model_65` was so slow it gave none; the human wants a ghost that works on its own for any operation, by a rule and not a list, and prepared in case the precise preview is slow. **Approved with its stages (`in_2309`); the stages are built one at a time:**

## The rule
1. **What the ghost is.** The parts the operation acts on (`op.parts`), moved by the dragged value (`op.value`) along the arrow (`op.normal`), drawn where they would be. Two ways of moving only: a face moves along its normal (or one shared direction), or a part moves by a matrix. A whole-body operation (hollow) moves every face along its own normal. No operation has ghost code of its own; the one function that makes the ghost reads the operation's description, so an operation with an arrow has a ghost when it is added. An operation with no arrow shows the last real answer as it stands (not dimmed: a dim is a change of look, and `in_2303` asks for none), with the "refining…" mark, and nothing more.
2. **When.** Prepared at the same time as the kernel request, on the page, a few milliseconds a frame at most (a ghost that would exceed that is skipped and the last answer stays). It is drawn at once for a step whose recent kernel times are slow (the profile's `kernel.slowest`, the page's own timings), and not at all for one that is fast, so a fast operation never shows one. Which are slow is measured, not listed.
3. **Look.** The same colour, shade and line weight as the kernel's preview. The real answer replaces it by easing the shape over about 100 ms, not by a change of look. Which look that is, is rule 7. The "refining…" mark is rule 8.
4. **Never built from.** The step made when the pointer is let go is the kernel's whole answer. A ghost cannot be picked, hovered, measured or exported.
5. **An error clears it.** When the kernel answers with an error (a wall too thick, a pull that cannot be made) the ghost goes and the error shows as it does now.
6. **It keeps its own score.** When the answer arrives, the ghost's volume and box are compared with it; the miss rate per kind of operation is kept, and a kind that misses by more than a set share is switched to the last answer as it stands. The human accepts a small share of wrong ghosts (`in_2299`); the share is to be set with the human from measured numbers.
7. **The body moves, and a ghost shows what is hidden (`in_2385`; replaces the first rule 7 of `in_2377`, `in_2382`, which drew added material as a second body with its own outline and was rejected, `in_2384`).** Two parts, built in two steps.
   - **Step one, the direct move (built, `in_2386`).** The operation moves the body's own picture by the dragged value, visually only (the real operation is pending): the points of a pulled flat face and the points it shares with the walls beside it shift along the pull; the points of a round wall go to the new radius; the outline lines move with them, so no old face or edge is left behind and nothing is added. `interaction/stretch.ts` finds the points in the drawn mesh (`flatStretch`, `radialStretch`; the picture may be an earlier size, so where it stands now is worked out from it), `frame.ts` `stretchOf` hands the view the indices and the amount, `ui/view/content.ts` `stretch` moves a work copy of the points and the outline. It is only exact when every face beside the moved one runs straight along the pull (a chamfer or a slope beside it would be skewed, a round at the end of a wall is not a wall at a new radius): then it is **not applied and the old teal ghost is drawn**. While it is applied no ghost is drawn for that operation. Applies to push / pull of a flat face and of a round wall (`op.kind === "pushpull"`); the extrude, revolve, hollow and the rest keep their ghosts as before.
   - **Step two, the ghost where it is hidden (not built).** A see-through ghost of the operation's volume is drawn only if at least X% of it is occluded by any body, as seen from the camera; X is **30%, the AI's first guess, the human's to set**. It turns on above X% and off only below half of X, so it does not blink; the test (a few sample points of the ghost, each against the drawn body from the camera) runs when the operation starts and when the value or the camera changes by a clear step, not every frame. A cut (the tool volume lies inside the body) and the inside of a hollow are hidden and get the see-through ghost; a visible change gets none. Operations that cannot be moved directly keep their ghost drawn as today until a move exists for them.
8. **The "refining…" mark (`in_2377`, `in_2378`, amends rules 2 and 3).** It never blinks with each answer. While a handle is dragged it shows only after one request has gone unanswered for 700 ms (250 ms when the kernel's last answer took over 400 ms); the wait starts over with every answer; once shown it stays until nothing has been waited for 500 ms. It is not shown while a ghost is on the screen (the ghost is the answer to the pointer). The working sign for other waits is unchanged. **The four numbers (700, 250, 400, 500 ms) are the AI's first guesses, the human's to set.** Built in `ui/notices.ts` (the wait and the hold), `interaction/frame.ts` (no sign with a ghost, the slow flag) and `interaction/notice.ts` (`slow`, `SLOW_ANSWER_MS`).

## What exists (survey, read of `frame.ts` and the kernel's table; times are the recorded ones, not new runs)
| Operation | Ghost today | Under the rule |
|---|---|---|
| `extrude`, `faceExtrude`, `faceExtend` (flat face) | yes, `flatGhost` | folded into the one function |
| `cylRadius`, `cylDraft` (round wall) | yes, `withGhost` | folded in |
| move, turn, uniform scale | yes, a matrix | the same rule, a rigid motion |
| cut tools | yes, `cutghost.ts` | kept (it is the tool's own body) |
| gear body in progress | yes, `standin.ts` | kept or folded; see Conflicts |
| `shell` (hollow) | none | the case that asked for this: every face along its normal by the thickness |
| `hole` | none | the cylinder swept to the depth |
| `revolve`, `revolveOnce`, `sweep`, `loft`, `pattern`, `transform` | none | the parts moved by a transform of the value |
| `fillet`, `chamfer`, `chamferBody`, `chamferEnds`, `toothChamfer` | none | none needed: about 40 ms |
| `combine`, `join`, `sewBodies`, `reshape`, `cropBox`, `faceTilt`, `edgeMod` | none | no arrow: the dimmed last answer |

## Stages (each a thing to approve before it is built)
1. **Built (`in_2309`):** the "Refining…" mark, shown after 150 ms while the picture of a dragged operation waits for the kernel (`frame.refining`, `Notice.soon`); the last answer stays drawn as it stands; an error already clears the picture and says why (`previewProblem`, `in_229`). Found while reading: the page's "Working…" sign (350 ms) only watched the session's kernel, not the answer for an operation being dragged, so a slow drag showed no sign at all. Not built in stage 1: the per-operation timing memory (it has no user until a ghost needs it, stage 2).
2. **Built in part (`in_2312`):** the hollow ghost (`interaction/arrowghost.ts`: the body's surface before the step, moved inward by the thickness, each vertex along its normal and, where faces meet, to where their moved planes meet (a mitre, capped at 4 mm a millimetre of wall); `frame.ts` `hollowGhost`, memoised per kernel answer and faces, left out above 150000 triangles or when the body cannot be told from others). **Not built:** folding `flatGhost` and the round-wall ghost into the one function (a move of working code with no test run; to be done in a testing session), and the per-operation timing memory (hollow's ghost is drawn at once whenever it can be made, and the gate for slow steps comes with the third stage's score).
3. **Built (`in_2352`), for hollow:** when the kernel's answer comes for a size, the ghost for the same size is made once and compared with it (`ghostShare` in `arrowghost.ts`: a spread of 60 triangle middles against the answer's surface, close within 0.5 mm; a ghost is a good one when 70% are close); the last 20 answers of a kind are kept (`recordGhost`), and after 5 the kind is not drawn (`ghostAllowed`) while more than 25% of them missed. A kind that is off is still scored, so it comes back when it is right again. Answers over 3000 triangles are not scored (the score costs 11 to 17 ms on this body, once per answer). **The three numbers (0.5 mm, 70%, 25%) are the AI's first values, to be set with the human from measured numbers (`in_2299`).** Measured in node on `model_65`: 100% close at 1 mm, 92% at 2.3, 89% at 3.5; a ghost moved the wrong way 0%.
4. Transforms for revolve, sweep, pattern.

## Conflicts, settled by the human (`in_2309`)
- `dec_drag_preview_without_kernel` now has the one exception (an estimate only until the answer comes); `dec_gear_standin` keeps its grey place holder for a body not yet drawn, and says the arrow ghost takes the preview's look.
- The cost of the identical look stays: a wrong ghost cannot be told by eye from a real preview. The guards are the "refining…" mark, the error rule and the score (stage 3).

## Rationale

The slowness found in `model_65` was in the kernel's trying of ways, which `dec_hollow_ways_first` fixes; what is left is a first drag on a new body and genuinely slow operations. A ghost that comes from the arrow every operation already has is one place to keep right, and the kernel's answer stays the only thing the model is built from.

## Found: the look was not the same (`in_2356`)
The first hollow ghost reused the pull ghost's teal tint, while the kernel's picture of a hollow body is the body's see-through grey with dark edges (the body fades to wireframe while the wall is pulled), so a recording showed the picture flashing from teal to dark grey as answers came and went. Rule 3 above was not kept. The hollow ghost now has `look: "body"`: `ui/view.ts` draws it with the body's own see-through material and an edge line (`seeThroughMaterial`, `seeThroughLine`, edges of the faces turned 25 degrees or more), so only the shape changes when the answer comes. Not seen in a page after the change. The pull ghost for flat faces and round walls stays teal: the kernel's picture there is not a wireframe.

## Measured (`in_2315`, `model_65` before its hollow step, wall 2.3, node, the kernel's real hollow as the reference)
The ghost's triangle centres to the real wall surface: median 0.005 mm, 83% within 0.1 mm, 93% within 0.5 mm, worst 1.14 mm (at the rounds and the pocket's rim). Moving each face along its own normal alone was worse (63% within 0.1 mm, 81% within 0.5 mm, worst 1.15 mm: a flat face keeps its footprint and sticks out past the walls), so corners are mitred. In a page (headless Chromium, software drawing): the ghost is drawn from the first frame the kernel's answer is late (never when it answers inside about 150 ms: it did so for about a third of the sizes after the first hollow of the body, 0.3 s against 4 to 8 s for the first), carries "Refining…", and goes when the answer comes. A size of 6.2 on that body was refused by the kernel and the picture showed the body unchanged.
