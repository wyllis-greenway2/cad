---
id: dec_settings_more
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3034, in_3148, in_4200
date: 2026-12-17
depends_on:
  - dec_settings_profiles: each new setting is a row of a profile, taken, left out and saved like the others
  - dec_settings_page: each is a row of the page and is kept as it is changed
  - dec_length_formats: the angle format is the same kind of choice, display only; a box that is read back stays decimal
  - dec_drawings: a new drawing starts with the defaults; a drawing already made keeps its own
alternative_to:
---
# More settings: angle format, new-drawing defaults, grid spacing and arrow step, theme, light graphics, zoom toward the pointer

**The owner's answer (`in_3034`).** Build the angle format, the defaults of a new drawing, the grid and snap increments and a theme; not autosave (the server will do it) and not selection settings (people could mess it up). The default look of a body stays the grey it has.

**Decided.**
- **Angle format** (Numbers): decimal degrees, or degrees, minutes, seconds (`30°15'`). Display only; typing an angle is decimal degrees.
- **New drawings** (own section): paper size, projection, text size, line weight, dimension format (with the smallest fraction). Each is "usual" (by number system) unless chosen. A drawing already made keeps its own.
- **Grid spacing** and **Arrow key step** (Sketching): Usual, or a chosen value in the units shown (mm: 0.1 to 10; inches: 1/16" to 1"; step 0.01 mm to 5 mm, or 0.001" to 1/8"). Kept in millimetres. A chosen grid spacing is only made coarser when it would be too close to see.
- **Theme** (View): Light, Dark, or the same as the computer. The same as the computer is the default (`in_3148`); a theme chosen before is kept. The page's colours are one table and the 3D view's background, axes and grid follow; a drawing's paper stays white.
- **Dark background (`in_4200`):** in the dark theme, whatever needs a background of its own and is not the 3D view (Settings, the area round a drawing's sheet, the video scan's pages, the scan start page) has the one dark background of Settings. The light theme is unchanged.
- **Light graphics** (View): the picture is drawn at one pixel to a screen pixel, never more; the cheapest gain for a computer with little power.
- **Zoom toward the pointer** (Mouse and trackpad): the setting existed in code and had no row. Not in any program's profile, as no source is sure.
- All of these are held by a saved profile (and are not in the CAD programs' profiles, which hold only what their line of the presets table says).

**Answered, not built.** A colour palette for single bodies under the ring's View is a feature to propose. The date should be the system's, in ISO form, as drawings use it; a language setting needs a translation layer the app does not have. Tolerances are a display or annotation value on a drawing dimension, not a constraint in the exact kernel; still to be decided.

**Not said by the owner (the AI's choice).** The lists of values, the wording, the dark colours (unseen in a page when written).
\n
**The default is shown as a value, with a tag (`in_3087`; it replaces the first-option words of `in_3075`).** A row lists its real values (A3, A4, ...; 8 pt, 10 pt, 14.4 pt ...; Millimetres, Decimal inches ...) and the one the app starts with has "(default)" after it: the paper and projection follow the number system (A3 and First angle in millimetres, ANSI B and Third angle in inches), the text and lines of a sheet are 14.4 pt and 1.4 pt, the dimension format is what the Numbers section gives, the arrow key step is 0.1 mm. Picking the tagged value stores nothing (it stays the default); picking another stores it. The grid spacing has no one value (it fits the view), so it keeps "Automatic". In inches the arrow key step offers "0.1 mm (default)" first, as none of its inch values is it. "Back to usual" is "Back to default", "Usual grey" is "Default grey".

## Rationale
These are the settings a CAD program has that this one lacked; each is one value, kept on the page, and none changes the model, which stays exact in millimetres.

**Added by `in_3036`.** A **Performance** section (View's Light graphics moved there, Plain surfaces added: no clear coat and no studio reflection) with a **Back to usual** button; all are off, which is how the app is. Per-body colours: `dec_body_colours`. Languages: `q_languages`. Tolerances: the AI found no tolerance field in the title block (its fields are title, company, drawn by, date, material, revision); a general tolerance note in the title block and a tolerance written beside a dimension (± or limits) are the two ways, still to be decided.

**Added by `in_3488`.** The Performance section also has **Speed check** (on by default, not held by a profile): `dec_speed_check`. It is the one row there that is not off.
