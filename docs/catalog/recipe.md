# Catalogue recipe: how new pictures get into the app

Read this when asked to find, process or add catalogue material. It is the way in; the detail is in the private repository
`wyllis-greenway2/cad-catalog` (attach it with `add_repo` if the session has not got it). Nothing here is the app's code.

## Where things are
| What | Where |
|---|---|
| Bulk intake steps, what is judged by eye, the owner's preferences, extract or leave | cad-catalog `CLAUDE.md` (**read first**) |
| Picking and cutting from a book | cad-catalog `GUIDE.md`, `tools/pages.py`, `tools/cut.py` |
| Tags | cad-catalog `TAGS.md`, `tags.csv` |
| Sources and their rights | cad-catalog `sources.csv` (scripts that fetch them: `tools/fetch/`) |
| Cleaning, straightening, repeats, symmetry | cad-catalog `tools/process.py`, its limits in `pilot/README.md` |
| What is in the app now | cad-catalog `tools/sweep.tsv` → `app/public/catalogue/` |
| The app's Catalogue | `app/src/catalog/` (`dec_picture_catalogue`) |

## The recipe for each source (`in_4254`)
The aim is more pieces, truer pictures and more repeats.
1. **Whole first, then its parts.** Keep a composition, and cut a part only if it is worth having (`in_4260`): it would make a good part or
   sculpture on its own, or it goes into something that repeats well. A piece that is incomplete is rebuilt into a whole one or not collected.
   As the AI reads that (not asked): nothing of the piece runs off the cut or is hidden behind its neighbours, and none of the neighbours comes
   with it. Each part keeps which picture it came from, its box on the page and its size in pixels, so it can be cut again from a better scan.
2. **Grade by size.** Long side 600 pixels or more: ready to use. Smaller: marked to be redrawn by an image AI first (ornament only, never a
   plan or mechanism, where sizes matter). The 600 is the AI's figure, not asked.
3. **Perfect it:** rectangles true, lines level and plumb, paper and lighting even, true symmetry made exact.
4. **Try a repeat on every border, frieze and pattern:** face to face, running (half, then turned top to bottom: `tools/glide.py`), or a
   straight cut at a quiet place. Look at it three times over before it ships; where none works it ships as one piece.
5. **Place it:** purpose, type, style.

What is looked for (`in_4263`): repeating patterns, borders, trim, and elements that stand alone or go into a composition; partial pieces are
rebuilt where the pattern is obvious (flowers), without spending long on it.
The pilot's 7 repeats are in the app; its 26 parts are not (most fail step 1). A second set (cad-catalog `pilot/meyer/`, `pilot/rebuilt/`), not
in the app: single elements lifted from Meyer's handbook plates, one band, one rebuilt rosette.
Not yet done: no size grade is stored or shown, and most borders have not been tried as repeats.

## Size and records (`in_4266`)
- The owner aims for about 2000 pictures. That is far past what the app repository should hold: build hosting outside it first (see the limits).
- Before a pass over a source, read cad-catalog `searched.csv` and start where it stopped; afterwards add what was looked at.
- Every shipped picture carries author, title, year, plate where read, and rights; `tools/export.py` refuses a source without them.

## Adding pictures to the app
1. Take in the source as cad-catalog `CLAUDE.md` says (rights in `sources.csv`, cut, tag, process).
2. **Look at every picture before it ships**, on contact sheets: drop clipped or faint ones, title pages, scene photographs, paintings,
   fragments that make nothing on their own, near copies, and offensive caricatures. Ask about borderline ones.
3. Add a line to `tools/sweep.tsv` for each: file, purpose (`category`), type, style (the words in `app/src/catalog/shared/item.ts`), `yes` if it repeats, and for
   a processed picture the catalog picture it was made from. Solid things and views from an angle are **Inspiration**, not textures. A
   photograph taken a little to one side takes its face's four corners in `corners`, and is brought round to face front. A picture with a warning in `catalog.csv` does not ship.
   A running scroll drawn as one pair of turns: `tools/glide.py` makes its repeat (half, then that half turned top to bottom); list the
   result in `sweep.tsv` with its `from`.
4. From cad-catalog: `python3 -I tools/export.py <path of cad>` (needs Pillow). It rewrites `app/public/catalogue/` whole,
   making each picture square first (`tools/square.py`: a piece with a rectangular outline is made a true rectangle, the rest squared by long lines). Compare before and after; straighten slight slants even where the book draws
   them (`in_4244`), and mark `no` in the `square` column only where a slant is obviously meant (perspective, tapers).
5. Commit both repositories.

## Limits to keep in mind
- The app repository holds the pictures (about 68 MB for 279). Past a few hundred, host them outside the repository instead
  (`docs/catalog/app_catalog_plan.md`), which is not built.
- A shipped picture is grey, at most 3000 on the long side: the full scan, so that a marked part keeps its detail. Small ornament on a
  whole-composition plate may be only 100 to 150 pixels across, which is all the scan holds.
- Most shipped pictures are made square but **not** made seamless or line by line straightened; only the `pilot/` tiles went through
  `process.py`. A "Repeats" mark on the others says the design repeats, not that the file joins itself cleanly.
- The source books (165 PDFs) are not kept; fetch again with `tools/fetch/` from the addresses in `sources.csv`.
