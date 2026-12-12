# The 30 questions put to the owner after the walkthrough (`in_2689`), and the answers (`in_2691`)

The 43 "owner decides first" findings of `docs/reviews/migrant_walkthrough_2026-12-12.md` as 30 questions, with the options as they were put in the chat, the AI's recommendation (R), and the owner's answer (**A**) in short. The answer in the owner's own words is `in_2691` in `docs/human-input.md`; that text wins over the short form here. "Open" means the answer asks something back or says it is to be talked through: nothing is built on it yet.

| # | Question | Options | A |
|---|---|---|---|
| 1 | A centre snapped onto another circle's centre or a body's round edge | a make Concentric at once (R); b keep it an offer, raised also when the figure is finished by a typed number; c as is | **b**: always offer, never automatic |
| 2 | A figure started exactly on the origin | a tie it at once (R); b offer one "Fix to origin" bubble; c as is | **b** |
| 3 | An open sketch shows its locked dimensions with nothing selected | a yes (R); b no | **b**: too cluttered |
| 4 | Right click > Sketch while a sketch is open and nothing is selected | a always stay in the open sketch (R); b only when the right click was on empty background; c as is | **a** |
| 5 | Esc with nothing else open leaves the sketch | a keep and say "Sketch 1 closed (Esc)" (R); b Esc never leaves | **a** |
| 6 | Dimension tool started with nothing selected | a takes clicks one after another (R); b select-first only | **a** |
| 7 | A click inside a small circle takes its centre | a keep, mend the lost number; b a click inside takes the disc; c a number typed with only the centre selected goes to the disc (R: b and c) | **b and c** |
| 8 | A number typed on a face is the total size | a keep, show the current size and the arrow on selecting the face, word it "Total size" (R); b a plain number is a distance | **a, open**: asks what the problem is; the amber arrow is to stay shown only when the number has focus |
| 9 | Typed 0 or a negative on a face erases the body | a erase only on a drag pushed through, a typed 0 or less refused (R); b keep | **a** (see 10 for a negative) |
| 10 | A typed negative on a face means that far inward | a yes; b no (R) | **a**: a cut is the cutting distance from where it starts |
| 11 | Unit letters in operation and drawing fields | a read them (R); b refuse with a message | **a** |
| 12 | Parameter names and formulas | a in a new operation's number and in sketch dimensions, letters going to the open box (R); b new operations only; c as is | **a, open**: how it works with game mode is to be talked through |
| 13 | A fillet edited to a size its faces cannot take | a refuse; b hold at the largest true round (R); c keep and mark the History row | **open**: asks what is wrong with keeping it |
| 14 | Extrude always joins a body it touches | a a "New body" toggle and a notice (R); b the notice only; c as is | **open**: "its supposed to only join when intersecting into its own body"; no join notice |
| 15 | A round after Hollow also rounds the inside | a keep and say so (R); b an "Even wall" choice; c only the picked edges | **b** |
| 16 | M after one click on a face shears the part | a M moves the whole body (R); b as is | **a** |
| 17 | Arrow keys nudge a selected body | a yes; b arrows stay the view's (R; Ctrl+D duplicate and selecting the pasted copy either way) | **b** |
| 18 | Moving a body others are mated to | a better words only; b also a "Move the mated bodies with it" button (R); c they follow by default | **b** |
| 19 | Glue and Move | a Move and drags carry the glued group, glue shown in the Bodies list with Unglue (R); b only the message | **a** |
| 20 | Align > Touching | a also bring it over the target face (R); b keep and rename | **a** |
| 21 | The four Boolean icons | a redraw, shown first (R); b as is | **a**: icon choices to be made for the owner to pick from |
| 22 | Game mode begun by one tap of S, D or Space | a Esc puts the camera back, Reset camera offered on an empty model (R); b as is | **open**: perhaps Space enters and leaves game mode; perhaps another group of four keys in place of W A S D |
| 23 | "Reset camera" cannot be clicked in game mode | a the offer ends game mode and works by a key (R); b drawn at the crosshair | **neither, open**: key bindings for what cannot be clicked in game mode (History, the "..." menu, the bottom bar); to be thought through |
| 24 | A typed size or new body partly off screen | a zoom out just enough (R); b as is | **b** |
| 25 | Zoom to fit by double middle click and Home, no button | a yes (R); b no | **a** |
| 26 | Other programs' habits | a Settings choice for the middle button and the wheel's direction; b N for look at the selection; c an unbound letter says so; d a shortcut list row (R: a, b, d) | **yes** (taken as a, b and d as recommended; c to be confirmed) |
| 27 | Exit sketch turns to the home angle | a back to the view held before the sketch (R); b as is | **a** |
| 28 | Box select needs a hold | a keep and teach it (R), a right-to-left box takes what it touches, a box does not take faces; b a Settings choice | **as recommended** |
| 29 | Two-finger pan at 0.3 of the fingers' travel | a 1:1 by default (R); b keep | **a** |
| 30a | A right click on the origin's eye opens the ring | yes (R) / no | **open**: asks what "opens the ring" means |
| 30b | Tooltips carry the trade word second | yes (R) / no | **open**: not understood |
| 30c | A first visit offers the tutorial outright | (R: look at the first-run page first) | **yes**: a first visit enters the tutorial outright |
| 30d | Open tutorial over a project moves to the practice project | yes (R) / no | **yes** |
| 30e | Imported meshes stay capped at about 5,400 triangles for now, the dialog's words corrected | yes for now (R) | **yes, open**: asks why that limit |
| 30f | Measure's face areas marked "about" | yes (R) | **yes** |
| 30g | Thin-wall marks only where thin | yes (R) | **yes** |

