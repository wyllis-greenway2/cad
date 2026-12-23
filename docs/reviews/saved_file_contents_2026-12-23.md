# What a saved project file holds, and what would help diagnose a user's problem

2026-12-23 (`in_3210`). Read from the code; no real imported file was inspected. Nothing here beyond the job log entries under "Added now" is built.

## What is in the file (Save, Export project, and the project sent with a help request)

| What | Personal or confidential content | "Include the log" off removes it? |
|---|---|---|
| The model and its **whole history**, including what was later deleted, renamed or undone | names of bodies, sketches and parameters, text in the model | no |
| Drawings | company and people's names in the title block, notes | no |
| Imported files (STEP, IGES, BREP, meshes, SVG, DXF), **stored whole**, compressed, not encrypted, with their file names | often another company's design; STEP and IGES headers usually name an author and organisation (general knowledge of the formats) | no |
| A picture of the model (mesh), body boxes | the shape itself | no |
| Page state: browser string, window size, pointer, view, selection, open tool and typed values, status line, settings and key bindings | the computer and browser | **no** |
| Timings and the last 30 kernel jobs, a second copy of the model | the computer's speed | no |
| Log of up to 400 actions | clicks, pointer positions, **typed text** (numbers, names, formulas) | yes |

The copies the browser keeps and the backup files have no page state and no log. Nothing is sent anywhere by itself today: the help, reply and usage addresses are all empty.

## Where the app's words say less than that
- The setting says the log holds "clicks, typed numbers, menu choices". It also holds typed names and pointer positions.
- "Leave out" suggests only the model and its steps remain. The page state above stays.
- Nothing says that deleted content stays in the history, or that imported files are inside whole.

## A fault, mended (`in_3211`)
The action log was not cleared when another project was opened, so text typed in one project could be saved inside the next one's file. It is cleared now. Files saved before this may still carry it.

## Draft for the privacy terms (for a lawyer to check, `q_legal_review_before_launch`)
> A project file you save or send holds your model and its full editing history, including things you later deleted or renamed; any files you imported, with their names and whatever information is inside them; drawing text; a picture of the model; and information about your browser and computer, how the app performed, and, unless you turn it off, a record of your recent actions including text you typed. Anyone you give the file to can read all of this.

## Added now (the job log, per calculation)
Memory of the kernel's thread; the time one fixed sum took on it (a slow processor shows here); the time and slowest steps of the shape answered before a section cut.

## Proposed next, in order of use (not built)
| Add | Why | Privacy |
|---|---|---|
| Errors (page, promise, kernel thread) with time and where | "something went wrong" cannot be traced now; the file holds none | low to medium (messages can name things) |
| Kernel restarts, crashes, time-outs, with the reason | only "failed" is kept | none |
| Cores, memory, graphics card, operating system | collected for help requests, not put in the file | medium (together they can identify a computer) |
| Graphics context lost | a blank or frozen view leaves no trace | none |
| Page age, time hidden | tells a slow app from a sleeping tab | low |
| Longest stalls, how long opening took | only the last 120 frames are kept | none |
| Messages shown, in order | only the current one is kept | medium |
| Storage full or a save failed | not in the file | low |

A cleaner choice for the person: put all diagnostic material (page state included) under the one "Include" switch, and say so in its words. Removing imported files or old history from a file sent for help is a separate, larger job.
