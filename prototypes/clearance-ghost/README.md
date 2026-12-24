# Clearance ghost (a prototype, `in_3386`)

**What it was meant to learn:** whether the clearance tool of `dec_clearance_tool` looks and feels right: quiet until a face is clicked, the whole group shown as a translucent ghost body, the tool showing a group or all of them with the body see-through, picking hidden faces, groups paired with modifiers that have a value per machine set.

**What it is:** one page (`index.html`, three.js from a CDN, needs the network). A sample part with hand-built faces; no kernel, so offsets are only right for these shapes. The modifier values are made-up examples. Nothing here is used by `next/`.

**Choices of the AI's to judge:** clicking selects and a button adds or removes (a click cannot both toggle and step to the face behind); clicking the same spot again steps to the face behind; one group per face; ghosts are drawn 5 times thicker than true unless switched off; a ghost that removes material sits inside the solid, so in Modeling only its coloured skin on the face and its rims show.

**What it learned:** the human tried it: "Ghost looks right" (`in_3387`). Nothing was said about the other choices above, so they are not judged. Written without being run in a browser (`CLAUDE.md`, testing).
