# Tooltips: before and after

Proposed rewrite for the owner to read (`dec_words_brief`, `in_2880`, `in_2889`). **Nothing in the code is changed yet.** Limit: 8 words. These are the 35 tooltips (`title`) of more than 8 words found in `app/src` by a pattern read of the source (shorter ones are left; some may be missing). Placeholders stay as the code has them.

**The circle menu (`in_2889`):** ring tooltips of 2 words or fewer are not touched (103 of the 107 leaf items). Of the ones over 2 words, the table's second part proposes changes.

## Tooltips

| # | Where | Now (words) | Proposed (words) |
|---|---|---|---|
| 1 | `interaction/frame.ts:546` | Draw in the sketch already on this plane, not in a new one (${sketchLabel(last, sc0)}) (14) | Draw in this plane's existing sketch (${sketchLabel(last, sc0)}) (7) |
| 2 | `interaction/frame.ts:551` | Sketch on this plane: it stays on the plane and goes with it when the plane is moved or turned (20) | Sketch that follows the plane when it moves (8) |
| 3 | `interaction/frame.ts:578` | Move and turn the screw so that it sits in this hole (one step to undo; the screw is placed, not held) (22) | Seat the screw in this hole (6) |
| 4 | `interaction/frame.ts:598` | Put this sketch away (${sketchLabel(k.id, sc)}): its eye in the History list shows it again (14) | Hide this sketch (${sketchLabel(k.id, sc)}); History's eye shows it (8) |
| 5 | `interaction/frame.ts:771` | Open the History list and show this sketch again (9) | Show this sketch again in History (6) |
| 6 | `interaction/loft.ts:121` | The distances between the sketches are measured along the normal of the earlier sketch's plane, so a sketch off to the side stays there when its distance is typed (29) | Distances run along the earlier plane's normal (7) |
| 7 | `interaction/loft.ts:122` | The distances between the sketches are measured along the straight line between their middles, and typing one moves the sketch along that line (23) | Distances run between the sketches' middles (6) |
| 8 | `interaction/loft.ts:123` | Where the sketches have different numbers of sides, cut the ones with fewer (a side in two, a circle into arcs) so they match; the shapes do not change (29) | Split sides so the counts match; shapes stay (8) |
| 9 | `interaction/loft.ts:127` | Move the start point of sketch ${i + 1} (the amber dot) on to the next corner: the sketches are joined from start to start (23) | Move the start point to the next corner (8) |
| 10 | `interaction/notice.ts:21` | Delete the constraints that stopped it, and make the change (one undo takes both back) (15) | Delete the blocking constraints and make the change (8) |
| 11 | `interaction/notice.ts:21` | Make the same move of this body and of every body mated to it, together: the mates stay (one undo takes it back) (23) | Move mated bodies together; the mates stay (7) |
| 12 | `interaction/notice.ts:26` | Stop working this out and take back what was begun (Esc does the same) (14) | Stop and take it back (Esc) (6) |
| 13 | `interaction/options.ts:114` | The copies follow the body: change the body or the numbers and they change (they cannot be edited on their own) (21) | Copies follow the body; not editable alone (7) |
| 14 | `interaction/options.ts:115` | Each copy is the exact shape of the body as it is now, with all its holes and rounds, and stands alone: later changes to the body do not reach it (31) | Independent copies of the body as it is (8) |
| 15 | `interaction/options.ts:133` | Kept parts that touch become one body, or stay as the separate bodies they are (15) | Join touching parts into one body (6) |
| 16 | `interaction/options.ts:141` | Make where the orb stands now the 0, 0, 0 of the relative numbers (14) | Set the orb here as 0, 0, 0 (8) |
| 17 | `interaction/options.ts:44` | The body is hollow: where the edge has an inside, that is rounded or bevelled too, so the wall keeps its thickness there. Off: only the edge picked is changed, and the inside stays as it is (37) | Round or bevel the hollow's inside too (7) |
| 18 | `interaction/options.ts:48` | A round: a number typed makes a fillet of that size (pulling the arrow out does too) (17) | Round: a typed number makes a fillet (7) |
| 19 | `interaction/options.ts:49` | A bevel: a number typed makes a chamfer of that size (pulling the arrow in does too) (17) | Bevel: a typed number makes a chamfer (7) |
| 20 | `interaction/options.ts:51` | A size that changes along the edge: it is cut into sections, with an arrow and a size at each cut (Tab goes between them); the round grows or shrinks along the edge (33) | Size that varies along the edge (6) |
| 21 | `interaction/options.ts:52` | A chamfer with a distance along each face: the first along the face that is lit, the second along the other (Tab goes between them) (25) | Two-distance chamfer (Tab switches) (4) |
| 22 | `interaction/options.ts:55` | How many equal parts the edge is cut into (1 to 8): each press adds one, and it starts again after 8; a digit typed on the Sections number sets it (31) | Sections: 1 to 8, one more per press (8) |
| 23 | `interaction/panels.ts:124` | Take the selected bodies out of their glue: they no longer move with the others (15) | Take the selected bodies out of their glue (8) |
| 24 | `interaction/similar.ts:14` | the same kind: straight, arc or circle; flat or round (10) | same kind (line, arc, circle; flat, round) (7) |
| 25 | `interaction/similar.ts:16` | the same angle between the two faces an edge lies between, convex or concave (14) | same angle between the edge's two faces (7) |
| 26 | `interaction/similar.ts:17` | pointing the same way (off: a turned copy matches) (9) | same direction (off: turned copies match) (6) |
| 27 | `interaction/similar.ts:18` | on the same surface: faces of one plane, or of one round (the same axis and radius), apart or not (`in_2222`) (21) | same surface: one plane or round face (7) |
| 28 | `interaction/sweep.ts:26` | A copy of the shape stands with the middle of its box on the start of the path, square to the path, and follows it (25) | Centre the shape on the path's start (7) |
| 29 | `interaction/sweep.ts:27` | The shape is carried along the path from where it is drawn (12) | Carry the shape from where it is drawn (8) |
| 30 | `main.ts:2064` | Leave the copy for the next time the page is opened (11) | Keep the copy for next time (6) |
| 31 | `main.ts:2334` | This is a gear: edit it or make one that meshes with it (13) | Gear: edit it or add a meshing one (8) |
| 32 | `main.ts:547` | Download a file of every project yourself, so you are sure of it (13) | Download every project as a file (6) |
| 33 | `main.ts:552` | A backup file is put in Downloads now and after later changes (one project as a file, several as a zip of only the changed ones) (26) | Back up to Downloads now and after changes (8) |
| 34 | `main.ts:553` | Put the changed projects in a file (a zip when there are several) (13) | Download changed projects (a zip if several) (7) |
| 35 | `main.ts:555` | Download a file of the changed projects yourself, so you are sure of it (14) | Download a file of the changed projects (7) |

Total: 672 words now, 245 proposed (64% fewer). Over 8 after the rewrite: none.

Note: #27 had a development reference (`in_2222`) inside the tooltip text itself, which a person would have read; it goes.

## Circle menu items over 2 words

| Now | Proposed |
|---|---|
| Construction: click a line, arc or circle to make it construction, or ordinary again (14) | Construction (1) |
| Mesh shaft to bore (4) | Shaft to bore (3) |
| Mesh bore to shaft (4) | Bore to shaft (3) |
| Make the key (3) | Make key (2) |
| Show hidden bodies (3) | Show hidden (2) |

"Shaft to bore" and "Bore to shaft" stay at 3 words: they say which way the two parts mesh, and two words would lose that. Say if you want them cut to "Shaft" and "Bore", or left as they are.
