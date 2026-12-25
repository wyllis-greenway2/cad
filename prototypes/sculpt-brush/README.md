# sculpt-brush (THROWAWAY prototype)

Sculpting brushes on a closed mesh (`q_organic_shapes`). Decides nothing; never import it from production code (CLAUDE.md rule 9).

**Meant to learn:** does brushing with triangles that refine under the brush feel good on a computer and a phone, and stay a closed solid?

Open `index.html` in a browser (no build, no packages). `node check.mjs` runs its sculpting code without a page.

## Learned (2026-12-25)
- In Node: after random strokes with every brush the ball and the block stayed closed; a dab took 1 to 3 ms on 7,000 to 28,000 triangles.
- **Not yet learned:** how it feels, and speed with drawing on a phone. It has not been opened in a browser.
- Not handled: a surface pushed through itself. Picking and finding the points under the brush look at every triangle (an index would be needed at hundreds of thousands).
