---
id: q_source_pipeline
kind: question
status: open
origin: ai-unreviewed
human_input: in_4209
date: 2027-01-01
---
# How source pictures are processed, and where that code lives

The person wants a reusable way to turn books and scans into usable pictures instead of processing every source now, with only a light first sweep (`in_4209`). Open: whether people using the app get it for their own scans, and what the scan tools share with it.

The AI's proposal, **not reviewed**:
1. Cleanup steps as separate operations (pixels and settings in; pixels and what was found out): whiten, level, square up, straighten, even light, split, symmetry, seamless repeat.
2. Each item keeps its untouched master and a recipe (source, box, steps, settings), so it can be rebuilt when a step improves.
3. Two users of the same operations: an admin batch run with a review screen, and later the app (first the scan tools' cleanup, then importing from a person's own pages into a personal library, layered as in `dec_parts_library`).
4. The steps are tried in the catalog repository's scripts; a settled step is written in `app/`'s language so the app and the batch run share one copy. The catalog's Python scripts do not ship.

## Rationale

One copy of each step avoids building it twice; masters and recipes make a better step worth having for old items too.
