---
id: dec_less_clutter
kind: decision
status: accepted
origin: human
human_input: in_3499
date: 2026-12-25
depends_on:
alternative_to:
---
# Rules that keep the view uncluttered

System wide:

1. With two or more applied constraint bubbles showing, a green "⋯" bubble hides them all and shows them again.
2. A yellow "⋯" of suggestions is only made when it holds two or more.
3. While an operation is open, bubbles that are not the operation's are hidden, and so are the sketches' names and icons.
4. A constraint bubble has no X: a click on its lock undoes it.
5. The orb's orient mode ends after a click that places the orb, and after 5 seconds unused.
6. The orient mode keeps the operation's own inputs up.

The AI's own readings, not reviewed by the human: the constraints start shown, and the choice is kept until changed. A drawing tool inside a sketch is not counted as an operation. A dimension's lock unlocks it to a measurement; an icon bubble's corner lock deletes the constraint. A revolve's orb that follows clicks without the orient mode is unchanged.

## Rationale

The human: operations get cluttered, and a "⋯" that holds one thing saves no space.
