---
id: dec_saved_picture
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_3127, in_3129
date: 2026-12-22
depends_on:
alternative_to:
---
# A saved picture and converted imports, so a file shows fast

**The owner asked** for fast loading, with what is converted once kept in the file. **How it is built (the AI's choice, not yet reviewed):**

1. The file keeps the finished model's triangles and edges (`picture`, hidden bodies left out). Opening draws it at once; it cannot be picked, and it goes when the model is made.
2. An IGES import keeps its shapes converted to BREP (`brep` on the step) beside the IGES text, which is read if they cannot be. The conversion is made while the kernel is idle and written at the next save.
3. The page packs the picture in a thread of its own (`in_3831`), so a save is not held up by it: the save is written at the same moment without the picture, and again when it is packed. A file the person saves waits for it.

The model is still made again behind the picture. Not making it again would need every step's shapes and names kept, which is not built.

## Rationale

The owner waits on opening. The picture is not tied to the kernel's version, so it still shows after an update.
