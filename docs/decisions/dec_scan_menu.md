---
id: dec_scan_menu
kind: decision
status: accepted
origin: human
human_input: in_3867
date: 2026-12-28
---
# One Scan Part row, with three choices

The ⋯ list has one row, **Scan Part**. It opens a list of its own with **Image to sketch**, **Image to 3D impression** and **Video to 3D model**, each with a small picture of what goes in and what comes out
(`app/src/ui/scanart.ts`). Video to 3D model is dimmed where the video trial is not in the build (`dec_scan_fresh_link`).

The AI's choices: the pictures; showing the video row dimmed; the windows the first two open keep their titles (Scan to Sketch, Scan to Impression).

## Rationale

The person asked for one way in that says what each kind of scan is for.
