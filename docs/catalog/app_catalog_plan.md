# The picture catalog inside the app (AI proposal, not reviewed, nothing built)

Asked in `in_4175`. The pictures are in the private repository `wyllis-greenway2/cad-catalog`. The open questions of `q_carving_catalog` still stand.

## Where the files live
A script in `cad-catalog` exports only approved items to file hosting (which must allow the app's origin, CORS): one versioned
`catalog.json`, a thumbnail and a resized copy per item (Impression reads at most 1100 px on the long side, Image to sketch 1600).
Nothing large goes into the app repository.

## An item
Permanent id and version (not the file path), short title, category, motif, style, repeat, tags, tool and its settings, default size,
source, year, link, rights status, credit, quality status. Kept in an overlay file beside `catalog.csv`.

## In the app
A "Picture catalog" window (the Mouldings window already calls itself a catalog): picture cards, filters, search, preview with source,
**Use**. Use opens the tool, guards an unfinished scan, then hands it the picture. The saved scan (`Saved` in `scan3d/start.ts` and
`scan2d/start.ts`) needs new fields to keep the catalog id and credit.
- Sketch items go to Image to sketch.
- Impression items need shading. Line engravings hold no depth, so they are first rendered as shaded pictures (the owner's
  drawing-to-shaded-object AI, as described with the extraction request) and the render is the published item.
- Reference items need a small viewer the app does not have. Kits: one page of pictures that says what is missing.
No tiling or repeating of an Impression panel exists, so the "tiles at least one way" wish (`in_3914`) is separate work.

## Before an item is published
A person has looked at it; one subject; clear title; source and rights recorded and cleared for the countries served; warnings
resolved; tried once in its tool. Held back: permission or credit conditions not met, "not for reproduction" stamps, unknown sources,
the 1934 locomotive printing. Also open: the depth model's training-data terms for a paid release (`dec_scan3d`), terms of the
re-typeset Project Gutenberg copies, and what users may do commercially with what they make.

## Phases
1. About 30 items (mechanisms and fretwork to sketch; tonal or rendered carvings to impression), window, preview, Use.
2. 200 to 300 items, search and filters.
3. Saved settings and true sizes.
4. Reference viewer and kits.
5. Users' own items; public contributions later.
