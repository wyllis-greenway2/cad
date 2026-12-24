// What the guide knows of the page (`dec_learn_guide`): a small plain record of facts, made again each picture from the app's state (`read.ts`), and the actions a change of them shows. Pure: two records in, the actions out.
// A lesson is finished by an action (`ActionId`), and every action has one place that says it happened: either `observe` below (a fact changed) or an `emit` at the one place in the app that knows it (the view's drag, a key), listed in `ACTIONS`.
// So when the app changes, the guide changes in one of two named places, and `read.ts` and the intents tapped in `learn.ts` are the two places that name them.

import type { Pass } from "./pass.ts";

export interface StepFact {
  id: string;
  kind: string;
  /** a round's `fillet` or `chamfer` */ mode?: string;
  /** a hollow's wall in mm (negative: outside) */ wall?: number;
  /** a hollow whose picked faces stay as walls */ keep?: boolean;
  /** a round's numbers: two distances, a size that changes along the edge, the inside of a hollow left alone */
  two?: boolean; vary?: boolean; uneven?: boolean; size?: number;
  /** an extrusion that goes both ways; a pull whose typed number is locked */ both?: boolean; locked?: boolean;
  /** the step's numbers and what it was made on, as the model keeps them: what a mini lesson reads to tell that its part was done as asked (`mini/kit.ts`, `Chapter.must`) */
  params?: Readonly<Record<string, number | string>>;
  made?: readonly string[];
}
export interface Facts {
  /** the right-click ring: open, and whose items it shows (`root`, or a group's id such as `sketch`) */
  ring: { open: boolean; level: string };
  /** the view is flat on a plane (a pane or an X Y Z button turned it there, or sketching turned it) */
  straight: boolean;
  /** sketch mode is on (the Exit sketch button stands at the bottom) */
  sketching: boolean;
  /** the id of the tool armed (null: none) */
  tool: string | null;
  /** circles drawn, on any plane, and on planes that sit on a body's face */
  circles: number;
  faceCircles: number;
  /** sketch planes begun on a body's face */
  facePlanes: number;
  /** a closed part of a drawing is picked */
  region: boolean;
  /** an arrow to pull stands (an operation is open with one) */
  arrow: boolean;
  /** what is picked on a body: a face, edges, the whole body */
  pick: { whole: boolean; faces: number; edges: number; /** of the faces, the flat ones (a top, a bottom), and the round walls that are pulled to change a diameter (a cylinder's side); a cone or a fillet is neither, `in_3033` */ flat: number; side: number };
  /** the mover of a body is up (the orb in the middle of the body) and which of its modes it is in: its straight arrows (`move`) or its curved ones (`rotate`); `none`: no body is picked for it (an edge picked has the arrow of a round, not this) */
  mover: "none" | "move" | "rotate";
  /** drawn circles that are picked */
  circlesPicked: number;
  steps: readonly StepFact[];
  bodies: number;
  /** the step list is showing */
  history: boolean;
  /** an operation is open with a distance pulled (an extrusion not yet applied): a click on an empty spot applies it */
  pending: boolean;
  /** the open pull is a flat face's (a height), not a round wall's (a diameter) */
  flatPull: boolean;
  /** the list that is open (`history`, `sketches`, `bodies`, ...), or null */
  panel: string | null;
  /** a sketch that was made before is open to be drawn in again (its pencil in the list) */
  editing: boolean;
  /** the cut view is on while sketching (the body is cut along the sketch plane) */
  cut: boolean;
  /** the sketch open is on a body's face (its plane may be the face itself until a tool is chosen) */
  faceSketching: boolean;
  /** a step was taken back and can be put back (Redo has something to do) */
  redoable: boolean;
  /** the first point of a figure is set and the held one has been pulled away from it (a finger's pull tab for the size, before it is made) */
  pulled: boolean;
  /** a finger's pull tabs stand on the page (`ui/touchcursor.ts`): how many; always 0 with a mouse */
  tabs: number;
  /** the eye of a sketch row can be seen (a row's icons show only on the row that is chosen or under the pointer; a finger has no pointer) */
  eyes: number;
  /** the amber icons that offer to make circles concentric, on the page (the page counts them: `learn.ts`) */
  offers: number;
  /** a sketch of the History's list is shown in the view (its eye is open) */
  shown: boolean;
  /** bodies hidden with their eye */
  hiddenBodies: number;
  /** the eye of a body's row can be seen (as `eyes`, for the Bodies list) */
  bodyEyes: number;
  /** how far the history lesson has come through its two visits to the lists (`pass.ts`; the page's memory: `learn.ts`) */
  pass: Pass;
  /** planes made at a distance from another (the Offset plane button of the sketch bar) */
  offsets: number;
  /** two drawn circles of one sketch share a middle (the second was snapped to the first's centre) */
  coaxial: boolean;
  /** the line of a drawn circle is picked */
  pickedCircle: boolean;
  /** a concentric (or coincident centres) constraint has been made between drawn circles */
  joined: boolean;
  /** diameter dimensions on drawn circles, and how many of them are locked */
  diameters: number;
  locked: number;
  /** a number is being typed, or a handle is being dragged: nothing is put in front of the hands */
  busy: boolean;
  /** a drag is going on (a number field being typed in is not one: the guide goes on speaking then, `in_3061`) */
  dragging: boolean;
  /** the open revolve (absent: none): the orb's place and the axis it turns about, whether a click left it fixed, the angle (deg) and the advance in a turn (mm) */
  rev?: { at: readonly [number, number, number]; dir: readonly [number, number, number]; pinned: boolean; angle: number; advance: number; /** the orb's numbers are from a point of its own */ relative: boolean; /** the handle that is taken (its number box shows) */ sel: string | null; /** what has been typed for the angle and for the rise */ typed: string; advTyped: string; /** the number the keys go to: 0 the angle, 1 the rise (Tab) */ field: number; /** how far the orb is from the point its numbers are from (null: from the origin) */ fromRef: number | null; };
  /** the open fillet or chamfer (absent: none): `opened` by the tool and not only brought up by the selection; its size (mm), whether a number is typed, the number of edges, and for a changing size the other end and the cuts that were given, the number of sections; which face the first of two distances is on; `again`: a step opened again */
  edge?: { opened: boolean; again: boolean; size: number; typed: boolean; edges: number; end: boolean; stops: boolean; sections: number; face: number };
  /** the mover of the move tools (`mini/move.ts`): how many of its arrows are chosen, the orb being oriented, the orb put at a place, the gap typed for an alignment */
  xf?: { axis: number; held: number; orient: boolean; placed: boolean; gap: string; /** the number typed for the open move or turn, a move that is under way, angles typed */ typed: string; moved: boolean; rotTyped: boolean };
  /** the open line or round repeat: which, how many copies, how far apart (mm), over how many degrees, copies that stand alone */
  rep?: { round: boolean; count: number; apart: number; angle: number; indep: boolean; /** a round repeat: the point the copies turn about (x), and its ball picked */ cx?: number; ball?: boolean };
  /** the open mirror: the axis its plane is across, where along it the plane is (mm), and whether it was turned onto a picked face */
  mir?: { axis: number; at: number; turned: boolean };
  /** the model tool's box (`mini/models.ts`): what is typed in each number (the size first), whether the model is made, and whether numbers were changed since */
  box?: { typed: readonly string[]; made: boolean; changed: boolean };
  /** the joint or model that is played: running, the other way round, its speed (1: as usual) */
  play?: { playing: boolean; reversed: boolean; speed: number };
  /** a number field has the keys (the keypad on a phone) */
  typing: boolean;
  /** game mode (`dec_game_mode_hold_space`): on, and whether in this flight the view was turned from where the eye is and moved by the flying keys, each counted while the step that asks for it was on show; after a flight the two stay as it left them until the next begins (`flight.ts`) */
  game: { on: boolean; /** Space was held long enough to be a hold (or, switched, is on) */ held: boolean; looked: boolean; /** each of the four arrow keys (left, up, down, right) has turned the view */ arrows: readonly [boolean, boolean, boolean, boolean]; /** each of the four flying keys (forward, left, back, right) has moved the view */ keys: readonly [boolean, boolean, boolean, boolean]; flew: boolean };
  /** the open fillet or chamfer has been pulled out (a fillet) and in (a chamfer) since it was opened: each way is counted when it is pulled, whatever way comes next (`rim.ts`) */
  rim: { fillet: boolean; chamfer: boolean };
  /** what the open fillet or chamfer is now (null or absent: none open) */
  round?: "fillet" | "chamfer" | null;
  /** the half of an extrusion's arrow that is chosen, and whether the open one goes both ways */ half?: string | null; bothWays?: boolean;
  /** the app has just said that the arrow's number is locked */ lockSaid?: boolean;
  /** the factors of the open scale along X, Y, Z, and how many of its arrows are held with Shift */ factors?: readonly number[]; axesHeld?: number;
  /** the point a scale leaves still is being picked; it is not the middle */ placing?: boolean; offMiddle?: boolean;
  /** the depths of the extrusions and of the pushes and pulls of faces, added up (outward is more): which way a face went */
  pushed?: number;
  /** the size commands of circles in the history up to the cursor (a cylinder's wall pulled sets its circle's radius and adds no step of its own, `in_3029`) */
  sizes: number;
  /** the choices of the open operation that are on (`Option.id` of the bottom bar), and `gap` while a loft has a distance typed */
  options?: readonly string[];
  /** what the drawing lessons read of the sketch (`mini/sketch.ts`): the numbers that are locked, the places of the drawn points (with radii and spline points), how many curves, construction curves, spline points and closed figures, the texts, and what is typed in an armed tool's boxes */
  draw?: { held: readonly number[]; at: string; curves: number; construction: number; splinePts: number; faces: number; texts: string; typed: readonly [string, string]; /** the armed tool's box that takes the keys */ field: number; /** the locked numbers of what is picked */ pickedHeld: readonly number[]; /** drawn closed figures picked */ facesPicked: number };
  /** the gear box while the gear tool is on (`mini/gears.ts`): the numbers typed, by their key (`GearKey`), whether a click has set the size, whether it changes a gear that is made, and whether it offers to make the meshing gear */
  gearBox?: { typed: Readonly<Record<string, string>>; sized: boolean; editing: boolean; mesh: boolean; suggest: boolean };
  /** one `key=value` for each number of each gear (a planetary set's own: `set:key=value`), `key:kind=0` for each keyed hole or shaft (0 a key, 1 a flat), and `flat=1` for a gear with no thickness */
  gears?: readonly string[];
  /** the shape chosen in the keyway maker's box (0 a key, 1 a flat, 2 a spline) */
  keyShape?: number;
  /** what the fields of an open question say, by their name or place (the page says it: `learn.ts`) */
  form?: Readonly<Record<string, string>>;
  /** the history's cursor: how many commands are in force */
  cursor: number;
  /** the open pull is a round wall's (a diameter), whichever way the body keeps it */
  wallPull: boolean;
  /** the icon of the tool or operation that stands in the bottom bar (null: none; the page says it: `learn.ts`) */
  bar: string | null;
  /** the heights (z, mm) of the planes made at a distance */
  heights?: readonly number[];
  /** reference projections of a body on a sketch (lines that follow it) */
  projected?: number;
  /** the factors of a stretch along the axes, when that was the last thing done */
  stretched?: readonly number[];
  /** the kinds of the repeats made in a sketch (`linear`, `circular`, `mirror`, `path`) */
  repeats?: readonly string[];
  /** how many parts are picked, of any kind (points too) */
  picked: number;
  /** the Project tool has had its kind of lines chosen */
  linesChosen: boolean;
  /** how many parts (or whole bodies) the Parts, Subtract or Intersect bubbles are keeping */
  partsKept?: number;
  /** the Fastener tool's panel is open (the page says it: `learn.ts`) */
  holesOpen?: boolean;
  /** a question (a dialog) is open (the page says it: `learn.ts`) */
  asking: boolean;
  /** Subtract: its bubbles are up (`cutting`), or it is asking which bodies (`asksBodies`); how many bodies are cut, and whether the two sides were swapped */
  cutting?: boolean;
  asksBodies?: boolean;
  cutTargets?: number;
  cutSwapped?: boolean;
  /** the open hollow's mode: the faces picked are the open ones, or the walls kept, or nothing is open */
  hollowMode?: string;
  /** how many points the armed tool has had set (0: none, or no tool) */
  toolPoints: number;
  /** a click has set the armed tool's size (a model, a gear), or the tool has it from a body: the pointer no longer changes it */
  toolSized?: boolean;
  /** the armed model tool has made its model, every part of it */
  modelMade?: boolean;
  /** and it is making it now, a part at a time */
  modelMaking?: boolean;
  /** drawn lines and circles that are picked */
  curvesPicked: number;
  /** bodies that are picked whole */
  bodiesPicked: number;
  /** the constraints of the model, by kind */
  relations: readonly string[];
  /** the constraints that have a number, each `kind=value`, then `L` when locked and `@formula` when tied to a parameter (a new entry is `kept:dim:<entry>`) */
  dims?: readonly string[];
  /** a constraint's bubble is open (`focus`); a refused change is flashing and offers to delete what stopped it (`refused`) */
  focus?: boolean;
  /** constraints that were let go and wait to be put back */
  lapsed?: number;
  /** the constraints offered on the page, by id (the page says it: `learn.ts`) */
  offered?: readonly string[];
  refused?: boolean;
  /** the other things there are, one entry for each (`glue`, `pivot`, `couple`, `pattern`), and `motion` while a joint is played, `copied` while something is copied, `pasted` while something is copied and there is more than one body, `bodyrepeat` for each repeat step of a body, `mateslist` while the list of mates is open: more of one is `added:<name>`, fewer is `removed:<name>` */
  things?: readonly string[];
}

