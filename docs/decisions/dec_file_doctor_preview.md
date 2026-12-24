---
id: dec_file_doctor_preview
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3405, in_3379, in_3458
date: 2026-12-24
depends_on:
  - dec_mesh_restore: it is the first of that entry's two results (a smoother mesh), put into the app
alternative_to:
---
# The file doctor in the app: a preview, then the part is an exact solid in the project

First approved as preview and save; then (`in_3405`) **no saving to proceed: the repaired part is a normal part** of the project, autosaved, worked on at once. Save STL / 3MF left the bar (the normal Export serves).

- After a mesh is imported it is looked at in a thread of its own; only when curves can be restored (a new cut would move more than 0.03 mm: a restored mesh read back moves about 0.01) the bottom line offers **Restore**. The import's row in History has the same button.
- The preview is drawn over the model: grey as it was, teal restored, amber not made out and left. Before / After; a tap on a teal surface keeps it flat.
- **Apply** puts `restore` (and the surfaces kept flat) on the import step. The kernel then makes each recognised surface one face, bounded by the lines and circles where they meet, and sews them (`compiler/kernel/occt/surfacesolid.mjs`). The mesh stays in the step; undo goes back to it. A result that is not a valid solid within 1% of the finely cut mesh's volume is not taken.

- (`in_3458`) A mesh already fine, with curved surfaces and every triangle made out, is offered **Make solid**; the History button offers it for any mesh with nothing to smooth.
- (`in_3458`) When the faces make no solid, the step is made as the smoother mesh instead, with a note saying so; over 6,000 triangles it is refused as before and the mesh stays.

**Known limits:** boundaries that are not lines or circles (holes crossing curved walls) and most socket head screws of the larger sizes are refused; a mesh of thousands of small faces imported as it is stays slow to select in.

## Rationale

A finely restored mesh cannot be a body to work with: the app makes each triangle a face, and a restored bearing of 4,032 triangles is slow to select in. The same surfaces as true faces are 14.
