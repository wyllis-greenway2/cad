# Mesh to CAD: test sheet

Written 2027-01-02, for the owner's first round of testing. Start the app with `bash tools/preview.sh`.

## How to run it
1. Import an STL, OBJ or 3MF, or open a project that already holds the mesh.
2. Select the mesh. Press **Mesh to CAD** in the bottom bar (also under Shape, then Sculpt).
3. Pick a row and press **Make CAD**. One **Undo** brings the mesh back.

## What should work
| Object like | What you should get |
|---|---|
| Cup, vase, knob, stepped round part | One turned profile |
| Block, plate with holes, bracket, hex bar | One pulled outline |
| Mug, pot with two handles | Turned body, swept handles, rounded joins |
| Round boss or short spout on a round body | Turned body and turned boss |
| Bosses or a drawer pull on a flat block | Pulled block and the pieces on it |

On computer-made test shapes, 87 of 108 came out good. With a much poorer scan of the same shapes, 58 did and most of the rest were usable but further off, so scan quality matters.

## What is not there yet
- A handle that twists out of one flat plane: stays a mesh.
- A handle whose thickness changes a lot, or a spout that bends and is joined at one end only: often stays a mesh.
- Organic shapes (a pebble, a figurine): a smooth skin at best, not editable features.
- Pieces on a body that is neither turned nor pulled.

## Good to know
- The preview shows sharp joins. **Make CAD** rounds them.
- A very large scan takes longer: about 25 s for a 20 MB STL on the machine it was built on. The waiting sign stays up.
- The browser may say a very large project is too big to keep a copy of. Save it to a file.
- "Made CAD, with sharp joins" means a rounding could not be made; the part is otherwise complete.

## Worth trying
Your mug, then things unlike it: a bracket, an enclosure with screw bosses, a knob, a bottle, and one object you expect to fail.
Also: change **Stay within** and see whether the result follows, and press Undo then Redo after making a part.

## When something is wrong, send
1. The project file (or the STL).
2. One line: what the object is and what looks wrong.
3. One or two caliper sizes, if the size is what is off.
