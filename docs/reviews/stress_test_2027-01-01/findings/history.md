# Findings: history, parametric editing, robustness of references

Tester area `history`. Build 8f64cfc3 01-01_03:46, headless Chromium 1280x800, mouse and keyboard only. Scripts and screenshots are in
/tmp/claude-0/s/782312896254/scratchpad/t/history/ . `h.mjs` is the helper library, `build.mjs` + `build2.mjs` build the 12-row test model by hand
(saved as `m12.cad.json` through the real Save dialog and re-opened through the real Open > Browse files chooser in the later scripts).

The test model "m12" (16 commands, 12 History rows), every number checked against hand maths (all exact to 0.01 mm3):
Sketch 1 (rectangle 40 x 20, typed) > Extrude 20 (linked by the bar's "Link to sketch") > Sketch 2 on the top face (circle d8) > cut 8 deep >
Fillet 1 on the hole's rim > Sketch 3 on the +Y side face (10 x 10 rectangle) > boss 5 > Fillet 2 on the top edge at x=20 > Sketch 4 on the boss's front
face (circle d4) > cut 10 deep > Linear repeat of the first hole (2 copies, 12 apart) > Chamfer 1 on a boss edge. Volume 15542.23 mm3.

### history-01  A fillet edited to a size bigger than the part deletes the whole main body and the row is not marked
- Severity: wrong-result
- Steps: 1280x800. Open `m12.cad.json` ("..." > Open > Browse files). History (29,29) > row "Fillet 2 mm" > pencil ("Change the numbers of this step") > type 100 > Enter.
- Expected: refused, as on the plain demo box (there the same edit says "Fillet 5 mm could not be made with this change: a fillet of that size would take all of the body" and nothing changes), or the row red with the fillet left out.
- Actual: the 40 x 20 x 20 block is gone. Only the boss is left: volume 15542.23 -> 432.08, bbox [-15,10,5]..[-5,15,15]. The row reads "Fillet 100 mm" with no mark; the only marks are a "?" on the repeat. The bar says either "the fillet could not be made as a smooth round at this size, so the corner was cut away as far as the faces beside it allow: check the shape, or use a smaller size" or (second try) only "a copy of this cut takes nothing away from the body", which is about another step. With 30 instead of 100 the block is sliced by a 30 mm arc that is not tangent to either face (volume 12296.73), also unmarked. One Ctrl+Z brings it back.
- Reproduced: 2 of 2 (`v1.mjs b`, `f1.mjs`). Screenshots `f1-m12.png` (100), `f1-m12-30.png` (30).
- Cause (guess from the messages): the "would take all of the body" refusal only fires when nothing at all is left; a boss that survives makes the check pass, and the "made as a region" fallback then removes everything the radius reaches.
- User impact: one typo in a fillet size silently replaces the part by a fragment; if the view is not on the part the person can save and export it. I would fix before launch (refuse, or mark the row red, whenever the "region" fallback removes more than the fillet itself could).

### history-02  In a repeat of a feature, "3 Tab 12 Enter" repeats the whole body 312 mm away instead
- Severity: wrong-result
- Steps: 1280x800, open `m10.cad.json` or `m12.cad.json`. History > click row "Extrude 8 mm" (the hole). Right-click empty space (900,300) > Repeat > Line repeat. The bar says "Repeating the feature Extrude 8 mm on its body", two boxes show: Copies 2, Apart 10. Type 3, press Tab, type 12, press Enter (what works in the rectangle tool: 40 Tab 20 Enter).
- Expected: 3 copies 12 mm apart of the hole (or Tab moving to the other box).
- Actual: the first digit goes to Apart (not Copies). Tab does not go to the other box: it switches the bar from "This feature" to "The whole body" and keeps the typed text, so 12 is appended: Apart = 312. Enter makes "Body 2 · Linear repeat (linked)": a second whole body 312 mm away (volume 15949.35 -> 31898.70, bbox x to 332). No message. The copy is far off screen, so the person sees "nothing happened".
- Reproduced: 2 of 2 (`c3.mjs`, `c4.mjs`). Screenshots `c4-a.png` (before), `c4-b.png` (after Tab).
- Cause: Tab is "steps through its options" for a bar with radio options (`app/src/ui/toolchip.ts:363`), and a repeat of a feature adds the radio pair "This feature / The whole body"; elsewhere Tab goes to the next number.
- User impact: the same keys mean two things in two tools, and here they silently change what is being repeated. Should be fixed before launch (Tab to the next number box whenever there are two number boxes).

### history-03  The pencil never shows the step's present number, and never shows that it is tied to a parameter or which formula
- Severity: confusing
- Steps: open `m12.cad.json`, History > any extrude, fillet or chamfer row > pencil. Also: add parameter h = 30 ("…" tab > Params), pencil on "Extrude 8 mm", type h/2, Enter, then press the pencil of the row again.
- Expected: a box holding the present value ("8", or "h/2") ready to be edited, as in Fusion / Onshape / FreeCAD.
- Actual: only an arrow appears; there is no number on screen until a key is typed (the row label is the only place to read it). For a tied value nothing says "h/2" anywhere: the row reads "Extrude 15 mm", the Params list reads "h = 30 · 1 number tied to it" but not which one. Typing a plain 5 over it drops the tie with no word (Params then shows "h = 30" with nothing tied).
- Also: a renamed step loses its number in the list ("Fillet 2 mm" renamed "Top round" shows only "Top round"), so then the size can be read nowhere (`y3-renames.png`).
- Reproduced: 2 of 2 (`q1.mjs`, `p5.mjs`). Screenshots `q1-0.png`, `p5-reopen.png`.
- User impact: a parametric model whose formulas cannot be read back is hard to trust or maintain. Not a blocker for a first launch, but it is the first thing a CAD user will look for.

### history-04  A formula typed at the pencil takes two undos, the first changes nothing
- Severity: confusing
- Steps: as history-03 (h = 30, pencil on "Extrude 8 mm", h/2, Enter). Press Ctrl+Z three times.
- Actual: command count goes 17 -> 19 for the one edit. First Ctrl+Z: "Undid: a change to Extrude 15 mm", nothing changes (volume stays 14838.51, row still "Extrude 15 mm"; only the tie is gone). Second Ctrl+Z: same words, now the depth goes back to 8. (A plain number is one undo. A change of the parameter itself that moves three steps is one undo and says all three: good.)
- Reproduced: 2 of 2 (`p2.mjs`, `p5.mjs`).
- User impact: small; undo feels stuck once.

### history-05  Adding a parameter with a name that exists overwrites it silently; h and H are two parameters; no rename
- Severity: confusing
- Steps: ?demo=box, History > "…" > Params. Name h, value 5, Enter. Again name h, value 7, Enter. Then name H, value 9.
- Actual: the list shows one "h = 7" (no "h exists already"), then both "H = 9" and "h = 7". In `m12` with h driving two steps, adding h = 5 again rebuilt the model at once (the body shrank, bar: "this no longer touches the body: it stands apart as a body of its own"). A parameter's name cannot be changed afterwards (only its value is a box). Names with non-ASCII letters ("längé") are refused although the message says "letters" and the app ships German and Vietnamese.
- Reproduced: 2 of 2 (`p3.mjs`, `p4.mjs`).
- User impact: a slip in the add row changes the model; low.

### history-06  A parameter set to 0 is accepted and the model collapses, with a message about something else
- Severity: confusing
- Steps: `m12`, parameters h = 30 and w = h/10; pencil "Extrude 20 mm" <- h, "Fillet 2 mm" <- w, "Extrude 8 mm" <- h/2. Params: set h to 0, Enter.
- Expected: refused like a 0 typed at the pencil ("nothing is made: a distance of 0 makes nothing").
- Actual: accepted. The main body is gone (volume 432.17, only the boss; kernel error on the base step "a distance of 0 makes nothing"). The bar says: "a round or chamfer could not be made on the body as it is now and is left out (the size must be at least 0.01 mm: a round or chamfer of less is not made (a size that small cannot be told from none, and the kernel does not finish it)): press Pick again in the History, or undo". That is about the fillet, has brackets inside brackets, says "the kernel", and never says the base extrusion is now 0. h = 9999999 is accepted too (volume 7.5e9 mm3, 10 km tall).
- Reproduced: 2 of 2 (`p3.mjs`, `z4.mjs`; the second time with only the base tied to h the bracket in the message read "(an edge this step works on is not on the body any more)", the base row read "Extrude ✕" with no number, and undo said "Undid: a change to Extrude"). A 0 typed at the pencil is refused, 3 of 3 (`v1.mjs`). Screenshot `z4-h0.png`.
- User impact: one undo fixes it; the message sends the person to the wrong step.

### history-07  Number boxes: a decimal comma works at the pencil but not in Params; a space or a second dot is dropped and the rest is applied
- Severity: confusing
- Steps: `m12`, pencil on "Body 1 · Extrude 20 mm": type "20,5" Enter -> 20.5 mm (good). Params value "10,5" -> "h: unexpected ","" (refused). Pencil "10 20" Enter -> box shows 1020 and the body becomes 1020 mm tall (volume 815542.23). Pencil "20.5.5" -> 20.55. Pencil "1e9" -> the e is refused ("that key is not allowed in a number box (digits, + - * /, brackets, a unit)"), 19 stays, Enter makes 19 mm; in Params "1e3" is taken as 1000.
- Good: "1in" -> 25.4, "2 cm" -> 20, "20+5" and "=20+5" -> 25, "abc" and "nope*2" -> refused with "… is not a parameter, or has no value", 0 refused with a clear line.
- Reproduced: each once in `v1.mjs a` (log `v1a.log`), Params ones in `p3.mjs`; earlier round reported 1e2 and 1.2.3 (still there).
- User impact: a mistyped number is applied as a different number instead of being refused. Low, but cheap to fix (refuse the Enter when a key was dropped).

### history-08  A minus typed into a fillet's pencil turns it into a chamfer, silently
- Severity: confusing
- Steps: `m12`, pencil on "Fillet 2 mm", type -2, Enter.
- Actual: the box shows "2", the row becomes "Chamfer 2 mm" and the edge is bevelled (volume 15542.23 -> 15519.39 = +17.17 fillet back, -40.00 chamfer: exact). No message. (In the file a chamfer is the fillet step with a negative value, which is probably why.)
- Reproduced: 2 of 2 (`v1.mjs b`, `z4.mjs`).
- User impact: low; surprising.

### history-09  Pushing a face down past the floor of a blind hole turns the hole into a peg
- Severity: wrong-result
- Steps: 1280x800, http://localhost:5173/?demo=box. Mouse to (100,400), press C, click the top face (640,198), type 8, Enter, Esc. Click inside the circle (640,198), type -8, Enter (hole d8, 8 deep: volume 15597.88). Click empty space (1100,650). Click the top face away from the hole (projected point x=10, y=0, z=20, about (590,222)), type 5, Enter.
- Expected: a 5 mm thick plate with a through hole (40*20*5 - pi*16*5 = 3748.67), or a refusal.
- Actual: row "Push / pull 15 mm"; a 5 mm plate with a solid d8 cylinder standing 7 mm proud where the hole was: volume 4351.86 = 4000 + pi*16*7, bbox z to 12. No message, no "?" on any row. (With 15 instead of 5 the result is right: 11849.20.)
- Reproduced: 2 of 2 (`z2.mjs` V1b, `z3.mjs`). Screenshot `z3-after.png`.
- Cause (guess): the push moves only the chosen face; the hole's floor stays at z=12 and its wall is turned inside out.
- User impact: material appears where a hole was, silently. Rare gesture, but a wrong solid. Refuse or mark it before launch.

### history-10  A number typed on a selected face is the new total size, not the distance, and nothing on screen says so
- Severity: confusing
- Steps: as history-09 up to selecting the top face of the 20 mm box. No number is shown, only an arrow. Type 5, Enter. Same on a side face: select the +Y side face of the 40 x 20 box with a d8 hole and rim fillet, type 5.
- Expected (Fusion / SketchUp / Onshape habit): the face moves 5 mm. Or the box shows "20" first so the person sees they are replacing a size.
- Actual: the body becomes 5 mm tall (the face moved -15) and the row says "Push / pull 15 mm" with no sign or direction. On the side face the same keys are refused with "Fillet 1 mm could not be made with this change: an edge this step works on is not on the body any more" (because a 5 mm wide block cannot hold the d8 hole), which reads like a broken reference since the person thinks they asked for +5. On the linked demo box the change is a new "Push / pull" row, not a change of "Extrude 20 mm", so the list then says Extrude 20 and Push / pull 15 for a 5 mm part.
- Reproduced: 3 of 3 (`z1.mjs`, `z2.mjs`, `z3.mjs`). Screenshots `z3-sel.png`, `z3-typed.png`.
- User impact: the most common direct edit does something else than most CAD users expect, with no preview number to warn them. Worth a visible current value before launch.

### history-11  "Pick again" for a sketch's face is refused because another, unrelated step is broken
- Severity: broken
- Steps: open `m12.cad.json`. History > row "Extrude 5 mm" (the boss) > bin, bin again. Now "Sketch 4 ✕ [Pick again]", "Extrude 10 mm ?" and "Chamfer 1 mm ✕ [Pick again]". Press Pick again on Sketch 4 ("Choose its face again"), click the big +Y face, press Enter.
- Expected: Sketch 4 sits on the chosen face.
- Actual: refused, nothing changes: "Chamfer 1 mm could not be made with this change: an edge this step works on is not on the body any more". The chamfer was already broken before and has nothing to do with the sketch. Only after repairing the chamfer first (its own Pick again, any edge, Enter) does the same Pick again on Sketch 4 work (then the cut lands on the face, volume -125.66: correct).
- Reproduced: 2 of 2 (`w5.mjs`, `w6.mjs`).
- User impact: with two broken rows the person must guess the order of repair, and the message blames the wrong thing. Fix before launch if Pick again is shown as the way out.

### history-12  After a cut made while rolled back, the model shows as the bare first block for 1 to 2 seconds
- Severity: cosmetic
- Steps: open `m12.cad.json`, History, drag the teal bar up to under "Extrude 5 mm" (first). Click empty space. Mouse over the x=20 end face, C, click the face, type 8, Enter, Esc, click inside the circle, type -5, Enter.
- Actual: "Working… Cancel" shows; from about 3.1 s to 4.5 s after Enter the view and the kernel report are the plain 40 x 20 x 20 box (6 faces, 16000.00): hole, rim fillet and boss gone. Then the right model returns (16 faces, 15926.94).
- Reproduced: 2 of 2 (`s1.mjs`, `s2.mjs`, times from `s2.mjs`). Screenshot `s1-notch.png`.
- User impact: a moment of "my features are gone"; no lasting harm.

### history-13  One step that cannot be made takes every later step with it, even unrelated ones
- Severity: confusing (design; recorded as not done in `dec_broken_and_rolled_back_say_so`)
- Steps: open `m12.cad.json`. Edit Sketch 2 (row pencil "Edit this sketch"), click the circle, type 12, Enter, Exit. Row "Extrude 8 mm": click its "Not linked" icon to link it.
- Actual: the two d12 holes of the repeat now touch, the repeat fails honestly ("The shape it would make is not a solid: parts of it touch or cross each other", row "Linear repeat of a feature ✕"), and "Chamfer 1 mm" (an edge of the boss, nowhere near) is red too: kernel error "upstream … failed". A fillet or chamfer that loses its edge is "left out, the model goes on without it"; a repeat or extrude that fails is not.
- Reproduced: 1 of 1 (`z1.mjs`); the base-suppressed and h=0 cases (`b3.mjs`, `z4.mjs`) show the same chain.
- User impact: red rows that are not the cause; Fusion / Onshape users expect each feature to fail alone.

### history-14  New extrusions are not tied to their sketch: editing the sketch does nothing and nothing says so at that moment
- Severity: confusing (the default is the owner's decision, `dec_sketch_body_link`; this is feedback)
- Steps: `m12`, row Sketch 2 > pencil, click the circle, type 12, Enter, Exit.
- Actual: the sketch circle is d12, the hole stays d8 (volume unchanged 15542.23), no message. The only hint is the 6 second bar after the extrude was first made ("Sketch and body fully independent, edits do not inform each other") and the small un-linked icon in the list. The demo box's first body is linked, the person's own are not, so the two behave differently in the same file.
- Reproduced: 1 of 1 (`z1.mjs`), consistent with the decision.
- User impact: "parametric" is the product's first line; a migrant from any history CAD will edit a sketch, see nothing happen and think it is broken. I would say it once in the bar when a sketch with an un-linked extrusion is closed after an edit ("Extrude 8 mm is not linked to this sketch [Link]").

### history-15  The demo box's rectangle has no horizontal / vertical constraints: setting one side's length makes a trapezoid
- Severity: confusing
- Steps: http://localhost:5173/?demo=box. History > Sketch 1 > pencil ("Edit this sketch"). Click the bottom side (640,506). Type 60, Enter. Exit.
- Expected: a 60 x 20 box (a rectangle drawn by the person with R gets horizontal, vertical and length constraints, and does this correctly: 23542.23 in `e1.mjs`).
- Actual: a trapezoid, 60 at one side and 40 at the other (volume 19947.32; the bar says "Under-defined: 7 degrees of freedom").
- Reproduced: 2 of 2 (`b5.mjs` twice). Screenshot `b5-after.png`.
- User impact: the first parametric edit a newcomer tries on the demo gives a skewed part. Give the demo sketch the constraints a drawn rectangle gets.

### history-16  Deleting a step sends its sketch to the bottom of the History list
- Severity: cosmetic
- Steps: `m12`, bin twice on "Extrude 5 mm" (or on "Extrude 8 mm", or on the base).
- Actual: "Sketch 3" (or "Sketch 2", "Sketch 1") leaves its place and is listed last, after "Chamfer 1 mm". After deleting the base, "Sketch 1" is the last row of the model's history.
- Reproduced: 4 of 4 (`b4.mjs`, `w2.mjs`). Screenshot `w4-after.png`.
- User impact: the list no longer reads in the order things were made.

### history-17  Small wording and layout points in History
- Severity: cosmetic
- A cut is listed as "Extrude 8 mm" like a boss; nothing in the row says cut or hole (still as in the earlier round).
- Undo says "Undid: a change" for suppress, reorder and link, "Undid: a change to Fillet 12 mm" for a parameter's change, "Undid: 1 plane" for an undo with no visible effect (each sketch on a face costs one such extra Ctrl+Z: three in the 17-step chain of `u1.mjs`).
- A red "Sketch 4 ✕" row says nothing in the bar when chosen (its reason is only a hover tip); red step rows do say why.
- "Extrude 0.001" is listed as "Extrude 0 mm"; a failed base row reads "Extrude ✕" with no number.
- A long name (60 characters are kept of 200 typed) runs off the panel with no ellipsis (`y3-renames.png`).
- With the list open, Home (zoom to fit) centres on the whole window, so the model sits partly under the panel (`e1-w8.png`, `b5-after.png`); after a height edit the taller model is not brought into view (`b1-after2.png`).
- In Line repeat the "Copies" box can land on top of the History list (`c4-a.png`).
- Deleting a step that later steps need says nothing afterwards in the bar (only the marks appear); suppressing the same step does say it.
- "w uses h" is all that is said when a parameter in use is deleted.
- Reproduced: each seen at least twice across the scripts named.

## Worked well
- Numbers: every volume I could work out by hand matched to 0.01 mm3 through 40+ edits (hole, rim fillet, boss, edge fillet, chamfer, feature repeat, and all of them after changing the base height, width, length).
- References followed correctly when the base changed: sketch-on-face features moved with their face (boss with the +Y face when the width went 20 -> 30 or 8; hole and rim fillet with the top when the height went 20 -> 40 or to a parameter), the edge fillet stayed on its edge when the edge moved or was cut in two by an inserted notch (both pieces rounded). I found no fillet jumping to another edge and no sketch on a wrong face.
- Lost references are honest: a fillet whose edge was chamfered away by an inserted step became "Fillet 2 mm ✕ [Pick again]" and the rest was built; features hanging in the air got "?" with "Keep it". Pick again for edges works and is one undo.
- Rolling back with the bar, inserting a step in the middle, rolling forward: all correct; the History button shows "-5" with the list closed; a file saved while rolled back reopens rolled back.
- Reorder by drag refuses impossible orders in plain words ("Fillet 1 mm cannot go before Extrude 8 mm: it works on a face or an edge that step makes").
- Undo / redo: 17 steps down to empty and back, 30 fast presses, mixed mashing: always exact; undo still works after a reload (through Recents).
- Parameters: names, formulas (h/2), units ("1in", "2 cm"), circles ("the formulas go in a circle"), unknown names, division by zero all handled; one parameter change that moves three steps is one undo.
- Rename (double click) of steps, bodies and sketches; HTML in a name is shown as text; empty gives the default back.
- Messages name steps as the list does; I saw no internal id (s_003) anywhere on screen.

## Earlier findings re-tried
- history-1 (h*2 applied as 2): fixed (h -> 30, h/2 -> 15 exact).
- history-2 (row loses its body eye): fixed.
- history-3 (pencil on an extrude whose sketch was deleted): fixed (20 -> 10 gives 8000.00).
- history-4 (delete-sketch warning wrong): fixed (now "what it made stays, but can no longer be linked to it").
- history-5 (body names renumber): not tried.
- history-6 (step s_003 in a message): fixed ("Fillet 4 mm cannot be made any more: there is no body yet; undo takes the change back").
- solid-1 (minus at the pencil of a cut removes the hole): still there, but now said ("… takes nothing away from the body", "?" on the row, rim fillet red). The sign still means the opposite at the pencil (made with -8, deepened with 10).
- sketch-3 (typed rectangle takes three undos): fixed (one command).
- Fillet edited to 100 on the plain box: fixed (refused with a clear line); but see history-01 for a body with a boss.
- 1e2 / 1.2.3 in number boxes: still there (history-07).
- files-3 (reload starts empty with no hint): still there (seen in `w1.mjs`; not my area).

## Launch view
- The core of this area is in better shape than I expected: geometry is exact, references follow or say they are lost, undo and rollback are solid. I would ship the History list, rollback, reorder, suppress and parameters.
- Fix first: history-01 (fillet eats the body, unmarked), history-09 (hole becomes a peg), history-02 (Tab in feature repeat makes a stray body), history-11 (Pick again blocked by another broken row).
- Then the two things that make it feel non-parametric to a CAD user: no present value or formula at the pencil (history-03, history-10) and sketches not driving their extrusions by default with no word when an edit does nothing (history-14).
- Not covered: touch, bodies deleted from the Bodies tab, Groups and Clearances lists, revolve / loft / sweep / hollow steps in the chain, a face split under a sketch, history-5.
- One harness note, not a finding: twice the "Browse files…" click opened no file chooser on a freshly loaded page; a retry half a second later always worked. I could not tell whether that is the app or my timing.
