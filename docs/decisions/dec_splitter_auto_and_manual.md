---
id: dec_splitter_auto_and_manual
kind: decision
status: accepted
origin: human
human_input: in_3375, in_3376
date: 2026-12-24
depends_on:
  - dec_splitter_print_first: auto and manual are asked of the printing version, the first to be built
alternative_to:
---
# Splitting is automatic or by hand, interchangeably

In the part splitter a person can choose where to cut and which joints go where, have either or both done automatically, and then edit by hand whatever was done automatically (`in_3375`). The parts are mostly models made in the app; a downloaded mesh is imported first and is then a part like any other (`in_3375`). How this is done is proposed in `q_part_splitter`.

When the part changes, the automatic cuts and joints do **not** redo themselves: they wait until the person asks (`in_3376`).

## Rationale

Stated by the human (`in_3375`, `in_3376`).
