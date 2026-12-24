# Clearances: the build plan (`dec_clearance_tool`)

Status: **the AI's plan, `ai-unreviewed`**. The work is in `app/` (`in_3391`); the earlier build and engine trial were on `next/`, which is frozen. In `app/`: groups, the tool, ghosts and the readout first; export later.

## Stages

**0. Spike: can the engine make the adjusted body?** (`prototypes/`, throwaway.) A body plus a list of (face, amount) gives a copy with those faces moved. `moveFace` and `offsetFace` (`next/src/engine/steps/pull.ts`) already move one flat face or one round wall, with the sign wanted (positive is outward, adds material). Try them one face after another on: a hole, a rod, a bearing seat (wall and floor), a rectangular pocket (four walls and floor). Read, not tried: `offsetFace` expects flat faces beside the wall, so a chamfered or rounded hole is likely to refuse. The kernel build lists `BRepOffsetAPI_MakeOffsetShape`, which may or may not give a per-face offset; that is part of the spike.
*Done when:* we know which shapes work, whether the order of faces matters, and what is refused.

