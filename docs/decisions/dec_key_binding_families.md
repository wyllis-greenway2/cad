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

**Not said by the owner.** What Cancel does; whether a family holds only the keys and how the families stand beside the presets (`dec_first_setup_presets`); renaming and deleting a saved family and where the saved families are kept; the words on screen beyond the two the owner gave. None of these is decided here. What the build chose for each is the AI's own and is put to the owner in `q_key_binding_family_choices` (open); it is not part of this accepted entry.

**Built (2026-12-13, third pass after `in_2705`, and mended after a review the same day; compiled, not run and not seen in a page).** `app/src/interaction/families.ts`, `app/src/ui/settings.ts`, `app/src/main.ts` (kept under `cad.keyFamilies`), tests in `app/test/families.test.ts`. What of it is the owner's words:
- **A chooser in Settings, Keyboard**, under the heading "Key binding family": a button for **Default**, one for each CAD program of the presets' table (SolidWorks, Fusion 360, Onshape), then one for each family the person saved. The current one is lit.
- **Taking a family sets the keys and nothing else**, whichever family it is. (The first build had a program's family and Default also replace the constraint switches, the detailed display, the middle button and the wheel, with nothing asked; the review named that a loss of the person's choices under a control labelled as keys, against "Nothing of the person's is lost" above, and it is taken back.)
- **"Save as a family"** asks for a name, already filled in with "Custom Settings 1" or the next free number, and keeps the keys under it.
- **The question.** Choosing a family while the keys match no family opens, over the page, **"Save your current settings first?"** with the name filled in, and Save and Cancel. Save keeps the keys under the name and then takes the family chosen.

Everything else that is built (a third button, what Cancel does, the offer of a program's other settings, Rename and Delete, the name rules, the place on the page, the words) is listed in `q_key_binding_family_choices` as the AI's, for the owner to confirm or change.

**Not built:** families carried from one browser or device to another (a file to save and open); a family of the person's own taking in mouse and wheel settings; Space's Hold or Toggle is not part of any family.

## Rationale

The owner's own request. The keys posture (`in_2705`) makes each program's keys complete, so a person may want to try one; a set they made by hand is work, and the question before it is replaced keeps that work without a second step to remember. One family called Default gives a named way back to the app's own sparse keys.

**Widened by `dec_settings_profiles` (`in_3021` to `in_3023`).** The choice of a family now sits at the top of Settings as a *profile* that can hold every setting of the page, with a preview that lets each change be left out. What this entry decided stays true where it still applies: the same Default, program and saved sets; the question "Save your current settings first?"; the key chooser under Keyboard, which still takes the keys and nothing else (now through the same preview, keys only). A set saved before the widening holds the keys only and says so.
