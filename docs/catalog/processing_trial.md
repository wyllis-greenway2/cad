# Processing the catalog pictures: a trial on samples (2027-01-01, nothing changed in the catalog)

Scripted image operations only (no redrawing, no generative model). Judged by eye on small samples; not tried in either scan tool.
Shares are rough.

- **Outlines:** solid silhouettes and black fretwork trace well, holes included. Line drawings give two contours per stroke (use the
  cleaned bitmap, or try centreline tracing, not tried). Hatched or faint engravings, dimensioned drawings and photos mostly fail.
  Mixed sample of 40: about 5% usable as outlines with little cleanup, 15% as clean bitmaps.
- **Tiling:** about a third of 30 friezes, borders and mouldings usable, about 1 in 6 untouched. Seamless results can still change
  the design, so a person approves each. Multi-band plates are split first.
- **Carving preparation:** of carvings sampled, about 55% have shading and 45% are line or flat (`tone` in the catalog does not say
  which). Paper whitening is safe. Automatic mirroring often invents content; automatic background removal failed on photos;
  perspective correction can cut objects. Keep the originals and do not downsize them; flattening the tone of photos or shaded
  pictures can change the depth read from them.
- **Order proposed:** tag every picture (photo, shaded, line, silhouette, table; repeats, mirrored, single); process only the items
  chosen for release; automatic steps where safe, clicks and approval by a person elsewhere.

## Routes (AI proposal after the owner's goals, not reviewed)

Each item keeps the untouched original and one `clean` master (squared, captions gone, paper whitened, all detail). Every other
version is made from the master on the same canvas, so they line up: `cut` (black silhouette with holes, for a sketch),
`engrave` (detail inside that outline), `tile` (seamless, with corner, end and centre pieces for trims), `render` (the owner's
image AI's picture for the impression tools, marked as generated). A small `item.json` says which routes apply, repeat
direction, symmetry, size and rights. Order: tag all pictures, then a pilot of about 30, then the rest by route.
