# Clearances: the requirements (for the human to approve)

Status: **a draft, `ai-unreviewed`**. The rows come from `dec_clearance_tool` (accepted) and the human's messages; rows whose source is `AI` are the AI's choices and not the human's. Export is not built (`clearance_plan.md`).

## Contracts of this section
- `Clearances` (`src/interaction/clearance.ts`): groups, modifiers, sets, and the pure changes to them.
- `Surface` (`src/interaction/offsetmesh.ts`): the adjusted surface of a mesh and a face's ghost.
- `ClearanceControl` (`src/controllers/clearancecontrol.ts`): the tool's state, its picking, what is drawn and shown.

## Inputs this section claims
- mouse: left click on a face while the clearance tool is open; shift+left click on a face while the clearance tool is open
- keys: escape while the clearance tool is open

---

| ID | Requirement | Source | Inputs | Contracts | Test | Status |
|---|---|---|---|---|---|---|
| CL1 | A clearance never changes the model; the true surfaces are what is picked and edited. | in_1851 | | `Surface` | unit | built |
| CL2 | A face is in one group at most; a group is paired with one modifier. | in_1851, AI (one at most) | | `Clearances` | unit | built |
| CL3 | A positive number adds material on every face: a hole shrinks, a rod grows, a flat face moves out. | in_1852 | | `Surface` | unit | built |
| CL4 | Where faces meet, the moved surface meets too: flat faces at their edges and corners, a round wall with its flat end. | AI | | `Surface` | unit | built |
| CL5 | Modifiers have a value in each set the person makes; changing set changes every group. No set or number comes with the app. | in_1851, AI (sets) | | `Clearances` | unit | built |
| CL6 | Picking a face shows its group's ghost; nothing shows otherwise. Ghosts are never picked and never show through a solid body. | in_1852 | | `ClearanceControl` | hand | hand |
| CL7 | In the clearance tool the bodies are see-through and the groups' ghosts show, all or one; a click picks the face in front, a click again on the same place the one behind, Shift adds or takes out. | in_1852, AI (the clicks) | mouse: left click on a face while the clearance tool is open | `ClearanceControl` | hand | hand |
| CL8 | A picked round face says its true diameter, the clearance and the diameter after; two flat faces facing or backing each other say the gap or thickness so. | in_1851 | | `Surface` | unit | built |
| CL9 | Groups, modifiers and sets are saved in the file and come back; undo and redo cover them; a file without them opens with none. | AI | | `Clearances` | unit | built |
| CL10 | A group whose face is on no body any more says how many are not found; none is dropped. | AI | | `Clearances` | unit | built |
| CL11 | Export STL and STEP can apply a set's clearances, and say what was applied. | in_1850 | | | later | later |
