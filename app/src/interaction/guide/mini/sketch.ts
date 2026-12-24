// The mini lessons of the Sketch group (`dec_mini_lessons`): shapes, lines and curves, trim and friends, project, text, offset plane.
// Each shows all its tool can do (`in_3251`): drawn by clicks and by typed sizes, the locked numbers changed and unlocked, points dragged, and every choice of Project and Text.
// The drawing lessons start on an empty floor seen from above; the others on a small model built from fixed numbers.
import { applyStep, block, column, fromRing, inBar, points, radii, XY, type Chapter, type Course, type How, type Must, type Step, mm } from "./kit.ts";
import type { ActionId, Facts } from "../facts.ts";
import { drawArc, drawChain, drawCircle, drawSpline, drawSquaredRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import { textOutline, TEXT_FONTS } from "../../../operation/textfont.ts";
import { splinePoints } from "../../../operation/spline.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Vec3 } from "../../../math/vec.ts";

type P = readonly [number, number, number];
type When = (f: Facts) => boolean;
const spot = (...p: readonly P[]) => [{ spot: p }] as const;
const at = (x: number, y: number, z = 0): P => [x, y, z];
const dom = (...s: string[]) => [{ dom: s }] as const;
const step = (id: string, title: string, say: string, how: How, when: When, target?: Step["target"]): Step => ({ id, title, say, how, stay: true, when, ...(target ? { target } : {}) });
/** a click while the tool has this many points set */
const click = (id: string, kind: string, points: number, title: string, say: string, p: P, how: "click" | "dblclick" = "click"): Step => step(id, title, say, how, (f) => inBar(f, kind) && f.toolPoints === points, spot(p));
const anytime = (): boolean => true;
/** what is typed in the armed tool's first (0) or second (1) box */
const typed = (f: Facts, i: 0 | 1): string => f.draw?.typed[i] ?? "";
const held = (f: Facts): number => f.draw?.held.length ?? 0;
/** the pictures of a key: the usual typing picture shows Enter, which is the wrong key for these */
const keys = (step: Step, k: string): Step => ({ ...step, demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: [k] } }, world: { kind: "keys", keys: [k] } });
/** which of the armed tool's boxes takes the keys */
const box = (f: Facts): number => f.draw?.field ?? 0;
/** the number `v` is locked on what is picked */
const onPicked = (f: Facts, v: number): boolean => !!f.draw?.pickedHeld.includes(v);
const locked = (f: Facts, v: number): boolean => !!f.draw?.held.includes(v);
const SECOND = dom("input[data-chip-field] ~ input[data-chip-field]", "input[data-chip-field]"); // i18n:ok a CSS selector
const BOX = dom("input[data-chip-field]");
const PADLOCK = dom('[data-guide-part="dimLock"]');
const NUMBER = dom('[data-guide-part="dimNumber"]', '[data-guide-editable]', 'input[data-lpignore]');

interface More { build?: (s: Session) => Session; done?: ActionId }
const chapter = (id: string, name: string, ops: readonly string[], steps: Step[], done: ActionId | readonly ActionId[], build: (s: Session) => Session = (s) => s): Chapter => ({ id, name, ops, view: "top", build, done: typeof done === "string" ? [done] : done, steps });
/** a drawing tool: its figure is made on the empty floor (or on `build`'s model) */
function drawing(id: string, name: string, kind: string, itemName: string, steps: Step[], more: More = {}): Chapter {
  return chapter(id, name, [kind], [...steps, ...fromRing(anytime, "sketch", "Sketch", `tool:${kind}`, itemName, [kind])], more.done ?? `used:${kind}`, more.build);
}

// ---- practice models ----
const add = (s: Session, c: Parameters<typeof run>[1]): Session => run(s, c, { watchAll: true });
/** lock the length (a line) or diameter (a circle) as a typed number does */
const lock = (s: Session, kind: "length" | "diameter", ref: string, value: number): Session => add(s, { type: "addRelation", relation: { id: nextId(scene(s), "r"), kind, parts: [ref as never], value, locked: true } });
/** a 40 by 24 rectangle with both sizes locked, as if they were typed */
function sized(s: Session): Session {
  const fig = drawSquaredRectangle(scene(s), XY, [-20, -12, 0], [20, 12, 0], [1, 0, 0], [0, 1, 0]);
  const made = add(s, fig.command);
  const ends = (r: string) => { const l = scene(made).parts[r as never]; if (l?.kind !== "line") return null; const a = scene(made).parts[l.a], b = scene(made).parts[l.b]; return a?.kind === "corner" && b?.kind === "corner" ? [a.at, b.at] as const : null; };
  const find = (test: (a: Vec3, b: Vec3) => boolean) => fig.lines.find((r) => { const e = ends(r); return !!e && test(e[0], e[1]); });
  const bottom = find((a, b) => a[1] === -12 && b[1] === -12), right = find((a, b) => a[0] === 20 && b[0] === 20);
  return [bottom, right].reduce((m, r, i) => (r ? lock(m, "length", r, i ? 24 : 40) : m), made);
}
function ring(s: Session, radius: number, locked: boolean): Session {
  const fig = drawCircle(scene(s), XY, [0, 0, 0], radius);
  const made = add(s, fig.command);
  return locked ? lock(made, "diameter", fig.circle, radius * 2) : made;
}
const lines = (s: Session, pairs: readonly (readonly [Vec3, Vec3])[]): Session => pairs.reduce((b, [a, c]) => add(b, drawChain(scene(b), XY, [a, c]).command), s);
const lockedLine = (s: Session): Session => { const fig = drawChain(scene(s), XY, [[-20, 0, 0], [20, 0, 0]]); return lock(add(s, fig.command), "length", fig.lines[0]!, 40); };
const outline = (s: Session): Session => add(s, drawSquaredRectangle(scene(s), XY, [-20, -12, 0], [20, 12, 0], [1, 0, 0], [0, 1, 0]).command);
const WAVE: readonly Vec3[] = [[-24, -6, 0], [-8, 10, 0], [8, -8, 0], [24, 8, 0]];
const wave = (s: Session): Session => { const fig = drawSpline(scene(s), XY, WAVE, [0, 0, 1]); return fig ? add(s, fig.command) : s; };
const dense = splinePoints(WAVE, 32);
const ON_WAVE = dense[80]!; // (a place on the wave, away from the middle of the screen: the button that hides the axes stands at the origin, and a click there is not a pick)

