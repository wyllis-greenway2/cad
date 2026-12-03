---
id: q_open_file_format
kind: question
status: open
origin: ai-unreviewed
human_input: in_1809, in_1839, in_1847, in_1848
date: 2026-12-03
depends_on:
alternative_to:
---
# Should the project file format be open and published?

**Decided for now: no, not yet (`dec_file_format_closed_for_now`, `in_1848`: "lets keep it closed for now, we can always publish spec later").** The question stays open for the later decision; the notes below are what that decision will weigh. The AI's view when asked (`in_1847`): a closed format protects little, since the code runs in the browser, the file is plain JSON, and the special abilities live in server-side methods and in evaluators that ship in the base. If it is published later, a middle way is the core spec with module step kinds treated as opaque steps.

**Asked by the AI, and the human leans yes but is not sure (`in_1809`: "I am leaning in that direction but not sure about it yet, we can decide that later").** The idea: publish the file format's specification, and perhaps a small open reader, so no one's work depends on the company existing ("if we stop, your files still open").

**For:** the strongest answer to lock-in and the wind-down promise (`prin_work_never_hostage`, rule 8); trust; an ecosystem can grow (other tools reading our files); the history can travel in a STEP file (`q_step_embedded_history`).
**Against:** anyone can build a competing reader; the recipe's meaning needs our engine to evaluate, so an open format is readable as data but not fully usable without it; a published spec is a promise to keep compatible for years.
**Middle ways:** publish the spec and the reader but not the engine; publish only the container (what is inside, not how to rebuild it); decide at launch.

**A growth reason (`dec_growth_levers`, `in_1839`, the AI's view):** an open, readable format makes a shared link or a shared file work without the app installed, and every share is then an advertisement; weigh that with the points above.

**Recommended:** decide before launch, not now. Until then keep the format documented inside the repository and versioned, so that opening it later costs nothing.
