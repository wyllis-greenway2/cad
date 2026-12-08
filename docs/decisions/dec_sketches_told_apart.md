---
id: dec_sketches_told_apart
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2151
date: 2026-12-08
depends_on:
  - dec_normal_cad_sketches: sketches are separate things with their own rows, ids and pencil; telling them apart on the screen is about those
alternative_to:
---
# Sketches are told apart on the screen: the others faded and dashed, a name and an Edit sketch button, and an offer when a new sketch would start on a plane that has one

**Decided (`in_2150` asked, `in_2151` approved, "yes build 1 to 3 with edit from here and no merge"):**

1. **While a sketch is open, the other sketches are drawn faded and dashed** (`ui/view/content.ts`, `Frame.sketchFocus`): the open one, and a new one with nothing drawn yet, keep the full ink; every other sketch is dimmed. Not sketching: all are as they were.
2. **The bottom bar names a sketch and offers to edit it** (`continueNote` in `frame.ts`): a sketch that is chosen, also while another is open, shows `Sketch N, on <plane>` with an **Edit sketch** button (the pencil of its row); the pointer over one with nothing chosen shows its name and that a click chooses it.
3. **A new sketch on a plane that holds one offers the old one** (`continueNote`): with a tool armed and nothing drawn yet, the bar says so and offers `Edit Sketch N` (the latest on that plane); the tool stays armed in that sketch (`keepTool` in `modal.ts`).
4. **No merge of sketches.** The AI's reason: merging renumbers lines and re-points dimensions, constraints and history, and is hard to undo; editing the sketch from the start of the sketch session covers the need.
5. A selected region lights the sketches that bound it and has no row of its own (`in_2150`).

**Not built:** a hover card on the page beside the cursor (the bar does that job); moving what was already drawn in a new sketch into an older one.

## Rationale

A person who means to add to a sketch but did not enter it gets a separate sketch without being told. Faded and dashed others show what is not being edited; the name and button on the bar show how to enter; the offer on a new sketch catches the mistake before it is made.
