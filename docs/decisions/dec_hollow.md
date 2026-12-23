---
id: dec_hollow
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_391, in_393, in_394, in_1339, in_2321, in_2326, in_3179
date: 2026-11-15
depends_on:
alternative_to:
---
# Hollow: a body made a shell with chosen faces left open

`in_391` asked "Can we offer a hollow tool?". **The AI's reading, for the human to correct:** Hollow makes the body a shell: the flat face or faces selected are left open, the wall is a thickness (dragged on an arrow that points into the body, or typed), the inside is removed. It is a step of the history (`hollow`, params `thickness` and `faces`, each face named by where it was, as a push / pull names one) made by the kernel's shell, so it can be reopened or removed like any step. **Reworked after `in_393`, then `in_394` (again the AI's reading):** the faces selected are the **open** ones and every other face is a wall (the first form, restored by `in_394`); a switch by the handles makes the selected faces the walls instead; the whole body selected is hollowed with **no opening**; the wall is inward when the arrow is pulled one way (positive) and **outward** the other (negative). The step's params: `thickness` (signed), `mode` (`open` the default, `keep`, `closed`); corners stay sharp (the offset faces meet, not round, `in_394`); the body fades to wireframe while the wall is pulled; `mode` (`keep`, `open`, `closed`), `faces`. Not built: round faces as walls or as open faces (they cannot be named), and the other steps (push / pull of a face, stretch) reading a hollowed body.

**A body the kernel cannot offset (`in_1339`).** The wall is the body less its inward offset. The offset with sharp corners (`Intersection` join) comes back a sliver or invalid on a body with filleted pockets, so the kernel tries the other ways it has in turn (rounded corners, the intersection flag) and takes the first solid that stands inside the body's box and is not narrower than the box less a wall each side (`thickSolidChecked`). A wall made that way can have rounded corners on the inside where the sharp way failed.

**A wall that cannot be made is said (`in_2321`).** On `model_65` a wall of 4 mm or more came back as the body unchanged, with no word (the last way's raw answer was returned unchecked; a way that took nothing away passed the size check), or as "an invalid solid" or "the kernel gave no reason". Now a way that takes nothing away from an inward wall does not count, and when no way gives a valid solid that does, the step says: *the wall could not be made at this thickness: the body is thinner than twice the wall somewhere, or the kernel cannot offset its shape*. (At 4 mm the other ways give valid-looking hollows only as invalid solids; the body there has walls near features thinner than 8 mm, so it is the offset that fails, not an empty cavity.) **An outward wall with faces open (`in_2326`, the human: it ends flush with the open face).** The kernel's thick solid cannot make it on this body (it comes back as the body turned inside out, or throws), so the step makes the closed outward wall (the grown body less the body, as a closed wall is made, `closedWall`) and cuts away what lies beyond the plane of each open face (`halfSpaceBeyond`): the wall rises to the open face and no further, and the open face is the mouth of the cavity. Only flat faces can be left open this way (else: *an outward wall can leave only flat faces open*). On `model_65` at 2.3 mm: 6074 mm3, box from z -2.3 to 20, in 4.7 s; at 1 mm 2505 mm3; at 4 mm the closed wall cannot be made (*the wall could not be made at this thickness*).

**A curved face can be left open (`in_3179`; the way it is done is the AI's).** The human: on a thick walled pipe, the outer wall and an end ring picked "to make a pipe with a plate at the end" lost the arrow. Curved faces are now taken with flat ones (not a gear's teeth). In the step's `faces` a curved face is written with zeros for its plane, then a point, its lasting name if it has one, and up to 12 points spread over it. The kernel finds a named round wall by that wall's axis, radius and extent, and any other curved face by the nearest curved face to each point. An outward wall still leaves only flat faces open. This replaces "not built: round faces as open faces" above.

## Rationale

Recorded because production code needs an entry (`CLAUDE.md` rule 9); the form of the tool is the AI's reading and stays provisional until the human approves it.
