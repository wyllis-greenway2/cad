# Carving catalog for Scan to Impression: a plan to react to

Asked in `in_3914`. **Everything here is the AI's proposal, not reviewed; nothing is built.** The research was almost all from search
summaries (the network policy blocked opening most pages); style descriptions are largely the AI's general knowledge, and how popular a
style is is the AI's guess, with no sales data behind it. Open choices: `q_carving_catalog`.

## 1. How to organise it

People usually know what they are making ("a border", "a door panel") before they know a style name, and one motif (a vine, a rosette)
crosses many styles. So: **browse by form, then motif; style is a filter.** A second filter, **how it repeats**, is the thing asked for.

| Filter | Values |
|---|---|
| Form | running moulding; frieze or border; panel; field (tiles both ways); corner; rosette or medallion; ornament (single piece) |
| Repeats | along one way; both ways; by mirroring; four ways or turned; none (single piece) |
| Motif | scroll and vine; leaf; flower and fruit; interlace and fret; shell and fan; flutes and reeds; geometric; animal and figure |
| Style | see 3 |

## 2. The forms

| Form | What goes in it | Repeats |
|---|---|---|
| Running mouldings | egg and dart, leaf and tongue, bead and reel, pearl, rope, dentil, gadroon, carved acanthus crown, fluted and reeded bands | one way |
| Friezes and borders | acanthus scroll (rinceau), grape, rose or oak vine, Vitruvian scroll (running dog), palmette and anthemion, guilloche, Greek key, strapwork, knotwork, swags | one way |
| Panels | tall door panels (vine and bird, urn and scroll), drawer fronts, linenfold, Gothic tracery, mirrored scroll panels | mirror, or reused whole |
| Fields | diaper patterns, star geometry, scale and wave, lattice, basket weave, coffers, slat and flute walls | both ways |
| Corners | corner blocks, corner scrolls that turn a border | turned |
| Rosettes and medallions | chip-carved rosettes, acanthus bosses, four-way leaf squares | turned |
| Ornaments | onlays, cartouches, shells, corbel faces, capitals, finials | none or mirror |

A **set** is worth more than single pictures: one border, its corner, a matching rosette and a panel in the same hand, so a whole door or
box can be laid out in one style.

**Plain mouldings** (crown, cove, ogee, casing, base, chair rail, picture rail, panel mould) are cross-sections, not pictures. Traced trim
already runs a section along a path (`dec_traced_trim`), so they belong there. This catalog carries the carved ornament that goes on them.

## 3. Styles that could be offered

| Group | Styles and their signature motifs | First release? |
|---|---|---|
| Classical | Greek and Roman, Neoclassical: acanthus, anthemion, egg and dart, Greek key, laurel, reeding | yes |
| Grand European | Renaissance (rinceau), Baroque (heavy acanthus, cartouche), Rococo (shell, C and S scrolls) | yes |
| Medieval | Gothic (tracery, linenfold, quatrefoil), Romanesque, Jacobean (strapwork, arcades) | later |
| Northern and folk | Celtic knotwork, Viking interlace, Norwegian acanthus, chip carving, Slavic window frames | Celtic and chip carving first |
| Indian and South Asian | vine and peacock, lotus, tree of life, elephant, arch frames, jali screens | yes |
| Islamic | star geometry, arabesque, Ottoman rumi, Moroccan cedar work | geometry yes |
| East Asian | Chinese cloud scroll, key fret, dragon and phoenix; Japanese karakusa, seigaiha, asanoha, ranma | later |
| Southeast Asian | Thai kranok flame scroll, Balinese and Javanese (Jepara) foliage | later |
| Modern | Art Nouveau (whiplash, lily), Art Deco (sunburst, fan, step), fluted, reeded, slat, wave | Deco and modern yes |
| Other | Swahili doors, West African, Berber, Ethiopian, Mesoamerican fret, Māori | later, with care over sacred and living traditions |

## 4. What a catalog entry should be

- **A prepared relief tile, not just a photo.** Each entry holds the depth (a height picture), a preview, the true size and carving depth,
  how it repeats and the repeat length, style and motif tags, and where it came from and under what licence.
- **The edges have to meet.** A tile repeats only if its two ends agree in height. Scan to Impression does not do that today; its Repair
  evens repeats inside one picture. Preparing a tile (cut one repeat, join the ends, check it three in a row) is the main work, and the app
  would need a "repeat along" and a corner step to lay it out. Neither has been looked into.
- **Exact patterns are better computed than photographed:** flutes, reeds, dentil, Greek key, guilloche, star geometry, coffers. They come
  out sharp, tile perfectly, take any size and have no licence.
- **What a relief cannot hold:** undercut and pierced work (deep Rococo, Balinese, jali) comes out flattened or filled.

## 5. Where pictures can come from

The six pictures sent with the request are references only: at least one carries a carver's watermark and others look like stock or shop
photos.

| Source | Ship in a paid catalog? |
|---|---|
| Museum open access marked CC0 (Met, Rijksmuseum, Cleveland, Art Institute of Chicago, Smithsonian) | yes, item by item |
| Wikimedia Commons | item by item: public domain or CC0; CC BY with credit; avoid share-alike |
| Pre-1930 ornament books (Owen Jones, F. S. Meyer) and US building surveys (HABS) | likely; check each scan's terms. Mostly line plates, which hold no depth and need redrawing |
| Unsplash, Pexels, Pixabay, Adobe Stock; V&A | no |
| Carving and CNC makers' libraries | no, unless licensed from them |
| Our own photos, commissioned carvers or relief artists | yes |
| AI-generated pictures | usually allowed by the generator's terms (check them); in the US a purely generated picture has no copyright, so others could copy it |

A photo of a three-dimensional carving has its own copyright even when the carving is centuries old. Also still open: the depth model's
training data terms (`dec_scan3d`).

## 6. Suggested order

1. **Pilot, about 10 tiles**, to learn whether the pipeline gives a relief worth selling: 3 computed (flutes, dentil, guilloche), 4
   borders from photos or generated pictures (acanthus scroll, vine, palmette frieze, egg and dart), 2 panels (mirrored scroll, vine and
   bird), 1 rosette.
2. **First release, about 60 to 100:** Classical, Grand European, Indian, Art Deco and modern, Celtic and chip carving, as matching sets.
3. **Later:** the rest of 3, and people saving their own tiles to the catalog.

## Sources

Listed in `docs/sources/README.md`, "Carving catalog".
