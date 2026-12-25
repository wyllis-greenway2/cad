---
id: q_gear_units
kind: question
status: open
origin: ai-unreviewed
human_input: in_662, in_3488
date: 2026-11-16
depends_on:
alternative_to:
---
# Should the gear tool's numbers follow the number system (inch or mm)?

The settings page's number system (`dec_settings_page`) converts every length the app shows and types, except the **gear tool's** numbers (`gearTyped` and `typedNumber` in `tools.ts`, the gear bubbles): they are left as they were. **Left alone on purpose (`in_662`):** a gear is sized by an external standard (a module in millimetres for metric gears, a diametral pitch in teeth per inch for inch gears, a belt pitch and tooth count for the pulleys, the chain's pitch for a sprocket), and those numbers are not plain lengths that change with the unit, so converting them could make a standard gear wrong. **To review:** (1) which of the gear's fields are standards (module, pitch, tooth count, pressure angle) and which are free lengths (a bore, a width, a hub, the free-form gear's own sizes), (2) whether the free lengths should follow the number system and the standards keep their own unit and name, (3) whether a gear in inches should offer diametral pitch. **Recommendation:** convert only the free lengths (bore, width, hub), label the standards with their own units, and leave the rest; decide with the person who owns the gear code.

**Built on the recommendation, not yet reviewed by the owner (2026-12-25, `in_3484`):** in inches, the free lengths of the gear, model and cam boxes (bore, thickness, backlash, offsets, chain pitch and roller, a pulley's clearance, and so on) are shown and typed in inches and marked "in". The module stays in millimetres and is marked "mm"; counts, angles and the sizes given in modules are unchanged. The hint lines under the boxes, the lines about a model and the messages still say millimetres where they give a number. Still open: whether to offer diametral pitch, and what those words should say in inches.

**Answered in part (`in_3488`, answer 8: "everything in the system should switch to whatever units the user sets in settings ... no mixing"):** the module is now shown and typed as a converted length too, and the words around the numbers follow (`dec_settings_page`). This replaces the paragraph above where they differ. Still open: whether to offer diametral pitch.

## Rationale

The gear tool is another branch's work (`claude/inspiring-pascal-l342k7`), built on standard tables. Changing its numbers without the standards in mind could silently change a gear that is meant to mesh with a standard part, which is the one thing a gear tool must not do.
