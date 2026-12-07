---
id: dec_menu_picking
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2106, in_2110, in_2113, in_2114, in_2115, in_951, in_666, in_661, in_542, in_541, in_540, in_539, in_538, in_463, in_464, in_465
date: 2026-11-15
depends_on:
alternative_to:
---
# Every operation of the menu can be chosen first, and what it needs clicked after

`in_463` asked whether any menu item could always be chosen, the right things being clicked afterwards to complete the operation, and what the edge cases are. **Answer: it works, as a "command first" mode, and it needs these decisions.**

**How it would work (the AI's proposal):** an item that cannot start from what is selected is no longer dimmed; choosing it opens the operation in a *picking* state: a bubble says what it waits for ("click a closed sketch, then the lines of the path"), only things of the kinds it can use are lit and can be clicked, each click adds to the operation's selection, and the operation begins by itself when what it needs is complete (a single target) or on the check, Enter or a click in empty space (as operations now apply on that click, `in_463`). With the right things already selected the item runs at once as today, so nothing gets slower. The revolve already waits this way (`in_435`), and the sketch tools do.

**Edge cases:**
1. *Is a click an argument or a selection?* In the picking state it is an argument; Esc or the cross leaves the state and clicks select again.
2. *Order and roles:* operations with more than one role (sweep: shape then path; mirror: what then across what; loft: order matters) need each pick given its role, in the order the bubble names, or the picks sorted by kind when that is unambiguous (a closed sketch is the shape, lines are the path).
3. *Ambiguity:* a face clicked could mean the face or the body (push / pull, hollow); the state says which it takes.
4. *Nothing to pick:* an item with no possible target in the model (a sweep with no sketch drawn) says so at once instead of waiting.
5. *Operations that take a number:* the number's bubble appears once the picks are complete.
6. *Touch and game mode:* a tap or the crosshair's click is the pick; the helper bubble has to be there for both.
7. *Several picks of one kind* (loft sketches, a repeat's parts): they end on the check, since no count says when it is complete.
8. *Undo and cancel:* a picking state makes no step; leaving it leaves nothing behind.
9. *Menu size:* nothing is hidden or dimmed any more, so the ring shows every operation; the *why not* text becomes the bubble's prompt.

**Built (`in_464`, approved as proposed):** `AppState.picking`: an operation of the menu (the ring no longer dims one for want of a selection; its tooltip says what it needs) chosen without what it needs waits, says what to click, and shows the check and the cross. A click gives it that thing (a world plane under the pointer is background, not a thing). The operations that take one thing begin at once (`finishPicking`); a loft and a sweep take several (each click adds, as Shift does) and begin on Enter, the check or a right click; Esc, or a click on nothing with nothing to start it, leaves the waiting; any tool or operation begun leaves it. With the right things selected the item runs at once, as before. **Only the right kinds are lit and picked (`in_465`):** while an operation waits, the pointer lights only what it can use (`canPickFor`: a sweep takes a closed sketch or a line that is no part of one, a loft closed sketches, any other operation what it can start from alone, tested by starting it on that thing) and a click on anything else leaves it waiting and says why it cannot be used. **Not built:** saying at once that there is nothing in the model it could use; the roles of a mirror's picks (it takes what is selected).

**The ring's words and shape (`in_538`):** every tooltip is one or two words (the reasons are no longer in them: a dimmed bubble pressed says why, and the ring stays open); every category opens even when nothing in it applies now (it is only dimmed); the Delete bubble became the **Actions** category (Undo, Redo, Delete; since `in_1281` Delete is one bubble again with no list and Undo and Redo are in the ⋯ list, `dec_chord_and_trash`); **All bodies** joins the Select category; Paste has a clipboard icon and Push pull a simpler one (a face and an arrow). The ⋯ menu lost Undo, Redo and Select several (the state and its Shift-click on a tap are gone with it). `menutips.test.ts` checks every label of the ring in six states is at most two words.

**Select several by touch (`in_539`):** *Select several* left the ⋯ menu (`in_538`); its place is **Add mode** in the ring's Select category ("Stop adding" while on), and a pill at the bottom left (`addchip.ts`): "+ Add more" offered on a touch screen while something is selected, "Adding: tap to add or remove · Done" while it is on. While on, every tap is a Shift click (`AppState.adding`, `controller.ts`), so a tap on what is selected takes it out; a tool, an operation, a repeat or a waiting operation keeps its own clicks. Esc ends it, keeping what is selected (the next Esc clears the selection; a tool, operation or repeat that is open takes the first Esc, `in_540`). The form is the AI's reading (the human left it open).

**The ⋯ list's rows (`in_541`):** its rows are one or two words too (Reapply mates, Export body, Clear cache, Share state, All constraints / Key constraints, Clearance 0.2, ✓ Edge lines, Pan medium, Scroll auto / pans / zooms); the long reasons are no longer tooltips: a dimmed row pressed says why (`say:` action, `onBlocked` in `ui/menu.ts`). `menutips.test.ts` checks every row in every state.

**Esc and the ring (`in_542`):** Esc ends the ring, whatever ring it is on, and the selection stays (the next Esc clears it). Outside game mode it already did; in game mode the key leaves the game and sent no intent, so the ring stayed up: now it closes in the same press (`main.ts`).

**Built after (`in_951`, the human: "anything in the menu can be selected... it should actually help you select those items"):** (1) a dimmed item of the menu whose reason is a selection ("select a line first", "select two circles first", "select a body", the mates, Hard body, Group...) can be pressed now: the menu steps aside, the message and the bubble beside the buttons say what to select ("Select a line first: click it"), and the item **runs by itself as soon as what it needs is selected** (`AppState.awaiting`, `settleAwaiting` in `pointer.ts`, called by `reduce` when the selection changes); Esc gives it up, and choosing anything else does too. A dimmed item whose reason is not a selection ("nothing to undo", "no bodies yet") is only explained, the ring staying, as before. (2) An operation chosen with nothing selected (`picking`) says what is missing in its bubble (`startOp`'s own words: "Select a closed figure first") and no longer "Click what it needs". **Not done:** a step-by-step prompt for the operations that need several kinds of thing in turn ("a face, then a line"): the first thing missing is said, then the next when it is selected; the gear box's own items (Edit, Mesh, Helix on the icon over a gear) are only there when a gear is pointed at.

## Rationale
It changes how every operation of the menu starts; kept the select-first path so nothing gets slower, and the many-things operations wait for an explicit end because no count says when they are complete.

**Nothing is left out (`in_661`):** an icon or a row that cannot be applied is dimmed and says why when pressed, never left out: the Constraints category lists every relation that fits the selection (dimmed when it cannot be applied), and the ⋯ list always has Reapply mates, Clear cache and Build. The Edge lines, Pan and Scroll rows moved to the settings page (`dec_settings_page`).

**The constraint list is whole (`in_666`):** the Constraints category lists every constraint and mate the relations table knows, in sub-rings by what they apply to (Point, Line, Circle, Two points, Point-line, Point-circle, Two lines, Line-circle, Two circles, Faces axes, Bodies), whatever is selected; one that the selection is not for is dimmed and says what to select ("select two lines first"). The ring never changes shape with the selection (`constraintlist.ts`).

## The ring after `in_2106` to `in_2115`
- **No bubble is drawn faded** (`in_2106`): one that cannot start from what is selected says what it needs when pressed. **One icon size** everywhere.
- **The Constraints ring follows what ordinary CAD users expect** (`in_2110`), and everything suggested is in it (`inv_suggested_is_in_ring`): *On* is Coincident (a point on a line or circle), the two ways two flat faces meet (`mate:flush`, `mate:level`) are Coincident, *Fixed body* is **Fix** on a body, *Hard body* is **No overlap** (**Allow overlap** when it is on); Concentric stays. **Built:** these. **Collinear** (`in_2116`) is an action that makes the two relations that say it (Parallel, and one end of the first On the second), not a relation of its own: the solver and saved files are unchanged. **Dimension** is one entry; a distance between two points has a button on its bubble that takes it straight, across (`hdistance`) or up (`vdistance`) in turn (`act: "axis"`, `doRelation`); the number is what the points measure the new way. The ring has 15 entries (the cap), so the outer-row stagger of a ring too long for one round (`in_1922`) is gone (`in_2117`): no ring has more than 15 options (and Back), and a ring is one round, as wide as its bubbles need.
- **Move ring:** Pivot reads **Stop turning** when a body that turns is selected, Glue reads **Unglue** when a glued body is (one button each). Scale is in the body group (Shape), as before.
- **Keyway:** *Mesh shaft to bore* (select a keyed bore: makes the shaft that fits) and *Mesh bore to shaft* (select a keyed shaft: makes the bore, a hub); **the key is an option of either** (`in_2117`): the keyed shaft and the keyed hub (so Mesh to a bore or to a shaft too) have a *Make the key too* choice (No or Yes, only for a key, and not for a shaft keyed at an end), which adds the key as a body of its own standing in the slot (`modelkeyway.ts` `madeKey`); *Make the key* is no longer an entry of the Models ring (it stays on the chip of a keyed body). The makers and the mesh operations share the icons: the bore's is the old key cut, the shaft's one circle with a key on it.
- New icons (`ui/icons.ts`): Coincident a dot, Midpoint a line with a dashed line from its middle, Pivot a dot with a circular arrow, Glue and Unglue a line, an arrow or an x, a line, Link joints two links, Parts three separate parts, Planetary a central gear with three smaller, ANSI and ISO sprockets and the clock rack. The padlock is Fix and the Constraints button both.

## Models and the body icons (`in_2119`, `in_2120`)
- **Models** (icon: a statue) has four groups: **Gears** (as it was), **Bearings**, **Drives** (an **Engine** group of engine, piston and rod; gearbox, differential, cycloidal drive, Geneva drive) and **Wheels and shafts** (wheel, cut spokes, keyed hole, keyed shaft). The keyed bore and shaft are **meshed from the icon on the part** (as a gear's), not from the ring: *Mesh shaft to bore* and *Mesh bore to shaft* are no longer ring entries (`keyway:meshshaft`, `keyway:meshbore`, still run by the chip, `frame.ts`).
- New icons for Revolve (half a goblet turning), Loft (a circle to a square), Hollow (a box opened on top), Boolean (two half discs), Scale (a small square in a bigger one, with a plus), Sweep (an S ribbon).
- *Edit sketch* is out of the Sketch ring (`in_2121`): a sketch tool chosen with a part of a sketch selected already continues that sketch (`beginTool`, `into`), and the Sketches list has its own edit (`in_1978`).

## The View ring, Undo and Redo, Settings (`in_2122`)
- **Gearbox** is in the Gears group (Drives keeps the engine group, the differential, the cycloidal reducer and the Geneva drive).
- **One home for each thing:** the ring is for what is done to the model, the ⋯ list is for the app (Import, Export, Fabricate, Clear cache, Settings). Every way of looking is in the **View** ring, which took the place of the lone Cross section bubble: Cross section, Look at, Wireframe/Solid, Hide body, All constraints, Show cuts, Tape measure, Game mode and Groups. The View sub-list of the ⋯ list (`in_1387`) is gone, so nothing is in both.
- **Settings** in the ⋯ list opens a short list: Parameters and the Settings page. Groups left the ⋯ list for the View ring.
- **Undo and Redo** are round buttons either side of X Y Z at the bottom of the page (dimmed when there is nothing to do), not rows of the ⋯ list.
- *Show cuts* draws the cutting tools of cuts (holes, pockets) as ghost bodies: all of them when on, otherwise only those of the selected figure (`dec_cut_tools`).
- Icon options for Drives (an engine block), the bearings (more 3D) and the gearbox (gears in a box) were offered as a sheet; the pick is not made yet.

## One window frame for ⋯ and History (`in_2123`)
`ui/look.ts` `windowFrame`: a header that stays and a body that scrolls under it. The History list (X corner, tabs, Actions, Insert in the header) and the ⋯ list (the icon's room in the header) are both built on it, so a long list of either scrolls the same way and the cross never covers a row. An empty list says *No history*, *No sketches*, *No bodies* (and likewise groups, constraints) instead of a dash. The Drives icon is a round block with a bore and three plates over it. The ends of a pull's measuring line are amber circles lying on the surfaces, square to the line (`Preview.dotNormal`), not spheres.

