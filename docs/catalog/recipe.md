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

## Adding pictures to the app
1. Take in the source as cad-catalog `CLAUDE.md` says (rights in `sources.csv`, cut, tag, process).
2. **Look at every picture before it ships**, on contact sheets: drop clipped or faint ones, title pages, scene photographs, paintings,
   fragments that make nothing on their own, near copies, and offensive caricatures. Ask about borderline ones.
3. Add a line to `tools/sweep.tsv` for each: file, category (Carving, Pattern, Profile, Part, Plan), `yes` if it repeats, and for a
   processed picture the catalog picture it was made from. A picture with a warning in `catalog.csv` does not ship.
4. From cad-catalog: `python3 -I tools/export.py <path of cad>` (needs Pillow). It rewrites `app/public/catalogue/` whole,
   making each picture square first (`tools/square.py`). Compare before and after; mark `no` in the `square` column where a slant is
   drawn so (perspective, tapers).
5. Commit both repositories.

## Limits to keep in mind
- The app repository holds the pictures (about 54 MB for 279). Past a few hundred, host them outside the repository instead
  (`docs/catalog/app_catalog_plan.md`), which is not built.
- A shipped picture is grey, at most 1600 on the long side (what Image to sketch reads). The full size one stays in cad-catalog.
- Most shipped pictures are made square but **not** made seamless or line by line straightened; only the `pilot/` tiles went through
  `process.py`. A "Repeats" mark on the others says the design repeats, not that the file joins itself cleanly.
- The source books (165 PDFs) are not kept; fetch again with `tools/fetch/` from the addresses in `sources.csv`.
