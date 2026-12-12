---
id: dec_detailed_display
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2692, in_2694
date: 2026-12-12
depends_on:
  - dec_dimensions_measure_then_lock: by default a dimension is shown for what is selected (`in_2691`, question 3: no more than that); this switch is the one place where all of an open sketch's dimensions are drawn
  - dec_untouched_items_2026_12_12: the sketch's state is a line of words and the outline is not recoloured (constraints-03); with this switch on the state is always shown and the lines are coloured by it
  - dec_files_windows_2026_12_12: the History list does not show a step's values (a click shows them in the view); with this switch on its rows carry their amounts
alternative_to:
---
# A detailed display: one switch that changes only what is drawn

**Where it came from.** The owner declined to show an open sketch's dimensions unasked ("3 b no it is way too cluttered", `in_2691`) and then asked for a way to have what a CAD user expects to see (`in_2692`): "lets offer a toggle to change from simple mode to detailed mode that shows all those extra details in the format that cad users expect." The AI put the list back as point 4 of five and the owner approved it (`in_2694`: "yes to all except 3 and 5").

**Decided.** One switch. It changes only what is drawn, never what a click, a key or a number does. Without it the display is the simple one the app has. With it on:
- all of an open sketch's dimensions are drawn, with witness lines;
- the constraint marks are always shown;
- the sketch's state is always shown, and under-defined and defined lines are coloured apart;
- the History rows carry their amounts, and a cut is named as a cut.

It is one of the settings a first-setup preset turns on (`dec_first_setup_presets`).

**One item of the approved list has been overtaken.** The list of `in_2694` also had the trade words in tooltips. The owner then chose the standard terms outright, for everyone and not only in this display, for the two terms that were put (`in_2701`, `dec_standard_terms`); so tooltips are not part of this switch for those.

**Not decided:** the switch's name and where it stands (Settings, the View menu); the colours; whether it is kept with the project or with the browser.

**Not built yet (2026-12-12): all of it.**

## Rationale

The plain display is the owner's choice for a person who has never used CAD: nothing is drawn that was not asked for. A person from another program reads a sketch by its dimensions, its marks and its colour, and reads a feature list by its amounts. Keeping this to drawing only means the two kinds of people use the same app with the same behaviour, and the switch cannot change a model.
