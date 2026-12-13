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

**Not said, and not to be built on a guess (to be put to the owner or chosen in the build and marked as the AI's):**
- What Cancel does: gives up the change of family, or takes the new family without saving.
- Whether a family holds only the keys, or also the mouse and the wheel. The owner's words are "key binding family"; "Start from a preset" (`dec_first_setup_presets`) sets more than keys (the constraints made automatically, the detailed display, the mouse, the wheel), and how the two stand beside each other in the page was not said.
- Renaming or deleting a saved family; whether saved families are kept with the browser, as the other Settings choices are.
- The exact words on screen beyond the two the owner gave.

**Not built when this was recorded (2026-12-13).** The owner asked for it as one more feature after the two batches of that day.

## Rationale

The owner's own request. The keys posture (`in_2705`) makes each program's keys complete, so a person may want to try one; a set they made by hand is work, and the question before it is replaced keeps that work without a second step to remember. One family called Default gives a named way back to the app's own sparse keys.