// ---- shapes ----
const rectFirst = click("first", "rect", 0, "First corner", "Click here to set one corner.", at(-20, -12));
const RECT = drawing("rectangle", "Rectangle: two corners", "rect", "Rectangle", [
  rectFirst,
  click("second", "rect", 1, "Other corner", "Click here to set the other corner.", at(20, 12)),
]);
const RECT_TYPED = drawing("rectangle-size", "Rectangle: type the size", "rect", "Rectangle", [
  rectFirst,
  keys(mm(step("width", "Width", "Type 40, then press Tab.", "type", (f) => inBar(f, "rect") && f.toolPoints === 1 && typed(f, 0) === "", BOX), [40]), "Tab"),
  keys(step("tab", "Next box", "Press Tab to go to the height.", "type", (f) => inBar(f, "rect") && f.toolPoints === 1 && typed(f, 0) !== "" && box(f) === 0, SECOND), "Tab"),
  mm(step("height", "Height", "Type 24, then press Enter. Typed sizes are locked.", "type", (f) => inBar(f, "rect") && f.toolPoints === 1 && typed(f, 0) !== "" && box(f) === 1, SECOND), [24]),
], { done: "draw:held" });
/** `again`: another side may be picked (it has no number, or the wrong one): the right one is still asked for */
const pickSide = (say: string, p: P, when: When = anytime, again = false): Step => step("side", "Pick it", say, "click", (f) => !f.tool && (again || f.curvesPicked === 0) && when(f), spot(p));
const RECT_EDIT = chapter("rectangle-edit", "Change a locked size", ["rect"], [
  mm(step("number", "Retype it", "Click the number 40, type 56, then press Enter.", "type", (f) => onPicked(f, 40), NUMBER), [56], [40]),
  pickSide("Click the bottom side.", at(6, -12), (f) => !onPicked(f, 40), true),
], ["draw:changed", "draw:held"], sized);
const RECT_FREE = chapter("rectangle-free", "Unlock a side", ["rect"], [
  step("drag", "Drag a corner", "Drag the corner left. The unlocked width follows.", "drag", (f) => !locked(f, 40), spot(at(-20, -12))),
  step("padlock", "Unlock", "Click the padlock by the number.", "click", (f) => onPicked(f, 40), PADLOCK),
  pickSide("Click the bottom side.", at(6, -12), (f) => locked(f, 40) && !onPicked(f, 40), true),
], "draw:moved", sized);

const circleCentre = click("centre", "circle", 0, "Centre", "Click here to set the centre.", at(0, 0));
const CIRCLE = drawing("circle", "Circle: centre and size", "circle", "Circle", [
  circleCentre,
  click("edge", "circle", 1, "Size", "Click here to set the size.", at(18, 0)),
]);
const diameter = mm(step("diameter", "Diameter", "Type 30, then press Enter. It stays locked.", "type", (f) => inBar(f, "circle") && f.toolPoints === 1, BOX), [30]);
const CIRCLE_TYPED = drawing("circle-size", "Circle: type the diameter", "circle", "Circle", [circleCentre, diameter], { done: "draw:held" });
const CIRCLE_EDIT = chapter("circle-edit", "Change a diameter", ["circle"], [
  mm(step("number", "Retype it", "Click the number 30, type 44, then press Enter.", "type", (f) => onPicked(f, 30), NUMBER), [44], [30]),
  pickSide("Click the circle's line.", at(-15, 0)),
], ["draw:changed", "draw:held"], (s) => ring(s, 15, true));
const CIRCLE_FREE = chapter("circle-free", "Unlock a circle", ["circle"], [
  step("drag", "Drag the edge", "Drag the circle's line outwards.", "drag", (f) => held(f) === 0, spot(at(-15, 0))),
  step("padlock", "Unlock", "Click the padlock by the number.", "click", (f) => held(f) === 1 && f.curvesPicked > 0, PADLOCK),
  pickSide("Click the circle's line.", at(-15, 0), (f) => held(f) === 1),
], "draw:moved", (s) => ring(s, 15, true));
const CIRCLE_SAME = drawing("circle-same", "Circles on one centre", "circle", "Circle", [
  click("centre", "circle", 0, "Same centre", "Click the middle of the circle. The centre snaps on.", at(0, 0)),
  mm(step("diameter", "Diameter", "Type 16, then press Enter.", "type", (f) => inBar(f, "circle") && f.toolPoints === 1, BOX), [16]),
], { done: "draw:held", build: (s) => ring(s, 18, false) });

const PUT_AWAY = drawing("put-away", "Put the tool away", "circle", "Circle", [
  step("centre", "Centre", "Click here to set the centre.", "click", (f) => inBar(f, "circle") && f.toolPoints === 0 && (f.draw?.curves ?? 0) === 0, spot(at(-9, 0))),
  step("edge", "Size", "Click here to set the size.", "click", (f) => inBar(f, "circle") && f.toolPoints === 1 && (f.draw?.curves ?? 0) === 0, spot(at(-3, 0))),
  step("centre2", "Still on", "The tool stays on. Click here for another circle.", "click", (f) => inBar(f, "circle") && f.toolPoints === 0 && f.draw?.curves === 1, spot(at(4, 0))),
  step("edge2", "Size", "Click here to set the size.", "click", (f) => inBar(f, "circle") && f.toolPoints === 1 && f.draw?.curves === 1, spot(at(8, 0))),
  step("away", "Put it away", "Right-click an empty spot to put the tool away.", "rightclick", (f) => inBar(f, "circle") && (f.draw?.curves ?? 0) >= 2),
], { done: "draw:put" });

