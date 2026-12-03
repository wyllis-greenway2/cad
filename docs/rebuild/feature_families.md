# The old prototype's features, grouped by what they share

Made from all 261 rows of `prototype_behaviours.md` plus the 4 rows of 3l (`in_1830`, `in_1831`): every row is given one group below, by what it asks the code to do, not by which screen it is on. A row's status is the one in that file. The groups are the *shared mechanisms*: each is built once and the rows of its group plug into it. **This is a proposal; nothing here is accepted until the human says so (`CLAUDE.md` rule 3).**

## What looking at everything changed (against the four families first proposed)

The first proposal came from about 20 body rows. With all 265 in view:

- **Number fields are not an operation's detail; they are a base of three groups.** The same "a list of named numbers, one active, typed over, Tab to the next, a lock" is wanted by drawing tools (SK-31 to 35), by dimension bubbles (CN-34 to 46) and by operations (MD-30 to 32). It is built once and the operation, the drawing tool and the bubble each use it. This is the biggest change.
- **Slots (waiting for more picks) are one mechanism for eight rows**: hollow's open faces, boolean's two picks, revolve's axis, sweep's path, loft's profiles, the cut tool's parts (BLD, plus MD-16 and MD-17 which say how the wait is shown).
- **Place covers sketches as well as bodies** (SK-87, 89, 90 beside MD-71 to 73): one map, a target that says how to apply it and keep a copy.
- **Three groups the sample did not show, and the largest unbuilt block among them: inference** (snaps, hints and guides: 23 rows, 19 missing). It is one pure function used by drawing, dragging and moving. The ring, menus, keys and touch (34 rows, 17 missing) and the bubbles and suggestions (49 rows) are the other big ones.
- **Drag in a sketch (DRG) is mostly built** (4 of 9 built, 4 partly); drawing tools (DRW) are about half built.

## The bases, each built once

| Base | What it is | Groups that use it |
|---|---|---|
| Fields | a list of named numbers, one active, typed, Tab, nudged, locked | FLD, OPS, DRW, MRK |
| Selection set | refs, mode, filter, click counts; box, similar, all as ways to fill it | SEL, PLC, BLD, OPS |
| Slots | what an open operation still waits for, and what fills it | BLD, OPS, PLC |
| Transform | a map (move, turn, scale, mirror) plus a target that applies it and keeps a copy | PLC |
| Inference | pointer and nearby things in, the snap, the hints and the guides out | INF, DRW, DRG, PLC |
| Placement of bubbles | one engine that keeps marks off each other | MRK, SUG, FLD (already built, CN-16 to 21) |
| Refusal and notice | one path: flash, one button, one sentence; a notice list | SUG, DRG, OPS |
| Cancel stack | each open thing pushes itself; Esc and the cross pop it (in place of the old Esc chain, SK-13, MD-85, marked as not to copy) | INP |