## Settled afterwards (`in_2692` to `in_2701`; the owner's words in `docs/human-input.md` win over this short form)

| # | Settled as | Input |
|---|---|---|
| 8 | Total size stays. No more words: the amber arrow on the number's focus is the clue. To check by reading: that the arrow also shows when a number is typed straight after selecting a face, without a click into the box. | `in_2692` |
| 9, 10 | A positive typed number on a face is the total size; a negative one is a cut that far inward from the face; a typed 0, or a negative that would go right through, is refused in words; only a drag pushed all the way through erases. | `in_2692` |
| 13 | The oversize fillet is kept as made. Mend the words ("cannot be made" said of a step that was made) and the torn shell (`f360-oversize-fillet-tears-shell`). | `in_2692` |
| 14 | No change: an extrude positive off a body's face is part of that body, negative cuts it; face pushes and pulls act on their own body only, may push right through, and may merge into their own body; another extrusion's first extrude that hits another body turns to cutting it. No join notice. The two findings (`f360-no-new-body-in-extrude`, `onshape-extrude-fuses-no-new-body-choice`) are by design. | `in_2692` |
| 21 | Boolean icons as the owner described: Add, two circles joined in one outline with a plus; Subtract, one full circle and a clipped one with a minus in it; Intersect, two overlapping circles with their lines, plus in the middle and minus in each outer part; Parts, the same with a plus in all three. Shown to the owner before they replace anything. | `in_2692` |
| 1, 2 (more) | Auto-constraint toggles in Settings, one per kind of constraint, all off by default (the default stays: offered, never automatic). | `in_2693`, `in_2694` |
| new | A first-setup question, which CAD program the person knows; its answer presets ordinary settings (auto-constraints, mouse and wheel, keys, the detailed display), each still changeable. Start with SolidWorks, Fusion 360, Onshape, none. | `in_2693`, `in_2694` |
| new | A detailed display, one switch that only changes what is drawn: all of an open sketch's dimensions with witness lines, constraint marks always, the sketch's state always shown with under-defined and defined lines coloured apart, History rows with their amounts and a cut named as a cut. | `in_2692`, `in_2694` |
| 12, 22, 23 | Game mode: hold Space to fly, release for normal (so the pointer, the window's buttons and the letter keys are free again; no Alt rule); W A S D move and can be rebound; the arrows look around while flying; a Settings choice of hold or toggle; Space does nothing while a number or name box is open, and flying ends when the window loses focus. Typing always goes to an open box (which is what lets a parameter name be typed, 12 a). | `in_2696`, `in_2698` |
| new | The arrow keys are eased and smooth: orbiting outside game mode, looking inside it. | `in_2698` |
| 26 | Taken as a, b and d (a Settings choice for the middle button and the wheel's direction, N for look at the selection, a shortcut list row); c (an unbound letter says so) not confirmed. | `in_2691` |
| 30a | Yes: a right click on the origin's eye opens the right-click menu; a left click still hides the axes. | `in_2698` |
| 30b | Standard terms outright for the two put: "Under-defined" with its degrees of freedom in place of "Free: 2 ways left to move"; "normal to Z" in place of "lies across Z". The three unclear wordings mended. Other names (Hollow, Round, Repeat, Push pull) not decided. | `in_2701` |
| 30e | The cap stays for now and the dialog's words are corrected; what a higher cap costs is to be measured when a check is authorized. | `in_2691` |
