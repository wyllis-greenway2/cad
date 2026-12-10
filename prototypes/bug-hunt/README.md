# bug-hunt: sweeps that look for wrong results (`in_2530`)

**Meant to learn:** whether the faults the human meets by hand (spikes in a preview, slivers, extrudes that fail, on rings and on a piston head) can be found by a machine, many cases at a time, without a browser.

**What it is.** Scratch scripts, not tests. Each makes a family of models through the app's own session (`openSession`, `startOp`, `runOp`, the real kernel), and checks every result against something known without the kernel: the exact volume, one body, no face that is a sliver, no face buried in the body, a step made or a reason said.

Run from `app/` (node, no browser, seconds each):

    node --experimental-strip-types ../prototypes/bug-hunt/ring.mjs                 # a ring, one line across its top, one side extruded: 144 cases, 10 s
    node --experimental-strip-types ../prototypes/bug-hunt/rounds.mjs               # fillets and chamfers on the ring's four rims, alone and stacked: 168 cases, 35 s
    node --experimental-strip-types ../prototypes/bug-hunt/variable-and-piston.mjs  # variable fillets round a rim; model_97's wall pulled and pushed at 15 sizes for 7 fillet sizes
    node --experimental-strip-types ../prototypes/bug-hunt/audit-file.mjs FILE      # any saved model: its faces by area, the slivers

In a page (needs `npx vite --port 5210` in `app/` and Playwright): `node ../prototypes/bug-hunt/page-slow-region.mjs` drags model_97's wall with the kernel's region held back, which is what a slow first answer shows.

**What it did learn (2026-12-10, at `99355107`).**
1. **model_97's spike is the sampled tool** (`toolOf`, `neighbours.ts`) drawn while the kernel's region of the pull is still asked for (`dec_tool_region` rule 3, "the moment between the press and the kernel's answer"). Held back, the spike is there on every frame; with the region, never. The region and the step made are right at every size tried.
2. **A vertical line across a ring: the side towards +x cannot be extruded** ("kernel returned an invalid solid"), at every distance from the centre but 0. A cut of the same region works. The rim's own seam is in the middle of that region's arc.
3. **A line tangent to the ring's hole** gives a body with a face buried in it and a volume far from either side's, with no message.
4. **model_95's line** (and its mirror): the larger side comes out with a tenth face, pointing down at z = 11.9, of almost no area and as wide as the block (in the page's thread it is meshed as a sheet across the hole). The block's round walls are not one face with the ring's.
5. **The arcs of model_95 were on the rims as saved.** A line's `bulge` is the arc's height over its chord (0.5113 x 36.50 = 18.66, radius 18.256), not the tangent of a quarter of the angle. The sweep gives the same 11 faults with `snapArcMid` (Handoff 2077) switched off.
6. **A fillet or chamfer larger than the wall is made at the wall's width with nothing said, and leaves a ring face about 0.006 mm wide** (area 0.47) on the outer rims; two on one face that have no room (5.9 + 5.9 on 6.31) the same (area 0.03).
7. **Right:** every fillet and chamfer that fits (124 cases, volume within 2 % of the exact), the variable fillets round a rim (14), the piston's wall at every size (a pull that fills the pocket leaves the round out and says so).

**Since (`in_2531`):** 2 is fixed (the ring sweep now reports 4: the tangent line twice, and two thin faces that are real geometry); `snapArcMid` is taken out.

**Not production code**; nothing in `app/` imports it.

Since `in_2532`: `page-early-region.mjs` (written, not run) checks that the region is asked and ready before the arrow is pressed; `page-slow-region.mjs` should now show only the moved face, no spike.

Since `in_2534`: `sampled-tool.mjs` (node, no page) prints the bounds of the sampled tool of model_97's wall for pushes and pulls; before the fix in `neighbours.ts` z ran to -1846 and 130.9, after it 10 to 25.