const polyCentre = (when: When = anytime): Step => step("centre", "Centre", "Click here to set the centre.", "click", (f) => inBar(f, "polygon") && f.toolPoints === 0 && when(f), spot(at(0, 0)));
const POLYGON = drawing("polygon", "Polygon: six sides", "polygon", "Polygon", [
  polyCentre(),
  click("corner", "polygon", 1, "Corner", "Click here to set one corner.", at(18, 0)),
]);
const POLYGON_SIDES = drawing("polygon-sides", "Polygon: sides and size", "polygon", "Polygon", [
  mm(step("size", "Size", "Type 40, then press Enter. It is measured corner to corner.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 1 && typed(f, 1) === "8" && box(f) === 0, BOX), [40]),
  keys(step("back", "Back to the size", "Press Tab to go back to the size.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 1 && typed(f, 1) === "8" && box(f) === 1, BOX), "Tab"),
  keys(step("to-sides", "Sides first", "Press Tab to go to Edges.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 1 && typed(f, 1) !== "8" && box(f) === 0, BOX), "Tab"),
  keys(step("then-sides", "Sides", "Type 8, for eight sides.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 1 && typed(f, 1) !== "8" && box(f) === 1, SECOND), "8"),
  polyCentre((f) => typed(f, 1) === "8"),
  keys(step("sides", "Sides", "Type 8, for eight sides.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 0 && typed(f, 1) !== "8", BOX), "8"),
]);
const POLYGON_LATE = drawing("polygon-late", "Polygon: change the sides while drawing", "polygon", "Polygon", [
  step("corner", "Corner", "Click here to set one corner.", "click", (f) => inBar(f, "polygon") && f.toolPoints === 1 && typed(f, 1) === "5", spot(at(18, 0))),
  keys(step("tab", "Sides", "Press Tab, then type 5.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 1 && box(f) === 0, BOX), "Tab"),
  keys(step("five", "Sides", "Type 5.", "type", (f) => inBar(f, "polygon") && f.toolPoints === 1 && box(f) === 1, SECOND), "5"),
  polyCentre(),
]);
const HEXAGON = (s: Session): Session => add(s, drawChain(scene(s), XY, Array.from({ length: 6 }, (_, i): Vec3 => [18 * Math.cos((i * Math.PI) / 3), 18 * Math.sin((i * Math.PI) / 3), 0]), true).command);
const POLYGON_KEEP = chapter("polygon-keep", "Keep a side's length", ["polygon"], [
  step("padlock", "Lock it", "Click the padlock to keep this length.", "click", (f) => f.curvesPicked > 0, PADLOCK),
  pickSide("Click the top side.", at(0, 15.59)),
], "draw:held", HEXAGON);

// ---- lines and curves ----
const lineStart = click("start", "line", 0, "Start", "Click here to start the line.", at(-20, -8));
const LINE = drawing("line", "Line", "line", "Line", [lineStart, click("end", "line", 1, "End", "Click here to end the line.", at(20, 8))]);
const LINE_TYPED = drawing("line-size", "Line: length and angle", "line", "Line", [
  lineStart,
  keys(mm(step("length", "Length", "Type 30, then press Tab.", "type", (f) => inBar(f, "line") && f.toolPoints === 1 && typed(f, 0) === "", BOX), [30]), "Tab"),
  keys(step("tab", "Next box", "Press Tab to go to the angle.", "type", (f) => inBar(f, "line") && f.toolPoints === 1 && typed(f, 0) !== "" && box(f) === 0, SECOND), "Tab"),
  step("angle", "Angle", "Type 45, then press Enter.", "type", (f) => inBar(f, "line") && f.toolPoints === 1 && typed(f, 0) !== "" && box(f) === 1, SECOND),
], { done: "draw:held" });
const CORNERS: readonly P[] = [at(-18, -4), at(18, -4), at(0, 10)];
const next = (id: string, curves: number, points: number, title: string, say: string, p: P): Step => step(id, title, say, "click", (f) => inBar(f, "line") && (f.draw?.curves ?? 0) === curves && f.toolPoints === points, spot(p));
/** a drawn point stands at this place (or near it: a click is never exact) */
const drawnAt = (f: Facts, p: P): boolean => !!f.draw?.at.split(";").some((s) => { const [x, y] = s.split(",").map(Number); return Math.hypot(x! - p[0], y! - p[1]) < 2; });
/** a side that ends somewhere else than asked: the next spot would not be on it, so the part starts again */
const astray = (f: Facts): boolean => { const n = f.draw?.curves ?? 0; return n > 0 && CORNERS.slice(0, Math.min(n + 1, 3)).some((p) => !drawnAt(f, p)); };
const LINE_CHAIN: Chapter = { ...drawing("line-chain", "Lines that close a shape", "line", "Line", [
  next("a", 0, 0, "Start", "Click here to start.", CORNERS[0]!),
  next("b", 0, 1, "First side", "Click here to end the first side.", CORNERS[1]!),
  next("b2", 1, 0, "Go on", "Click that end again to go on from it.", CORNERS[1]!),
  next("c", 1, 1, "Second side", "Click here to end the second side.", CORNERS[2]!),
  next("c2", 2, 0, "Go on", "Click the end again.", CORNERS[2]!),
  step("close", "Close it", "Click the first point. The shape closes and fills.", "click", (f) => inBar(f, "line") && (f.draw?.curves ?? 0) >= 2 && f.toolPoints === 1, spot(CORNERS[0]!)),
], { done: "draw:closed" }), astray: { when: astray, say: "That side was off, so this part starts again." } };
const LINE_EDIT = chapter("line-edit", "Change a line's length", ["line"], [
  mm(step("number", "Retype it", "Click the number 40, type 26, then press Enter.", "type", (f) => onPicked(f, 40), NUMBER), [26], [40]),
  pickSide("Click the line.", at(8, 0)),
], ["draw:changed", "draw:held"], lockedLine);
const LINE_FREE = chapter("line-free", "Unlock a line", ["line"], [
  step("drag", "Drag an end", "Drag this end up.", "drag", (f) => held(f) === 0, spot(at(20, 0))),
  step("padlock", "Unlock", "Click the padlock by the number.", "click", (f) => held(f) === 1 && f.curvesPicked > 0, PADLOCK),
  pickSide("Click the line.", at(8, 0), (f) => held(f) === 1),
], "draw:moved", lockedLine);

const arcEnds = [
  click("start", "arc", 0, "One end", "Click here to set one end.", at(-20, 0)),
  click("end", "arc", 1, "Other end", "Click here to set the other end.", at(20, 0)),
];
const ARC = drawing("arc", "Curve: three clicks", "arc", "Curve", [...arcEnds, click("bow", "arc", 2, "Bow", "Click here to set how far it bows.", at(0, 14))]);
const ARC_TYPED = drawing("arc-radius", "Curve: type the radius", "arc", "Curve", [
  ...arcEnds,
  mm(step("radius", "Radius", "Move above the ends, type 25, then press Enter.", "type", (f) => inBar(f, "arc") && f.toolPoints === 2, spot(at(0, 10))), [25]),
]);

const bow = (s: Session): Session => { const fig = drawArc(scene(s), XY, [-20, 0, 0], [0, 10, 0], [20, 0, 0], [0, 0, 1]); return fig ? add(s, fig.command) : s; };
const pickArc = step("arc", "Pick the curve", "Click the curve.", "click", (f) => !f.tool && f.curvesPicked === 0, spot(at(0, 10)));
const ARC_EDIT = chapter("arc-edit", "Change the radius", ["arc"], [
  mm(step("number", "Type it", "Click the number 25, type 30, then press Enter.", "type", (f) => f.curvesPicked > 0, NUMBER), [30], [25]),
  pickArc,
], "draw:held", bow);

const ANGLE_NUMBER = dom('[data-guide-number^="Arc angle"]', 'input[data-lpignore]'); // i18n:ok a CSS selector
const ARC_ANGLE = chapter("arc-angle", "Change the arc's angle", ["arc"], [
  step("number", "Type it", "Click the angle, type 90, then press Enter.", "type", (f) => f.curvesPicked > 0, ANGLE_NUMBER),
  pickArc,
], "draw:held", bow);

const splinePath = (id: string, points: number, title: string, say: string, p: P): Step => click(id, "spline", points, title, say, p);
const SPLINE = drawing("spline", "Spline", "spline", "Spline", [
  splinePath("one", 0, "First point", "Click here to start the spline.", WAVE[0]!),
  splinePath("two", 1, "Next point", "Click here for the next point.", WAVE[1]!),
  splinePath("three", 2, "One more", "Click here for the next point.", WAVE[2]!),
  { ...click("last", "spline", 3, "Finish", "Double-click here to end the curve. Enter does that too.", WAVE[3]!, "dblclick"), when: (f: Facts) => inBar(f, "spline") && f.toolPoints >= 3 }, // (a single click there adds a point: the step stays)
]);
const SPLINE_CLOSED = drawing("spline-closed", "Closed spline", "spline", "Spline", [
  splinePath("one", 0, "First point", "Click here to start.", at(-16, -8)),
  splinePath("two", 1, "Next point", "Click here for the next point.", at(0, 16)),
  splinePath("three", 2, "One more", "Click here for the next point.", at(16, -8)),
  { ...click("close", "spline", 3, "Close it", "Click the first point to close the curve.", at(-16, -8)), when: (f: Facts) => inBar(f, "spline") && f.toolPoints >= 3 },
], { done: "draw:closed" });
const pickWave = step("curve", "Pick the curve", "Click the curve.", "click", (f) => !f.tool && f.curvesPicked === 0, spot(ON_WAVE));
const SPLINE_DRAG = chapter("spline-drag", "Drag a spline's point", ["spline"], [
  step("drag", "Drag it", "Drag this point up.", "drag", (f) => f.curvesPicked > 0, spot(WAVE[1]!)),
  pickWave,
], "draw:moved", wave);
const SPLINE_ADD = chapter("spline-add", "Add a point", ["spline"], [
  step("add", "Add one", "Double-click the curve here to put a point there.", "dblclick", (f) => f.curvesPicked > 0, spot(ON_WAVE)),
  pickWave,
], "draw:pointAdded", wave);
const SPLINE_REMOVE = chapter("spline-remove", "Remove a point", ["spline"], [
  step("remove", "Remove one", "Double-click this point to take it away.", "dblclick", (f) => f.curvesPicked > 0, spot(WAVE[1]!)),
  pickWave,
], "draw:pointGone", wave);

// ---- trim, construction, offset ----
const tool = (id: string, name: string, kind: string, itemName: string, build: (s: Session) => Session, done: ActionId, steps: Step[]): Chapter =>
  chapter(id, name, [kind], [...steps, ...fromRing(anytime, "sketch", "Sketch", `tool:${kind}`, itemName, [kind])], done, build);
const cut = (say: string, p: P): Step => step("cut", "Cut it off", say, "click", (f) => inBar(f, "trim"), spot(p));
const TRIM = tool("trim", "Trim an end", "trim", "Trim", (s) => lines(s, [[[-24, -8, 0], [24, -8, 0]], [[8, -18, 0], [8, 12, 0]]]), "used:trim", [cut("Click the short end right of the crossing.", at(17, -8))]);
const TRIM_MIDDLE = tool("trim-middle", "Trim a middle piece", "trim", "Trim", (s) => lines(s, [[[-24, 0, 0], [24, 0, 0]], [[-8, -12, 0], [-8, 12, 0]], [[8, -12, 0], [8, 12, 0]]]), "used:trim", [cut("Click between the crossings. Only that piece goes.", at(2, 0))]);
const TRIM_CIRCLE = tool("trim-circle", "Trim a circle", "trim", "Trim", (s) => lines(ring(s, 14, false), [[[-24, 4, 0], [24, 4, 0]]]), "used:trim", [cut("Click the top of the circle. The rest is an arc.", at(0, 14))]);

const swap = (say: string, p: P): Step => step("switch", "Click the line", say, "click", (f) => inBar(f, "construction"), spot(p));
const CONSTRUCTION = tool("construction", "Make a construction line", "construction", "Construction", outline, "draw:construction", [swap("Click the top line. It becomes a dashed guide.", at(6, 12))]);
const dashedTop = (s: Session): Session => { const made = outline(s); const top = Object.values(scene(made).parts).find((p) => p.kind === "line" && (() => { const a = scene(made).parts[p.a], b = scene(made).parts[p.b]; return a?.kind === "corner" && b?.kind === "corner" && a.at[1] === 12 && b.at[1] === 12; })()); return top ? add(made, { type: "setConstruction", refs: [top.ref], on: true }) : made; };
const CONSTRUCTION_BACK = tool("construction-back", "Make it ordinary again", "construction", "Construction", dashedTop, "draw:ordinary", [swap("Click the dashed line. It closes the shape again.", at(6, 12))]);
const CONSTRUCTION_CIRCLE = tool("construction-circle", "A construction circle", "construction", "Construction", (s) => ring(s, 16, false), "draw:construction", [swap("Click the circle. Guides make no solid.", at(16, 0))]);

const offsetRing = fromRing(anytime, "sketch", "Sketch", "op:offset", "Offset", ["offset"]);
const offsetPick = (say: string, p: P): Step => step("pick", "Pick it", say, "click", (f) => inBar(f, "offset") && !f.arrow, spot(p));
const pullOffset = step("pull", "Set the distance", "Drag the arrow away from the shape.", "pull", (f) => inBar(f, "offset") && f.arrow, [{ tab: "handle" }, { arrow: true }]);
const offset = (id: string, name: string, build: (s: Session) => Session, say: string, p: P, how: Step): Chapter => chapter(id, name, ["offset"], [...(how.how === "type" ? [] : [applyStep(["offset"])]), how, offsetPick(say, p), ...offsetRing], "used:offset", build);
const offsetType = (say: string): Step => step("type", "Type the distance", say, "type", (f) => inBar(f, "offset") && f.arrow, [{ arrow: true }]);
const OFFSET = offset("offset", "Offset outwards", outline, "Click inside the shape.", at(5, 3), pullOffset);
const OFFSET_IN = offset("offset-in", "Offset inwards", outline, "Click inside the shape.", at(5, 3), mm(offsetType("Type -4, then press Enter. A minus goes inwards."), [-4]));
const OFFSET_CIRCLE = offset("offset-circle", "Offset a circle", (s) => ring(s, 14, false), "Click inside the circle.", at(5, 3), mm(offsetType("Type 8, then press Enter."), [8]));
const OFFSET_LINE = offset("offset-line", "Offset one line", (s) => lines(s, [[[-20, -4, 0], [20, -4, 0]]]), "Click the line.", at(8, -4), mm(offsetType("Type 10, then press Enter."), [10]));

const FACE_TOP = at(9, -5, 10);
/** a flat face of a body is picked first, then Offset: its outline is copied, moved in */
const OFFSET_FACE: Chapter = {
  id: "offset-face", name: "Offset a face", ops: ["offset"], build: (s) => block(s, 40, 30, 10), done: ["used:offset"],
  steps: [
    mm(step("type", "Type the distance", "Type -4, then press Enter. A minus goes inwards.", "type", (f) => inBar(f, "offset") && f.arrow, [{ arrow: true }]), [-4]),
    { id: "item", title: "Pick Offset", say: "Click Offset in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "sketch", target: [{ ringItem: "op:offset" }] },
    { id: "group", title: "Open Sketch", say: "Click Sketch in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "root", target: [{ ringItem: "sketch" }] },
    step("menu", "Open the circle menu", "Right-click an empty spot.", "menu", (f) => !f.ring.open && !inBar(f, "offset") && (f.picked > 0 || f.sketching)),
    step("face", "Pick a face first", "Click the top of the block.", "click", (f) => !f.ring.open && !f.sketching && !inBar(f, "offset") && f.picked === 0, spot(FACE_TOP)),
  ],
};

// ---- project ----
const noSketch = (f: Facts): boolean => !f.sketching && !inBar(f, "project");
const TOP = at(9, -5, 10);
const choose = (what: string): string => `[data-guide-choice$=":project:${what}"]`;
const APPLY = dom('#bottombar [data-guide-part="barCheck"]', '[data-guide-part="barCheck"]');
const projectRing: Step[] = [
  { id: "item", title: "Pick Project", say: "Click Project in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "sketch", target: [{ ringItem: "tool:project" }] },
  { id: "group", title: "Open Sketch", say: "Click Sketch in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "root", target: [{ ringItem: "sketch" }] },
];
/** project from a face picked first: the face is the sketch's plane and what is projected */
function fromFace(id: string, name: string, kind: "construction" | "reference" | "real", label: string, say: string): Chapter {
  return {
    id, name, ops: ["project"], build: (s) => block(s, 40, 30, 10), done: ["used:project"],
    steps: [
      step("apply", "Make the lines", "Click the pulsing button at the bottom.", "click", (f) => inBar(f, "project") && f.picked > 0 && f.linesChosen && !!f.options?.includes(`project:kind:${kind}`), APPLY),
      { id: "kind", title: `${label} lines`, say, how: "click", when: (f) => inBar(f, "project") && f.picked > 0, target: dom(choose(`kind:${kind}`)) },
      step("body", "Pick the face", "Click the top of the block.", "click", (f) => inBar(f, "project") && f.picked === 0, spot(TOP)),
      ...projectRing,
      step("sketching", "Open the circle menu", "Right-click an empty spot.", "menu", (f) => !f.ring.open && !inBar(f, "project") && (f.picked > 0 || f.sketching)),
      step("face", "Pick a face first", "Click the top of the block.", "click", (f) => noSketch(f) && f.picked === 0 && !f.ring.open, spot(TOP)),
    ],
  };
}
const PROJECT = fromFace("project", "Construction lines", "construction", "Construction", "The face is picked. Click Construction: dashed guides.");
const PROJECT_REF = fromFace("project-reference", "Reference lines", "reference", "Reference", "Click Reference: lines that follow the body.");
const PROJECT_REAL = fromFace("project-real", "Real lines", "real", "Real", "Click Real: an ordinary copy you can pull.");
const bossed = (s: Session): Session => column(block(s, 40, 30, 8), 8, 14);
/** project onto the floor: the sketch is opened first, then what to project is clicked */
function ontoFloor(id: string, name: string, picked: boolean, say: string, title: string, p: P): Chapter {
  const what = (f: Facts): boolean => !picked || !!f.options?.includes("project:what:picked");
  return {
    id, name, ops: ["project"], view: "top", build: bossed, done: ["used:project"],
    steps: [
      step("apply", "Make the lines", "Click the pulsing button at the bottom.", "click", (f) => inBar(f, "project") && f.picked > 0 && f.linesChosen, APPLY),
      { id: "kind", title: "Real lines", say: "Click Real at the bottom.", how: "click", when: (f) => inBar(f, "project") && f.picked > 0, target: dom(choose("kind:real")) },
      step("body", title, say, "click", (f) => inBar(f, "project") && f.picked === 0 && what(f), spot(p)),
      ...(picked ? [step("what", "Faces and edges", "Click Faces and edges: only what you click is copied.", "click", (f) => inBar(f, "project") && !what(f), dom(choose("what:picked")))] : []),
      ...projectRing,
      step("menu", "Open the circle menu", "Right-click an empty spot.", "menu", (f) => !f.ring.open && !inBar(f, "project")),
    ],
  };
}
const PROJECT_OUTLINE = ontoFloor("project-outline", "A body's outline", false, "Click the block. Its whole outline is copied.", "Pick the body", at(14, 8, 8));
const PROJECT_EDGES = ontoFloor("project-faces", "Only one edge", true, "Click the round edge. Only it is copied.", "Pick an edge", at(-5.66, 5.66, 14));

// ---- text ----
const WORDS = dom('[data-veil="1"] input[data-field="words"]', '[data-veil="1"] input');
const HEIGHT = dom('[data-veil="1"] input[data-field="height"]');
const ANGLE = dom('[data-veil="1"] input[data-field="angle"]');
const FONT = dom('[data-veil="1"] select');
const OK = dom('[data-veil="1"] button + button');
const textRing = fromRing(anytime, "sketch", "Sketch", "tool:text", "Text", ["text"]);
const placeAt = (say: string, p: P): Step => step("place", "Place it", say, "click", (f) => inBar(f, "text") && !f.asking, spot(p));
const words = step("words", "Type the words", "Type a word, then press Enter.", "type", (f) => f.asking, WORDS);
const TEXT: Chapter = chapter("text", "Write text", ["text"], [placeAt("Click here to set where the text starts.", at(-20, 0)), words, ...textRing], "used:text");
const asked = (id: string, title: string, say: string, how: How, when: When, target: Step["target"]): Step => step(id, title, say, how, (f) => f.asking && when(f), target);
const TEXT_STYLE = chapter("text-style", "Size, angle and font", ["text"], [
  placeAt("Click here to set where the text starts.", at(-24, -6)),
  asked("words", "Type the words", "Type a word in the Text box.", "type", (f) => !f.form?.["words"], WORDS),
  asked("height", "Height", "Set Height to 16.", "type", (f) => f.form?.["height"] !== "16", HEIGHT),
  asked("angle", "Angle", "Set Angle to 20. The line of text turns.", "type", (f) => f.form?.["angle"] !== "20", ANGLE),
  asked("font", "Font", "Pick another font from the list.", "click", (f) => f.form?.["1"] === TEXT_FONTS[0]!.id, FONT),
  asked("ok", "Place", "Click Place.", "click", anytime, OK),
  ...textRing,
], "used:text");
const HI_AT: readonly [number, number] = [-14, -8];
const HI = { words: "HI", font: TEXT_FONTS[0]!.id, height: 20, angle: 0 };
const written = (s: Session): Session => add(s, { type: "addText", record: { id: nextId(scene(s), "t"), plane: XY, ...HI, at: [HI_AT[0], HI_AT[1]] } });
/** the middle of a straight side of the first letter, to click it by */
const ON_H: P = (() => {
  const o = textOutline(HI);
  const c = o.ok ? o.value.letters[0]?.[0] : undefined;
  const side = c?.sides[0];
  return c && side ? at(HI_AT[0] + (c.start[0] + side.to[0]) / 2, HI_AT[1] + (c.start[1] + side.to[1]) / 2) : at(HI_AT[0], HI_AT[1]);
})();
const pickText = step("letter", "Pick the text", "Click the edge of the letter H.", "click", (f) => !f.asking && f.picked === 0 && !inBar(f, "text"), spot(ON_H));
const editButton = step("button", "Edit it", "Click the T button beside the text.", "click", (f) => !f.asking && f.picked > 0 && !inBar(f, "text"), dom('[data-guide-act="text:edit"]'));
const TEXT_EDIT = chapter("text-edit", "Change the words", ["text"], [
  asked("words", "New words", "Type new words in the Text box.", "type", (f) => f.form?.["words"] === "HI", WORDS),
  asked("ok", "Apply", "Click Change.", "click", anytime, OK),
  pickText, editButton,
], "draw:text", written);
const TEXT_MOVE = chapter("text-move", "Move the text", ["text"], [
  asked("where", "Place", "Set Place to Where I click next.", "click", (f) => f.form?.["4"] !== "click", dom('[data-veil="1"] select:has(option[value="click"])')),
  asked("ok", "Apply", "Click Change.", "click", anytime, OK),
  step("move", "New place", "Click here to move the text there.", "click", (f) => inBar(f, "text") && !f.asking, spot(at(-24, 14))),
  pickText, editButton,
], "draw:text", written);
const TEXT_FACE: Chapter = {
  id: "text-face", name: "Text on a face", ops: ["text"], build: (s) => block(s, 60, 36, 10), done: ["used:text"],
  // (the face first: with nothing picked the Text tool opens a sketch on the floor, and the click meant for the block wrote under it)
  steps: [
    placeAt("Click the top of the block to put the text on it.", at(-27, -7, 10)), words,
    ...fromRing((f) => f.pick.faces > 0, "sketch", "Sketch", "tool:text", "Text", ["text"]),
    step("face", "Pick the top", "Click the top of the block.", "click", (f) => !inBar(f, "text") && !f.ring.open && f.pick.faces === 0, spot(at(0, 0, 10))),
  ],
};

/** a place inside the letter's upright, at its left */
const inLetter = (i: number): P => {
  const o = textOutline(HI);
  const c = o.ok ? o.value.letters[i]?.[0] : undefined;
  if (!c) return at(HI_AT[0], HI_AT[1]);
  const all = [c.start, ...c.sides.map((s) => s.to)], xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  return at(HI_AT[0] + Math.min(...xs) + 1.2, HI_AT[1] + Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.75);
};
const faces = (f: Facts): number => f.draw?.facesPicked ?? 0;
const TEXT_SOLID = chapter("text-solid", "Letters into solids", ["text"], [
  mm(step("type", "Make them solid", "Type 6, then press Enter.", "type", (f) => faces(f) >= 2 || f.pending), [6]),
  step("second", "Add the I", "Shift-click inside the letter I.", "click", (f) => faces(f) === 1 && !f.pending, spot(inLetter(1))),
  step("first", "Pick a letter", "Click inside the letter H.", "click", (f) => faces(f) === 0 && !f.pending, spot(inLetter(0))),
], "extrude.made", written);

// ---- offset plane ----
const planeTop = at(9, -5, 10);
const planeRing: Step[] = [
  { id: "item", title: "Pick Offset plane", say: "Click Offset plane in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "sketch", target: [{ ringItem: "op:offsetplane" }] },
  { id: "group", title: "Open Sketch", say: "Click Sketch in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "root", target: [{ ringItem: "sketch" }] },
  step("menu", "Open the circle menu", "Right-click an empty spot.", "menu", (f) => !inBar(f, "offsetplane") && !f.ring.open && f.picked > 0),
  step("face", "Pick the top face", "Click the top of the block.", "click", (f) => !inBar(f, "offsetplane") && !f.ring.open && f.picked === 0, spot(planeTop)),
];
const plane = (id: string, name: string, steps: Step[]): Chapter => ({ id, name, ops: ["offsetplane"], build: (s) => block(s, 40, 30, 10), done: ["plane.offset"], steps });
const OFFSET_PLANE = plane("offsetplane", "Drag a plane off a face", [
  applyStep(["offsetplane"]),
  step("pull", "Set the distance", "Drag the arrow up, away from the block.", "pull", (f) => inBar(f, "offsetplane") && f.arrow, [{ tab: "handle" }, { arrow: true }]),
  ...planeRing,
]);
const PLANE_TYPED = plane("offsetplane-typed", "Type the distance", [
  mm(step("type", "Distance", "Type 15, then press Enter.", "type", (f) => inBar(f, "offsetplane"), [{ arrow: true }]), [15]),
  ...planeRing,
]);
const PLANE_IN = plane("offsetplane-in", "A plane inside the body", [
  mm(step("type", "Distance", "Type -5, then press Enter. A minus goes into the block.", "type", (f) => inBar(f, "offsetplane"), [{ arrow: true }]), [-5]),
  ...planeRing,
]);
const PLANE_SKETCH = plane("offsetplane-sketch", "From inside a sketch", [
  mm(step("type", "Distance", "Type 10, then press Enter.", "type", (f) => inBar(f, "offsetplane"), [{ arrow: true }]), [10]),
  step("button", "Offset plane button", "Click the Offset plane button at the bottom.", "click", (f) => f.sketching && !f.ring.open && !inBar(f, "offsetplane"), dom('[data-guide-part="offsetPlane"]')),
  { id: "group", title: "Start a sketch", say: "Click Sketch in the menu.", how: "ring", when: (f) => f.ring.open && !f.sketching, target: [{ ringItem: "sketch" }] },
  step("menu", "Open the circle menu", "Right-click an empty spot.", "menu", (f) => !f.ring.open && !f.sketching && f.picked > 0),
  step("face", "Pick the top face", "Click the top of the block.", "click", (f) => !f.ring.open && !f.sketching && f.picked === 0, spot(planeTop)),
  step("esc", "Close the menu", "Press Esc.", "type", (f) => f.ring.open && f.sketching),
]);

// ---- what each part must come out as (a chapter not named here is done by any use of its tool); a count of curves takes in those the practice model already has (the boss project-faces stands on: five) ----
/** some drawn point stands further out than the practice outline, 40 by 24, in either direction */
const outside = (f: Facts): boolean => points(f).some(([x, y]) => Math.abs(x) > 20.5 || Math.abs(y) > 12.5);
const inside = (f: Facts, w: number, h: number): boolean => points(f).some(([x, y]) => Math.abs(x) < w - 0.5 && Math.abs(y) < h - 0.5);
const curves = (f: Facts): number => f.draw?.curves ?? 0;
const sides = (n: number, say: string): Must => ({ ok: (f) => curves(f) === n, say });
const textOf = (f: Facts): { words: string; font: string; height: number; angle: number; at: [number, number]; plane: string } | undefined => (f.draw?.texts ? JSON.parse(f.draw.texts)[0] : undefined);
const MUST: Readonly<Record<string, Must>> = {
  "rectangle-edit": { ok: (f) => !locked(f, 40) },
  "rectangle-free": { ok: (f) => !locked(f, 40) },
  "circle-edit": { ok: (f) => !locked(f, 30) },
  "circle-free": { ok: (f) => held(f) === 0 },
  "circle-same": { ok: (f) => f.coaxial, say: "The centres were apart. Try again: click the middle of the circle." },
  polygon: sides(6, "That was not six sides. Try again."),
  "polygon-sides": sides(8, "That was not eight sides. Try again."),
  "polygon-late": sides(5, "That was not five sides. Try again: type 5."),
  "line-edit": { ok: (f) => !locked(f, 40) },
  "line-free": { ok: (f) => held(f) === 0 },
  "arc-edit": { ok: (f) => f.relations.includes("radius") || f.relations.includes("diameter") },
  "arc-angle": { ok: (f) => f.relations.includes("arcAngle") },
  trim: { ok: (f) => !points(f).some(([x, y]) => x > 20 && Math.abs(y + 8) < 0.5), say: "That cut another piece. Try again: click the short end." },
  "trim-middle": { ok: (f) => curves(f) === 4, say: "That cut another piece. Try again: click between the crossings." },
  "trim-circle": { ok: (f) => !radii(f).includes(14), say: "That cut the line. Try again: click the circle." },
  offset: { ok: outside, say: "That went inwards. Try again: drag the arrow away from the shape." },
  "offset-in": { ok: (f) => !outside(f) && inside(f, 20, 12), say: "That went outwards. Try again: type a minus first." },
  "offset-circle": { mm: [8], ok: (f) => radii(f).some((r) => r > 14.1), say: "That went inwards. Try again: type 8." },
  "offset-face": { ok: (f) => points(f).length > 0 && points(f).every(([x, y]) => Math.abs(x) <= 20.01 && Math.abs(y) <= 15.01) && inside(f, 20, 15), say: "That went outwards. Try again: type a minus first." },
  project: { ok: (f) => (f.draw?.construction ?? 0) > 0, say: "Those were another kind. Try again: click Construction." },
  "project-reference": { ok: (f) => (f.projected ?? 0) > 0, say: "Those were another kind. Try again: click Reference." },
  "project-real": { ok: (f) => f.draw?.construction === 0 && !f.projected, say: "Those were another kind. Try again: click Real." },
  "project-outline": { ok: (f) => f.draw?.construction === 0 && !f.projected, say: "That was not the outline. Try again: click Real, then the block." },
  "project-faces": { ok: (f) => curves(f) === 6, say: "More than one edge was copied. Try again: click Faces and edges." },
  "text-style": { ok: (f) => { const t = textOf(f); return !!t && t.height === 16 && t.angle !== 0 && t.font !== TEXT_FONTS[0]!.id; }, say: "A setting was left as it was. Try again: height, angle and font." },
  "text-edit": { ok: (f) => { const t = textOf(f); return !!t && t.words !== HI.words; } },
  "text-move": { ok: (f) => { const t = textOf(f); return !!t && (t.at[0] !== HI_AT[0] || t.at[1] !== HI_AT[1]); } },
  "text-face": { ok: (f) => { const t = textOf(f); return !!t && t.plane !== XY; }, say: "That went on the floor. Try again: click the top of the block." },
  offsetplane: { ok: (f) => !!f.heights?.some((z) => z > 10.01), say: "That plane is inside the block. Try again: drag the arrow up." },
  "offsetplane-typed": { mm: [15], ok: (f) => !!f.heights?.some((z) => z > 10.01), say: "That plane is inside the block. Try again: type 15." },
  "offsetplane-in": { ok: (f) => !!f.heights?.some((z) => z < 9.99), say: "That plane is outside the block. Try again: type a minus first." },
};
const course = (id: string, name: string, chapters: readonly Chapter[]): Course => ({ id, name, group: "Sketch", chapters: chapters.map((c) => (MUST[c.id] ? { ...c, must: MUST[c.id]! } : c)) });
export const SKETCH: readonly Course[] = [
  course("shapes", "Shapes", [RECT, RECT_TYPED, RECT_EDIT, RECT_FREE, CIRCLE, CIRCLE_TYPED, CIRCLE_EDIT, CIRCLE_FREE, CIRCLE_SAME, PUT_AWAY, POLYGON, POLYGON_SIDES, POLYGON_LATE, POLYGON_KEEP]),
  course("lines", "Lines and curves", [LINE, LINE_TYPED, LINE_CHAIN, LINE_EDIT, LINE_FREE, ARC, ARC_TYPED, ARC_EDIT, ARC_ANGLE, SPLINE, SPLINE_CLOSED, SPLINE_DRAG, SPLINE_ADD, SPLINE_REMOVE]),
  course("trim", "Trim and offset", [TRIM, TRIM_MIDDLE, TRIM_CIRCLE, CONSTRUCTION, CONSTRUCTION_BACK, CONSTRUCTION_CIRCLE, OFFSET, OFFSET_IN, OFFSET_CIRCLE, OFFSET_LINE, OFFSET_FACE]),
  course("project", "Project edges", [PROJECT, PROJECT_REF, PROJECT_REAL, PROJECT_OUTLINE, PROJECT_EDGES]),
  course("text", "Text", [TEXT, TEXT_STYLE, TEXT_EDIT, TEXT_MOVE, TEXT_FACE, TEXT_SOLID]),
  course("offsetplane", "Offset plane", [OFFSET_PLANE, PLANE_TYPED, PLANE_IN, PLANE_SKETCH]),
];
