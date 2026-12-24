---
id: q_clearance_families
kind: question
status: open
origin: ai-unreviewed
human_input: in_1850
date: 2026-12-24
depends_on:
  - dec_parts_tolerance: it puts a printer's offset in the manufacturing version, not in the part; the family's split of fit and machine error must agree
  - dec_manufacturing_version: the adjusted shape is today a linked derived part; applying at export would be a change to that
  - dec_clearance_defaults: it rules out presets by route in the modeler, so profiles for machines have to live outside the model
alternative_to:
---
# A clearance tool: families of faces and profiles

**Asked by the human (`in_1850`).** Faces are put in named families; a profile gives a family its number; how it works, what it does to curved faces and threads, and when it is applied are open.

**The AI's proposal, not approved**
1. **A family** is a name and a list of faces (by their ids, so it survives edits). It holds only the faces that give way, so a gap is not added twice.
2. **One operation:** each face moves along its normal, into its own material, by the number (per side). A positive number always means more room. Planes and round faces first. A whole body in a family means all of its faces, not a scale.
3. **Two numbers that add:** the *fit* (slip, press: what the designer wants, kept with the design) and the *machine's error* (a machine and material, kept with the machine's definition, measured with a test print).
4. **Scale is only for shrinkage**, a separate step on a whole body. A thread is never scaled: its flanks are offset, or the thread maker takes the number.
5. **The model stays true.** The number is applied to a copy made for output, with a view that shows it, and the export names the machine it applied or says that none was.
6. **The hardware tool** puts its sockets in a family by itself; a standard clearance hole already has its fit, so it takes only the machine's error.
7. **Temperature and humidity** are not in the first version; later a finding that advises, from cited material data only.

## Rationale

Nothing depends on this yet.
