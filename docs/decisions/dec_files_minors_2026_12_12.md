---
id: dec_files_minors_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2642
date: 2026-12-12
depends_on:
  - dec_sketch_minors_2026_12_12: the same walkthrough, the next area
---
# The files minors of the walkthrough

The human asked for the files area to be worked through (`in_2642`). Built (read and compiled; `node --check` for the kernel files; not run in a page):

- **File names (`files-06`):** only an ending of ours (`.stl .3mf .obj .step .stp .iges .igs .brep .svg .dxf .json .cad`) is taken off what is typed, so `plate-1.5mm` and `bracket rev.B` stay as typed.
- **Project name (`files-11`):** a project is always written as `<name>.cad.json` (the name the README and Open know); the dialog says so. A quick save with no dialog and a format that is remembered are not built.
- **The kept copy (`files-02`):** once the project is saved to a file the copy kept in the browser for a crash is let go, so the restore offer does not come after a save (it comes again after more is done). The offer says "N changes, moments ago" instead of "steps, 1 min ago".
- **Scale on import (`files-05`):** a scale of 0 or below, 1e-6 and under, or 10000 and over is said and nothing is imported (it came in at its own size without a word). The decimal comma typed into the number box is the browser's and is not changed.
- **A damaged STEP or IGES (`files-07`):** a STEP with no `END-ISO-10303-21` and an IGES with no T line say "cut short" (the kernel's "This shape has not type, it is null" is gone); the kernel failing to give a shape says the file may be damaged. Redo still puts a step that failed back (not changed).
- **Names in files (`files-08`):** the 3MF's objects and the files of a zip of bodies carry the body's name as the Bodies list shows it (two of one name are told apart by a number). The STEP product names and the header lines are not changed.
- **Several bodies (`files-09`):** the import message counts shells or pieces, and says "the solids in it as bodies" while the kernel has not built them.
- **A DXF cut short (`files-14`):** said ("no EOF line").
- **Held over the page (`files-13`):** a dashed outline and "Drop the file here to import it" show while a file is held over the page.
- **Ctrl+S with an operation open (`files-16`):** the status line says what is open now is not in the file.

**Not changed, and why:** `files-03` (opening a project keeps the default view: `in_1083` says the state a file carries is ignored; the page does fit the model once it is steady, so this needs a look in a page), `files-12` (the closed boxes cut the long option texts; the reasons for greyed choices are `disabled` texts that need a look), the redo of a failed import step.

## Rationale
Each lost something quietly: a file under another name, a number dropped, a half file taken for a whole one, a restore offered for what was saved.
