---
id: dec_feature_dark_theme
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_view_looks: the four body looks are fixed colours there; they are among the colours that move to the one place
  - dec_ui_unification: the one place belongs with the shapes everything is made of, which that entry put in `ui/look.ts`
alternative_to:
---
# Colours and styling in one place the code refers to (a dark theme is not decided)

**Where it came from.** The AI proposed a dark theme from the walkthrough of `in_2689` (section 16 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`, item F12), and reported what stood in its way: the colours are typed straight into the files. The owner approved the clean-up, not the theme. `in_2703`: "F12 Maybe, is our css and styling simple enough to just swap this without it being a massive headache?" `in_2704`: "F12 okay actually it sounds like we need to build this even if we dont offer dark mode because 459 colours typed directly into 38 files sounds like bad code. We need to clean this up and have a normal unified style section that code references. Hardcoding values is always bad."

**Decided.**
- **The app's colours and styling values live in one place** (a unified style section), and the code refers to them by name.
- **No colour or styling value is typed straight into the code that uses it.** The values typed into the files today (the AI's count, as the owner quotes it: 459 colours in 38 files) are moved there.
- **The look does not change by this.** It is a clean-up: each value keeps what it is, under a name.

**Not decided: a dark theme.** The owner's words are "even if we dont offer dark mode". No second palette and no Theme choice in Settings are built by this entry; once the colours are in one place, a dark theme is a second set of values, and it is the owner's to ask for.

**Built (2026-12-13, third pass; checked by reading and `npm run typecheck` only, nothing seen in a page).**
- **The one place is `app/src/shared/style.ts`.** It holds one table, `palette`: 140 names, each with the value the files held. The 3D view's object `settings.theme` (and `settings.orb.color`, `settings.grid.color`, `settings.learn.blue`) stays where it is and takes its colours from the table by name, so there is still one object the 3D view reads and one place the values are written. The strays are in the table too: the red of a marking and the see-through look (`ui/looks.ts`), the grey under a selected ring (`ui/view/highlight.ts`), the outline of a cross section plane, the helper handles' blue, the lights, and the colours written as fractions of one (`UNIT`: kept as the fractions they were, since they are not whole steps of 255).
- **How the code refers to it.** `C.name` in anything that is CSS: it is `var(--c-name)`, a custom property. The properties are set on the page from the table in one function (`installStyle` in `ui/look.ts`) and written into `index.html` when the page is served or built (`vite.config.ts`), so `index.html` types no colour either. `V.name` is the value itself where a custom property is not read (an SVG attribute, a keyframe of an animation made in script, a picture made as text), `HEX.name` the same as a number for the 3D view, and `mix` / `alpha` work out a colour that fades from two names instead of from typed numbers.
- **A second theme would be a second table handed to that one function**: everything that is CSS follows at once. What reads `V`, `HEX` or `UNIT` (the guide's pictures, the 3D view, `settings.theme`) reads it when it draws or when the app starts, so it would be given the other table before the app starts. None of that is built: there is one table and no switch.
- **The type face** (`system-ui,sans-serif`, typed 82 times) is `FONT` there, and **the shadows more than one thing has** are `SHADOW` (six of them); every other shadow keeps its own sizes and names its shade from the table. (At this first commit the sizes, corners and edges were still typed in place; see "Built after review".)
- **The count** (a search for `#hex`, `rgb(`, `rgba(`, `hsl(` and `0x......` in `app/src` and `app/index.html`; no colour was typed by its English name): **before, 509 in 45 files (505 colours; 4 of the 509 were calls of a function named `rgb`). After, 9 outside the one place**, in two files, left on purpose: `compiler/flatfile.ts` (4: the red, blue and black a laser program sorts a file's layers by, and the black of a file without layers; they are what the file says to another program, and must not change with the app's look) and `ui/icons.ts` (5: the white and black of the mask in the cross section icon, which are what shows and what is hidden, not colours that are seen). The icons themselves are drawn in the colour of the words around them (`currentColor`), as before.
- **Merged:** only values that were typed identically. Where the same value was typed for different things it is one name when the things are the same kind (for example `#2f6fe0`: a bubble's action that is on, and the dark end of a helper handle's blue; `#2a2a2d`: a body's edges, the wireframe preview, a fully defined sketch; `#e03131`: a cut line of the toolpath preview and its slider; `#e5484d`: the red marking, the edge of a wrong box, a refusal's words). **No near-duplicates were merged**: the pale teals, the dark pills, the ten shades of shadow and the greys that differ by a step each keep a name of their own. **One value was split in two on purpose**: `#fff` is `paper` where it is what things are drawn on and `onDark` where it is words on a dark pill or a filled button; both are `#fff` today.
- **A test reads the files** (`app/test/style.test.ts`, written to be run later): no colour typed outside the one place, the values of the table and of `settings.theme` are what they were, the fading colours come out as the old formulas gave them.

**Built after review (2026-12-13, third pass, second commit; checked by reading, by `npm run typecheck` and by a text comparison of every changed line against the line it replaced; nothing seen in a page).** A reviewer of the first commit found that only the colours, the type face and six shadows had moved, and that the owner's "a normal unified style section" and "Hardcoding values is always bad" ask for the other repeated styling values too. They are now in the same file, `app/src/shared/style.ts`, each with the value the files held:
- **The words:** `TEXT_SIZE` (12 sizes, 10 px to 20 px, named for what they are for: `badge`, `small`, `hint`, `note`, `notice`, `body`, `status`, `page`, `heading`, `large`, `sign`, `title`), `WEIGHT` (`plain`, `strong`, `heavy`), `LEADING` (six line heights) and `fontOf(size, weight, leading)`, which writes the CSS `font` from them in the one type face.
- **The corners:** `RADIUS` (16 names: `small`, `row`, `box`, `card`, `chip`, `tag`, `window`, `circle`, ...) and `halfOf(height)` for what is fully round (a pill, a round button, a knob), so its corner follows its height and is not a second number typed beside it.
- **The edges:** `LINE_WIDTH` (`hair` 1 px, `fine` 1.5 px, `bold` 2 px, `heavy` 3 px) and `lineOf(colour, width, solid or dashed)`, which writes a `border` or an `outline`.
- **The gaps:** `SPACE` (seven, 3 px to 14 px) for the room between things side by side (`gap`).
- **The layers:** `LAYER` (24 names, from a bubble under the pointer up to the Settings page), written from the bottom up, so the order of what stands over what is read in one list and not found in 36 files.
- **How much moved:** 355 places in 36 files of `app/src`, and 5 in `app/index.html` (which names them as custom properties, `--size-body`, `--line-hair`, `--space-tight`, `--layer-bubble`, written into the page with the colours).
- **The tests** (`app/test/style.test.ts`, written to be run later) read the files: none of these is typed outside the one place, the tables hold the old values, `fontOf`, `lineOf` and `halfOf` write what the files wrote, and the layers are in order.

**The AI's own choices, for the owner to confirm or change:**
- the place (`shared/style.ts`, beside `settings.ts`, not in `ui/look.ts`: the 3D view's settings and two files of the interaction layer need it, and `shared` is what every layer may read) and the form (CSS custom properties for CSS, plain values elsewhere);
- the 140 names (by what a colour is for: `paper`, `ink`, `line`, `teal`, `danger`, `rowLit`, ...). Many are used once; they are named and not merged so that nothing changes. Which of the near-duplicates are really one colour is a question of look, for the owner with a page in front of them;
- the guide's pictures (`ui/guidedemo.ts`, `ui/guideworld.ts`) are treated as drawings of the app, so their colours are names from the table (the app's own where it has them), not artwork left as typed;
- `paper` and `onDark` as two names for today's white.

- **(after review) the names of the sizes.** They say what a value is for, as the colours' names do. Where one number served unlike things it has two names (`RADIUS.row` and `RADIUS.knob` are both 7 px; `RADIUS.drop` and `RADIUS.wordButton` both 14 px); where it served like things it has one. **No near-duplicates were merged** (11 px, 11.5 px, 12 px and 12.5 px words each keep a name): whether they are really one size is a question of look, for the owner with a page in front of them;
- **(after review) the sizes are plain values, not custom properties, in the code** (only `index.html` reads them as properties): a size does not change with a theme, and this way each line of CSS comes out character for character as it was;
- **(after review) what counts as a styling value and what as a measure.** Moved: the type, the corners, the widths of edges, the gaps, the layers. Left where they are: see "Not built".

**Not built:**
- **where a thing stands and how big it is are still written where the thing is made**: its width, height, padding, margin and offsets (about 250 places in `app/src/ui`), a line height given in pixels because it is the height of the box (two places), the borders that make the little arrow of a notice (a triangle, 7 px and 8 px), the sizes of the shadows that only one thing has, opacities and the times of transitions. The AI's reason: these are the measure of one thing (the 6 px 8 px of one row's padding and of another's are alike by chance, and 66 different paddings would become 66 names that each say only their number); what several things share already has a name (`SLOT`, `ICON_AT`, `TOUCH_MIN`, `ROW_ICONS`, the shapes in `ui/look.ts`). If the owner wants a scale of spacing for these too (which would mean rounding them onto a few steps, and so a change of look), that is the owner's to say.
- a dark theme and any switch (not decided, above).

**To be checked in a page.** Nothing is meant to look different. That was checked value by value and by `typecheck`, not by eye: a testing session or page checks are to be asked for. After the second commit that holds for the sizes too (each changed line was compared as text with the line it replaced, with the names put back to their values, and came out the same). The places most worth a look, because the form of the value changed and not only its name: the three flashes of a bubble (refused, popped, already held), the edge of the X Y Z buttons as the view comes round, the flashes of the list and menu icons, the breathing of the sketch button, the guide's pictures, and the bottom bar's top line at the moment the page loads.

## Rationale

A value typed in many places cannot be changed in one, and the places drift apart. The owner's rule is that hard-coded values are bad; that holds whether or not a dark theme follows.

**Colours and shapes since (`dec_control_styles`, `in_3315`):** the values are no longer what the files first held: a few picked colours, the rest derived, and two control shapes.
