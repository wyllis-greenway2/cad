---
id: q_step_embedded_history
kind: question
status: open
origin: ai-unreviewed
human_input: in_1795, in_1799
date: 2026-12-03
depends_on:
alternative_to:
---
# Can the app's history travel inside a STEP file without breaking other programs?

**The idea, liked by the human (`in_1795`, `in_1799`):** an export bundle (STL, 3MF and a STEP) in which the STEP also carries the app's recipe, so that opened in our app the full history returns and opened in any other program the geometry is as usual. People who download such a file and open it here get a better experience than from an STL, and nothing is trapped because the geometry opens anywhere.

**The risk is not preservation but compatibility:** our own importer reads the file's bytes, so a file that goes straight from our export to someone's copy of our app never passes through another program. The requirement is that **other programs do not choke on the extra data**. (If another program re-exports the file, our history is lost and the geometry stays: acceptable.)

**Where it could live (to test):** a comment block `/* ... */` or the header's free text (valid by syntax; whether importers keep or ignore it is not known), a product or property attribute (SolidWorks documents reading user-defined attributes into custom properties), a companion file, or the STEP inside a zip container. A large model's recipe may be big.

**Experiment (for a testing session):** export STEP files carrying each variant from a small model and open them in FreeCAD, Fusion, SolidWorks (if available), Onshape, Shapr3D, CAD Assistant, a slicer, and our own app; record: opens cleanly, geometry intact, data kept or dropped. See `docs/business/market_research.md`.
