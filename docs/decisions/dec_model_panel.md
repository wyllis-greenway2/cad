---
id: dec_model_panel
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2252, in_2014, in_2013, in_2011, in_2010, in_2009, in_2008, in_2007, in_2006, in_2005, in_2004, in_2002, in_2001, in_2000, in_1999, in_1994, in_1993, in_1991, in_1989, in_1988, in_1987, in_1986, in_1985, in_612, in_613, in_622, in_632, in_636, in_637, in_638, in_2022, in_2029, in_2074, in_2079, in_2083, in_2088, in_3131, in_3158
date: 2026-11-16
depends_on:
  - dec_history_navigation: the Steps tab is that History, unchanged
  - dec_hidden_bodies: the Bodies tab is that list, unchanged
  - dec_sketch_recipe_synced: the Sketches tab shows the names and statuses that entry decided; it fixes what the status means
---
# The History list: every step, with two filters (Bodies, Sketches)

**Changed (`in_1985`, approved `in_1986`): the tabs are gone.** The human found the tabs for constraints, parameters and measure confusing ("those would belong to things, and should show as attributes under those things if clicked on") and asked for the history alone with two filter buttons, a bar to go through it, and an eye and a pencil on bodies and sketches. What stands now:
- **One list, History**, opened by its own icon in the upper left (`ui/controls.ts`); the two small icons under the "..." button are gone, and so are the Bodies and History rows of the "..." list. It shows every step, each sketch as a row before the first step made from it. Two filter buttons, **Bodies** and **Sketches**, show only those; pressed again, every step is shown.
- **A bar** lies under the step the model is at; dragged up or down the list, the model goes to the step it is over (`stepGo`, as choosing a row does). What is made at an earlier step still follows `dec_history_navigation` (Insert here is kept).
- **Bodies:** the eye, and a pencil that opens the numbers of the step that made the body. **Sketches:** the eye (one a step has hidden) and the pencil that opens it (`dec_normal_cad_sketches`).
- **Plain lists (`in_1987`):** the Bodies list has no buttons of its own (select all, select none, hide all, show all are gone); a sketch that a step has hidden is shown and put away with an eye, as a body is, and the pencil is only for editing.
- **Three buttons at the top and nothing else (`in_1988`):** History, Sketches, Bodies, the one that is shown lit (this replaces the two filters pressed on and off). No title, no undo and redo arrows, no cross: the icon in the upper left opens and closes the list. Undo and redo are in the "..." list and on the keys.
- **A steady box (`in_1991`):** the list keeps one width (300 px) with the room for its scroll bar always kept, and no line of words stands above its rows (the note about an earlier step is gone from the page).
- **A body's row is the same everywhere (`in_1993`):** in the list of every step (after the step that made it) and in the Bodies list it is a full row with an eye and a pencil, as a sketch has, and no cross (a body is deleted with the Delete key or the ring).
- **Names (`in_1994`):** a body or a sketch can be given a name: a double click on its name in the list puts a box there (Enter keeps it, Escape leaves it, an empty name gives the number back). The name is kept in the model (`Scene.names`, by the body's name or the sketch's id; the command `rename`, one undo) and saved with it; the lists and the messages that name a body or a sketch use it.
- **Constraints belong to their sketch:** the constraints of the sketch that is chosen (everything selected is drawn in it) or open are rows under its row; choosing one selects what it ties, its cross takes it away. A step with a sketch no longer has a "constraints" row of its own.
- **A row only selects (`in_1989`):** no numbers of the selected body or sketch are shown in the list; they are the tape measure's (View, Tape measure, with the thing selected).
- **Parameters** are a list of their own, a row of the "..." list (they belong to no one thing).
The older text below describes what was built before and is kept where it still holds (the sketch statuses and the tabs it names are gone).

**What the human asked (`in_612`, `in_613`, `in_622`):** one place to look at the model, with a filter for what is shown (steps, bodies, sketches, later constraints and parameters), built on the ids that exist; third item of the agreed order.

**What is built, and the choices that were mine**
1. The History and the Bodies lists are the tabs **Steps** and **Bodies** of one panel titled **Model**; a new tab **Sketches** is added. The ⋯ menu's Bodies and History entries open the panel at their tab. Groups stays its own list.
2. **Sketches:** one row for each figure a step (extrude, revolve, loft, sweep) made a body from, named **Sketch 1, 2, ...** (from `in_637`, by the number each figure was given when it was drawn, kept for good), with a second line: the step that took it and a status. The pencil on an extrusion's row shows or puts away its sketch in the picture (the existing control).
3. **Status** (from the steps after the sketch's own that act on its body, taken by the body's name): *as drawn*; *carried by* a move, turn or scale; *changed by* a push or pull; *the body has changed since:* a fillet, a hollow, a cut, a reshape (the last such step is named).

