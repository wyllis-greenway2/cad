---
id: q_clearance_families
kind: question
status: open
origin: ai-unreviewed
human_input: in_1850, in_1851
date: 2026-12-24
depends_on:
  - dec_clearance_tool: these are the points its proposal leaves open
  - dec_parts_tolerance: it puts a printer's offset in the manufacturing version; how modifiers carry machine error must agree
  - dec_clearance_defaults: it rules out presets by route in the modeler, so sets for machines have to live outside the model
alternative_to:
---
# Clearance tool: what is still open

1. **What the sign means.** AI's suggestion: positive adds material, negative removes it, the same on holes, rods and flat faces (the human's two pictures, a sleeve in a hole and a blanket on a rod, both add material).
2. **A ghost that removes material is inside the body**, so it has to be drawn through it. At real sizes (0.2 mm) it is very thin: colour and label carry it, or the thickness is exaggerated.
3. **Modifier families** as sets with the same names (slip, press) per machine and material, so switching the set changes every group.
4. **One group per face** to start with, so numbers never stack unnoticed.
5. **Scale only for shrinkage**, never for a thread.
6. **The hardware tool** groups its sockets by itself; a standard clearance hole already has its fit.
7. **Applied at output**, naming what was applied.
8. **Temperature and humidity** later, as advice from cited data.

## Rationale

Nothing depends on this yet.
