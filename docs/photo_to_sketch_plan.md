# Photo to sketch: the build plan (`q_photo_to_cad`)

Status: **the AI's plan, `ai-unreviewed`**. Nothing of it is built in `app/`. The experiment is `prototypes/photo-outline`.

## What the person gets

1. Import a photo of a flat part (the same Import as SVG and DXF; on a phone, the camera).
2. A sketch appears on the chosen plane, with the photo faint behind it.
3. One dial, **Cleanup**, from "As photographed" to "As designed", previewed live.
4. From then on it is an ordinary sketch: dimension, constrain, delete, draw, extrude.
5. After a correction, **Refit from photo** offers to redo the rest, with a preview.

## Principles (from the owner's directions)

- Measure first. The trace is kept and never altered.
- Guessing is asked for, visible and reversible.
- What the person set or edited outranks the photo and the dial.
- One dial; everything else is the sketching tools.
- A guess is an ordinary sketch constraint, deleted like any other.

## Stages

Each stage is usable or answers a question on its own. The next one starts when the owner says so.

**0. Spike (`prototypes/`, throwaway).** Two things that could change the plan:
- Turn the prototype's pieces for the gasket into sketch parts and relations and solve them with `app/src/compiler/solver`. Does it
  solve, how fast, and does anything jump?
- Trace 3 to 5 real flat parts the owner can measure with calipers. Compare sizes, and see what each dial position gets wrong.

*Done when:* we know the solver copes, and have an honest error figure from real photos.

*First half done (`prototypes/photo-solve`):* the solver copes (no conflicts, at most 24 ms). But equal radius works only between
full circles; between arcs it silently does nothing. **Added to stage 3:** equal radius for arcs, in the solver mapping and where the
constraint is offered. *Second half waits for the owner's parts and caliper sizes.*

**1. A photo behind a sketch.** Place, show, hide, fade, delete. Useful by itself for tracing by hand. Nothing in `app/` does this
today (a quick search; confirm when starting).

**2. Trace to sketch, as photographed.** Tap the object if the choice is unclear; lines, arcs and circles become a sketch through the
path imports already take (`sketchCommand`, `interaction/importfile.ts`). One undo step. The first dimension typed **scales the whole
sketch and photo** to it; an ordinary dimension would move only its own points.

**3. The Cleanup dial.** Each change the dial makes becomes relations: horizontal, vertical, parallel, tangent, concentric,
equalRadius, sameHeight, sameAcross. Turning the dial replaces only what the dial itself made. Moved pieces are marked.

**4. Refit from photo.** Items the person set or edited are held; the rest is fitted again to the kept trace. Preview, then accept or
cancel. If their values disagree with the photo by more than it can explain, say so and keep theirs.

**5. Camera tilt.** From a sheet or card under the part, from round holes seen as ellipses, or from typed lengths. Each needs its own
check that it settles the question; when it does not, say what else is needed.

**Later, not planned here:** rectangle, slot and symmetry recognition; several photos; video; 3D parts.

## Where the code goes

| Part | Layer |
|---|---|
| Reading and downscaling the picture, the camera | `platform` |
| Edges, fitting, cleanup (pure, no browser) | `compiler`, in a worker (the prototype takes 3 to 5 s) |
| The photo's place, what is locked, the trace | `operation` (new commands and data, saved in the project) |
| Import, dial and refit flow | `interaction`, reaching the compiler only through `engine.ts` / `enginefiles.ts` |
| The dial, the faded photo | `ui` |

The prototype code is rewritten or reviewed, not imported (CLAUDE.md rule 9). No new dependency is planned. Every new text is kept
short, registered for translation and checked (`check_words.py`, `check_i18n.py`). Tests are written with each stage and run only in
a testing session.

## Things that need care

- **Project size.** A project is saved as one text, rewritten on each edit (`platform/store.ts`). A photo inside it would be written
  again every time. Proposal: store the photo once, apart from the text, downscaled; export to a file packs it back in. This also
  touches the future server.
- **Equal inset** has no relation today. Options: dimensions that share a value, a construction line, or a new relation. Until one is
  chosen, the dial places the holes and adds no constraint for the inset.
- **Arcs** are lines with a centre in a sketch. `tangent` holds on a traced outline; `equalRadius` does not apply to them yet (stage 0).
- **Over-constraining.** The dial must not add a relation that follows from others, or later edits will be refused.
- **Auto constraints are off by default** (`dec_auto_constraint_toggles`), for snaps while drawing. The dial is something the person
  turns, so I propose it makes constraints regardless.
- **Privacy.** The photo stays on the device until the person's projects go to a server.

## Known limits, to say to users

Flat parts only. Thick parts read large when scaled from a sheet underneath. Shadows, shine and a background close to the part's
colour spoil the edge. A single photo cannot always tell a trapezoid from a tilted rectangle.

## For the owner to decide

1. Start with stage 0, or go straight to the photo behind a sketch (stage 1)?
2. Flat parts only for the first release of this?
3. Should the dial start at "as photographed" or at a light tidy? (The AI suggests light tidy.)
4. Is the photo kept with the project by default? (The AI suggests yes, so refit keeps working.)
