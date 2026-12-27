---
id: dec_scan_fresh_link
kind: decision
status: accepted
origin: human
human_input: in_3762
date: 2026-12-27
depends_on:
alternative_to:
---
# The fresh scan trial is reached from the app's ⋯ list

The app is served as usual, and the phone capture page of `prototypes/scan-fresh/capture` opens from a row of the ⋯ list, at `/__fresh/`. The row and the page exist on the dev server and in the built copy that `BUILD=1` previews (`in_3780`), and in no other build; the app imports nothing from the prototype.

## Rationale

The owner tries several things on one preview address at once, and wants this trial beside the app and not in its place.