/** every thing a lesson can wait for; `observed` ones are found by `observe`, `emitted` ones are said by the one place that knows them (the note says where) */
export const ACTIONS = {
  "view.orbit": { how: "emitted", where: "the orbit intent (a drag of the view), counted in `learn.ts`" },
  "view.pan": { how: "emitted", where: "intents: pan" },
  "view.zoom": { how: "emitted", where: "the zoom intent" },
  "game.on": { how: "observed", where: "game mode begins (Space held, or switched on by it)" },
  "game.held": { how: "observed", where: "game mode has been on for a moment: Space held down, not tapped (or switched on)" },
  "game.look": { how: "observed", where: "the view is turned in game mode (the pointer, the arrow keys), more than a twitch" },
  "game.fly": { how: "observed", where: "the view is moved in game mode by the flying keys, for more than a tap" },
  "game.flown": { how: "observed", where: "game mode ends after the view was flown in it (Space let go, or pressed again)" },
  "sketch.exit": { how: "observed", where: "sketch mode is left (Exit sketch)" },
  "sketch.row": { how: "observed", where: "a row of the Sketches list is chosen, so its eye and pencil show (a finger)" },
  "sketch.left": { how: "observed", where: "a sketch opened again (from the History) is left (Exit sketch)" },
  "face.picked": { how: "observed", where: "a face of a body is picked" },
  "face.flat": { how: "observed", where: "a flat face of a body is picked (not a cone, a fillet or a wall)" },
  "edge.picked": { how: "observed", where: "an edge of a body is picked" },
  "face.ring": { how: "observed", where: "the ring opens while a face is picked" },
  "face.pencil": { how: "observed", where: "the Sketch group opens while a face is picked" },
  "face.tool": { how: "observed", where: "the Circle tool is armed on a sketch of a body's face" },
  "view.free": { how: "observed", where: "the view leaves a flat view square to a plane" },
  "plane.chosen": { how: "observed", where: "the view turns square to a plane (a click on a pane, the X Y Z buttons)" },
  "ring.open": { how: "observed", where: "the ring opens" },
  "ring.sketch": { how: "observed", where: "the ring shows the Sketch group" },
  "tool.circle": { how: "observed", where: "the Circle tool is armed" },
  "circle.drawn": { how: "observed", where: "a circle is added to a drawing" },
  "region.picked": { how: "observed", where: "a closed part of a drawing is picked" },
  "extrude.made": { how: "observed", where: "an Extrude step is added" },
  "extrude.face": { how: "observed", where: "an Extrude step is added while a circle stands on a sketch on a body's face" },
  "extrude.through": { how: "observed", where: "that extrusion goes down into the body (a cut), and the drag is over" }, // i18n:ok a note on the record of actions, never shown
  "face.pulled": { how: "emitted", where: "outside a sketch, a circle's size is set in a body's history (a round wall dragged and kept); a flat face pulled is not it, `in_3061`" }, // (counted in `learn.ts`: the open pull of a wall ends with the history further on than when it began, `in_3082`)
  "rim.fillet": { how: "observed", where: "a round has been pulled out, away from the body (a fillet)" },
  "rim.chamfer": { how: "observed", where: "a round has been pulled in past nothing (a chamfer)" },
  "rim.both": { how: "observed", where: "the open round has been pulled both ways, out for a fillet and in for a chamfer" },
  "rim.rounded": { how: "observed", where: "a Round step is added (a fillet or a chamfer)" },
  "face.sketch": { how: "observed", where: "a sketch plane is begun on a body's face" },
  "face.circle": { how: "observed", where: "a circle is added to a drawing on a body's face" },
  "extrude.pulled": { how: "observed", where: "an operation gets a distance pulled (an extrusion is shown, not yet applied)" },
  "op.applied": { how: "observed", where: "an operation that was open is applied (a click on an empty spot)" },
  "bodies.open": { how: "observed", where: "the Bodies list is shown" }, // i18n:ok a note for developers
  "body.row": { how: "observed", where: "a row of the Bodies list is chosen, so its eye shows (a finger)" }, // i18n:ok a note for developers
  "body.hidden": { how: "observed", where: "a body is hidden (its eye closed)" }, // i18n:ok a note for developers
  "body.shown": { how: "observed", where: "a hidden body is shown again (its eye opened)" }, // i18n:ok a note for developers
  "sketches.open": { how: "observed", where: "the Sketches list is shown" },
  "sketch.edit": { how: "observed", where: "a sketch made before is opened again to be drawn in" },
  "circle.coaxial": { how: "observed", where: "a second circle is drawn with its middle on the first's" },
  "sketch.shown": { how: "observed", where: "a sketch is shown from the History's Sketches list (its eye opened)" },
  "sketch.hidden": { how: "observed", where: "a shown sketch is put away again (its eye closed)" },
  "plane.offset": { how: "observed", where: "a plane at a distance is made (the Offset plane button, applied)" },
  "cut.on": { how: "observed", where: "the cut view is switched on while sketching" },
  "cut.off": { how: "observed", where: "the cut view is switched off while sketching" },
  "diameter.set": { how: "observed", where: "a diameter dimension is added to a circle" },
  "diameter.locked": { how: "observed", where: "a diameter dimension is locked" },
  "extrude.again": { how: "observed", where: "a second Extrude step is added (the smaller circle pulled out of the first body)" },
  "edit.free": { how: "observed", where: "a sketch opened again leaves its flat view, before it has a dimension" },
  "edit.flat": { how: "observed", where: "a sketch opened again goes flat on its plane (square to it)" },
  "edit.back": { how: "observed", where: "a sketch opened again that has a dimension leaves its flat view" },
  "tool.dropped": { how: "observed", where: "the Circle tool is put away after a circle was drawn (a right click on an empty spot, or Esc)" },
  "circle.joined": { how: "observed", where: "the offered constraint between two circles on one centre is applied (its bubble clicked)" },
  "edit.dropped": { how: "observed", where: "the Circle tool is put away in a sketch opened again, with two circles drawn" },
  "circle.picked": { how: "observed", where: "the line of a drawn circle is picked in a sketch opened again" },
  "history.open": { how: "observed", where: "the step list is shown" },
  "history.closed": { how: "observed", where: "the History list (or its Sketches filter) is closed" },
  "history.rename": { how: "emitted", where: "the rename intent (a step or a sketch renamed in the History list)" },
  "history.number": { how: "emitted", where: "the stepSet intent (a number of a step typed over in the History list)" },
  "undo.used": { how: "emitted", where: "the undo intent (Ctrl+Z or the Undo button)" },
  "redo.used": { how: "emitted", where: "the redo intent (Ctrl+Y or the Redo button)" },
  "body.picked": { how: "observed", where: "a whole body is picked (the mover orb comes)" },
  "body.moved": { how: "observed", where: "a Move step is added" },
  "body.turned": { how: "observed", where: "a Turn step is added" },
  "model.made": { how: "observed", where: "the last part of a model is made" }, // i18n:ok a note for the developer
} as const;
/** beside the named ones, for the mini lessons: `used:<icon>` (something was made while that tool or operation was in the bar), `added:<kind>` (a step of that kind), `rel:<kind>` (a constraint of that kind) */
export type ActionId = keyof typeof ACTIONS | `used:${string}` | `added:${string}` | `removed:${string}` | `undone:${string}` | `gear:${string}` | `rel:${string}` | `kept:${string}` | `draw:${string}`;

