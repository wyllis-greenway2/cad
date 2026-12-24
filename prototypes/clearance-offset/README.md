# Clearance offset trial (stage 0 of `docs/rebuild/clearance_plan.md`, `in_3390`)

**What it was meant to learn:** whether the adjusted body can be made by moving faces one after another with the engine's `moveFace` and `offsetFace`, which shapes work, whether the order matters, what is refused.

**How to run:** `npm ci` in `next/`, then `node --experimental-strip-types prototypes/clearance-offset/trial.ts` (about two minutes) and `look.ts` (the faces after the failures). 0.2 mm per side; volumes are compared with the worked-out value.

**What it learned: no, not as the engine stands.**

| Shape | Removes material | Adds material |
|---|---|---|
| Through hole | right | right |
| Rectangular pocket, 4 walls and floor (all 120 orders) | right | right |
| Loose rod (wall, top) | right | shape right in one order, but an extra face; refused in the other (the wall was lost) |
| Boss on a plate (wall, top) | right | same as the rod |
| Bearing seat (seat wall, floor, shaft hole; 6 orders) | right | none right: an extra face, or a face lost |
| Top of a plate with a hole and a pocket in it | **wrong volume** | **wrong volume** |
| Slot (flat walls, round ends) | not run past refusal | refused in every order |
| Hole with a chamfer or a rounded mouth | refused | refused |
| Pocket with rounded corners, a wall | refused | refused |
| Pocket with rounded corners, its floor | **junk (45 faces)** | **the body is destroyed (volume 0)** |

Faults in the engine's face moves found on the way (not fixed; pinned in `docs/roadmap.md`):
1. `moveFace` on a flat face with a hole or pocket in it moves only part of it: the planes of the inner walls cut the slab off on the side away from the face's centre.
2. `moveFace` on a floor bounded by rounded corners returns a ruined body and no error.
3. `moveFace` on a rod's end gives the round wall a new, unnamed id (`look.ts`), so anything that named the wall loses it.

Not tried: the full engine's result check or the app's pull on the faults above; cones and tori as faces to move; freeform faces.

**What it points to:** OpenCASCADE's `BRepOffset_MakeOffset` with `SetOffsetOnFace` moves a chosen set of faces at once, which tangent neighbours (slots, rounded corners) need. The kernel build the app uses does not include it (`prototypes/face-modes`). Adding it means building the kernel (`tools/kernel-build/`, Docker). Not tried: whether it handles these shapes.

**These scripts run against `next/`, which was removed from the tree (`in_3382`); run them from the branch `archive/next-rebuild`.**
