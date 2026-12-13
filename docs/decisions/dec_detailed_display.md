---
id: dec_detailed_display
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2692, in_2694, in_2705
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

**Not decided when this was written, chosen by the AI in the build below, and since taken by the owner with the rest of the second pass's choices (`in_2705`, the note under Built):** the switch's name and where it stands (Settings, the View menu); the colours; whether it is kept with the project or with the browser.

**Built (2026-12-13, `app/`, by reading and the typecheck only: not yet seen in a page).** The choices below were the AI's, made to build it, and are for the owner to review (they are the "not decided" above, not settled by this):
- One flag, `settings.display.detailed`, off by default; a row "Detailed display" (On / Off) under View in Settings, and a row in the View part of the right-click menu ("Detailed display" / "Simple display"); kept with the browser (`cad.detailed`), as the other Settings choices are, not with the project.
- An open sketch shows every locked dimension with its dimension line and witness lines, and every constraint mark, with nothing selected (`annotationsOfSketch`, `shownConstraints` in `frame.ts`). The joins of an outline's corners are left out, as they are for a selection (`in_239`). A number that is kept but not locked (its padlock opened) is shown as its bubble alone, as measured, with no dimension line (after review, 2026-12-13: left out, a bubble whose padlock was clicked went away under the pointer). **What the switch alone shows takes no click** (after review, 2026-12-13): a mark or dimension that is there only because the switch is on, not because its part is selected or dragged, is drawn and lets the pointer through (`through`, `pointer-events: none`), so a click where it stands selects or drags the line under it exactly as in the simple display; select the part and its bubbles take clicks as they always did. So such a bubble is not pointed at, opened, typed into or moved by hand until its part is selected.
- The sketch's state stands beside its name on the bar the whole time the sketch is open ("Sketch 1 · Under-defined: 2 degrees of freedom", "Fully defined", "Over-constrained"; the terms of `dec_standard_terms`), and is then not also said on the bottom line.
- The open sketch's lines are a muted blue (`theme.sketch.underDefined`, 0x3a6fb0) while it is under-defined and keep the charcoal ink every line has (`theme.sketch.fullyDefined`, 0x2a2a2d) when it is fully defined. **By sketch, not by line:** the solver reports how free a sketch is, not which of its lines. An over-constrained sketch is not recoloured.
- History rows: an extrude that cuts reads "Cut 5 mm", and a revolve, a spiral, a sweep and a loft that cut read "Cut revolve 360°", "Cut spiral ...", "Cut sweep", "Cut loft" (after review, 2026-12-13: they carry the same mode); Rotate carries its angle and Scale its factor. Extrude, Push / pull, Fillet, Chamfer, Hollow, Revolve and Move already carry their amounts in the simple display too (they did before this entry, and the mends of 2026-12-12 added Move's), which this build did not change.

**The AI's choices of the second pass stand (`in_2705`: "9 all fine").** The choices the AI made in the second pass where the owner's words left something open (`docs/reviews/migrant_walkthrough_2026-12-12_second_pass.md`, "Choices made by the AI") were put to the owner as a numbered list, C1 to C16, and point 9 of the ten points after `in_2704` asked about them. He took them as a whole. The numbered list was in the conversation and is not kept in the record, and the report lists more choices than sixteen, so the record cannot say line by line which of this entry's choices were among them. They are read here as standing, his to change: what this entry marks as the AI's own from that pass, "for the owner to review", is no longer waiting on a review, and any one of them can be put to him again where it matters. Not covered: anything chosen after that message, which stays the AI's, unreviewed. In this entry that is the Built list above: the switch's name and its two places, kept with the browser, what an open sketch shows, the state's words on the bar, the two colours and colouring by sketch, and the History rows' words. The "after review" changes in that list were made in the same pass.

**Not built (2026-12-13):**
- **The marks and dimensions while a drawing tool or an operation is on.** They are bubbles that take a click, so showing them then would change what a click does; it needs a bubble that lets clicks through, and a look in a page. The state on the bar and the colour do stay on then.
- **Colour by line** (which lines are still free): needs the solver to report freedom per part.
- **A sketch whose parts belong to no sketch** (an older file): its state is on the bar, its dimensions and marks are not all shown.
- **A push or pull inward named as a cut, and a tied parameter shown on a row:** not in the decided list; not built.
- **The preset that turns the switch on** (`dec_first_setup_presets`) was not part of this build; it was built the same day (the three programs' presets turn the switch on, the AI's choice).
- With the switch on there are more bubbles over the sketch; those of the switch alone let clicks through (above). Whether they are in the way of what is read, and whether a person expects to click one without selecting its part first, is for a page check and the owner.

## Rationale

The plain display is the owner's choice for a person who has never used CAD: nothing is drawn that was not asked for. A person from another program reads a sketch by its dimensions, its marks and its colour, and reads a feature list by its amounts. Keeping this to drawing only means the two kinds of people use the same app with the same behaviour, and the switch cannot change a model.
