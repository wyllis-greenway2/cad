---
id: dec_spray_paint
kind: decision
status: accepted
origin: human
human_input: in_3925
date: 2026-12-28
depends_on:
  - dec_skin_tool: it is the way of putting pictures on that is tried now; a change to that tool's aim changes this one
alternative_to:
---
# Spray paint

The human's: a spray painting tool in the app, in a folder of its own so that it can be removed or worked on apart,
reusing the sculpt tool's ways: the teal circle that follows the pointer over the surface, Ctrl and the wheel for its
size. Buttons in the operation bar, laid out as Sculpt's, each opening a card: colours, recent colours, a picture from which the circle copies a sticker at
the size it is then; in hand it is sized with the circle and turned with R and the wheel. Also stretch (drag the paint
along the surface), blend, and a colour picker for the model and the palette.

As built, never run (the AI's own, not reviewed): `app/src/paint`. Shape, Sculpt, Spray paint. A colour at each corner
of the body's triangles, cut finer; the sticker lies along the surface by the discrete exponential map and stands
upright on the screen until turned. Leaving the tool makes a History step that saves the colours with the project (`in_3954`),
and a painted body is drawn with them; a later change of its shape hides them, and no export carries them. Detail is limited by the fineness of the triangles. Its texts are not
translated while it is on trial.

**Paint is a texture** (the owner: "Rebuild paint as texture"). Each triangle of the finely cut body holds its own lattice of colour dots, so detail does not depend on the mesh's corners; only the dots of painted triangles are kept with the project.

**Fineness is each triangle's own** (the owner: finer where stickers land, and a setting for the whole model). A triangle is cut finer by what lands on it: a sticker to the fineness of its picture, a fine brush to a share of its size; never coarsened. **Detail of the whole model** (Standard, Fine, Finest) sets the least. No resolution brush: the AI's recommendation, not yet answered.

**Matching points** (the owner, approving the AI's proposal: "Build point matching"). A sticker can be placed by pairs: a feature on the picture, then its spot on the body. Two give place, size and turn; more also stretch it so each lands. An automatic snap was proposed and is not built.

**Pin picture** (the owner, `in_4058`). Matching is a tool of its own beside Sticker: its card shows the whole picture to zoom and move about, and the part round the pins goes on. The eye button fades paint and a sticker in hand; while a pin waits for its spot the paint fades by itself. One light from the side, in the tool.

The triangles’ edges are not shown through the paint (the owner, `in_4073`).

A pinned picture is thrown straight on, along the way the pinned spots face, not wrapped along the surface, which twisted it (the AI’s, on the owner’s report, `in_4077`; unreviewed). The viewer has **Pin to model**.

**Pinned pictures** (the owner, `in_4078`): an opacity slider; Done and Cancel, no Set sticker; a pin and its partner are deleted together; the pins come back when the tool is taken up again; several pictures are held, each with its own. To keep a pin’s move cheap, the graphics card lays the picture on while pinning and it becomes paint when done (the AI’s way of meeting “speed it up”; unreviewed). Pins last while the project is open and are not saved in it.

A pin bends the picture only round itself (the owner, `in_4086`): all the pins set the turn and size, and what is left at each is made up by a bump that reaches a few pins’ spacing and no further.

Light paint covers a dark body (the owner, `in_4094`): each dot keeps how much of it is paint, apart from its colour, and the project keeps it (PNT4).

A button makes the shadows glow neon through the paint (the owner, `in_4100`).

A pinned picture goes on at full strength (the opacity is for pinning only), and a picture opened goes straight to the pin tool (the owner, `in_4109`).

The pictures are held together (added several at a time, copied, deleted): the colour card shows them and opens one full screen, the bar's picture button pins the current one, and pinning starts at half opacity (the owner, `in_4120`).

A pinned picture covers everything it is thrown over but what is turned nearly straight away, hidden places too, so that there are no rips and the preview is what Done makes (the owner, `in_4121`; the one rule is the AI’s way, unreviewed: it gives up keeping the picture off surfaces that lie behind others and face the same way, which `in_4100` objected to seeing doubled).

A pinned picture’s colours are worked on the graphics card where it may be (the owner, `in_4132`; `dec_compute_offload`: job `pins`, `paint/pincard.ts`, self-test, the processor to fall back on).

Deleting a picture that is on the model asks first, and Undo gives the picture back (the owner, `in_4141`).

While pinning, opacity at full shows the paint solid, also with a point waiting or the eye on; the wheel held down still looks through (AI’s proposal, approved, `in_4147`).

## Rationale

Lining a picture up from the view was too hard by hand (the press-on prototype).
