---
id: dec_tool_drafts
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3829
date: 2026-12-27
---
# Sculpt and the cages keep their work after every stroke

While Sculpt, a smooth cage or Deform cage is in hand, a moment after each stroke (and each Undo or Redo) the step that Done would make is written into the saved copy of the project. It is one step, rewritten, not
one per stroke. History shows it once the tool is put down, or when the project is next opened. Cancel takes it back out of the saved copy.

The model is not rebuilt for this: the command is put in a copy of the history with nothing worked out, and only its saved text is read (`drafted`, `interaction/session.ts`).

## Rationale
The person asked how a long sculpting is kept if Done fails or the page stops. A step per stroke would fill History and store the whole mesh each time.
