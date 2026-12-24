# boolean-icons (THROWAWAY prototype, `dec_boolean_icons`, `in_2691`, `in_2692`)

**What it is for.** Icon choices for the owner to pick from: the Boolean ring's Add, Subtract, Intersect and Parts, redrawn as the owner described them in `in_2692` (two circles joined in one outline with a plus; a full dominant circle and a clipped one with a minus in the clipped one; a Venn drawing with a plus in the middle part and a minus in each outer part; the same with a plus in all three). `dec_boolean_icons` says the drawings are shown before they replace anything. **Nothing in `app/` is changed or imports from here.**

**Meant to learn:** which of three variants of that one description the owner wants, and whether three symbols can be read at all in the ring's bubble (a 36 px bubble holding a 15 px icon).

**What is here**
- `preview.png` (and `preview.html`, the same page): the present four in a row, then Set A, Set B and Set C; each icon in the ring's bubble at its real size and again four times as big, and the four side by side as a ring shows them. The bubble is `roundButton`'s of `app/src/ui/look.ts` (white, 1 px `#d6d7db`, icon `#2b2b2d`); the band behind is the white page under the ring's scrim.
- `set-a/`, `set-b/`, `set-c/`: the twelve icons as SVG files (`add.svg`, `subtract.svg`, `intersect.svg`, `parts.svg`), each with the wrapper `svg()` of `app/src/ui/icons.ts` writes (view box 16, 15 px, no fill, `currentColor`, round caps and joins, 1.5 unless a part says otherwise).
- `icons-paste.ts.txt`: the same as lines for the `ICONS` table of `icons.ts` (keys `union`, `subtract`, `intersect`, `parts`: the four the ring's items use today).
- `build.mjs` writes all of the above from a few numbers a set (`node build.mjs`); `render.mjs` makes `preview.png` from `preview.html` with Playwright's Chromium (`node render.mjs`; a static file, not the app).

**The three sets**
- **A:** plain thin lines, all in the square 16 box. Outline 1.1, symbols 1.0 to 1.1.
- **B:** as A with what is kept filled lightly (`fill-opacity` .22, as the app's other tints) and a 1.0 outline.
- **C:** Intersect and Parts in a box 22 wide instead of 16 (same height, same scale); Add with a large plus; Subtract with a big dominant circle and a small clipped one. Outline 1.3, symbols 1.4.

**What it did learn (before the owner has looked)**
- Add and Subtract read well at the real size in all three sets.
- **Three symbols in the square box are at the limit.** In A and B a plus is about 3 px across at the real size: the three marks can be seen and a plus told from a minus on a sharp (2x) screen, but on an ordinary screen they are close to dots. Thinner lines than the app's 1.5 were needed to get that far; at 1.5 for everything (the first try) the Venn pair was a blot.
- The wide box of C is what makes the three symbols comfortable. It costs something if chosen: `svg()` in `icons.ts` has no width, so those two icons would carry their own wrapper (as `txtGT2` and its like do), and every place that shows these icons other than the ring's bubble (the confirm bar shows `subtract`) would need a look for the wider two. The paste file's lines for Set C's `intersect` and `parts` are written that way (the whole `<svg>`, not `svg('...')`).
- The key `union` is also the Boolean group's own bubble (`pointer.ts`, `icon: "union"`), so a new Add drawing shows there too unless the group is given another key. Not decided here.
- Not learned: the owner's choice; how they read on a touch screen's 44 px bubble; how they look in the other places icons are shown.
