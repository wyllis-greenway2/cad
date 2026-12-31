---
id: dec_scan_menu
kind: decision
status: accepted
origin: human
human_input: in_4060
date: 2026-12-31
---
# One Scan Part row, which opens a full screen of cards

The ⋯ list has one row, **Scan Part**. It opens a full screen (`app/src/ui/scanstart.ts`) with a card for each kind of scan: **Image to sketch**, **Image to 3D impression**, **Views to 3D model** and
**Video to 3D model**, each with a picture and a line saying what it takes. Above each picture, centred, is a short title the person chose (`in_4062`): **Sketch**, **Impression**, **Cross Impression**, **Full Model**. A card opens that scan; the cross or Esc goes back. Video to 3D model is dimmed where the video trial is not in the build
(`dec_scan_fresh_link`). The pictures (`app/src/ui/scancards/`, light and dark) follow the owner's description and were drawn by `prototypes/scan-shell/scenes.py`; the film name on the two prints is made up.

The person asked for the full screen (`in_4040`), described the pictures, and said to build it (`in_4060`). It takes the place of the small list of `in_3867`.

The AI's choices: the lines of words; showing the video card dimmed; the scans' own windows keep their titles.

## Rationale

The person asked for one way in that says what each kind of scan is for.
