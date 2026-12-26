---
id: dec_sketch_on_surface
kind: decision
status: accepted
origin: human
human_input: in_3702
date: 2026-12-26
depends_on:
alternative_to:
---
# A sketch on any surface, square to it where clicked

A click on a curved face or a mesh body puts the sketch on the plane touching it at that point, as a click on a curve does on the plane square to it. A sphere solid's face has a pull arrow that changes its diameter, its middle staying put.

As built (the AI's choices, not reviewed): on cylinders and balls the plane is exactly tangent; elsewhere it is the plane of the drawn triangle under the point (exact on a mesh, approximate on a cone or torus). The plane is a fixed drawn plane: it does not follow the surface if the body changes. Text is still not put on round faces.

## Rationale

The owner asked for it.
