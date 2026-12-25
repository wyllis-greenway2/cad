# Overnight run, 2026-12-25 (`in_3484`): choices made for you, to review

The owner's rule (`in_3484`): where the behaviour is an obvious choice, the AI's recommendation is taken; where it is a matter of look or use and the AI is not sure, it is stored below and asked. These choices are the AI's, **not reviewed by the owner**. Left to other sessions: face name stability and performance.

## Taken (review when you like)

The owner on these (`in_3495`): "All the choices look good I think". The questions further down are still open.

- Restore without a stopped step takes out the whole action that added it (as one Ctrl+Z would), and a later reorder naming it is dropped.
- A saved view belongs to the project opened from that file and is applied once.
- A drawn corner of a sketch on a face is always brought into the sketch's plane.
- A circle touching a side from inside, cut by nothing, counts as a hole when its centre is inside.
- A hole touched by a line is made, with a zero-thickness wall, rather than refused and a warning says so.
- Restore while a file is still being read waits (built; the AI's pick).
- Lengths filled into inch boxes are shown with at most 6 decimals (built; the AI's pick).

- Sentences are turned into inches as the page draws them, so translations stay as written. A parameter is treated as a length unless something ties it to an angle or a factor.
- Looking about or hovering does not bring back a dismissed message; an action does.
- The clearance hole stops only where the automatic depth would reach a thread.
- Each identical imported mesh body takes its own kept original.

- A named value's type comes from how it is used, never chosen by hand. The Clearance list hides only angles and plain numbers.
- The padlock on a read-only number that others already set only flashes them red. Typing a new number on it makes it drive, or is refused.
- A block mated flat spins about the middle of the mated face; a number typed after a slide arrow goes that arrow's way.
- A step stopped for time or memory is taken back with a message; the last good picture stays.

- The speed check judges drawing only (20 frames a second or fewer), offers once a visit, and changes nothing without Apply.
- A restore that leaves out a gear step takes the whole gear set, and any step made from a removed gear's outline.
- A widened hole cuts past a sloped mouth only where it comes out into open air.

## Stored for you to answer

- A fillet or chamfer typed at exactly a wall's width stops 0.1% short and leaves a strip (now said). Should it take the whole face instead?
- Should gears offer diametral pitch in inch mode? (Your answer 8 converts the module to inches; diametral pitch is a different number.)
- Tutorials in inches still ask you to type '40mm' and the like. Give the lessons inch-sized practice parts?
- In a formula such as `wall + 1`, is the plain 1 millimetres or inches when you work in inches? Changing it would change what old formulas mean.
- "Extra bodies may hide the practice part" has two buttons and now an x. Should the x instead fold it behind the message button?
- A counterbore deeper than the plate above a thread goes on into the thread. Warn or refuse?
- When only some holes in a row stop at the plate, the panel gives one screw length. Show both?
- An imported mesh that offers "Restore curves" hides the "reduced, original kept" line. Show both?
- Flat mates: hide the two Move arrows that point the same way as the slide arrows? Should a number typed after tapping the spin ring turn the block? Add end stops, as a pin in a hole has?
- When a typed number is refused, should everything in the clash be red, or only what Delete would remove (now)?
- A project too big to draw at all shows only the grid with "Some of it is not shown." Is that wording enough?
- Should the Clearance list hide ordinary lengths too?
- Should slow model building (not just slow drawing) also offer help? Lower picture quality would not speed it up.
- Should the speed message stay until answered, instead of folding after about 6 seconds?
- Should a widened post run down to the plane its sketch was drawn on? Should a hole in a level face widened into a taller block cut through it too?
- A plate with a spline boss refuses moves and pulls because one of its faces cannot be drawn, even before the move. Should the safety net refuse only when a change breaks a face that was fine before? (The mesh fault is worth its own mend either way.)
- Reversing one of two square sketches in a loft is now refused as passing through itself. Is that what you want from Reverse?
- "Split and key part…" breaks the one-or-two-word rule for the … list. Keep your name, or a shorter one?

## Look and feel seen in the browser walk (yours to judge)

- A flat-mate slide drag shows a box reading "X 0" although the block moved. Show the distance, or hide the box?
- On a phone, Save and Import put the keypad up at once. Wait for a tap?
- On a phone the usage-statistics message has a wide gap between its lines. Tighten?
- On a phone the two message buttons touch, and the two clash buttons stack unevenly. Space and centre them?
- The clash pill has two buttons and no words saying why. Is the red enough?
- "Only the selected bodies is not offered: there is only one body" is ungrammatical. Reword?
- A named value typed as "30 deg" is refused. Accept degree units there?
- In inch mode the keypad's units key still reads "mm /". Label it "in /"?
- Import always shows the "over 12,000 triangles" tick. Show it only when it applies?

## Still unanswered

- When a step cannot be done, skip only that step (and later add explain-and-repair)? This is your question 3.
