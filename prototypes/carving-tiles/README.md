# Pilot catalog tiles (throwaway, `q_carving_catalog`, `in_3915`)

**Meant to learn:** can we get relief tiles that repeat and carve well, computed and from photos?

Run from this folder: `python3 computed.py <outdir>`;
`python3 phototile.py photo ../../app/src/scan3d/model/depth-anything-v2-small.onnx <outdir> name mode x0 y0 x1 y1 [pmin pmax]`.
`LONG` sets how many points the depth is read at; `BAND="x0 y0 x1 y1"` cuts a border out after the whole crop is read.
Needs numpy, Pillow, onnxruntime. The PNGs here are 16-bit height tiles (white = high): five computed (`star_rosette`, chosen by the person, `in_3929`, repeats both ways), and six (`m_*`) from museum
pictures, listed below. A first six photo tiles were made from the pictures sent with `in_3914`, which are not ours: not kept.

| Tile | Object | Licence as the museum's record gives it | Command (photo at the size fetched) |
|---|---|---|---|
| `m_lotus` | Cleveland 1982.260.b, coffin platform panel, limestone, 550-77 | CC0 | `run`, LONG 1540, BAND 60 80 1945 310, period 120-260, 2000x866 |
| `m_ceiling` | Cleveland 1954.799, ornamental panel, painted wood | CC0 | `whole` 0 0 2000 955 |
| `m_urn` | Cleveland 1919.587, carved wood panel, 1700s | CC0 | `whole` 45 30 1950 1880 |
| `m_renaissance` | Cleveland 1915.570.1, carved panel, 1500s | CC0 | `whole` 245 110 745 1860 |
| `m_oak` | Art Institute of Chicago 43945, Auditorium hotel bar section, oak, 1887/89 | public domain | `run` 110 130 1470 1000, period 600-900, 1686x1224 |
| `m_roundels` | Art Institute of Chicago 86646, relief fragment, wood, 5th-6th c. | public domain | `run`, LONG 1540, BAND 22 28 815 212, period 150-230, 843x236 |

**Learned** (seen only as shaded pictures made by these scripts; not loaded into the app, not carved, no person's judgement yet):
- Computed tiles (flutes, dentil, guilloche, egg and dart) join exactly and are crisp. Egg and dart is plainer than a carved one.
- Photo, cut one repeat and fade its ends: the step at the join fell from 17 to 36 times a usual step to about 1. Good on the
  palmette frieze (four units in the photo). Flatter than the carving: the palmette leaves' ribs are shallow.
- The acanthus photo holds no second repeat (agreement 0.04): the tile joins, but it is one scroll repeated, not the carver's run.
- A carving that runs up and down must be read by the depth model upright and turned afterwards; turned first, the vine was faint.
- Forcing symmetry hurts: one quarter of the rosette mirrored broke the middle flower (quarters differ 16% of depth). The mirrored
  scroll panel was fair (halves differ 7%) with a crease down the middle.
- Small or soft photos (the 246 px wide vine) give soft reliefs.
- A thin border cropped before the depth is read comes out nearly blank; read the whole object, then cut (the lotus border).
- Museum photos: the lotus border and the urn and figure panels came out well. Worn, shallow carving (roundels) stays faint, fine
  painted interlace (ceiling panel) is mostly lost, and the oak's deep cuts came out soft.

**Not done:** the Met (its search answered "410 Gone"), Wikimedia Commons (answered "too many requests"); the Art Institute's
terms page was not read; corners; loading into the app; a mesh or a cut.

`nicolai_altar.png`: plate 68 of Nicolai 1888 (page n170 of the Internet Archive scan, turned 90 degrees), `whole` 580 428 2440 1598, LONG 1540,
saved at 1024 wide. The plate reads very well; the highest fruit is clipped flat.
