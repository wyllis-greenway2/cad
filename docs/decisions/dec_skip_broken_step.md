---
id: dec_skip_broken_step
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_3511
date: 2026-12-25
depends_on:
  - dec_failed_round_leaves_the_rest: it left out rounds and chamfers only, "until the human says"; this adds moves, turns and scales by the same way of handing the body on
  - dec_history_navigation: the step stays in the list, red, with why; a change to how a broken step is kept would change this
---
# A move whose body is gone is skipped, and the rest is built

**What the human said:** question 3 of `in_3488` ("shouldn't anything be allowed to move and not break things? is there a deeper problem here?"), and `in_3511` ("Build the skip fix") to the AI's proposal: build the rest anyway and mark the broken step, then later add a way to see why and pick the object again.

**The deeper cause:** the history is one chain. Each step is made on the body the step before it gave, so a step that gives none takes down every step after it, whether or not they need it.

**What is built (stage 1 only):**
- A move, turn or scale whose body is not in the model (joined into another, cut away, or only bodies drawn later are left) is skipped. It hands on the body it was given, and the steps after it are made.
- Its History row stays red and says it was skipped and why. The bar says it, and says it when a change to an earlier step causes it. Such a change is made, not refused or taken back; one Undo takes it back.
- A new move that cannot be made is still refused when it is made.
- A file made from a model with any step that could not be built (STEP, IGES, BREP, STL, 3MF, OBJ, the zip of one file per body, a drawing) says which steps are not in it.
- A saved project is unchanged, and a model with nothing failing is built as before.

**Not built:** "choose the object again" (stage 2). No step is redirected to the body its own was joined into.

## The AI's own choices, not approved by the human
1. **Only move, turn and scale are skipped** (rounds and chamfers already were). Other steps still take down what follows: a step that adds or cuts material, makes a body or a face (extrude, revolve, loft, sweep, import, push/pull, hollow, reshape, repeat, split, combine) would, left out, give a part of another shape that can look finished.
2. **Only when the body is gone.** A move that fails for another reason (a bad number, a scale the kernel cannot make) stops the chain as before: it could have moved the body, and later steps may count on where it would be.
3. **Not when a later step counts on where the move put the body:** a drawing on a face of it, a push / pull, split or hollow that says it is on it, or a repeat of a feature made before the move (its copies are carried by the move). Building on could cut or add elsewhere, or by another size.
4. The file note also covers steps that failed in other ways and rounds left out, which files did not mention before.

## Known limits
- A later step placed by numbers and not on a face (a sketch on an origin plane, a mirror plane, a point a turn is about) is made where it says, not where it would have been against the moved body.
- A later step other than a move that names the gone body (split, hollow) still fails, and takes what follows it.
- A step the graph cannot build at all (a missing drawing, a suppressed source) was already skipped before this; unchanged.
- A cutting file from the manufacturing routes does not carry the note; nor is it said when another project's bodies are added to this one, or a frozen copy of a body is made.
- A step that does not say which body it is on (made when there was one body) is not seen as counting on the move.

## Rationale

Skipping is safe where the step had nothing it could have done: the model is then the same as without it. Where leaving a step out changes the shape, a truncated model is plainly wrong and a complete-looking one may be printed or sent.
