---
id: dec_boolean_icons
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2691, in_2692, in_2702, in_2703, in_2704, in_2705
date: 2026-12-12
depends_on:
  - dec_boolean_cut: the Boolean group's four items (Add, Subtract, Intersect, Parts) are that entry's; the icons are drawn for those four
alternative_to:
---
# The four Boolean icons: lines only, the same two circles, dashed for what is cut away

**Where it came from.** The walkthrough of 2026-12-12 found the Boolean ring's Add, Subtract, Intersect and Parts to be four icons that look alike, told apart only by the tooltip (`print-boolean-icons-look-alike`). The AI proposed to redraw them and show them first (question 21 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`); the owner agreed (`in_2691`: "21 sure make me some icon choices and I will choose better ones") and described a first set with plus and minus symbols in the parts (`in_2692`). Three variants of that were drawn (sets A, B and C of `prototypes/boolean-icons`). The owner then replaced the description, and that is what is decided.

**The owner's words.** `in_2702`: "For the boolean icons lets try a new dashed lines represent cut away parts, and solid is whole parts. No shading in the circle, just the lines, also no plus or minus symbols. Lets have all four icons be the same two circles of the same size and position. The only difference is overlap draw through and line dashing or not. Lets have two solid circles merged where they meet for boolean add. Lets have two circles with one of them drawn over the other solid line, and the one being eclipsed dashed for boolean subtract. Lets have two circles both overlapping like a ven diagram, the overlap intersect is drawn with solid lines and the other parts of the two circles are in dashed lines, this is for intersect. Then finally lets have two solid line circles both overlapping line ven diagrams, this is for parts." `in_2703`, on the set drawn from that (set D): "okay the icon set you made is good except lets try inverting the solid and dashed lines on the subtract icon." `in_2704`, correcting how the AI had drawn that: "No I asked for the last subtract icon you made but with the solid and dashed lines inverted. That would be the left circle being the dominant front circle fully dashed, the right being the eclipsed circle behind solid."

**Decided (set D).**
- **All four:** lines only, no shading and no plus or minus symbols. The same two circles, of the same size and in the same place, in every icon. A solid line is what stays whole; a dashed line is what is cut away. The icons differ only in which lines are drawn through the overlap and which are dashed.
- **Add:** the two circles as one merged outline, solid, with no lines where they overlap.
- **Subtract:** the left circle in front, drawn whole and all dashed; the right circle behind it, solid, hidden where the left one covers it.
- **Intersect:** the two circles overlapping as a Venn diagram; the outline of the overlap (the lens) solid, the rest of both circles dashed.
- **Parts:** the two whole circles overlapping as a Venn diagram, all solid.

The ring stays icon-only with the name in the tooltip (`in_2106`); this entry changes the drawings, not that.

**Where it stands (2026-12-13).** Drawn in `prototypes/boolean-icons/build-d.mjs` (set D, with Subtract as `in_2704` describes it), and the owner took the set (`in_2705`: "the icon set looks good"). **In the app:** the four drawings are in `app/src/ui/icons.ts` (`union`, `subtract`, `intersect`, `parts`; copied from the prototype, not imported), so the Boolean ring shows set D, and `app/test/style.test.ts` holds them to this entry (Subtract: the left circle all dashed, the right one solid). **Not yet seen in a page:** they were put in by reading and `npm run typecheck` only; how they read at the ring's size is for the owner to look at. No testing session was wanted yet (`in_2705`: "10 no, we will test later"). Sets A, B and C and the description of `in_2692` are replaced by this.

## Rationale

In a ring of icons with no words the drawing is the name. One pair of circles that never moves makes the four read as one family, and the eye has only one thing to compare: which lines are solid and which are dashed. Dashed for what is cut away says what each operation does with each part without a symbol that is too small to read at the bubble's size (the finding from sets A to C).
