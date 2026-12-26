---
id: dec_clearance_tool
kind: decision
status: accepted
origin: human
human_input: in_3392, in_3393, in_3394, in_3396, in_3397
date: 2026-12-24
depends_on:
  - dec_manufacturing_version: applying the clearances to output must agree with how a made-for-machine shape is derived from the design part
  - dec_measure_report: the report gains original, clearance and result for faces with a clearance
alternative_to:
---
# Clearances: true model, groups of faces, paired modifiers, shown as ghosts

The human's proposal (`in_3393`), **accepted (`in_3397`)**. First built in `next/` by mistake (`in_3401`, `in_3402`) and moved to `app/` (`in_3403`: the ring's face bubble or the ⋯ list, Fabricate, Surface clearance; `operation/fits.ts`, `interaction/fits.ts`, `ui/fitpanel.ts`), not yet tried in a page; export is not built; the plan is `docs/clearance_plan.md`.

1. Parts are always modeled at their true size. The person sees, picks and edits the true surfaces.
2. Any faces can be grouped, in families the person defines.
3. A modifier is a positive or negative number: **positive adds material**, negative removes it, on every surface (`in_3394`). Modifiers are kept in their own families and paired with a group.
4. The modified surface is a translucent coloured ghost, a little body of its own thickness, drawn over the true surface where they coincide, never selectable. **It is quiet by default** (`in_3394`): it shows when one of its surfaces is clicked, and in the clearance tool, which shows a family's clearances with the body see-through (semi-transparent wireframe) so hidden surfaces (in sockets) can be seen and picked. Ghosts never show through a solid body.
5. Selected faces offer a button to change their clearance.
6. Measuring gives the original value, the clearance and the value after it.

The human tried the look in `prototypes/clearance-ghost` and said it looks right (`in_3396`).

Open points are in `q_clearance_families`.

## The second version (`in_3410`), after the first was tried

- The tool is a list, **Clearances**, under the History list's "…" button.
- **A clearance is a parameter** (`dec_named_parameters`). Clearance groups are the tool's own, not the selection groups: picking one face picks only it.
- A drop down and a button for the group, the same for the clearance. Pulling a picked face's arrow sets its clearance, making the group and the clearance if there are none.
- Groups and clearances are renamed by a click on the name and taken away by the trash can.

The AI's choices, not yet seen by the human: the separate sets of values of the first version are gone; a face is in one group at most.

Then (`in_3414`):

- Pulling a face of a group that has other faces asks first: change all of them, or start a new group.
- The arrow moves as any face's arrow does.

Then (`in_3418`), which replaces what differs above:

- The body is never drawn as wireframe for the tool, and there is no thickening of ghosts.
- The arrow is a face pull's, a head at each end.
- The tool is two little lists with rows as the History list's (groups, clearances), each ending in a dashed row that makes a new one. No other rows.
- Groups are named "Clearance group 1". A clearance is listed as its value then its words ("Clearance value"); renaming changes the words only. Clearance parameters come first in the list.

The AI's choices, not yet seen by the human: "No group" and "No clearance" rows show only when there is something to take away; hidden faces can no longer be picked through the body.

Then (`in_3421`): the ghost is drawn as a body is (shiny), amber and mostly clear, for material added and taken off alike. It lies over a body's surface where the two coincide and never shows through a body. That holds for material taken off too: the ghost's ends lie on the neighbouring faces and are seen there (`in_3423`). A face that wears its ghost is not also tinted teal.

Then (`in_3424`): the two lists are drop downs, closed until pressed; closed, each says the group and the clearance of what is at hand.

Then (`in_3433`):

- With nothing in hand the model is drawn with its clearances; the true surfaces are not seen. A click on what is seen picks the true face, and editing is always of the true face.
- A selected face with a clearance shows the face pull's own number, tagged Reference, and a bubble with the clearance surface's size, tagged Clearance, which opens the list.
- Clearances are in the circle menu under Fabricate.

The AI's reading, not yet seen by the human: this is a change of what is drawn. Bodies and measures are of the true model.

Then (`in_3454`): an export carries the clearances. STL, 3MF and OBJ have each face moved by its clearance (`interaction/fitexport.ts`). STEP, IGES and BREP do not yet, and the export message says so: they need the exact faces moved by the kernel (see `prototypes/clearance-offset`).

Then (`in_3468`): the body is always drawn with its clearances, whatever is in hand. With a face selected or being pulled, the amber ghost is the difference between that body and the reference. (This replaces drawing the true model while something is selected.)

Then (`in_3469`): the face's own number is tagged Original, not Reference. It and the Clearance bubble each stand at the tail of an arrow along the surface's direction, from opposite sides, tips on their own surfaces: the gap between the tips is the clearance.

Then (`in_3479`): the original surface has its usual pull arrow and number (still tagged Original) and no arrow of its own; only the Clearance bubble has one. (This replaces the two facing arrows.)

Then (`in_3504`): the body's edges and corners move with its faces, so what is pointed at is what is seen. In the lists a click on a name chooses the row; a double click, or a finger held, renames it.

Then (`in_3528`): the clearance tool's arrow has a number bubble, up with the arrow and taking a typed value (Enter). The ghost is teal, to try (it was amber).

Then (`in_3531`): under the chosen group its surfaces are listed. A row's trash takes the surface out of the group, and with that its clearance; "+ Add surface" takes the next surface clicked.

Then (`in_3538`): the clearance is the group's. Choosing a group changes nothing: it picks that group's surfaces, shows only their ghosts and its clearance. Surfaces join or leave by the member list (or by pulling an ungrouped one), never by choosing a group; the "No group" row is gone.

Then (`in_3542`): the panel's root is the list of groups. A group entered shows its name, a way back, its surfaces and its clearance. (This replaces the group drop-down.) Picking a surface of a group in the view enters that group.

Then (`in_3544`): the clearance's arrow stands to the side of the pull arrow, touching the same clearance surface, and its bubble keeps off the number's bubble.

Then (`in_3571`): the group is chosen from a drop-down, with its surfaces and clearance under it (no separate page or back button). A selected face with a clearance says both sizes with the tool open too.

Then (`in_3575`): cone, round and other curved faces (chamfers, fillets) can be in a group. The clearance's own bubble and arrow are gone: the face's number bubble says Original (the number), Clearance and Total; a press on either of the last two opens the clearances. A face with no number of its own says its clearance alone.

Then (`in_3588`): while the group drop-down is open nothing else of the menu shows. Its head is the chosen group's own row (rename, delete); the list has only the others.

Then (`in_3604`): the menu has a Done button that puts it away. Done rather than Apply (the AI's choice), since each change is made as it is chosen.

## Rationale

The human's words: the model stays in its "perfect size true form", and the modified surface is shown without getting in the way of working on the true one.
