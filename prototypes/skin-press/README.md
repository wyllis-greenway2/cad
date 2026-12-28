# Press-on skin prototype (`dec_skin_tool`)

One page, no build and no dependencies: open `index.html` in a browser with WebGL 2.

**Meant to learn:** whether pressing a picture from the view feels natural; how joins between presses look; what
steepest angle works; whether drape with pins puts a face right over a steep nose, or most of the work falls on the
pull brush.

**Learned** (run by script in a headless browser with the made head and a box; not yet tried by hand):
- A plain press is clean from the front; from the side the steep sides of the nose are smeared.
- Drape 70% takes most of the smear off the nose, and moves the picture's features from where they were aimed (at 100%
  the eyes sit visibly elsewhere). Pins and the pull brush are what would set them back.
- A press from a second view lies over the first with its own features: without lining up by hand, faces double.
- The edge of a press is jagged at the size of a triangle; the real tool needs a soft, smooth edge.

Try: Press over the face, Turn to see the sides, Place picture to move it, Pin eye corners and nose tip, raise Drape,
Pull and Even out. The made head has a nose whose underside is hidden from the front; STL and OBJ can be loaded.

Rough on purpose: the drape slider works on the last press and undoes pulls on it; nothing is saved or exported.