## Second part (`in_632`)

- **Rows under their step:** in the Steps tab each step shows, indented under it, what it owns: its **sketch** (the pencil shows or puts it away, as in the Sketches tab), the **constraints** on its sketch as one row (how many, and of what kinds; choosing it selects the parts they tie) and the **body** it made (choosing it selects the body). A step with none of these has no rows under it. Only the steps up to the cursor have them (the faded later steps do not).
- **Which step owns a constraint** (`constraintOwners` in `panels.ts`): the first step whose figures hold one of its parts, a part being a figure's line or circle or a corner or centre one of them ends at. A constraint on parts no step has used yet belongs to none; one between the body and a sketch goes with the sketch's step.
- **Constraints tab:** one row for each constraint of the model, with its name and number (`rows.ts` labels; `arcEnds` is "Arc meets its ends") and the step whose sketch it is on (or "a sketch not used by a step yet"); choosing a row selects the parts it ties, the cross takes it away (`removeRelation`, one undo).
- **The tabs are now Steps, Bodies, Sketches, Constraints, Parameters;** the panel is a little wider (340 px at most) to hold them.
- **Tests:** `test/modelpanel.test.ts` (the tabs; the rows under a step and what choosing them selects; a step with no sketch has none; the Constraints tab, selecting and removing). Three older tests that read the History's rows (`gizmo`, `import`, `importmesh`, `historynav`) now read the step rows only, since what a step owns is listed under it; what they check about the steps is unchanged.

## Sketch statuses unused and detached (`in_636`)

- **Unused:** a closed figure that is drawn (a loop of lines or a circle on a plane: the derived faces of the drawing, `derivedFaces`) that no step's figures hold is listed in the Sketches tab after the others, as "unused · drawn, not taken by a step yet"; choosing its row selects its face. It keeps the number it was given when it was drawn (`in_637`, below).
- **Detached:** a sketch that was drawn on a face of the body whose plane is no longer in the model (a face named by where it is, gone after the body was changed) says "detached: the face it was drawn on is gone" in place of its status. The step it belongs to is shown red in the History as it is for any step that cannot be made.
- **Tests:** `test/modelpanel.test.ts`: a drawn rectangle is unused and its row selects its face; a step takes it and it is "as drawn"; a figure drawn on the top face of a body is detached when the body is made shorter.

## Names kept for good (`in_637`)

- **A number when a figure first appears** (`operation/sketchnames.ts`, `withSketchNames`, called by `compile` on the scene it hands back): every drawn closed figure, known by the ref of its derived face (`d/loop@<its first line>`, `d/disk@<the circle>`), gets the next number the first time it is seen ("Sketch 3"); those that appear in one command are numbered in the order of their refs. The number stays: taking a step out, using the figure or drawing others does not renumber it, and a number is not given again (`Scene.sketchNames`, `sketchCount`). **Undo goes back to the numbers it had.**
- **Not saved:** a file keeps the commands, and replaying them gives each figure the same number, since a figure first appears at the same command each time (a saved and opened model is tested).
- **Where they show:** the Sketches tab (listed in the order drawn, not the order of the steps; a figure no step has taken is "unused" and keeps its number) and the rows under a step in the Steps tab.
- **A limit, said plainly:** a figure is known by the first of its lines (the oldest, as the ids count up), so a figure changed so that another line becomes its first (the first line taken away) is counted as a new figure and gets a new number; a figure cut by others into pieces (a region) is numbered for each piece.
- **Test:** `test/modelpanel.test.ts`: A drawn then B, extruded B then A: A is Sketch 1 and B Sketch 2 although the steps are the other way; B's step taken out leaves B unused as Sketch 2 and a new figure is Sketch 3; the same after a save and open; an undo takes the numbers back.

## Choosing a sketch (`in_638`)

