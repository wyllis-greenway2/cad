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

The AI's choices there, not yet seen by the human: the clearance drop down offers the parameters used as clearances, with "Show all parameters" (parameter types in general are not decided); "Thick ghosts" is off unless asked for, and never on during a pull.

## Rationale

The human's words: the model stays in its "perfect size true form", and the modified surface is shown without getting in the way of working on the true one.