Of these, **Fields, Slots and the Selection set change the shared base and the vertex pick type is new**, so each is asked about before it is built (the roadmap's Group B rule, `in_1720`).

## A build order, from dependency and from what is missing

1. **Fields** (FLD: 11 of 20 missing), proved on the operation bar and on one drawing tool.
2. **Selection set** (SEL: 13 of 19 missing), vertices asked about first.
3. **The pull family on both** (OPS: hollow, two-distance chamfer, wall radius, offset on a sketch).
4. **Slots and build from picks** (BLD, all 8 missing): boolean, mirror's plane, revolve, then sweep and loft.
5. **Place** (PLC: 9 of 12 missing), on bodies and sketches.
6. **Inference** (INF: 19 of 23 missing).
7. **Ring, keys, touch, cancel stack** (INP) and **the rest of marks, suggestions and refusals** (MRK, SUG), which can be taken along the way, because each earlier step adds rows to them.
8. Last: view and planes (VEW), model record (MOD), looks (LOK), the rest of drawing (DRW).

## Cautions

- I gave each row one group from its one-line summary in `prototype_behaviours.md`, which is itself a condensed form of three research passes. A row may belong to two groups (a sketch offset is both OPS and sketch editing; direct shape editing, MD-76, is both PLC and the engine's face moves); each is put where its mechanism is. Where a row was too thin to place, the old code it cites should be read before it is built.
- The statuses are the ones in `prototype_behaviours.md`. I have not checked them against `next/` today.
- Rows the list marks as hacks (SK-62, SK-16, MD-4's unbound keys, MD-85, MD-54, MD-59, MD-37, MD-23, CN-24) are not copied.

## The groups

| Group | Rows | Built | Part | Differs | Missing | Skip |
|---|---|---|---|---|---|---|
| SEL Selection and picking | 19 | 3 | 3 | 0 | 13 | 0 |
| FLD Number fields | 20 | 4 | 4 | 1 | 11 | 0 |
| OPS Operation bar (pull family) | 18 | 3 | 3 | 4 | 8 | 0 |
| PLC Place (transform a selection) | 12 | 0 | 3 | 0 | 9 | 0 |
| BLD Build from picks (slots) | 8 | 0 | 0 | 0 | 8 | 0 |
| DRW Drawing tools and sketch editing | 32 | 14 | 5 | 2 | 11 | 0 |
| DRG Dragging in a sketch | 9 | 4 | 4 | 0 | 1 | 0 |
| INF Inference: snaps, hints, guides | 23 | 0 | 2 | 2 | 19 | 0 |
| MRK Marks and bubbles | 25 | 7 | 8 | 1 | 9 | 0 |
| SUG Suggestions, helper bar and refusals | 24 | 2 | 12 | 2 | 8 | 0 |
| INP Ring, menus, keys, touch | 34 | 4 | 11 | 1 | 17 | 1 |
| VEW View, planes, cut and looks | 24 | 7 | 8 | 0 | 9 | 0 |
| MOD Model record: history, bodies, parameters, measuring | 6 | 0 | 3 | 0 | 3 | 0 |
| LOK Look: colours, weights, motion | 5 | 1 | 1 | 0 | 3 | 0 |
| OUT Left out (the list itself says so, or a hack) | 6 | 0 | 0 | 0 | 0 | 6 |

### SEL: Selection and picking
One selection model: a set of refs (point, line, figure, face, edge, body), a mode (replace, add, toggle), a filter (what may be picked now), click counts and cycling, and box/similar/all as other ways to fill the same set. Sketch and body share it.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-66 | A click selects what is under the pointer (corner, then line, then face or plane; a shape before the face under it); repeated clicks on one spot cycle "i of n here" | Part |
| SK-67 | Within 10 px of a corner or 8 px of a line picks it | Built |
| SK-68 | Shift or Ctrl/Cmd + click toggles the first thing under the pointer, on or off | Built |
| SK-69 | A double click selects the whole body from any part (even a sketch on its face); on a drawn closed figure with no body it turns the view straight to it | Missing |
| SK-70 | A triple click selects only that part and turns the view straight to its plane | Missing |
| SK-72 | Box select: hold still 0.4 s, then drag; left to right takes what is wholly inside (solid outline), right to left also what it touches (dashed); Shift adds, Ctrl/Cmd takes out; edges first, corners only if no e | Missing |
| SK-73 | Left and right buttons together start a rectangle at once; a finger has Drag select in the ring | Missing |
| SK-74 | A click on blank space lets go of everything | Built |
| MD-2 | Click counts: one selects the part; two the whole body from any part; three only that face and turns the view square to it; two on a flat sketch or world plane turns square to it | Missing |
| MD-3 | Repeated clicks on overlapping things cycle ("2 of 4 here"); order: corners, lines and circles, faces and planes, nearest first | Missing |
| MD-34 | Pointing at a surface lays a flat see-through disc (0.14) at the pointer; a click spreads teal (0.25) over the face from the click in about 520 ms; selected edges are teal lines, corners balls | Part |
| MD-35 | Shift+click adds or removes; Ctrl/Cmd+click adds; a click on a member of a selected group goes one level in | Part |
| MD-36 | Shift+click on whole bodies adds or removes the whole body | Missing |
| MD-38 | Box select on the 3D side (as SK-72), edges first, hidden skipped | Missing |
| MD-39 | Select similar by Kind, Size, Angle (Direction off); chips in the bar toggle each rule; "Select similar (N more)" offered after two like things | Missing |
| MD-40 | All faces, All edges, All vertices, All bodies from the selection; they say what was selected or why nothing | Missing |
| MD-41 | Add mode (touch): every tap adds or removes; a pill "Adding: tap to add or remove · Done" | Missing |
| MD-42 | Group and Ungroup: selecting any part selects the group | Missing |
| MD-44 | A hidden body cannot be picked; over its outline a bar with only an eye appears and brings it back | Missing |

### FLD: Number fields
A list of named numbers, one active; typed digits, Tab, Enter, arrow-key nudges, units, limits and the lock. The same thing serves a drawing tool's size, a dimension bubble and an operation's distances.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-31 | A number chip shows the live size: Width and Height, Diameter, Length, Height of an arc, Edges | Missing |
| SK-32 | Typing digits, ".", "-" and Backspace edits the active field; Tab switches fields; Enter makes it | Missing |
| SK-33 | A typed rectangle size keeps the side the pointer is on; a typed line length fixes the end along the pointer's direction; a typed diameter overrides the pointer | Missing |
| SK-35 | A typed value turns hints off for the size it fixes | Missing |
| SK-64 | Typing a number with a part selected sets its own number: side = length, circle = diameter, arc = radius, two sides = angle, two corners = distance; Enter locks it | Part |
| SK-65 | An arc has a radius and an arc angle as numbers when selected, with dashed radial lines | Part |
| CN-9 | A selected arc shows its angle ("∠") with dashed lines from its centre; typable | Missing |
| CN-34 | A dimension is just its number and a small lock, no box, no label | Differs |
| CN-35 | Locked = closed padlock in teal; measured-only = open padlock at 80%; clicking locks at the number it measures now, again unlocks it back to a live measurement | Missing |
| CN-37 | Click the number: an input (Enter keeps, Esc or clicking away restores, a refused value leaves the old number) | Built |
| CN-38 | A typed value must be finite and above 0 (a mate may take 0); no range UI; angle limits are the solver's | Built |
| CN-39 | A typed number that would break others flashes the refusal | Built |
| CN-40 | Units follow the app-wide number system (mm or inches), no unit text; typed values converted back | Missing |
| CN-41 | Angles always carry the degree mark | Built |
| CN-42 | A diameter shows "Ø", an arc radius "R", an arc angle "∠", the symbol dimmed | Part |
| CN-44 | Numbers a body edge cannot take stay read-only (no cursor, no lock) | Missing |
| CN-46 | Typing digits with a drawn part selected opens the Dimension chip (see SK-64) | Missing |
| MD-30 | While nothing is typed, Arrow Up and Down change the live value by 0.1 mm | Missing |
| MD-31 | A number bubble at the arrow tip shows the live value while dragging; a typed number replaces the drag; the step is made on release, later drags replace it | Part |
| MD-32 | With a handle showing for the selection, typing digits starts that operation with that number (10 on a selected sketch face extrudes 10) | Missing |

### OPS: Operation bar (pull family)
One description (title, chips, fields, arrow, plan) opened by a pick; applied, cancelled, previewed by the real result. Face and edge operations, offset, hollow, scale of a size.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-85 | Offset: drag or type on a selected figure: a closed figure (a rectangle stays one), circle, line, chain, body edges or a face; out positive, in negative | Missing |
| SK-86 | Several enclosed sketches offset together; the arrow stands on the one nearest the click | Missing |
| MD-26 | A dark pill top centre: icon, words, option buttons, a check and a cross; on a finger it moves to the bottom with undo and redo | Part |
| MD-27 | Apply with Enter, a right click or the check (a touch tap away from handles also applies); cancel with Esc or the cross, which takes back every step it made | Built |
| MD-29 | Options in the pill: Face kind (Move, Extrude, Extend), Size kind (Constant, Variable, Two distances, Swap faces), Loft, Sweep, Cut parts, Select-similar rules; Tab and Shift+Tab step through; Shift+Enter flips | Missing |
| MD-33 | Undo steps back one history step; an open operation that made nothing is put away by the first undo | Built |
| MD-46 | A selected closed sketch shows a double arrow normal to it; a selected flat face a push/pull arrow; selected edges a fillet arrow; a whole body XYZ arrows; all appear by themselves | Differs |
| MD-47 | Dragging the arrow out adds, in subtracts (stored once as new body, add or cut; not flipped by a later replay) | Built |
| MD-48 | While you drag, the real result is drawn from the kernel for the size under the pointer (rough mesh, newest request wins); fine faces on release; a figure apart from bodies previews without the boolean | Differs |
| MD-49 | A size the kernel cannot make leaves the old picture and says why; zero or less says so | Part |
| MD-52 | Push/pull of a flat face has Move (changes the step that made it), Extrude (adds or takes a prism) and Extend (neighbours carried on until they meet); several faces have no Move | Differs |
| MD-53 | Push/pull on a round wall changes the circle's radius (bubble shows diameter); on a fillet or chamfer face changes that step's size; else "this curved face can be selected but not pushed or pulled yet" | Missing |
| MD-55 | A fillet or chamfer needs lines or flat faces; selecting a face rounds all its edges; the size arrow stands on the last-selected edge; one pull sizes all | Part |
| MD-56 | Dragging one way gives a fillet, the other a chamfer; the step reads "Fillet 2 mm" or "Chamfer 2 mm" | Differs |
| MD-57 | Variable size: start and end sizes (Tab between), mid, quarter, three-quarter; round rims around the rim | Missing |
| MD-58 | Chamfer "Two distances" with Tab between and "Swap faces" | Missing |
| MD-60 | Hollow: the whole body selected, the arrow goes in; flat faces selected are left open; a switch swaps keep and open; failures said in words | Missing |
| MD-61 | Offset copies a closed figure, circle, line, chain, or a flat face's edges or face; nothing fitting says what to select | Missing |

### PLC: Place (transform a selection)
One map (move, turn, scale, mirror) applied to a target (body, sketch figure, face/edge/corner) with 'keep the original' and a count; one orb for all, with orient mode giving the pivot and the plane.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-87 | Mirror: the mover's three axis arrows each end at a plane; pull or type moves it; a click on a line or face sets the plane there | Missing |
| SK-89 | Linear and circular repeat, path repeat of a figure with its relations; numbers in bubbles; Enter or a right click applies | Missing |
| SK-90 | Ctrl+C / Ctrl+V copy and paste, beside the original or on the selected surface | Missing |
| MD-66 | Move: three arrows with a bubble at each tip; Rotate: three rings; a blue orb at the junction; a swapper switches; a pose set in orient mode is remembered per selection | Part |
| MD-67 | Clicking an arrow selects it and shows its number; a click on a move arrow holds the drag to that axis; Shift adds a second axis (a plane); panes hold the drag to their plane | Part |
| MD-68 | Pressing a whole selected body and dragging moves it freely on the camera-facing plane; one move step on release; several bodies together; with mates it goes where they leave it | Missing |
| MD-69 | Orient mode: click the blue orb; the body goes wireframe; arrows move the orb, rings turn its axes; a click on a corner, edge or face puts the mover there; Esc restores | Part |
| MD-70 | Scale: an arrow per axis, a diagonal for uniform, panes; refuses without a body | Missing |
| MD-71 | Copy, Linear and Circular repeat share one open repeat (arrows for spacing, a short arrow for count, rings and a pivot orb); copies preview soft blue; reopen from History | Missing |
| MD-72 | Copy and paste of bodies | Missing |
| MD-73 | Mirror copy of a body (plane arrows, click a line or face to put the plane) | Missing |
| MD-76 | Direct shape editing: Move or Rotate of a corner, edge or flat face shapes a flat-faced body | Missing |

### BLD: Build from picks (slots)
Operations that wait for more picks (a path, a second profile, the tool bodies, the open faces): revolve, loft, sweep, boolean, cut parts, cut tools. One 'slots' mechanism: what each accepts, what fills it, when it can apply.

| Row | What it is (shortened) | Status |
|---|---|---|
| MD-16 | Choosing an operation with nothing selected waits ("picking"), says what to click, shows check and cross; only usable things light up on hover | Missing |
| MD-17 | Pressing a dimmed item whose reason is "select X" steps the menu aside, says "Select X: click it (Esc to leave)", and runs by itself once the selection fits | Missing |
| MD-18 | Subtract is two-step: click the bodies to cut, Enter, click the cutters, Enter; Add and Intersect use the selection or all bodies | Missing |
| MD-50 | A cut can go both ways from its plane (a both-ways button when the cut's ghost is selected) | Missing |
| MD-51 | Show cuts draws each cut's tool as a red translucent ghost body; a click selects the cut's figure; the cut is remade where it now stands | Missing |
| MD-74 | Revolve: select a closed figure (and a line); orb, rings, arrows; Tab switches angle and advance | Missing |
| MD-75 | Loft (two or more closed sketches) and Sweep (a closed sketch and a path chain) with wireframe previews and option chips | Missing |
| MD-84 | Cut tool (Parts): bodies shown as the pieces, each with + kept or − tossed; Joined or Separate option | Missing |

### DRW: Drawing tools and sketch editing
Tool lifecycle (arm, place, finish, put away), each figure's clicks, trim and delete, the corners rule. Each figure is a small table: clicks it takes and what it makes.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-1 | Sketch tools: Rectangle, Circle, Polygon, Line, Curve (arc), Spline, Trim; Offset as an operation; all in the ring's Sketch group | Part |
| SK-2 | Choosing the same tool again before the first click puts it away | Missing |
| SK-4 | The first click on any surface picks the plane and places the first point (order: chosen plane, plane looked at, selected surface, surface under the click); a block in front of the plane does not take the drawi | Missing |
| SK-5 | A first click on nothing drawable says "click on a surface to draw on" | Missing |
| SK-7 | After a figure the same tool stays armed on the same plane | Built |
| SK-8 | A pill at the top shows the tool icon and a cross (gives up a half-drawn figure, else stops sketching); once a figure exists the cross is a check that flashes green and means "done" | Missing for |
| SK-9 | A tool-icon badge follows the pointer; the cursor is a crosshair | Part |
| SK-10 | A right click with a tool armed puts it away and opens no menu | Built |
| SK-11 | A right click on a spline with 2 or more points makes it | Missing |
| SK-12 | Enter finishes a figure under way from the clicks plus the typed sizes; with no point placed it puts the tool away | Missing |
| SK-14 | Double click finishes a spline; a click on the first point (10 px) with 3 or more points closes it | Part |
| SK-15 | A line that ends on an existing drawn vertex starts a new line from it at once (chaining); other figures end and the tool stays armed | Differs |
| SK-18 | With a tool armed a click may wander 30 px (22 touch) and still be a click; otherwise 4 px | Missing |
| SK-19 | Rectangle: two opposite corners; four lines sharing corners, level and upright; the face is selected; a zero-size one is refused in words | Part |
| SK-20 | Circle: centre, then a point on the edge; the disk is selected; zero radius refused in words | Part |
| SK-21 | Polygon: asks for the number of edges (6, 3 to 64); the middle, then the corner-to-corner size, the first corner follows the pointer; equal-length constraints; its middle on a corner or centre joins it | Missing |
| SK-23 | Line: each click one segment from the last point; an open polyline is allowed; a click on the first point again gives no segment | Built |
| SK-24 | A line ending on an existing corner reuses it, so loops make a closed shape | Built |
| SK-25 | Arc ("Curve"): three clicks: end one, end two, then the bow (the pointer's distance from the chord, either side) | Differs |
| SK-26 | Spline: each click adds a point, the curve runs through them; 3 distinct points at least; a last point on the first makes a closed ring | Missing |
| SK-28 | Trim: a click cuts the part of a line or circle between crossings; the tool stays on; nothing to cut says "click a line or circle where another crosses it" | Built |
| SK-71 | A double click on a selected spline adds a point; on one of its points removes it; fewer than one between the ends refuses in words | Missing |
| SK-30 | The live shape follows the pointer (rubber-band rectangle, polygon, circle, line chain, arc, spline) with a small ball at the snapped point | Built |
| SK-57 | A second point that would land on the first takes the pointer's own place | Built |
| SK-61 | The tool's own constraints are applied (level and upright for a rectangle, equal sides for a polygon, shared corners) | Built |
| SK-83 | Trim previews only the part that would go, in the selected blue, as the pointer hovers; nothing shows where nothing crosses | Built |
| SK-84 | Trim keeps tangent and on-circle constraints on the pieces, carries a circle's diameter to an arc radius, drops others of the whole part | Built |
| SK-91 | Delete removes the selected parts; a closed figure goes with its corners and its constraints; undo restores both | Built |
| SK-92 | A drawn corner exists only while something stands on it: none are left behind by a delete or trim | Built |
| SK-93 | Delete of a sketch surface cut by crossing curves trims only its own edges; refused when a step uses it | Missing |
| CN-83 | Snapping a line end onto an existing corner reuses it (not a constraint) | Built |
| CN-84 | A rectangle drawn from another figure's corner, a circle centred on a corner, a trim that makes a corner where another is: a coincident is added (hidden) | Built |

### DRG: Dragging in a sketch
A drag through the solver: corner, line, arc, circle edge, spline point; held, slid or refused by constraints.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-75 | Dragging a drawn corner moves it through the solver, with the same snaps and hints as drawing; one undo step | Part |
| SK-76 | Dragging a line moves it whole; an end near another line or circle lands on it; a vertex near the line is put on it | Built |
| SK-77 | An arc drags whole with its centre, keeping its size | Built |
| SK-78 | Dragging a circle's edge changes its radius (min 0.1 mm); near a size that touches another circle it snaps there | Missing |
| SK-79 | A locked diameter refuses in words ("unlock it to change the size"); a fixed point refuses in words ("remove the lock to move it") | Part |
| SK-80 | A point the constraints will not release exactly slides to the nearest allowed place; one held in place is refused with the reason | Built |
| SK-81 | A point of a selected spline drags and the curve follows; pressing a corner or edge with no tool on drags it instead of orbiting | Part |
| SK-82 | A drag from empty space orbits | Built |
| CN-65 | A refused drag held back by a constraint shows red while held, then snaps back | Part |

### INF: Inference: snaps, hints, guides
One pure function: from the pointer and the nearby things, candidates of kinds (corner, midpoint, axis, on-line, tangent, equal ...) with a pixel reach and an order; says the snapped point, the hints taken and the guides to draw. Used by drawing, dragging and moving.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-36 | Before the first click, dashed guide lines run from the pointer to any corner it is level or upright with; dashed so they look unlike geometry | Missing |
| SK-38 | On the centre of a round body edge, a dashed cross through the centre is drawn across the circle | Missing |
| SK-39 | A circle's centre on another's centre draws dashed cross-hairs across that circle and counts as concentric | Missing |
| SK-40 | Hint icons (one round icon per hint, not clickable) beside the cursor, 16 px right and down | Missing |
| SK-44 | Beginning a tool on a body's edge shows the hidden sketch behind it and snaps to it | Missing |
| SK-45 | Snaps to a corner within 12 px; kinds in order: corners, centres of regular polygons and round edges, body corners projected, cut corners, midpoints of straight lines; nearest wins; hidden ones are not snapped | Part |
| SK-46 | Free points round to 0.01 mm; the grid is display-only and does not snap | Differs |
| SK-47 | Axis alignment: within 6 px of the level or upright line through a corner (also polygon centres, round-edge centres, body corners) the point takes its coordinate | Missing |
| SK-48 | Midpoint snap: the middle of a straight line, of a body edge, of a flat face as it falls on the plane | Missing |
| SK-49 | On-line / on-circle snap within 12 px (not at the ends of a line); the part lights amber; **it only places the point, no constraint** | Differs |
| SK-50 | A line end takes level or upright within 4 degrees; the same rule for parallel and square to a nearby line and for tangent to a circle or arc | Missing |
| SK-51 | Tangent snap: a line starting on a circle offers the tangent along the edge; elsewhere it offers the tangents to circles in view | Missing |
| SK-52 | Equal-length hint: the end snaps to another line's length within 2% | Missing |
| SK-53 | A line that is level, upright, parallel, square or tangent keeps that direction when reaching another line or circle: the end is where its direction meets it | Missing |
| SK-54 | Arc ends snap onto a line or circle; the second end also level or upright with the first; the bow takes the tangent-smooth value within 4 degrees | Missing |
| SK-55 | A circle edge being sized snaps to touch another circle (outside, inside, enclosing) within 12 px and shows tangent; a centre placed so the edge is tangent lands there | Missing |
| SK-56 | A circle's centre on a round body edge or another centre takes that exact centre and counts as concentric | Missing |
| SK-58 | Perpendicular and parallel hints use body edges as they fall on the plane; unseen edges are not offered | Missing |
| CN-76 | Small round teal icons (26 px, not clickable) beside the end while a line, arc, circle or rectangle is drawn or a corner is dragged, one per hint taken | Missing |
| CN-77 | Hint kinds: horizontal, vertical, parallel, perpendicular, on line, on circle, concentric, tangent, equal length (4 degrees; nearest wins) | Missing |
| CN-78 | The end snaps onto a line or circle within 12 px, not in the first or last 2% of a line | Missing |
| CN-80 | Alignment guides while drawing are dashed teal lines at 1.5 px | Missing |
| CN-82 | Taking a hint only places the point and shows the guide; a switch restores the old make-constraint behaviour | Part |

### MRK: Marks and bubbles
What is shown on or beside the things (constraint pills, measured numbers, their placement and leaders, open, hover, delete). One placement engine shared with every bubble.

| Row | What it is (shortened) | Status |
|---|---|---|
| CN-1 | A constraint is a small white pill ON its part: a line's middle (level, upright, length), a corner (fixed, coincident), a circle's centre (diameter, concentric) | Built |
| CN-2 | Between two lines: Parallel and Equal midway; Perpendicular where the lines would meet; an angle at the middle of a small arc drawn between them | Part |
| CN-3 | Between two corners a distance sits at the midpoint and draws the measured segment; corner to line draws the foot; line to line midpoint to foot | Missing |
| CN-4 | Tangent sits at the contact (the foot of the centre on the line, the touch point between two circles) | Part |
| CN-5 | Bubbles show only for what is selected; a face, plane or world plane shows none | Built |
| CN-6 | One selected line, circle or corner shows every constraint that touches it or its end points or centre | Part |
| CN-7 | Two selected parts show only the constraints that join the two; more than two show none (box select does not flood the screen) | Differs |
| CN-8 | A number the selection could be given appears as a measured bubble (length, diameter, radius, angle, distance); hidden once a locked one exists | Missing |
| CN-11 | Once a sketch has made a body, structural constraints (coincident, on-line, on-circle, arc ends inside the profile) are hidden; dimensions, tangent, perpendicular, parallel, level, upright, equal stay | Missing |
| CN-13 | "All constraints" in the ⋯ View menu shows every constraint of the world whatever is selected | Missing |
| CN-16 | A bubble stands 14 px right and 24 px up of its spot; keeps off lines, corners and other bubbles; rings of 28, 48, 72 px at 8 angles when blocked | Built |
| CN-17 | A bubble keeps its place while clear (no hopping as the camera turns); slides, easing 40% per frame | Part |
| CN-18 | A bubble that gave way goes back only after 10 clear frames | Built |
| CN-19 | Bubbles within 34 px are laid side by side in a row, 4 px apart | Built |
| CN-20 | Front to back: ring and menus, typed-number bubbles, helper bubble and suggestion bar, constraint bubbles, hint icons; each gives way to those in front | Part |
| CN-21 | With no clear place within 70 px a bubble under something in front fades to 30% and takes no clicks until it clears | Built |
| CN-22 | A bubble moved more than 44 px from its spot gets a thin grey line back to it | Missing |
| CN-25 | Clicking a bubble opens it (edge amber); again closes; one open at a time | Part |
| CN-26 | An open bubble shows a cross ("Delete this constraint") that deletes it | Built |
| CN-27 | Hovering a bubble also shows its cross and raises it above neighbours | Missing |
| CN-28 | While a bubble is open, every part it ties lights amber (a Parallel bubble shows the line it is parallel to) | Missing |
| CN-29 | The tooltip carries the constraint's name, number, "(locked)" or "(measured…)", and ": a part it used is gone" | Part |
| CN-30 | A constraint whose parts are gone has a red edge | Missing |
| CN-33 | Deleting a part flashes the surviving parts red; orphaned constraints' bubbles swell to 1.7x and fade | Missing |
| MD-45 | Overlapping bubbles: the one behind slides (70 px) then fades; a leader line joins one moved far; the ring and typed number never move | Part |

### SUG: Suggestions, helper bar and refusals
What the app offers (near constraints, helper bar) and how it says no: one refusal path (flash, shake, one button), one notice list, sentences that say what to select.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-60 | Hints are shown, **not applied**; the constraint is made only when the person asks (the Constraints list or the suggestion bar) | Part |
| SK-63 | With a curve selected, corners very near it (8% of its size) are offered "coincident" or "on line"; one click puts them all on it | Missing |
| CN-12 | A refused edit still flashes the hidden relations that refused it | Built |
| CN-48 | Selecting one or two parts pops a rounded row of round 28 px buttons: the selection's own icons LEFT; suggested constraints RIGHT in a dashed teal outline; a thin separator | Part |
| CN-49 | Right side order: constraints that fit and are not yet made; up to 2 "near" suggestions; Select similar; Group; Ungroup | Part |
| CN-50 | Only geometric, non-dimension relations are suggested (numbers are asked on bubbles); order Horizontal, Vertical, Fix in place, On line, On circle, Coincident, Same height, Same position across, Tangent, Equal  | Differs |
| CN-51 | "Near" suggestions: a corner or centre close to a curve it is not on offers "On line" or "On the circle"; a curve offers one that puts all near corners on it; nearly touching circles offer Tangent; near-concent | Missing |
| CN-52 | Body edges and circular edges in the plane count as targets for near suggestions (read-only) | Missing |
| CN-54 | "Fix in place" offered with an open padlock; once made, a closed padlock bubble | Part |
| CN-55 | A new button fades in (0.25 s); a pressed one pops 1.4x then settles (260 ms); an applied one fades and shrinks | Missing |
| CN-56 | The row stands below the selection (67 px below its middle, 6 px left); with only the bar, 45 px above the body | Differs |
| CN-57 | When it first opens it keeps off the pointer (a box around it); once open it stays put so it can be hovered and clicked | Missing |
| CN-60 | Any attempt to break a constraint (drag, number, tool, push/pull, move, mate) always does the same: the blocking constraints flash red, the culprit bubble shakes, a button appears beside the first red bubble | Part |
| CN-61 | No sentence: the button reads "Delete constraint to proceed" ("constraints" for several) beside the red bubble | Missing |
| CN-62 | Pressing it deletes the blockers and makes the change as one history step; one undo takes both back | Missing |
| CN-63 | The flash lasts 4.5 s, red fading from the start; the culprit shakes 450 ms (7 px, 3 cycles); held while the pointer is on the button | Part |
| CN-64 | The parts a refused constraint ties flash red with its bubble (edges, vertices, faces, surfaces, red tint 50%) | Missing |
| CN-66 | A constraint that already holds adds nothing; the bubble and parts flash a mild green and the status says "that already holds…" | Part |
| CN-69 | Sides the constraints would shrink to zero are refused as a conflict; Horizontal and Vertical are greyed for a line that has the other | Part |
| CN-70 | The status line says what could not be made after an edit; redundant constraints get no message | Built |
| MD-15 | Tooltips are one or two words; a dimmed bubble pressed says why in the status line and the ring stays open | Part |
| MD-43 | The helper bar by the selection: left, the selection's own icons (body eye, play, constraint lock, sheet icons, gear, cut both ways); right in a dashed outline, suggested constraints and mates; slides out of th | Part |
| MD-89 | One notice list: status (bottom line), refusal (a pill with a button), help (words on an arrow, "pull to copy"), busy ("Working…"); at most one each | Part |
| MD-92 | Refusal sentences name what to select ("select a flat face of the body first", "select two or more closed sketches to loft through"…) | Part |

### INP: Ring, menus, keys, touch
The ring and the more-menu (one tree), the key map, touch (long press, drag icons, tap-to-apply), and one cancel stack in place of the old Esc chain.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-13 | Esc steps out in order (menu, drag-select, picking, operation, tool, preview, sketch mode, adding, selection) | Part |
| SK-16 | With no tool on, a click on a drawn vertex right after a figure re-arms the last tool from it | Skip |
| SK-94 | Delete is one ring item; Undo and Redo are the top rows of the ⋯ list | Part |
| SK-105 | First tap sets the first point; the next is already held 90 px right, 70 px up (an arc's bow 50 px aside) | Missing |
| SK-106 | Each placed point has a finger-drag icon joined by a dotted line; a tap elsewhere sets the held point; a figure finished by a tap ends the tool | Missing |
| SK-107 | A tap in free space with Trim on puts the scissors away; a tap over a part cuts it | Missing |
| SK-108 | A long press (450 ms) is a right click | Missing |
| SK-109 | Undo and redo in a bottom bar for a finger | Missing |
| SK-110 | Wider multi-tap limits for touch (28 px, 550 ms) | Missing |
| CN-86 | The ring's "Constraints" category is one flat list: Horizontal, Vertical, Parallel, Perpendicular, Angle, Coincident, On, Tangent, Concentric, Equal, Dimension, Fix (then Hard body, Fixed body) | Missing |
| CN-87 | Each entry stands for several kinds; the first enabled action for the selection is made | Missing |
| CN-88 | An entry the selection does not fit stays visible but dimmed (38%); pressing says what to select; the ring never changes shape | Missing |
| CN-89 | Ring layout: round 36 px buttons on a circle starting at the top; sub-rings unfold over 280 ms, 22 ms apart; the parent becomes a red cross "Back"; kept on screen | Built |
| CN-90 | The first-selected part moves to meet the second when a pair constraint is applied | Built |
| CN-91 | The ring holds Delete; with nothing selected it deletes what the right click was over | Missing |
| CN-92 | No per-constraint keyboard shortcuts; digits are the keyboard route to a dimension | Part |
| CN-93 | The Settings page rebinds keys | Missing |
| CN-94 | Touch: a long press is a right click; a 450 ms press on a button shows its tooltip; the finger's drag icons get the same hints; bubbles keep off drag icons; a finger taps into the number bubble to type | Missing |
| MD-1 | A left click selects; a right click without movement opens the ring; right-drag, Alt+left-drag and left-drag on empty space orbit; middle-drag, Shift+right-drag, Space+drag pan | Built |
| MD-4 | Keys: Ctrl/Cmd+Z undo, Shift+Ctrl+Z or Ctrl+Y redo, Esc, Delete or Backspace, Ctrl+G group, Ctrl+Shift+G ungroup, Ctrl+C, Ctrl+V; **no letter keys for tools** (mapped in code, never bound); digits and Tab and E | Part |
| MD-5 | Touch: one finger orbits, two pan and pinch; tap, double tap, triple tap are the clicks; a long press opens the ring | Part |
| MD-6 | On touch, each handle and point shows a round drag icon with a dotted line; a tap elsewhere applies | Missing |
| MD-9 | Top-level ring: Sketch, Constraints, Models (gear icon), Move, Repeat, Select, Shape (body icon), a Cross-section eye, one Delete bubble | Part |
| MD-10 | Sketch holds Rectangle, Circle, Polygon, Line, Curve, Spline, Trim, Offset; Shape holds Push pull, Fillet chamfer, Hollow, Revolve, Loft, Sweep, Scale, Boolean and Fabricate sub-rings | Part |
| MD-11 | Boolean: Add, Subtract, Intersect, Parts; Move: Move, Rotate, motion items; Repeat: Copy, Paste, Mirror copy, Line, Round, Path repeat; Select: Add mode, Drag select, Select similar, All bodies/faces/edges/vert | Missing |
| MD-12 | A bubble with children unfolds a new ring from it, staggered over 280 ms; the parent turns into a red cross "Back" | Built |
| MD-14 | Every category always opens; when nothing inside applies it is only dimmed | Missing |
| MD-19 | Undo and Redo are rows at the top of the ⋯ list | Differs |
| MD-20 | The ⋯ list: Undo, Redo, Bodies, History, Groups, Import, Export, View, Fabricate, Clear cache, Settings, Build | Part |
| MD-21 | View sub-list: Look at, Game mode, Hide body, Wireframe or Solid, All constraints, Show cuts, Tape measure | Missing |
| MD-24 | Game mode: the ring opens at the middle, the mouse is a small stick that lights one option, the view tilts toward it, a click chooses; a right click closes | Part |
| MD-25 | The Constraints ring never changes shape; entries dimmed with "select X first" | Missing |
| MD-85 | Esc lets go in steps (menu, drag select, motion, picking, orient, cross section, tape, cut, box, repeat, operation, tool, preview, sketch mode, adding, then the selection) | Part |
| MD-98 | On touch a bottom pill holds undo and redo; an operation's check is on every device | Part |

### VEW: View, planes, cut and looks
The sketch plane and what the view does with it (square, cut, keep square), the cross section, the looks, the camera shortcuts.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-3 | Starting a tool turns the view straight onto the plane, face or sketch line selected (or under the right click), unless already square | Built |
| SK-6 | Drawing on a body's face makes a plane for it, reused for later sketches on that face | Built |
| SK-42 | While a sketch tool is on, hidden body edges show faintly (0.22; beyond the plane 0.28) | Missing |
| SK-43 | Looking straight at the plane, a body between the camera and the plane goes semi-transparent | Part |
| SK-95 | A tool begun on a plane cuts the view along it until Exit sketch; only what existed when it began is cut | Part |
| SK-96 | The cut follows the plane the tool is on; an eye icon toggles it; remembered across planes | Missing |
| SK-97 | The ring's pencil begins sketch mode at once: square to the plane right-clicked (or selected), cut along it, and opens the tools; no plane says "select a plane or a face, or right-click on one" | Part |
| SK-98 | "Exit sketch" leaves sketch mode (cut and tool go); Esc leaves it when nothing else is open | Missing |
| SK-99 | X, Y and Z only turn the view onto the world plane; they do not leave sketch mode | Built |
| SK-100 | "Keep square" holds the view normal to the sketch plane (no orbiting; pan and zoom still work) | Missing |
| SK-101 | Looking straight at a plane is orthographic; leaving needs a 60 px drag, then perspective returns smoothly (350 ms) | Built |
| SK-102 | N looks straight at the selected plane; repeated, front and back (seen mirrored from the back) | Missing |
| SK-103 | The faint grid shows on the plane looked at, finer as you zoom (about 30 divisions); a fading patch from the side | Built |
| SK-104 | Closed sketches of zero thickness show a faint see-through tint (0.06; 0.28 on hover) | Missing |
| MD-22 | The eye bubble puts a cross-section plane on the selection; the pencil enters sketch mode (square to the plane, cut along it); the eye then toggles the cut | Missing |
| MD-62 | Choosing a sketch tool (or the pencil) turns the view square to the plane or face selected, starts sketch mode, cuts the view along it; "Exit sketch" leaves | Part |
| MD-63 | While sketching the pill has a Cut view button and a "keep square" button (teal when on) | Missing |
| MD-64 | A world plane under the pointer only takes the drawing when nothing else is under it; looking square hides what lies between plane and camera | Missing |
| MD-81 | A cross section is a sheet through the part with a mode icon (cuts the upward half / the other half / does not cut), an eye, a move/rotate icon, a trash icon; panes lay it across an axis; its orb can be placed  | Part |
| MD-82 | Teal selection and the hover ring are clipped where cut; the cut face is a real pickable, sketchable face, darker and hatched | Part |
| MD-83 | Four looks (Solid, See-through, Cut, Marked); Wireframe in View stays until toggled | Part |
| MD-94 | Game mode: W, A, S, D (or Space) starts it; the pointer is locked to the middle with a small ring; the mouse turns, keys walk, Alt frees the pointer, the wheel zooms, Esc leaves | Built |
| MD-95 | "Reset camera" appears at the top centre when nothing of the model is in sight; one click returns to the last thing seen | Built |
| MD-96 | X, Y, Z and N look along an axis or normal to the selection; while a move or rotate is being set up they choose its axis | Part |

### MOD: Model record: history, bodies, parameters, measuring
The step list and its editing, the bodies list, named parameters, measure.

| Row | What it is (shortened) | Status |
|---|---|---|
| MD-77 | ⋯ > History opens a Model panel with tabs Steps, Bodies, Sketches, Constraints, Parameters, Measure; steps labelled ("Extrude 10 mm", "Fillet 2 mm") | Part |
| MD-78 | At the last step a number is editable in place; the model rebuilds; one undo takes it back; a number can be tied to a named parameter or formula | Part |
| MD-79 | Choosing an earlier step shows the model as it was, later steps faded; "Insert here" puts new work at that point; a failed step shows its error in red | Part |
| MD-80 | The Bodies tab lists "Body N · material" with eye and delete; Select all, Select none, Hide all, Show all | Missing |
| MD-86 | Tape measure: pick a face, or two; shows gap, distance, axis offset, angle as bubbles; opens the Measure tab | Missing |
| MD-87 | The Measure tab follows the selection: model volume, weight (1.24 g/cm³ PLA), size; body area, size, Z range, counts; faces and edges area, radius, tilt, length, angle or distance between two | Missing |

### LOK: Look: colours, weights, motion
Tokens in the settings, no mechanism: colours, line weights, tints, button animations.

| Row | What it is (shortened) | Status |
|---|---|---|
| SK-41 | The part a hint is about lights amber (also over hover blue and a selected circle's blue) | Missing |
| CN-72 | **No** fully / under / over-constrained colouring: selected is teal, hover a teal disc, amber = tied by the open constraint or a hint, red and green are flashes only, pulsing blue = temporary repeat copies | Built |
| CN-73 | Line weights: selected 2.4 px, hovered 1.8, flash lines 3.4; a selected corner a ball at 1.25x | Part |
| CN-74 | Constraint notes in charcoal 1.6 px (angle arc, measured segment); the arc's centre dashes 1.4 px | Missing |
| CN-75 | A closed sketch under the pointer fills teal with a ring; at rest a 6% see-through tint | Missing |

### OUT: Left out (the list itself says so, or a hack)
Rows marked skip or outside scope, and old code not to copy.

| Row | What it is (shortened) | Status |
|---|---|---|
| CN-14 | A lock icon in the bar shows every constraint that touches a double-clicked body | Skip for now |
| MD-13 | The "gear menu": the Models ring is gear-icon; each tool opens a labelled number box on the left; Edit/Helix/Mesh on the small gear icon on a selected gear | Skip for now |
| MD-91 | Hard bodies cannot go into each other; a drag stops where it hits; hardness is a deletable constraint |  |
| MD-93 | Mate refusals say which body would move; tried the other way round |  |
| MD-97 | Joints can be played: a bottom bar with play, slider, switch |  |
| SK-29 | Cam, gear and model tools: the first click is a centre, the second sets scale, a number box stays open |  |
