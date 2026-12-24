---
id: q_clearance_families
kind: question
status: open
origin: ai-unreviewed
human_input: in_3380, in_3381, in_3382, in_3385
date: 2026-12-24
depends_on:
  - dec_clearance_tool: these are the points its proposal leaves open
  - dec_parts_tolerance: it puts a printer's offset in the manufacturing version; how modifiers carry machine error must agree
  - dec_clearance_defaults: it rules out presets by route in the modeler, so sets for machines have to live outside the model
alternative_to:
---
# Clearance tool: what is still open

1. **What a click shows** (AI's suggestion: the whole group, the clicked face marked).
2. **Picking a hidden face** in the see-through view (AI's suggestion: clicking again on the same spot goes to the face behind).
3. **Modifier families** as sets with the same names (slip, press) per machine and material, so switching the set changes every group.
4. **One group per face** to start with, so numbers never stack unnoticed.
5. **Scale only for shrinkage**, never for a thread.
6. **The hardware tool** groups its sockets by itself; a standard clearance hole already has its fit.
7. **Applied at output**, naming what was applied.
8. **Temperature and humidity** later, as advice from cited data.
9. **Export against `dec_manufacturing_version`:** a temporary adjusted copy, or a visible linked part.

## Rationale

Nothing depends on this yet.
