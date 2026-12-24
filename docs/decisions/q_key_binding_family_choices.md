---
id: q_key_binding_family_choices
kind: question
status: open
origin: ai-unreviewed
human_input: in_2707
date: 2026-12-13
depends_on:
  - dec_key_binding_families: these are the choices the build of that entry made where the owner's words did not say; a change to what he decided there changes what is asked here
  - dec_first_setup_presets: choice 3 is about the settings a preset's line names beside its keys, and whether Settings offers them
alternative_to:
---
# Key binding families: which of the AI's choices in the build does the owner keep?

The owner asked for key binding families in `in_2707` (`dec_key_binding_families`). His words decide the chooser, Default, the person's own saved families, and the question "save your current settings first?" with a name filled in and Save or Cancel. The build had to choose more than that. **Each point below is the AI's own, built in `app/` (compiled, not run and not seen in a page), and none is decided until the owner says so.** A review of the first build (commit `5866b674`) faulted three things; what was changed for it is said at the points it touches.

1. **Cancel gives up the change of family**: nothing is saved and nothing is replaced (the owner's words read that way: "save ... or cancel"). Escape and a press outside the card are Cancel too.
   - *After review:* a press outside the card is taken on the click that ends it, not on the press, and the page lets no click through for a moment after. Before, the card went away on the press, and on a touch screen the click that ended the tap could land on a control of the Settings page under the finger.
2. **A third button, "Don't save"**, takes the other family and lets the changed keys go. The owner named only Save and Cancel; without it the only way to drop keys one does not want is to save them and then delete the family.
3. **What a family holds, and the settings that go with a program.** *Changed after review.* Every family is keys only: Default, a CAD program's, the person's own. The first build had a program's family and Default also replace four other settings (which constraints are made automatically, the detailed display, the middle button, the wheel) with nothing asked; that is taken back. Now, after a family of the app's own is taken, the page says under the chooser "Your other settings were not changed", lists each row of the page where that program (or the app's own, for Default) is different from what the person has, and offers one button, **"Change these settings too"**. Nothing is listed or offered when the settings are that family's already, and the offer is there only until the page is closed. Pressing the family that is already lit shows the offer again and changes nothing.
   - *For the owner:* is an offer under the chooser the right place for a program's other settings, or should "Start from a preset" come back as its own section (it was in Settings before the families and was taken out by the first build so that there were not two controls for one thing), or should Settings not offer them at all (each has its own row)? The first visit's card ("Which CAD program do you know?") is unchanged: an answer there sets the keys and the four settings together, and it is only put to a person who has chosen none of them.
4. **Only the keys decide whether there is something unsaved.** That now costs nothing: taking a family no longer touches any other setting.
5. **Each saved family has its own row with Rename and Delete**, not on the chooser's buttons, so a family can be renamed or deleted without being taken. Delete asks first and leaves the keys in use as they are.
6. **"Save as a family" is shown only while the keys match no family** (less on the page).
7. **Names:** two families may not have the same name (capitals and spaces aside), nor one of the app's names; 40 letters at most (`settings.input.familyNameMax`).
8. **Which family is current is read off the keys, never kept as a mode**: the keys are a family's while they match it, and "Custom (not saved)" the moment one key differs. When two families hold the same keys, the one last taken or saved is the one named.
9. **The chooser is first in the Keyboard part, which is the last part of the page.** The owner said "under settings"; where on the page was the AI's.
10. **The question is a card in the middle of the page with the page dimmed behind it**, in the look of the app's windows.
11. **"Put every key back"** (the button under the list of keys, there before) asks the same question when the keys match no family, since it replaces them too.
12. **Kept with the browser** under `cad.keyFamilies`, as the other choices of the Settings page are: the saved families and the family last taken.
13. **The words:** "Key binding family", "Current family", "Custom (not saved)", "Save as a family", "Don't save", "Change these settings too", and the note under the chooser.

## Rationale

`CLAUDE.md` rules 2 and 3: a choice the AI made stays open until the owner approves it. The first build wrote these into the accepted entry of the owner's own request, where they read as decided; the review asked for them to stand apart.
