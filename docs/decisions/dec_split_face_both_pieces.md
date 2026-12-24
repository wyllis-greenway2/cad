---
id: dec_split_face_both_pieces
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3347
date: 2026-12-24
depends_on:
  - dec_stable_references: that entry says a reference is a name and is never silently attached to something else; this says what a name means once its face has become two
alternative_to:
---
# A picked face that is later cut in two: the step uses both pieces

The question put (by the AI): "When a face you picked is later cut in two, should the app use both pieces or ask you to pick?" The answer chosen: use both pieces (`in_3347`).

A step that picked one face, and whose face an earlier step later divides, applies to every piece of it. A step that picked one piece of a face already divided keeps to that piece.

What the AI proposed beside the question and the answer did not take up: asking when the pieces are no longer level with each other. Where a step cannot act on both (a sketch on a face needs one plane), it says so; it does not choose one silently. That detail is the AI's and not reviewed.

## Rationale

Before this the app gave the name to the piece nearest to where the face was, so a later step could move to the other piece after a small change of size, with no message (audit findings 6, 27, 51).
