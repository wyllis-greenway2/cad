---
id: q_own_kernel_build
kind: question
status: open
origin: ai-unreviewed
human_input: in_2349
date: 2026-12-09
depends_on:
alternative_to:
---
# Do we build our own kernel (surfaces as pure math, a mesh finder for hard intersections)?

**Parked (`in_2349`).** The brainstorm is in `docs/kernel-research.md`. The idea: a body is persistent surfaces plus a combination rule, easy intersections in closed form, a mesh trace only to find the seams of complex pairs; the alternative is to keep OpenCASCADE behind the boundary (`dec_kernel_hybrid`, `inv_kernel_boundary`). Nothing is decided or built. Before reopening: profile real slow models (is the time OpenCASCADE or our retries?) and decide whether the first prototype is the four-pair intersection test or the export of a surface-defined body to a B-rep.
