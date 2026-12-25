---
id: dec_push_safety_net
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3482, in_3498, in_3507
date: 2026-12-25
depends_on:
  - dec_file_doctor_preview: restored parts are where a result with a face missing was seen
alternative_to:
---
# A pull that would leave a broken part is refused

- A restore, a push / pull of a face, a fillet or a chamfer, whose result has a face that cannot be drawn is not taken: a restore stays a mesh, a change is refused and the part stays as it was. The kernel's own validity check had passed such a body.
- A rounded edge pushed in past its radius is refused. A flat face pushed until nothing is left still deletes the body; a round wall does so only when the wall is the whole body (a post), and on a boss or a hole of a larger part the push is refused.
- A pull outward only adds: a result with less than the body had is refused. A cut is taken to have removed the whole body only when what cuts is at least the body's size and covers it.

## Rationale

A part that comes out with a hole in it, or is gone, costs the person their work; a refusal costs one click.
