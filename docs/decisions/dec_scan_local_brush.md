---
id: dec_scan_local_brush
kind: decision
status: accepted
origin: human
human_input: in_4103
date: 2026-12-31
depends_on:
  - dec_scan3d: these are its sliders and its brush
  - dec_scan_reopen: the icon opens a kept scan again, and the strokes are kept with it
---
# Impression: each slider can be brushed, and a scan's part has an icon to open it again

The human's: a brush icon next to each slider brushes that setting more or less onto parts of the surface; a scanned part, clicked or hovered,
shows a small icon that goes back to the scan's window; more Mesh detail makes the large triangles finer.

The AI's choices, not reviewed:
- The sliders with a brush: Depth, Detail depth, Fine detail, Smooth all, Mesh detail, and under More: Sharp detail, Carved lines, Even depth,
  Flat background, Steep cuts, Smooth features. Not Rebuild (it goes with the found shapes).
- Fully brushed, a place has the setting's furthest value (Depth: half as deep again, or half as deep). One stroke at the usual strength goes half way.
  The slider still sets everything not brushed.
- The icon is the History row's pencil. Shown when only pointed at, it stays 2.5 seconds after the pointer leaves.
- Mesh detail now also bounds how large a triangle may be, and above about 35% the surface is followed more closely (`compiler/tin.ts`).
  The same setting therefore makes more triangles than before.

## Rationale

The person wants to change one part of a carving without changing all of it.
