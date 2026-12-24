---
id: dec_file_doctor_preview
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3379
date: 2026-12-24
depends_on:
  - dec_mesh_restore: it is the first of that entry's two results (a smoother mesh), put into the app
alternative_to:
---
# The file doctor in the app, first stage: a preview of the restored mesh, saved as a file

Approved as proposed (`in_3379`): **preview and save first**, an editable body later.

- After a mesh is imported it is looked at in a thread of its own; only when curves can be restored the bottom line offers **Restore**. The import's row in History has the same button.
- The preview is drawn over the model: grey as it was, teal restored, amber not made out and left. Before / After; a tap on a teal surface keeps it as it came (a 12-sided shape meant to be so).
- **Save STL** and **Save 3MF** write the restored mesh. The project is not changed: the body stays coarse until the second stage.
- The mesh looked at is the one the import step keeps (after units, scale and placement); later steps are not included, and the bar says so.

Code: `app/src/compiler/meshrestore/`, `app/src/doctor-page.ts`, `app/src/doctor-worker.ts`, `app/src/ui/doctorbar.ts`. `prototypes/file-doctor` now runs the same code on samples.

**Next, not built:** the restored shape as an exact solid (an Apply button); better recognition (socket head screws are weak, see the prototype's README).

## Rationale

The app makes each triangle of a mesh a face and takes up to 12,000, so a finely restored mesh cannot be a body of the project as it is (a test screw reaches 18,000). Saving a file already gives a person their quality back.