- **A sketch's row selects the sketch and shows it:** choosing the row in the Sketches tab, or the sketch row under a step in the Steps tab, selects the figure's drawn parts (its outer lines or its circle, and the figures drawn inside it, which are its holes) and shows the sketch in the picture (`showSketch`, as the pencil does), so it can be looked at, measured (the Measure tab) and held by constraints as any drawn figure. For a figure no step has taken, the lines or the circle of its face are selected. The pencil on a row only shows or puts the sketch away, as before.
- **How:** the row has `pickId` (`fig:<step>:<which figure of the step>`, or the figure's face ref); the intent `panelRow` act `pick`; `doSketchPick` in `control/modal.ts`.
- **Said plainly:** showing a sketch shows all that is hidden on its plane (the way `in_211` shows the hidden drawing of a plane), not only this figure; and "editing" a sketch is what the drawing tools and constraints already do to the selected parts: a changed sketch makes the body again from it, as for any edit of a drawing. There is no separate editing mode.

**Not done (each stays for later, with the rest of the order of `in_612`):** status that sees a push of a face that is not on the sketch's body by ref.

- **The icons and the bar up to the sketch (`in_1999`).** The History icon is an arrow going back round a clock, and the ⋯ button is a white round button with a thin dark drawing, both as the other icons are. The X Y Z button of the selected plane has its bold border in the colour of what is selected (teal), not black. The bar can be dragged onto a sketch's row: the model goes to just before the first step made from that sketch (the sketch is there, the step is not).

- **One window for the two icons (`in_2000`).** The History list and the ⋯ list are the same box with the same rows (`ui/look.ts`: `WINDOW`, `WINDOW_ROW`, the hover and lit colours; the ⋯ list's look is the one kept). Each opens out of its icon: the window stands where the icon stood, so the icon is the window's corner and turns into the cross that closes it, and the window grows out of that corner. The History list's three buttons stand beside the cross.

- **The bar goes to the very beginning (`in_2001`).** Dragged above the first row, the model goes to before anything was drawn; the sketches and steps to come are listed faded under the bar.

- **Closing, corners, scroll bar, steady rows (`in_2002`).** A window goes back into its icon the way it came out, in reverse. All four corners are as round as the icon. The scroll bar is thin, without arrows, and kept clear of the round corners. The History list keeps its rows as the bar moves: the bodies of the steps to come are listed faded under them, and a sketch a step to come is made from does not say that no step is made from it.

- **A press on the list ends an operation that is open (`in_2004`).** As a click in the view does: what the operation made is kept, then the press does what it does. So far: Show on the notice of a sketch put away, a row of the History list (eye, pencil, the row), and opening the list. The operation's own boxes (a gear's, a cutter's) do not end it. Which other controls should (the ⋯ list, the X Y Z buttons) is not decided.

- **The icons of a row (`in_2005`).** An eye, a pencil and a cross, always in that order and in the same three places, so they line up down the list; a row that has not got one leaves its place empty. They show on the row that is chosen, open or under the pointer; on the other rows only a closed eye and a pencil that is on stay.

- **Choosing a row, and what ends an operation (`in_2006`, `in_2007`).** A row that is chosen shows what it is about while it is chosen and changes no eye: a step's row lights the faces it made (a round, a chamfer), else its bodies, else what it worked on; a hidden sketch's row shows the sketch until something else is selected; only the eye keeps a thing shown or hidden. The bar and the pencil are what go to a step. The icons are an eye, a pencil and a trash can. The pencil of a step opens it again the way it was made, by its kind: a gear, a cam or a planetary set in its box, a repeat with its bubbles, a step with a face of its own by that face's arrow, the others by their numbers in the list. What belongs to an operation that is open and what ends it is one table, `interaction/opfamily.ts`: inside (never ends it: its helpers, the bubbles of constraints and of the X Y Z mover, looking round), own (click, drag, typing, Esc, undo: their code sees to the operation), outside (everything else: the operation is ended, what it made kept, and then the press acts).

- **One rule for a step's pencil, and the camera (`in_2008`, `in_2009`).** Nothing of the page's state is kept with a step. The pencil goes to the step, selects what it is about, brings it into view and opens that kind's editor in its state; which editor each kind of step has is one table (`STEP_EDITOR`, `interaction/control/modal.ts`), and a kind that is added does not compile until it is in it. The camera comes to what a chosen row or a pencil is about only when some of it is off the page or it is very small on it, keeping its direction; not while the bar is dragged.

- **A row is lit when its thing is selected (`in_2010`).** A sketch's row is lit when what is drawn in it is selected, in the view or by its row, or when it is open, as a body's row is. That a sketch is shown is said by its eye only.

- **Plain rows, and the icon after its window (`in_2011`).** A row of the History, Sketches and Bodies lists is its name (a step's with its value) and its icons, always the same height; nothing is written under it ("no step is made from it yet" is gone; what else there is to say, such as why a sketch is adrift, is on the pointer). When a window closes, its icon's round box comes back only once the window has gone into it, fading in.

- **What is in the list, and a row that flashes (`in_2013`, `in_2014`).** The list holds what builds the model: sketches and steps. A change to something that has a row adds none (a cylinder's diameter is its sketch's circle; a step's number): that row flashes for a moment instead.

**No constraints in the History list (`in_2021` asked, `in_2022` approved):** a sketch's row in the History has no rows of its constraints under it; they are not steps, the list moves by sketches and steps, and undo still goes through each. The Sketches list keeps them under the chosen or open sketch.

**A body and the step that made it are one row (`in_2027`, approved `in_2029`; built, not yet seen in the page):** in the History list a step that made exactly one body is one row with it, named by the body and then the step ("Body 1 · Extrude 20"): the body's eye and name, the step's numbers and cross; choosing it chooses the step, which selects the body. A step that made no body (a cut, a round) is a row of its own; a step that made several (a repeat, a cut into parts) keeps its row with the bodies under it, and a body that a later step splits in two is listed that way again. This is the list only: in the model a step and a body stay two things.

## One window for the left (`in_2074`)
- **The place is the History list's:** every window that stands on the left (the gear box, the fastener tool, the questions of Import and Export, the lists opened from the ⋯ list: parameters, constraints, measure) has the History list's corner, width (320), top and look, and a header row, with its title, where the History list has its three buttons. Built in `ui/slot.ts` (the place, the header, who is on top) and `panelShell` (`ui/panelkit.ts`).
- **They take turns:** the newest covers the others; when it goes, the one under it is there again (the History list is still open under the gear box). The icon in the corner is the cross of the one on top, and pressing it closes that one. The ⋯ list itself stays on the right, out of its own icon.
- **The eye after an extrude (`in_3158`):** a sketch hides after its first extrude; one shown by hand stays shown after further extrudes, except a cut, which hides it so the cavity can be picked. The notice that a sketch was hidden is said only when it is hidden. A sketch kept when its body is deleted has no eye of the person's.
- **Sketches made only of body edges and one new arc (`in_2074`):** a step's sketches are all those its figures' sides come from (`sketchesOfStep`), not the first one's, so a sketch that only a region's arc was drawn in has its eye and is shown through the step. Every sketch has an eye (`in_2079`): the person's eye is kept in the scene (`sketchEyes`, the command `sketchEyes`, undoable); with none turned a sketch is shown until a step takes it, then hidden (`sketchShown`, `operation/ownership.ts`). `consumed(scene)` is what is drawn and picked, with the eyes; `usedBySteps(scene)` is what the steps have used, without them, for the solver and for what is refused. A sketch opened with its pencil is shown. A sketch shown through its step (`showSketch`) is kept shown when an eye is pressed, and that eye is turned.
- **A drawn piece of a hidden sketch (`in_2082`, `in_2083`):** a piece of a line of a hidden sketch that is drawn to outline a region (`consumedFresh`, `in_2031`) can be pointed at (`candidatesAt`, `interaction/picking.ts`: a derived line whose every source is hidden). A click on it picks its line (`d/e_004.s0`) and turns that sketch's eye on (`doClick`, `control/pointer.ts`, `sourcesOf`): nothing drawn is out of reach.
- **A selected region is named (`in_2082`, `in_2083`):** a region is no sketch, so no sketch row is lit for it; the Sketches list has a lit first row, "Region · Sketch 2, Sketch 5, 3 edges of the body" (`regionRow`, `interaction/panels.ts`), naming the sketches whose lines are its sides and the edges of the body.
- **Not tried in the page:** built by reading and typecheck.

**Export stands on the right (`in_2252`).** The Export questions stand in a window of the right, where the ⋯ list comes from, as the gear box stands in the window of the left: `rightSlot` beside `slot` in `ui/slot.ts` (its own stack, grown out of its corner), `createDialog(host, "right")` for Export alone, and the ⋯ icon is its cross while it is open (it stands above the window; pressed, the window closes). Import and the other questions (path repeat and the like) are still on the left; moving them is a one-word change each. I read "the right hand side menu" as the ⋯ list's place.

- **Three tabs and a "…"** (`in_3131`): History, Sketches and Bodies are side by side; Params and Groups drop from the "…" after them. Groups is no longer in the View ring.
- **Out of the View ring** (`in_3131`): Show cuts and the axes and planes are settings (the axes one is how a new or opened project starts; the dot at the origin still switches them); the detailed display was on the Settings page already. Group and Ungroup also stand in the bottom bar while offered beside the selection.

## Rationale

The tabs reuse the two lists the human already works with and add the one list the sketch decision needs, without a second way to open each. The status is read from the steps' own parameters, so it needs no new stored data; stored names are the part that cannot be done without a data change, so they are left as a stated limit rather than guessed.

**No constraints under a sketch (`in_2088`):** the History and Sketches lists do not list a sketch's constraints, nor "N constraints" under a step; the Constraints list has them.
