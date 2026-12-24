---
id: dec_feature_text
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_sketch_exact_curve: the curved sides of a letter are exact curve sides of the sketch (a Bezier piece stored relative to its chord), and reach the kernel as that entry's sides do
alternative_to:
---
# Text that cuts into a body or adds to it

**Proposed by the AI from the walkthrough of `in_2689` (section 11b of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`); approved by the owner. `in_2703`: "F14 Sure we can add text cutting into bodies or adding to bodies if you think we should." `in_2704`: "F14 okay."**

**Decided.** A text tool: typed letters become outlines in a sketch, which cut into a body (engraved) or add to it (raised) as any other sketch figure does.

**Built (third pass, `in_2705`; nothing of it has been run in a page or by a test yet, see "Not checked").**
- **Where it is.** Text is in the ring's Sketch category with the other sketch tools (after Project) and is a keyboard action with no key of its own (Settings, Keys, Sketch: "Text").
- **How it is used.** The tool asks first: the words, the font (a choice of the fonts the app ships), the height in mm and the angle in degrees. The question says under the words what it would refuse, before it is closed. Then the tool waits for one click: the text starts there (the left end of its base line), on the plane of the open sketch, or else on the plane or flat face clicked (a face gets its sketch plane as any drawing on a face does). While it waits the letters are shown at the pointer as they would stand. Esc leaves with nothing made.
- **What it makes.** The outlines of the letters, as lines of the sketch that close profiles. Straight sides are lines; curved sides are exact curves (the font's own Bezier pieces, `dec_sketch_exact_curve`), not runs of short lines. After the click the material of each letter is selected (the inside of an O is its hole, not a figure of material), so Push pull follows directly: pulled out it adds to the body, pushed in with a depth it cuts into it. That is the extrude that was there; nothing new was made for the body.
- **It stays text.** The scene keeps a record for each text (`Scene.texts`, `app/src/operation/text.ts`): its words, font, height, the plane, where it starts on the plane and its angle. The outlines are made from the record each time and are not written to the file. Made, changed and deleted by commands (`addText`, `setText`, `deleteText`), so it is in undo and the file.
- **Changing it later.** With a text selected (any of its lines, or the figures of its letters) a "T" button stands in the row of what is selected, and the ring's Text opens the same question for that text ("Edit text"): words, font, height, angle, and whether it stays where it is or the next click says where it starts.
- **Extruded letters follow.** A step made from a letter follows a change of the text. A new height, place or angle keeps every outline's name, so the steps are untouched. New words or a new font: the steps take the figures of the new text in reading order (the second figure of the old text becomes the second of the new, with its holes). The change is refused, with the reason, when a step would be left without a figure (the text made shorter under an extruded letter), or when the model cannot be made from it (the change is tried against the steps first).
- **A plate cut by the letters follows too (after review).** A step counts as made from the text when a letter is its figure and also when a letter is a hole of its figure (a rectangle drawn round the text and extruded, the letters left out of it). Such a step follows new words or a new font hole for hole in reading order, Delete text is refused while it is there, the question says a step is made from the letters, and the steps are watched when the text changes. A hole that is not the text's (a circle drawn by hand) stays where it was, beside the letters in a plate or inside an extruded letter.
- **Refused or kept (after review).** Whether a placing or a change was refused is told by the history not having moved on, in the click and in the question alike. A change that was kept with something said about it (a later step that cannot be made now, a constraint that holds nothing) stays, the letters are selected, the tool is put away, and what was said of the change is what the bar shows.
- **Its lines are the text's.** They cannot be dragged or deleted one by one. Delete on a selected text is "Delete text" and takes the whole text; it is refused, with the reason, while a step, a constraint or a dimension, or a drawn line is made from it. A sketch deleted whole takes its texts with it. A letter in a figure that is moved, turned or scaled as a sketch figure takes its whole text.
- **What is refused, in words.** No words; a second line (a new line or a tab); more than 120 characters; a height outside 0.5 to 2000 mm; a font this version of the app has not (a file from a later version); a font with no outlines; a character the chosen font has no outline for (named, with the advice to take it out or choose another font); only spaces; a click on a round face ("a round face cannot take text yet ... Put it on a flat face or on a plane"), which is not passed through to the plane behind it.
- **The fonts.** DejaVu Sans, DejaVu Serif and DejaVu Sans Mono 2.37 (the Bitstream Vera licence with the DejaVu changes in the public domain: permissive, allows changed forms under the DejaVu name; recorded in `docs/licenses.md` before the data was made, the licence text is beside the data in `app/src/operation/fonts/`). The app holds their outlines as data files, written once by `tools/fonts/make_font_data.mjs` with opentype.js (MIT, a tool only: the app does not load it). About 340 characters each: Latin with the accented letters of the European languages, digits, punctuation, and signs a drawing uses (the diameter sign, degree, plus-minus, micro, Omega, arrows).

**The AI's own choices, not the owner's (to confirm or change).** The entry had left open which font and whether the text stays editable; the builder's task for `in_2705` asked for a choice of fonts and for text that stays editable.
1. The three fonts above, and that set of characters. No bold or italic.
2. "Height" is the height of a capital letter in mm; a new text begins at 10 mm, in DejaVu Sans, and then with the last answers given in the visit.
3. One line for each text; the letters are spaced as the font says, with no kerning.
4. The text is asked for in a question and then placed by one click, with the angle typed in the question (no handle to turn it by hand).
5. One ring item, "Text": with a text selected it opens that text again. The same from the "T" button beside a selected text.
6. Extruded letters follow in reading order; a change that would leave a step without its figure is refused; letters that are new after a change are not extruded by themselves (the message says so, and they are selected with the rest).
6a. (After review.) In a plate with the letters as holes: when the changed text has fewer letters, the holes of the letters that are gone go out of the plate and the bar says so ("no longer cut out"); the change is not refused, unlike an extruded letter that would be left with no figure. Letters that are new are not cut out of the plate by themselves; the bar says they are not in those steps yet.
7. The outlines cannot be moved by hand, taken apart or deleted singly; Delete takes the whole text.
8. A round face is refused in words; text wrapped round a cylinder is not offered.
9. The limits (0.5 to 2000 mm, 120 characters) and the starting values are in `settings.text`.
10. No key of its own.

**Not built.**
- Text along a curve, and text wrapped on a round face.
- Several lines in one text, alignment (centred, right), letter spacing, kerning, bold and italic.
- A font of the user's own (a file picked from the computer), and any script beyond Latin, a little Greek and signs.
- Dragging or turning a text by hand; it is placed again through its question.
- A text turned into ordinary lines to edit them ("explode").
- A row for a text in the History list; the app's own page that shows the licences of what it ships (the font's licence is in the repository and beside the data, and is not shown in the app).
- A mirrored text (for a stamp) other than by mirroring the body.

**Not checked.** The house rule allows no test, page or kernel run in a building session. The code compiles and has been read; `app/test/text.test.ts` is written to be run later (its file test was wrong as first written: a file that is read has no outlines until the scene is derived, and the test now derives it first; reading a file was left as it was). Also for a real page: a plate with the letters as holes after the words are changed, and a text with extruded letters put somewhere else by a click when a later step then cannot be made. What most needs a real page: that the figures of the letters come out as faces of the sketch and extrude (the kernel making a profile wholly of exact Bezier sides, with holes), how long a sketch with a long text takes to derive, the letters shown at the pointer, and the click on a face of a body.

## Rationale

The printing hobbyist looked for it; SVG import of text converted to paths is the workaround today. Letters as ordinary sketch figures need no new kind of body and no new operation.
