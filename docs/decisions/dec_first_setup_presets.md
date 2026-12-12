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

**Not built yet (2026-12-12): all of it.** The Settings choices a preset would set for the mouse and the wheel are themselves decided and not built (`dec_camera_firstrun_2026_12_12`, question 26).

## Rationale

Most of what annoyed the walkthrough's testers was a habit of another program met by a different default here, not a missing ability. One question at the start moves those defaults to where the person expects them, and because a preset is only settings there is one behaviour to build and test for each setting, not one app for each program.
