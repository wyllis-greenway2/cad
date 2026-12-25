---
id: dec_one_way_on_face
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3519, in_3520
date: 2026-12-25
depends_on:
  - dec_sketch_on_face_follows_body: a sketch on a face is put on a plane made from the face; a change to that plane would change the one way left
---
# One way to sketch on a face: on a plane made from it

A drawn thing (a part, a repeat, a gear, a planetary set, text, a projection) never takes a body face's own name (`b/body/f@...`) as its sketch plane. It is drawn on a plane made from the face (`planeForDrawing`), by the tools, the hole "Points" button, a figure made of body edges and a script alike. A command that uses the face name is refused, and a project file that holds one does not open and says why. There is no converter: the owner, asked with that cost stated, chose to remove the way ("Remove face-name way", `in_3520`). This covers this form only; it is not a decision to drop older files in general.

## Rationale

The face name was looked up among the body's parts as the last calculation left them, and the thing drawn on it could take that name away. The shape then depended on how many times the model had been calculated, and a saved file could reopen as a different shape (roadmap item (d)). A plane made from the face does not have this.
