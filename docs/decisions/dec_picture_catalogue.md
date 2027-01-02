---
id: dec_picture_catalogue
kind: decision
status: accepted
origin: human
human_input: in_4213, in_4218, in_4236, in_4244, in_4248, in_4250, in_4254
date: 2027-01-01
depends_on:
  - dec_scan3d: the catalogue hands its pictures to that tool
  - dec_scan2d_folder: it hands them to that tool too, and is kept in one folder the same way
alternative_to:
---
# A picture catalogue in the app, with an Add to catalogue step

The app has a **Catalogue** with **Add to catalogue** (`app/src/catalog/`). It is to be kept to admins when the app launches; it is open to all until then.

The AI's choices while building, **not asked**: pictures are kept in this browser only; a picture is added one at a time from an image file (not a PDF page); cleaning is four corners, quarter turns and white paper; categories were Carving, Pattern, Profile, Part and Plan (replaced below); the file as given is kept with its recipe. Straightening of ruled lines, seamless repeats and symmetry are not in it yet (the catalog repository's scripts have them, see `q_source_pipeline`).

## The first pictures (`in_4218`)

A light sweep of 279 pictures ships with the app in `app/public/catalogue/` (Carving 79, Pattern 63, Profile 50, Part 50, Plan 38), and `docs/catalog/recipe.md` keeps how it was made. The AI's choices, **not asked**: which pictures; they are files in the app's repository (about 68 MB), not hosted outside it; grey, at most 3000 on the long side (the full scan); names are English only.

The catalogue takes the whole screen, its tiles are large pictures, and a picture's name is shown only once it is pressed, on its preview (`in_4236`).

## Straight, Inspiration, a closer look (`in_4244`)

A slant is straightened, even one drawn so in the book, unless it is obviously meant. Views from an angle and solid things go in **Inspiration**, to be looked at: they are not in All and have no scan tools. A picture's view can be zoomed and moved, and a part marked to be used.

The AI's choices, **not asked**: a marked part can also be downloaded or added as a picture of its own; which 23 pictures are Inspiration; a near-front photograph is brought round to face front by its four corners (one so far).

## True rectangles and repeats (`in_4248`)

Textures are to be exact: a tapered rectangular piece is stretched to a true rectangle, and a design that mirrors into a repeat ships as the repeat.

## Purpose, type, style (`in_4254`)

The catalogue is grouped by what a picture is for, then by type; style and "repeats" are filters. The ten purposes and their types are in `app/src/catalog/shared/item.ts`.

The AI's choices, **not asked**: the names of the types and styles; where each of the 279 pictures went, judged from thumbnails.

## Rationale

The person asked for it as a first way in, before deciding how bulk sources are processed (`q_source_pipeline`).
