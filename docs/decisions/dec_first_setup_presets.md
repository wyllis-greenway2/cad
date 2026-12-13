---
id: dec_first_setup_presets
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2693, in_2694
date: 2026-12-12
depends_on:
  - dec_auto_constraint_toggles: a preset turns some of those toggles on; a change to what toggles there are changes what a preset can hold
  - dec_detailed_display: a preset turns that switch on; it is one of the settings a preset bundles
alternative_to:
---
# A first-setup question, "which CAD do you know", presets ordinary settings

**Where it came from.** The owner (`in_2693`): "Maybe on initial setup we could ask what cad if any they are familiar with and that answer will preset the system to behave similar to how they expect. Otherwise the default can be the simple non auto locking system." Put back by the AI as point 2 of five and approved (`in_2694`: "yes to all except 3 and 5").

**Decided.**
- On first setup the app asks which CAD program, if any, the person knows.
- The answer applies a **preset: a bundle of ordinary settings** and nothing else. What a preset may set: the auto-constraint toggles (`dec_auto_constraint_toggles`), the mouse and the wheel, the keys, and the detailed display (`dec_detailed_display`). Each stays an ordinary setting, changeable afterwards in Settings; there is no mode behind it.
- **To start with: SolidWorks, Fusion 360, Onshape, and none.** None is the app's own defaults (constraints offered, never automatic; the simple display).

**Not decided:** what each program's preset holds, setting by setting (to be shown to the owner before it is built); the words of the question and where it stands; which comes first on a first visit, this question or the tutorial that a first visit enters outright (`dec_learn_guide`, `in_2691` question 30c); whether the question can be asked again later (a preset being a bundle of settings, Settings could offer it; not said).

**Built (2026-12-13, `app/`, by reading and the typecheck only: no test or page check was run, and it has not been seen in a page).** The choices below were the AI's, made to build it, and are for the owner to review (they are the "not decided" above, not settled by this):
- **The presets are one table**, `app/src/interaction/presets.ts`: for each of SolidWorks, Fusion 360, Onshape and "None or another", the kinds of constraint made automatically, the detailed display, the middle button, the wheel's direction, the keys added to the app's usual ones, and a list in plain words of what of that program's habits is not set. **Every value in it is the AI's proposal, not the owner's, and none was checked against the programs.** As written: the three programs have every kind of constraint on but Equal length, the detailed display on and the wheel forward zooming out; SolidWorks has the middle drag rotating and F for Zoom to fit (taken from Fillet chamfer, which is left with no key); Fusion 360 has Q added for Push pull; Onshape has F for Zoom to fit, Shift+F for Fillet chamfer and Shift+E added for Push pull; None is the app's own defaults.
- **The question**, "Which CAD program do you know?", stands first on the card of the Learn guide that asks how the person will use the app (`app/src/ui/guide.ts`, `app/src/learn.ts`), in the same look; its answer brings the guide's own question, so the tutorial a first visit enters (`in_2691` question 30c) follows both. It is asked until it has been answered once (kept as `cad.preset`, which nothing else reads). It says "The app starts with settings close to that program ... It is not the same as that program, and every one of them can be changed in Settings."
- **Asked again from Settings:** a first section, "Start from a preset", with the four choices; what the preset taken could not set is listed under it.
- **Taking a preset** (`applyPreset`, `app/src/main.ts`) sets and keeps exactly those ordinary settings, each as its own row of the Settings page would: all twelve constraint switches, the detailed display, the middle button, the wheel, and the keys (the usual keys with the preset's added, `presetKeys` in `app/src/interaction/preferences.ts`; keys the person had set by hand are replaced, which the page says). Nothing else is touched (units, snapping, scrolling, the trackpad, Space).

**Not built (2026-12-13):**
- **What the settings that exist cannot express** (the table's `notSet` says each on the page): Shift with the middle button rotating (Fusion 360) or zooming (SolidWorks), here it pans; Ctrl with a right drag panning (Onshape). Onshape's right drag rotating and middle drag panning are what the app does already.
- **D for Dimension** (Fusion 360, Onshape) is not given: D flies the view in game mode (`dec_game_mode_hold_space`), and a preset never takes a key the flying keys or Space use. Dimension has no key in any preset.
- **A person who already used the app** (the guide's question answered before this was built) is not asked; the Settings section is there for them. With the guide off (`?learn=off`, a page driven by a script) the question is not asked either.
- The Settings hint of the middle button (written 2026-12-12) says rotating is "as in SolidWorks and Fusion"; the table has Fusion 360's middle drag panning. One of the two is to be corrected once the owner has read the table.
- No test covers the table, `presetKeys`, the card or the Settings section; none was written (tests are written when asked for).

**After review (2026-12-13, by reading and the typecheck only; nothing was run in a page).** A reviewer read the build above; what changed, and what is for the owner:
- **The first visit's card does not ask the question yet: it is switched off** (`PRESET_ON_FIRST_VISIT = false`, `app/src/main.ts`). The "Not decided" above says what each preset holds is to be shown to the owner before it is built; the build put the AI's unchecked table in front of every first visitor. Until the owner has read `app/src/interaction/presets.ts` (least sure: the wheel turned round for Fusion 360 and Onshape; Fillet chamfer left with no key under SolidWorks), the question is reached only from Settings, "Start from a preset", where a person goes and picks it. The card, its words and its list are all still built; one word, `true`, puts the question back on the first visit. **For the owner: read the table, correct it, and say whether the card goes on.** The "Asked until it has been answered once" of the Built list above holds only once it is on.
- **When the card is on, it asks only a person who has chosen none of the settings a preset writes** (none of `cad.keys`, `cad.autoConstraints`, `cad.detailed`, `cad.middleButton`, `cad.wheelReversed`, `cad.preset` kept). Before, a person who had pressed "Not now" and then set their own keys or switches was asked at the next lesson, and any answer replaced them without the card saying so. Such a person has the Settings section, which says it replaces their choices.
- **The card says what the preset could not set**: after the answer, the table's `notSet` lines stand under the next question ("How will you use the app?"), until that is answered. Before, they showed only in Settings and only right after picking the preset again there.
- **The Learn guide's Pan and Zoom lessons for a mouse follow the two mouse settings** (`lessonAsSet`, `app/src/interaction/guide/lessons.ts`; whether set by a preset or in Settings): with the middle button rotating, Pan says "Hold the Ctrl key and the middle button (the wheel) and drag. Shift + the right button does the same."; with the wheel turned round, Zoom says "Roll the mouse wheel: back to come closer, forward to go away." and its little picture turns the wheel the other way. Before, all three programs' presets (and the Settings choice) left the Zoom lesson saying the opposite of what the wheel did, and SolidWorks' left the Pan lesson wrong. Not done: the large picture drawn over the model for Pan shows the middle button with no Ctrl key beside it; the other lessons and the trackpad's do not read any setting.

## Rationale

Most of what annoyed the walkthrough's testers was a habit of another program met by a different default here, not a missing ability. One question at the start moves those defaults to where the person expects them, and because a preset is only settings there is one behaviour to build and test for each setting, not one app for each program.