const count = (f: Facts, kind: string, mode?: string): number =>
  f.steps.filter((s) => s.kind === kind && (mode === undefined || s.mode === mode)).length;

/** the newest extrusion goes into the body from a sketch on its face (it cuts), and no drag is going on */
export const cutDown = (f: Facts): boolean => {
  const e = f.steps.filter((s) => s.kind === "extrude");
  return !f.dragging && f.faceCircles > 0 && e.length >= 2 && Number(e[e.length - 1]!.params?.depth ?? 0) < 0;
};

/** the actions that going from `prev` to `cur` shows (none on the first picture, so a model that is opened does not count as something done) */
export function observe(prev: Facts | null, cur: Facts): ActionId[] {
  if (!prev) return [];
  const out: ActionId[] = [];
  const up = (a: number, b: number) => b > a;
  if (!prev.game.on && cur.game.on) out.push("game.on");
  if (cur.game.on && !prev.game.held && cur.game.held) out.push("game.held");
  if (cur.game.on && !prev.game.looked && cur.game.looked) out.push("game.look");
  if (cur.game.on && !prev.game.flew && cur.game.flew) out.push("game.fly");
  if (prev.game.on && !cur.game.on && prev.game.flew) out.push("game.flown");
  if (!prev.ring.open && cur.ring.open) out.push("ring.open");
  if (!prev.straight && cur.straight) out.push("plane.chosen");
  if (prev.straight && !cur.straight) out.push("view.free");
  if (prev.sketching && !cur.sketching) out.push("sketch.exit");
  if (prev.sketching && !cur.sketching && prev.editing && prev.offsets >= 1) out.push("sketch.left");
  if (cur.pick.faces > prev.pick.faces) out.push("face.picked");
  if (cur.pick.flat > prev.pick.flat) out.push("face.flat");
  if (cur.pick.edges > prev.pick.edges) out.push("edge.picked");
  if (!prev.ring.open && cur.ring.open && cur.pick.faces > 0) out.push("face.ring");
  if (cur.ring.open && cur.ring.level === "sketch" && !(prev.ring.open && prev.ring.level === "sketch") && cur.pick.faces > 0) out.push("face.pencil");
  if (cur.tool === "circle" && prev.tool !== "circle" && cur.facePlanes > 0) out.push("face.tool");
  if (cur.ring.open && cur.ring.level === "sketch" && !(prev.ring.open && prev.ring.level === "sketch")) out.push("ring.sketch");
  if (cur.tool === "circle" && prev.tool !== "circle") out.push("tool.circle");
  if (up(prev.circles, cur.circles)) out.push("circle.drawn");
  if (prev.tool === "circle" && cur.tool === null && cur.circles >= 1) out.push("tool.dropped");
  if (up(prev.faceCircles, cur.faceCircles)) out.push("face.circle");
  if (!prev.region && cur.region) out.push("region.picked");
  if (up(count(prev, "extrude"), count(cur, "extrude"))) out.push("extrude.made");
  if (up(count(prev, "extrude"), count(cur, "extrude")) && cur.faceCircles > 0) out.push("extrude.face");
  if (cutDown(cur) && !cutDown(prev)) out.push("extrude.through");
  if (up(count(prev, "round"), count(cur, "round"))) out.push("rim.rounded");
  for (const m of ["fillet", "chamfer"] as const) if (up(count(prev, "round", m), count(cur, "round", m))) out.push(`added:${m}`);
  // a round's size set by a number typed with its face picked (no operation of its own is open then), and a round taken away that way
  if (cur.cursor > prev.cursor && !cur.dragging) {
    if (up(count(cur, "round"), count(prev, "round")) && !prev.edge?.opened) out.push("removed:round");
    if (cur.steps.some((s) => s.kind === "round" && prev.steps.some((p) => p.id === s.id && p.size !== s.size))) out.push("kept:resized");
  }
  // `kept:...`: a fillet or chamfer that was open is closed and stays (not an Undo or Esc), said with what it is; a pull makes its step at once, so `added:` is too early to say the person has finished
  const last = [...cur.steps].reverse().find((s) => s.kind === "round");
  if (prev.edge?.opened && !cur.edge?.opened && !cur.dragging && cur.cursor >= prev.cursor) {
    if (up(count(cur, "round"), count(prev, "round"))) out.push("removed:round");
    else if (last) out.push(`kept:${last.mode}`, last.two ? "kept:two" : last.vary ? "kept:variable" : "kept:plain", last.uneven ? "kept:uneven" : "kept:even");
  }
  // `kept:scale`: a scale whose factors differ by axis is closed and stays (not an Undo): a pull alone leaves it open, so this is after the number typed for it
  if (prev.factors && !cur.factors && cur.cursor >= prev.cursor && new Set(prev.factors).size > 1) out.push("kept:scale");
  // `kept:pull`: a push / pull or an extrusion that was pulled or typed is applied and stays (not an Undo or Esc)
  if (prev.pending && !cur.pending && cur.cursor >= prev.cursor && (prev.bar === "pushpull" || prev.bar === "extrude")) out.push("kept:pull", ...(cur.steps.some((s) => s.both) ? ["kept:both" as const] : []));
  if (cur.cursor >= prev.cursor && !cur.dragging && Math.abs((cur.pushed ?? 0) - (prev.pushed ?? 0)) > 1e-6) out.push((cur.pushed ?? 0) > (prev.pushed ?? 0) ? "added:pushout" : "added:pushin"); // (not on an Undo)
  for (const m of ["in", "out"] as const) if (up(count(prev, "hollow", m), count(cur, "hollow", m))) out.push(`added:hollow${m}`); // (a wall inside the body, or grown outside it)
  if (cur.steps.filter((s) => s.kind === "hollow" && s.keep === false).length > prev.steps.filter((s) => s.kind === "hollow" && s.keep === false).length) out.push("added:hollowopen"); // (the picked faces left open, not kept)
  if (!prev.rim.fillet && cur.rim.fillet) out.push("rim.fillet");
  if (!prev.rim.chamfer && cur.rim.chamfer) out.push("rim.chamfer");
  if (!(prev.rim.fillet && prev.rim.chamfer) && cur.rim.fillet && cur.rim.chamfer) out.push("rim.both");
  if (up(prev.facePlanes, cur.facePlanes)) out.push("face.sketch");
  if (!prev.history && cur.history) out.push("history.open");
  if (prev.panel !== null && cur.panel === null) out.push("history.closed");
  if (up(count(prev, "extrude"), count(cur, "extrude")) && count(cur, "extrude") >= 2) out.push("extrude.again");
  if (prev.editing && cur.editing && prev.straight && !cur.straight) out.push(cur.diameters === 0 ? "edit.free" : "edit.back");
  if (prev.editing && cur.editing && !prev.straight && cur.straight) out.push("edit.flat");
  if (prev.eyes === 0 && cur.eyes > 0) out.push("sketch.row");
  if (!prev.shown && cur.shown) out.push("sketch.shown");
  if (prev.shown && !cur.shown) out.push("sketch.hidden");
  if (up(prev.offsets, cur.offsets)) out.push("plane.offset");
  if (!prev.pending && cur.pending) out.push("extrude.pulled");
  if (prev.pending && !cur.pending && cur.steps.length > prev.steps.length) out.push("op.applied"); // (an apply makes a step; an undo or Esc that took the open pull back did not, and is not learned as an apply, `in_3028`)
  if (prev.panel !== "sketches" && cur.panel === "sketches") out.push("sketches.open");
  if (!prev.editing && cur.editing) out.push("sketch.edit");
  if (prev.panel !== "bodies" && cur.panel === "bodies") out.push("bodies.open");
  if (prev.bodyEyes === 0 && cur.bodyEyes > 0) out.push("body.row");
  if (up(prev.hiddenBodies, cur.hiddenBodies)) out.push("body.hidden");
  if (cur.hiddenBodies < prev.hiddenBodies) out.push("body.shown");
  if (prev.tool === "circle" && cur.tool === null && cur.editing && cur.circles >= 2) out.push("edit.dropped");
  if (!prev.pickedCircle && cur.pickedCircle && cur.editing) out.push("circle.picked");
  if (!prev.joined && cur.joined) out.push("circle.joined");
  if (!prev.coaxial && cur.coaxial) out.push("circle.coaxial");
  if (cur.sketching && prev.sketching && !prev.cut && cur.cut) out.push("cut.on");
  if (cur.sketching && prev.sketching && prev.cut && !cur.cut) out.push("cut.off");
  if (up(prev.diameters, cur.diameters)) out.push("diameter.set");
  if (up(prev.locked, cur.locked)) out.push("diameter.locked");
  if (!prev.pick.whole && cur.pick.whole) out.push("body.picked");
  if (up(count(prev, "move"), count(cur, "move"))) out.push("body.moved");
  if (up(count(prev, "turn"), count(cur, "turn"))) out.push("body.turned");
  if (!prev.modelMade && cur.modelMade) out.push("model.made");
  if (prev.bar && cur.cursor > prev.cursor) out.push(`used:${prev.bar}`);
  for (const k of new Set(cur.steps.map((s) => s.kind))) if (up(count(prev, k), count(cur, k))) out.push(`added:${k}`);
  for (const k of new Set(cur.relations)) if (cur.relations.filter((x) => x === k).length > prev.relations.filter((x) => x === k).length) out.push(`rel:${k}`);
  const d0 = prev.draw, d = cur.draw;
  if (d && d.curves > 1 && prev.tool !== null && cur.tool === null) out.push("draw:put"); // (a tool that stayed on after drawing is put away)
  if (d0 && d && cur.cursor > prev.cursor && !cur.dragging) { // (not on an Undo, and only what a change of the model did)
    if (d.held.length > d0.held.length) out.push("draw:held");
    else if (d.held.length === d0.held.length && d.held.join() !== d0.held.join()) out.push("draw:changed");
    if (d.faces > d0.faces) out.push("draw:closed");
    if (d.construction > d0.construction) out.push("draw:construction");
    if (d.construction < d0.construction && d.curves === d0.curves) out.push("draw:ordinary");
    if (d.curves === d0.curves && d.splinePts > d0.splinePts) out.push("draw:pointAdded");
    if (d.curves === d0.curves && d.splinePts < d0.splinePts) out.push("draw:pointGone");
    if (d0.texts && d.texts !== d0.texts) out.push("draw:text");
  }
  for (const k of new Set(prev.relations)) if (cur.cursor > prev.cursor && cur.relations.filter((x) => x === k).length < prev.relations.filter((x) => x === k).length) out.push(`removed:rel:${k}`);
  if (cur.cursor > prev.cursor && (cur.lapsed ?? 0) < (prev.lapsed ?? 0)) out.push("kept:restored"); // (a let-go constraint holds again)
  if (cur.cursor > prev.cursor && !cur.dragging) for (const e of cur.dims ?? []) if (!(prev.dims ?? []).includes(e)) out.push(`kept:dim:${e}`);
  if (cur.cursor > prev.cursor && !cur.dragging) { // (a gear made or changed, not an Undo: each number it now has)
    const times = (f: Facts, k: string) => (f.gears ?? []).filter((x) => x === k).length;
    for (const k of new Set(cur.gears ?? [])) if (times(cur, k) > times(prev, k)) out.push(`gear:${k}`);
  }
  const had = (f: Facts, k: string) => (f.things ?? []).filter((x) => x === k).length;
  for (const k of new Set([...(prev.things ?? []), ...(cur.things ?? [])])) {
    if (had(cur, k) > had(prev, k)) out.push(`added:${k}`);
    if (had(cur, k) < had(prev, k)) out.push(`removed:${k}`);
  }
  return out;
}
