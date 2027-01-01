---
id: dec_picture_catalogue
kind: decision
status: accepted
origin: human
human_input: in_4213, in_4218, in_4235
date: 2027-01-01
depends_on:
  - dec_scan3d: the catalogue hands its pictures to that tool
  - dec_scan2d_folder: it hands them to that tool too, and is kept in one folder the same way
alternative_to:
---
# A picture catalogue in the app, with an Add to catalogue step

The app has a **Catalogue** with **Add to catalogue** (`app/src/catalog/`). It is to be kept to admins when the app launches; it is open to all until then.

The AI's choices while building, **not asked**: pictures are kept in this browser only; a picture is added one at a time from an image file (not a PDF page); cleaning is four corners, quarter turns and white paper; categories are Carving, Pattern, Profile, Part and Plan; the file as given is kept with its recipe. Straightening of ruled lines, seamless repeats and symmetry are not in it yet (the catalog repository's scripts have them, see `q_source_pipeline`).

## The first pictures (`in_4218`)

A light sweep of 279 pictures ships with the app in `app/public/catalogue/` (Carving 79, Pattern 63, Profile 50, Part 50, Plan 38), and `docs/catalog/recipe.md` keeps how it was made. The AI's choices, **not asked**: which pictures; they are files in the app's repository (about 48 MB), not hosted outside it; grey, at most 1600 on the long side; names are English only.

The catalogue takes the whole screen, its tiles are large pictures, and a picture's name is shown only once it is pressed, on its preview (`in_4235`).

## Rationale

The person asked for it as a first way in, before deciding how bulk sources are processed (`q_source_pipeline`).
