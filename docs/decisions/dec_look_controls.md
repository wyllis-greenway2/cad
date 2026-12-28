---
id: dec_look_controls
kind: decision
status: accepted
origin: human
human_input: in_3802, in_3805, in_3808, in_3815, in_3816, in_3818
date: 2026-12-27
---
# The light, the finish and the picture quality are set in the view; the usual look is kept

- **Sliders, not knobs** (`in_3808`): **Light and quality**, a window opened by a button beside the XYZ column, and the same rows in Settings: light angle,
  light height, brightness, soft light, one gloss for all parts, picture quality. Both have **Back to default**, which gives the usual look back.
- **A body's finish** (matte to gloss) is its own, kept in the file like its colour, set in **Colour and finish** (a button of the bottom bar while a
  body is selected; **View → Colour → Matte or gloss**). The all-parts knob covers each body's finish and forgets none: its first place is **Each own**.
- **Automatic quality is the default** (`in_3808`, the human's), and **weighs speed against beauty, leaning to speed the slower it is** (`in_3815`; before, speed before beauty).
  The AI's numbers: it steps down from full at 30 frames a second or worse, again at 20, to the fastest only at 12; it steps back up at 22, 36 and 55.
- **Automatic never draws bodies matte** (`in_3816`): it only lowers the dots drawn; matte comes from a low quality chosen by hand, Plain surfaces, or a body's own finish.
- **Effects go before sharpness** (`in_3818`): the first step Automatic takes drops the fade of a changed body.
- **The window opens from a sun button in the XYZ column and from View → Light and quality** (`in_3815`).

The AI's choices, not reviewed: the knobs' ranges; the finish taking effect on letting go of the slider; soft light as the control that makes a low light show;
the steps of the quality (dots drawn to a screen pixel, and at the two lowest chosen by hand no clear coat; the studio reflection stays at every step, since without it the model goes dark); Automatic judging sooner than the speed check (20 frames of 33 ms or more, from 3 s after the start), starting each visit at full, and leaving the speed check's help to offer only at its two last steps; the look of this
browser, not of the file, for the light, the all-parts gloss and the quality.

The gloss on a body is kept under a ceiling and over a faint floor that differs with the way a face points, and the reflected studio stands upright in the model's z-up world (`in_3845`).

## Rationale

A low light shows shallow relief that the usual one hides. A finish per body tells parts apart as colour does. A slow view is worse than a plainer one, so the quality gives way by itself; the slider holds it where the person wants it.
