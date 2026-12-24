---
id: dec_body_colours
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3034, in_3036, in_3040, in_3050, in_3078
date: 2026-12-17
depends_on:
  - dec_hidden_bodies: a colour is kept in the model like the hiding of a body, as how it is looked at and not a step
  - dec_settings_more: the usual grey stays the default; a colour is the exception, set on a body
alternative_to:
---
# Body colours: a colour of its own for a body, from the View ring

**The owner (`in_3034`, `in_3036`).** The default stays the grey the app has; a colour palette under View in the ring lets a body be coloured something else. "yes build it please".

**Decided.**
- **View, Colour** in the ring: Usual grey, and eleven muted colours. It colours the bodies selected (a message says "select a body to colour" when none is).
- **Kept in the model** as `bodyColors` (body ref to "#rrggbb") and saved with it; not a step and not in the History. One undoable change (`colorBodies`).
- **Drawn** by giving the vertices of the body's triangles the colour; the material takes vertex colours only while some body has one, so with none the picture is exactly what it was. A pull or push tool and the kept part of a cut are drawn in the usual grey.
- **Not said by the owner (the AI's choice):** the twelve colours, the wording, that the see-through look darkens a colour with it.

**Not built.** A colour picker for any colour, a colour for a face, a material that sets the colour.

**Changed by `in_3040`.**
- The Colour item's icon is a **paint palette**; each colour's icon **is the colour**.
- **Own colour** (a rainbow icon) opens the browser's own colour chooser; the body takes the colour chosen.
- **Glass** (a glass icon, with Tinted glass, Clear glass and Solid again): tinted keeps the colour the body has (the usual grey if none) and lets the light through; clear is clear. Kept in the model as `bodyGlass`. A glass body is drawn by a mesh of its own, with the same gloss and reflection of the studio as other bodies (its reflection is a little stronger, because the see-through takes some away).
- **Not said by the owner (the AI's choice):** how see-through (42 % and 12 %); while a glass body is dragged it is drawn solid; glass is not sorted against other glass bodies.

**Glass changed (`in_3050`).** Glass is drawn as real glass: the light goes through it (`transmission`), so its gloss and the studio's reflection stay as on any body; clear glass is very slightly grey; tinted glass is its colour a little lightened. A computer set to Light graphics gets the cheaper see-through by alpha instead. The tinted glass icon's dot is orange.

## Rationale
One property per body, kept like the hiding of a body, and a look only: nothing in the geometry changes.

**Changed by `in_3078`.**
- A colour (and glass) is kept under the body's own name (`b/<id>/o`, `bodyKeyOf`), not its ref: a lone body is always `b/body/o`, so the colour kept under that was worn by the next body made. It stays with the body it was given to.
- **Own colour** with none made yet opens the chooser at once; with some it is a ring of them, the latest first, and a **New colour** button (the plus) that opens the chooser. A colour chosen is remembered on this computer (`settings.colours.recent`, kept by the page as `cad.recentColours`), at most 14: a ring has fifteen places (`in_2106`) and one is the New colour button.
- **Not said by the owner (the AI's choice):** the wording "New colour", the plus icon, that a colour picked from the ring is not moved to the front, that the chooser opens on the latest colour.
