---
id: dec_key_binding_families
kind: decision
status: accepted
origin: human
human_input: in_2707
date: 2026-12-13
depends_on:
  - dec_settings_page: the families are chosen and saved in that page's Keyboard part, and a family is a whole set of that part's bindings
  - dec_first_setup_presets: the CAD programs that have a family are the programs that entry's presets know, and their keys are what the keys posture there makes complete
alternative_to:
---
# Key binding families in Settings: the CAD programs, Default, and the person's own saved sets

**The owner's words (`in_2707`).** "I think under settings the user should still be able to choose a key binding family of solid works fusion etc whatever cad programs we have, and also the user should be able to save their own binding set as a family, we should have our own called default, if the key binding is in a custom unsaved format when they click to auto set the perameters to another family, then we should save their settings first as their family, we should do this visually, say save your current settings first? and let them name and save, or cancel, it should have default name already maybe Custom Settings 1 etc."

**Decided.**
- **In Settings the person can choose a key binding family.** There is one for each CAD program the app has (SolidWorks, Fusion 360 and the others the presets know), and the app's own, **called Default**.
- **The person can save their own set of bindings as a family**, under a name, and choose it again later like the others.
- **Nothing of the person's is lost by taking another family.** If the keys have been changed by hand and not saved when another family is chosen, the app first asks, on the screen, **"save your current settings first?"**, with a name to give it and **Save** or **Cancel**. The name is already filled in, such as **"Custom Settings 1"** (and so on for the next).

**Not said by the owner, and chosen in the build as the AI's own (below, each marked):** what Cancel does; whether a family holds only the keys; renaming and deleting a saved family and where the saved families are kept; the words on screen beyond the two the owner gave.

**Built (2026-12-13, third pass after `in_2705`; compiled, not run and not seen in a page).** `app/src/interaction/families.ts` (the families, which one the keys are now, the names, what is kept), `app/src/ui/settings.ts` (the chooser and the question), `app/src/main.ts` (taking, saving, keeping under `cad.keyFamilies`), tests in `app/test/families.test.ts`.
- **The chooser stands first in Settings, Keyboard**, under the small heading "Key binding family": a button for **Default**, one for each CAD program of the presets' table (SolidWorks, Fusion 360, Onshape), then one for each family the person saved. The current one is lit, and a line under the buttons says "Current family: ..." with its name, or **"Custom (not saved)"**.
- **Which family is current is read off the keys, never kept as a mode:** the keys are a family's while they match it, whatever way they came to (taken, or set back by hand), and custom the moment one key differs. When two families hold the same keys, the one last taken or saved is the one named.
- **"Save as a family"** is offered beside that line while the keys are custom: it asks for a name (filled in, "Custom Settings 1" or the next free number) and keeps the keys under it. The new family is then the current one.
- **Each saved family has its own row with Rename and Delete.** Delete asks first ("Delete the family "..."?", Cancel or Delete) and leaves the keys in use as they are; if they were that family's they are then custom.
- **The question.** Choosing a family while the keys are custom opens, over the page, **"Save your current settings first?"** with the name box filled in and selected, and **Cancel**, **Don't save** and **Save**. Save keeps the keys under the name and then takes the family chosen. A name that is empty, too long (40 letters, `settings.input.familyNameMax`), one the app uses, or one another saved family has is refused with the reason, and the question stays open. Enter is Save, Escape and a press outside the card are Cancel. The buttons are the page's ordinary ones (40 px high), so it works by touch.
- **"Put every key back"** (the button under the list, there before) asks the same question when the keys are custom, since it replaces them too.
- **Kept with the browser** under `cad.keyFamilies`, as the other choices of the Settings page are: the saved families (each as the keys that differ from the usual ones, as `cad.keys` is kept, so a key the app gives a new command later is in the family too) and the family last taken.
- **"Start from a preset" is gone from the Settings page: the chooser is that control now** (`dec_first_setup_presets`). There were to be no two controls for one thing. A CAD program's family is its line of the presets' table, so taking it sets what the preset set: the keys and, with them, which constraints are made automatically, the detailed display, the middle button and the wheel; what the program's habits could not be set is listed under the chooser, as it was under the preset's buttons. The first visit's card ("Which CAD program do you know?") is unchanged, and an answer there is that family taken.

**The AI's own choices, for the owner to confirm or change:**
1. **Cancel gives up the change of family**: nothing is saved and nothing is replaced (the owner's words read that way: "save ... or cancel").
2. **A third button, "Don't save"**, takes the other family and lets the changed keys go. The owner named only Save and Cancel; without it the only way to drop keys one does not want is to save them and then delete the family.
3. **What a family holds.** A saved family holds the keys only. A CAD program's family also sets the four settings its preset names (above). **Default also puts those four back to the app's own**, so that going from a program's family back to Default is all the way back; "Put every key back" is the way to take only the app's keys. The other way to cut it, every family keys only and the programs' other settings offered separately, was not built.
4. **Only the keys decide whether there is something unsaved.** A mouse or wheel setting changed by hand is replaced by a program's family or by Default with no question (the chooser's note says which settings a family sets).
5. **Rename and Delete are on a row for each saved family**, not on the chooser's buttons, so a family can be renamed or deleted without being taken.
6. **"Save as a family" is shown only while the keys are custom** (less on the page; a family cannot be saved twice under two names this way, except by changing a key first).
7. **Names:** two families may not have the same name (capitals and spaces aside), nor one of the app's names; 40 letters at most.
8. **The chooser is in the Keyboard part, which is the last of the page**, where "Start from a preset" was the first. The owner said "under settings"; where on the page was the AI's.
9. **The question is a card in the middle of the page with the page dimmed behind it**, in the look of the app's windows. The app's Import and Export dialogs stand at the side over the model and could not be used over the Settings page as they are.
10. **The words:** "Key binding family", "Current family", "Custom (not saved)", "Save as a family", "Don't save", and the note under the chooser.

**Not built:** families carried from one browser or device to another (a file to save and open); a family taking in the mouse and wheel settings of the person's own; Space's Hold or Toggle is not part of any family.

## Rationale

The owner's own request. The keys posture (`in_2705`) makes each program's keys complete, so a person may want to try one; a set they made by hand is work, and the question before it is replaced keeps that work without a second step to remember. One family called Default gives a named way back to the app's own sparse keys.
