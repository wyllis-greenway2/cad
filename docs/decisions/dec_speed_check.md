---
id: dec_speed_check
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3488
date: 2026-12-25
depends_on:
  - dec_settings_more: the help lowers its two Performance settings, and the switch of the check stands in that section
alternative_to:
---
# Speed check: slow drawing is noticed and help is offered

**The owner's answer (`in_3488`, answer 10).** The AI proposed an on-request check in Settings. The owner: yes, but check speed by default and offer speed help if it can, such as lowering render quality or helping the person speed up the browser.

**Decided.**
- **On by default.** Nothing extra is run: the time from a drawn frame to the next one is noted, for the last 40 drawn frames. Slow is a middle time of 50 ms or more (20 a second or fewer). Not counted: the first 15 seconds, gaps over 2 seconds, a hidden tab, frames while the model is being worked out, frames under Settings or a question.
- **Offered, never done.** A message in the bottom line with **Speed help** and **Don't ask again**. Speed help opens a small box: a tick that turns on Light graphics and Plain surfaces (only on Apply), and plain advice (graphics acceleration in the browser, close other tabs and apps, let a hot device cool). Cancel changes nothing.
- **How often.** Once the box has been opened it is not offered again in that visit. A later visit that is slow offers again while there is something to do (a quality setting still to lower, or the browser drawing without the graphics card). The message's cross puts it away as any message's.
- **Turned off** by "Don't ask again" or by Settings, Performance, Speed check. The same one value.
- **Nothing is kept or sent** beyond that switch.

**The AI's choices, not said by the owner.** The thresholds, the words, the place of the message and the box, the tick starting on. A scripted browser (`navigator.webdriver`) is not measured, so page checks do not meet the message.

**Not covered.** A device that is slow only at working out the model (the kernel) and draws quickly is not noticed: build times also grow with the model, so they do not tell the device apart (`docs/reviews/slow_machine_2026-12-24.md`).

## Rationale
Drawing time is already there to read, costs nothing at start-up, and is what the quality settings and the browser's graphics acceleration change.
