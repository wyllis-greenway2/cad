---
id: dec_settings_profiles
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3021, in_3022, in_3023, in_3072, in_3132, in_3133
date: 2026-12-17
depends_on:
  - dec_settings_page: the profile chooser is the top section of that page and a profile holds that page's settings
  - dec_key_binding_families: a profile is the key binding family widened from the keys to the whole page; the saved sets are the same list
  - dec_first_setup_presets: a CAD program's profile is that program's line of the presets' table, so a change to what the table holds changes what a program's profile holds
alternative_to:
---
# Settings profiles: Default, the CAD programs and the person's own, for the whole Settings page, taken with a preview

**The owner's questions and answer (`in_3021`, `in_3022`, `in_3023`).** The choice of SolidWorks, Fusion 360, Onshape and the person's own saved sets was under Keyboard. The owner asked whether it should be for all settings of the page, and restated the answer as: "families including fusion etc are set for the whole settings system at the top, however they dont flip all settings onky the ones applicable to them, also it would show a preview which shows everything changed and allows you to cancel individual changes". "yes record it that way and build it please".

**Decided.**
- **A Profile section at the top of Settings** with a button for Default (the app's own), one for each CAD program the presets know, and one for each profile the person saved. The one the settings are now is lit; settings that match none are "Custom (not saved)", with a **Save as a profile** button.
- **Default puts every setting of the page back as the app comes** (`in_3582`): numbers, view, sketching, mouse, keys, new drawings. Not the language, the usage statistics or what goes into a saved file.
- **A CAD program's profile holds only what that program has a habit for:** its keys, the constraints made by themselves, the detailed display, the middle button and the wheel (its line of the presets' table, `presets.ts`). **Never** the number system, the decimals, the length format, the edge lines, snapping, scrolling, the trackpad speed or Space. Taking Fusion 360 does not turn millimetres into inches.
- **A profile the person saved holds every setting of the page** (keys, units, decimals, length format, view, sketching, constraints, mouse and trackpad, Space). Not the usage statistics, the log in saved files, or anything that is not on the page.
- **Taking a profile shows a preview first.** A card lists every setting that would change as one row, "now → new", grouped as the page is, and each row has a box, ticked, to **leave it as it is**. The keys are a row for each group of the Keyboard list (Edit, File, Sketch, ...), with a line for each action whose key changes. **Apply N changes** takes the ticked rows and nothing else; **Cancel** changes nothing. Rows that already match are not listed; with nothing to change the profile is only marked as taken.
- **Leaving rows out leaves the settings in a mix, which is shown as Custom** ("Fusion 360, with these left out" is not remembered). The existing question, "Save your current settings first?", comes before the preview whenever the settings match no profile, with Save, Don't save and Cancel as before.
- **One chooser only (`in_3072`).** The Keyboard section has no profile buttons: the Profile section at the top is the one place. (An earlier version kept a small keys-only chooser in Keyboard; the owner asked why there were two and said to remove it.)

**Not said by the owner (the AI's choices, for the owner to confirm or change).**
1. A program's profile also holds the constraints made by themselves and the detailed display (they are in its line of the table with sources), not only the keys and the mouse, which is what the AI first said aloud. They are rows in the preview like the rest.
2. A profile saved before this (keys only) stays keys only, and says so in the list.
3. Renaming and deleting a saved profile stay as they were, in the Profile section.
4. The old "Change these settings too" button under the key chooser is gone: the preview does its work, row by row.
5. The first visit's card ("Which CAD program do you know?") still sets its program's keys and settings at once, as it did.

- **Said as "Saved presets"** (`in_3132`; the AI's pick of the owner's three names): **New preset** is always offered; a person's own preset carries a trash and a pencil on its button (pencil on the right). Descriptions on the whole Settings page are behind a "?".

- **Quieter** (`in_3133`): the "?" shows with the pointer on its row (always on touch); the preset in use is told by its lit button alone; a plus at the end of the row makes a new one.

## Rationale

The owner wants one place for what is about the person, and a way to move from another program without losing choices that are theirs. Separating what a program has an opinion on (keys, wheel, constraints) from what is the person's (units, number format) is what makes a program's profile safe to take. A preview with a box for each row is the only way to take part of a profile, and it shows what is replaced before anything is, which `in_2707`'s "nothing of the person's is lost" asks for. Reading the current profile off the settings (never keeping a mode) keeps one truth: the settings.
