// The small picture of each mini lesson's chapter (`dec_mini_lessons`, `in_3341`: every lesson's card shows what it teaches, not one circle or cylinder for all).
// A picture is drawn on the tag's little stage (240 x 132, `ui/guidedemo.ts`) in its style and theme colours: what is there before, and at `p` = 1 what the lesson makes of it. `at` is where the pointer presses,
// `to` where a drag ends. Nothing here is words of a language (names of standards, numbers and key names only), so there is nothing to translate. The mouse stands in the bottom right corner (x over 204, y over 84).
import { iconSvg } from "./icons.ts";
import { C, FONT } from "../shared/style.ts";
import { settings } from "../interaction/api.ts";
import { keyText } from "../interaction/bindings.ts";
import { units } from "../shared/units.ts";

type P = readonly [number, number];
export interface Picture { at: P; to?: P; draw(p: number): string }

const TEAL = settings.learn.teal, INK = C.ink, ON = C.onBright;
const r1 = (x: number): number => Math.round(x * 10) / 10;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const d = (pts: readonly P[], close = false): string => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join(" L")}${close ? "Z" : ""}`;

// ---- marks ----
const path = (s: string, stroke: string = INK, w = 1.8, fill = "none", more = ""): string => `<path d="${s}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
/** a drawn line of a sketch, a picked (teal) one, a dashed guide */
const ln = (...pts: P[]): string => path(d(pts));
const hl = (...pts: P[]): string => path(d(pts), TEAL, 3.2);
const dash = (...pts: P[]): string => path(d(pts), INK, 1.4, "none", 'stroke-dasharray="5 4" opacity=".75"');
const closed = (pts: readonly P[], on = false): string => path(d(pts, true), INK, 1.8, on ? TEAL : "none", on ? 'fill-opacity=".3"' : "");
const circ = (x: number, y: number, r: number, stroke: string = INK, w = 1.8, fill = "none", more = ""): string => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(Math.max(0, r))}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
const dashCirc = (x: number, y: number, r: number): string => circ(x, y, r, INK, 1.4, "none", 'stroke-dasharray="5 4" opacity=".75"');
const dot = (x: number, y: number, on = false): string => circ(x, y, on ? 4.2 : 2.8, on ? TEAL : INK, 1, on ? TEAL : INK);
const arr = (a: P, b: P, col: string = TEAL): string => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  return path(`${d([a, b])} M${r1(b[0] - ux * 7 - uy * 4.5)} ${r1(b[1] - uy * 7 + ux * 4.5)} L${r1(b[0])} ${r1(b[1])} L${r1(b[0] - ux * 7 + uy * 4.5)} ${r1(b[1] - uy * 7 - ux * 4.5)}`, col, 2.4);
};
const txt = (x: number, y: number, s: string, size = 12, col: string = INK, weight = 700): string => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="middle" font-size="${size}" font-weight="${weight}" fill="${col}" font-family="${FONT}">${s}</text>`;
const tag = (x: number, y: number, s: string, on = false): string => `<rect x="${r1(x - (s.length * 3.6 + 8))}" y="${r1(y - 10)}" width="${r1(s.length * 7.2 + 16)}" height="20" rx="10" fill="${C.paper}" stroke="${on ? TEAL : C.line}" stroke-width="${on ? 2 : 1}"/>${txt(x, y + 4, s, 11.5)}`;
/** a length written on a picture, a number of millimetres: in inches it says its unit, as the sentence beside it does (`said.ts`), so a bare 40 is not read as inches */
const written = (n: string): string => (units.system === "in" ? `${n}mm` : n);
/** the keys of an action as they are set now, short for a tag; an action with no key keeps the usual one */
const key = (id: string, usual: string): string => keyText(id, settings.input)?.replace(/ \+ /g, " ").replace("Shift", "⇧") ?? usual;
const icon = (name: string, x: number, y: number, col: string = INK): string => `<g transform="translate(${r1(x - 7.5)} ${r1(y - 7.5)})" style="color:${col}">${iconSvg(name)}</g>`;
const when = (p: number, s: string): string => (p > 0.5 ? s : "");
const until = (p: number, s: string): string => (p > 0.5 ? "" : s);
const fade = (k: number, s: string): string => (k <= 0.01 ? "" : `<g opacity="${r1(Math.min(1, k))}">${s}</g>`);

// ---- bodies ----
const face = (pts: readonly P[], fill: string = C.demoBody): string => path(d(pts, true), ON, 1.4, fill);
const lit = (pts: readonly P[]): string => path(d(pts, true), TEAL, 2.4, TEAL, 'fill-opacity=".38"');
/** a block seen a little from above and the right: its front at (x, y), `w` wide and `h` high, `dp` deep */
const top = (x: number, y: number, w: number, dp: number): P[] => [[x, y], [x + dp, y - dp * 0.6], [x + w + dp, y - dp * 0.6], [x + w, y]];
const side = (x: number, y: number, w: number, h: number, dp: number): P[] => [[x + w, y], [x + w + dp, y - dp * 0.6], [x + w + dp, y + h - dp * 0.6], [x + w, y + h]];
const front = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const box = (x: number, y: number, w: number, h: number, dp = 20): string => face(front(x, y, w, h)) + face(side(x, y, w, h, dp)) + face(top(x, y, w, dp), C.demoBodyTop);
/** an upright cylinder standing on (cx, by) */
const cyl = (cx: number, by: number, rx: number, h: number, ry = rx * 0.34): string =>
  path(`M${r1(cx - rx)} ${r1(by - h)}V${r1(by)}A${r1(rx)} ${r1(ry)} 0 0 0 ${r1(cx + rx)} ${r1(by)}V${r1(by - h)}Z`, ON, 1.4, C.demoBody) + ell(cx, by - h, rx, ry, C.demoBodyTop);
const ell = (cx: number, cy: number, rx: number, ry: number, fill: string = "none", stroke: string = ON, w = 1.4, more = ""): string => `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(Math.max(0, ry))}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
/** a flat shape seen in the floor (a sketch in 3D) */
const floor = (cx: number, cy: number, rx: number, on = false): string => ell(cx, cy, rx, rx * 0.36, on ? TEAL : "none", INK, 1.8, on ? 'fill-opacity=".35"' : "");

// ---- sketch figures ----
const rect = (x: number, y: number, w: number, h: number): P[] => front(x, y, w, h);
const poly = (cx: number, cy: number, r: number, n: number, turn = 0): P[] => Array.from({ length: n }, (_, i): P => [cx + r * Math.cos(turn + (i * 2 * Math.PI) / n), cy + r * Math.sin(turn + (i * 2 * Math.PI) / n)]);
const bez = (s: string, on = false): string => path(s, on ? TEAL : INK, on ? 3 : 1.8);
const corners = (pts: readonly P[]): string => pts.map((q) => dot(q[0], q[1])).join("");
/** a number on a sketch, with a padlock that is shut or open */
const num = (x: number, y: number, s: string, locked = true): string => `${tag(x, y, s, locked)}${icon(locked ? "lock" : "unlock", x + s.length * 3.6 + 20, y, locked ? TEAL : INK)}`;

// ---- gears ----
/** a toothed wheel: `n` teeth between radius `ro` and `ri`, a tooth `flat` of its pitch wide at the tip */
function teeth(cx: number, cy: number, ro: number, ri: number, n: number, flat = 0.25, turn = 0, round = false): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    const at = (k: number, r: number): string => { const a = turn + ((i + k) * 2 * Math.PI) / n; return `${r1(cx + r * Math.cos(a))} ${r1(cy + r * Math.sin(a))}`; };
    s += `${i ? "L" : "M"}${at(0, ri)} ${round ? `Q${at(0.3, ro)} ${at(0.5, ro)}Q${at(0.7, ro)} ${at(0.75, ri)}` : `L${at(0.35 - flat / 2, ro)} L${at(0.35 + flat / 2, ro)} L${at(0.7, ri)}`}`;
  }
  return `${s}Z`;
}
const gear = (cx: number, cy: number, ro: number, n: number, on = false, flat = 0.25, depth = 6, turn = 0, round = false): string =>
  path(teeth(cx, cy, ro, ro - depth, n, flat, turn, round), on ? TEAL : ON, 1.4, C.demoBody) + circ(cx, cy, ro * 0.22, on ? TEAL : ON, 1.4, C.pale);
const ringGear = (cx: number, cy: number, r: number, n: number, on = false): string => path(`M${r1(cx - r - 8)} ${cy}a${r + 8} ${r + 8} 0 1 0 ${2 * (r + 8)} 0a${r + 8} ${r + 8} 0 1 0 ${-2 * (r + 8)} 0Z ${teeth(cx, cy, r, r - 5, n)}`, on ? TEAL : ON, 1.4, C.demoBody, 'fill-rule="evenodd"');
/** a rack: teeth along the top of a bar */
function rack(x: number, y: number, w: number, n: number, on = false, point = false): string {
  const p = w / n;
  let s = `M${x} ${y + 18}V${y + 7}`;
  for (let i = 0; i < n; i++) { const a = x + i * p; s += point ? `L${r1(a + p * 0.35)} ${y - 2}L${r1(a + p * 0.6)} ${y + 7}L${r1(a + p)} ${y + 7}` : `L${r1(a + p * 0.25)} ${y}L${r1(a + p * 0.55)} ${y}L${r1(a + p * 0.8)} ${y + 7}L${r1(a + p)} ${y + 7}`; }
  return path(`${s}V${y + 18}Z`, on ? TEAL : ON, 1.4, C.demoBody);
}
/** a bevel gear: a cone with teeth running to its tip, straight, curved (spiral) or offset (hypoid) */
function bevel(cx: number, by: number, bend: number): string {
  const cy = by - 48;
  let s = path(`M${cx - 52} ${by - 6}L${cx - 20} ${cy}H${cx + 20}L${cx + 52} ${by - 6}A52 13 0 0 1 ${cx - 52} ${by - 6}Z`, ON, 1.4, C.demoBody) + ell(cx, cy, 20, 6, C.demoBodyTop);
  for (let i = -3; i <= 3; i++) s += path(`M${cx + i * 15} ${by + 6 - Math.abs(i) * 1.5}Q${r1(cx + i * 11 + bend)} ${by - 24} ${cx + i * 6} ${cy + 6 - Math.abs(i)}`, ON, 1.6);
  return s;
}

/** the picture of a thing put on the floor with the tool: nothing, then it */
const made = (draw: string, at: P = [110, 66]): Picture => ({ at, draw: (p) => (p < 0.5 ? floor(110, 86, 62) + fade(0.3, draw) + dot(at[0], at[1], true) : draw) });

/** a plate seen from above with what the fastener tool cuts in it */
const plate = (more: (p: number) => string, at: P = [110, 40]): Picture => ({ at, draw: (p) => face(rect(30, 28, 160, 80)) + more(p) });
const holes = (h: readonly (readonly [number, number, number])[]): string => h.map(([x, y, r]) => circ(x, y, r, ON, 1.4, C.pale)).join("");
/** a screw's head with its socket */
const head = (x: number, y: number, r: number): string => circ(x, y, r, ON, 1.4, C.demoBodyTop) + path(d(poly(x, y, r * 0.5, 6), true), ON, 1.4, C.pale);
/** a ring, a sun and `n` planets of radius `r`, at the angles `at` (evenly when left out), the planets carried `turn` round */
const planets = (n: number, r: number, at?: readonly number[], turn = 0): string => ringGear(100, 66, 50, 28) + gear(100, 66, 34 - r, 9, false, 0.25, 4, turn) + Array.from({ length: n }, (_, i) => { const a = (at ? at[i]! : (i * 2 * Math.PI) / n) - Math.PI / 2 + turn * 0.4; return gear(100 + 33 * Math.cos(a), 66 + 33 * Math.sin(a), r, 8, false, 0.25, 4); }).join("");

// ---- the lessons' own pictures, by course and chapter ----
const O: P = [110, 66];
const RECT = rect(52, 34, 116, 66);
const BLOCK = (more: (p: number) => string, at: P, to?: P): Picture => ({ at, ...(to ? { to } : {}), draw: (p) => box(46, 58, 110, 50, 28) + more(p) });
/** an edge of the block rounded (or cut flat) by `s` mm of the picture */
function rounded(x: number, y: number, w: number, h: number, s: number, flat = false, on = true): string {
  const cut = s < 0.5 ? `L${x + w} ${y}` : flat ? `L${r1(x + w)} ${r1(y + s)}` : `Q${x + w} ${y} ${r1(x + w)} ${r1(y + s)}`;
  return path(`M${x} ${y}H${r1(x + w - s)}${cut}V${y + h}H${x}Z`, ON, 1.5, C.demoBody) + (on && s >= 0.5 ? path(`M${r1(x + w - s)} ${y}${cut}`, TEAL, 3.4) : "");
}
/** fillet's cross section: a corner that becomes a round or a chamfer */
const edgePic = (size: (p: number) => number, flat: boolean | ((p: number) => boolean), extra: (p: number) => string = () => ""): Picture => ({
  at: [160, 40], to: [186, 20],
  draw: (p) => rounded(48, 40, 112, 70, size(p), typeof flat === "function" ? flat(p) : flat) + until(p, dot(160, 40, true)) + extra(p),
});
/** the two outlines of a loft and the skin between them */
const skin = (p: number, a: string, b: string, s: string): string => (p > 0.5 ? s : "") + a + b;
const seg = (cx: number, cy: number, rx: number, on = false): string => ell(cx, cy, rx, rx * 0.3, on ? TEAL : "none", INK, 1.8, on ? 'fill-opacity=".3"' : "");
const loftSkin = (ax: number, ay: number, ar: number, bx: number, by: number, br: number, bow = 0): string => path(`M${ax - ar} ${ay}Q${r1((ax - ar + bx - br) / 2 - bow)} ${r1((ay + by) / 2)} ${bx - br} ${by}H${bx + br}Q${r1((ax + ar + bx + br) / 2 + bow)} ${r1((ay + by) / 2)} ${ax + ar} ${ay}Z`, ON, 1.4, C.demoBody) + ell(bx, by, br, br * 0.3, C.demoBodyTop);
/** the path of a sweep, and the tube along it */
const SPINE = "M34 104H62C104 104 96 40 150 34";
const tube = (w: number, spine = SPINE): string => path(spine, ON, w + 3) + path(spine, C.demoBody, w);
/** a revolve: the half section at the right of an upright axis, and what it turns into */
const AXIS = (x = 70): string => dash([x, 8], [x, 124]);
const turnArrow = (x: number, y: number, back = false): string => path(back ? `M${x + 20} ${y}A20 8 0 0 1 ${x - 20} ${y}` : `M${x - 20} ${y}A20 8 0 0 0 ${x + 20} ${y}`, TEAL, 2.4) + (back ? arr([x - 20, y], [x - 16, y - 7]) : arr([x + 20, y], [x + 16, y - 7]));
/** a ring about the axis at x: the section at distance `dx`, `w` wide and `h` high */
const donut = (x: number, y: number, dx: number, w: number, h: number): string => path(`M${x - dx - w} ${y}V${y + h}A${dx + w} ${(dx + w) * 0.3} 0 0 0 ${x + dx + w} ${y + h}V${y}Z`, ON, 1.4, C.demoBody) + path(`M${x - dx - w} ${y}a${dx + w} ${(dx + w) * 0.3} 0 1 0 ${2 * (dx + w)} 0a${dx + w} ${(dx + w) * 0.3} 0 1 0 ${-2 * (dx + w)} 0Z M${x - dx} ${y}a${dx} ${dx * 0.3} 0 1 0 ${2 * dx} 0a${dx} ${dx * 0.3} 0 1 0 ${-2 * dx} 0Z`, ON, 1.4, C.demoBodyTop, 'fill-rule="evenodd"');
/** a spring: `turns` turns going up (or down) */
function spring(cx: number, y0: number, r: number, pitch: number, turns: number): string {
  let s = "";
  for (let i = 0; i <= turns * 24; i++) { const a = (i / 24) * 2 * Math.PI; s += `${i ? "L" : "M"}${r1(cx + r * Math.cos(a))} ${r1(y0 - (pitch * i) / 24 + r * 0.3 * Math.sin(a))}`; }
  return path(s, ON, 9) + path(s, C.demoBody, 6);
}
/** two bodies side by side, the second taller */
const lowBox = (x = 34, on = false): string => box(x, 76, 52, 34, 18) + (on ? lit(top(x, 76, 52, 18)) : "");
const tallBox = (x = 126, on = false): string => box(x, 52, 46, 58, 18) + (on ? lit(top(x, 52, 46, 18)) : "");
/** two blocks that overlap, for the booleans */
const A = (stroke: string = ON): string => path(d(rect(42, 46, 90, 62), true), stroke, 1.6, C.demoBody);
const B = (stroke: string = ON): string => path(d(rect(96, 24, 76, 54), true), stroke, 1.6, C.demoBodyTop);
const OVER = rect(96, 46, 36, 32);

/** a model of the Models group, standing on the floor */
const shaft = (x: number, y: number, w: number, r = 8): string => path(`M${x} ${y - r}H${x + w}V${y + r}H${x}Z`, ON, 1.4, C.demoBody) + ell(x + w, y, r * 0.4, r, C.demoBodyTop);
const balls = (cx: number, cy: number, r: number, n: number, br: number): string => poly(cx, cy, r, n).map((q) => circ(q[0], q[1], br, ON, 1.4, C.demoBodyTop)).join("");
const annulus = (cx: number, cy: number, r: number, inner: number): string => circ(cx, cy, r, ON, 1.4, C.demoBody) + circ(cx, cy, inner, ON, 1.4, C.pale);
const keyedHole = (cx: number, cy: number, r: number): string => path(`M${cx - 5} ${r1(cy - r + 1)}V${cy - r - 7}H${cx + 5}V${r1(cy - r + 1)}A${r} ${r} 0 1 1 ${cx - 5} ${r1(cy - r + 1)}Z`, ON, 1.6, C.pale);
const keyedShaft = (cx: number, cy: number, r: number): string => circ(cx, cy, r, ON, 1.4, C.demoBodyTop) + path(`M${cx - 4} ${cy - r}h8v8h-8Z`, ON, 1.4, C.demoBody);
const wheelBody = (cx: number, cy: number, r: number): string => annulus(cx, cy, r, r - 9) + circ(cx, cy, 9, ON, 1.4, C.demoBodyTop) + poly(cx, cy, 1, 5).map((_, i) => { const a = (i * 2 * Math.PI) / 5; return path(d([[cx + 9 * Math.cos(a), cy + 9 * Math.sin(a)], [cx + (r - 9) * Math.cos(a), cy + (r - 9) * Math.sin(a)]]), ON, 5); }).join("");

export const PICTURES: Readonly<Record<string, Picture>> = {
  // shapes
  "shapes/rectangle": { at: [168, 100], draw: (p) => dot(52, 34, true) + (p > 0.5 ? closed(RECT) + corners(RECT) : dash([52, 34], [168, 100])) },
  "shapes/rectangle-size": { at: O, draw: (p) => closed(RECT) + num(104, 112, written("40"), p > 0.5) + num(32, 66, written("24"), p > 0.5) },
  "shapes/rectangle-edit": { at: [96, 112], draw: (p) => closed(rect(mix(68, 46, p), 34, mix(84, 128, p), 66)) + num(104, 112, p > 0.5 ? written("56") : written("40")) },
  "shapes/rectangle-free": { at: [52, 100], to: [30, 100], draw: (p) => closed(rect(mix(58, 34, p), 34, mix(110, 134, p), 66)) + icon("unlock", 108, 114, TEAL) + dot(mix(58, 34, p), 100, true) },
  "shapes/circle": { at: [146, 66], draw: (p) => dot(110, 66, true) + (p > 0.5 ? circ(110, 66, 36) : dash([110, 66], [146, 66])) },
  "shapes/circle-size": { at: O, draw: (p) => circ(110, 66, 40) + dash([70, 66], [150, 66]) + num(104, 116, `Ø ${written("30")}`, p > 0.5) },
  "shapes/circle-edit": { at: [96, 116], draw: (p) => circ(110, 60, mix(30, 44, p)) + num(100, 116, p > 0.5 ? `Ø ${written("44")}` : `Ø ${written("30")}`) },
  "shapes/circle-free": { at: [142, 66], to: [168, 66], draw: (p) => circ(104, 66, mix(34, 56, p)) + dot(mix(138, 160, p), 66, true) + icon("unlock", 104, 66, TEAL) },
  "shapes/circle-same": { at: [110, 66], draw: (p) => circ(110, 66, 52) + dot(110, 66, true) + when(p, circ(110, 66, 24, TEAL, 2.6) + num(96, 116, `Ø ${written("16")}`)) },
  "shapes/put-away": { at: [180, 30], draw: (p) => circ(60, 74, 26) + circ(128, 62, 18) + until(p, `${circ(180, 30, 15, TEAL, 1.6, "none", 'stroke-dasharray="4 3"')}`) + icon(p > 0.5 ? "cross" : "circle", 180, 98, TEAL) },
  "shapes/polygon": { at: [156, 66], draw: (p) => dot(110, 66, true) + (p > 0.5 ? closed(poly(110, 66, 46, 6)) + corners(poly(110, 66, 46, 6)) : dash([110, 66], [156, 66])) },
  "shapes/polygon-sides": { at: O, draw: (p) => closed(poly(96, 66, 48, p > 0.5 ? 8 : 6)) + tag(178, 36, p > 0.5 ? "8" : "6", true) + txt(96, 71, written("40"), 13) },
  "shapes/polygon-late": { at: [150, 66], draw: (p) => dot(104, 66) + closed(poly(104, 66, 46, p > 0.5 ? 5 : 6)) + tag(180, 36, p > 0.5 ? "5" : "6", true) + icon("polygon", 180, 66, TEAL) },
  "shapes/polygon-keep": { at: [110, 26], draw: (p) => closed(poly(110, 72, 46, 6)) + hl([87, 32.2], [133, 32.2]) + num(104, 16, written("18"), p > 0.5) },
  // lines and curves
  "lines/line": { at: [168, 40], draw: (p) => dot(52, 96, true) + (p > 0.5 ? ln([52, 96], [168, 40]) + dot(168, 40) : dash([52, 96], [168, 40])) },
  "lines/line-size": { at: O, draw: (p) => ln([44, 104], [156, 34]) + dash([44, 104], [130, 104]) + path("M80 104A36 36 0 0 0 75 85", TEAL, 2) + num(90, 58, written("30"), p > 0.5) + tag(106, 92, "45°", p > 0.5) },
  "lines/line-chain": { at: [46, 100], draw: (p) => ln([46, 100], [174, 100], [112, 24]) + (p > 0.5 ? lit([[46, 100], [174, 100], [112, 24]]) : dash([112, 24], [46, 100])) + corners([[174, 100], [112, 24]]) + dot(46, 100, true) },
  "lines/line-edit": { at: [96, 104], draw: (p) => ln([mix(36, 62, p), 68], [mix(184, 158, p), 68]) + corners([[mix(36, 62, p), 68], [mix(184, 158, p), 68]]) + num(104, 100, p > 0.5 ? written("26") : written("40")) },
  "lines/line-free": { at: [170, 74], to: [170, 30], draw: (p) => ln([44, 74], [170, mix(74, 30, p)]) + dot(44, 74) + dot(170, mix(74, 30, p), true) + icon("unlock", 108, 106, TEAL) },
  "lines/arc": { at: [110, 30], draw: (p) => corners([[46, 92], [174, 92]]) + (p > 0.5 ? bez("M46 92Q110 -18 174 92", true) + dot(110, 37) : dash([46, 92], [174, 92])) },
  "lines/arc-radius": { at: [110, 40], draw: (p) => bez("M46 92Q110 -10 174 92") + corners([[46, 92], [174, 92]]) + dash([110, 112], [68, 62]) + num(108, 112, `R ${written("25")}`, p > 0.5) },
  "lines/arc-edit": { at: [104, 112], draw: (p) => bez(`M46 88Q110 ${r1(mix(-4, 30, p))} 174 88`) + corners([[46, 88], [174, 88]]) + num(104, 112, p > 0.5 ? `R ${written("30")}` : `R ${written("25")}`) },
  "lines/arc-angle": { at: [104, 116], draw: (p) => { const a = mix(60, 90, p) * (Math.PI / 180), r = 60, x = r * Math.sin(a), y = 100 - r * Math.cos(a) * 0.9; return bez(`M${r1(110 - x)} ${r1(y)}A${r} ${r} 0 0 1 ${r1(110 + x)} ${r1(y)}`, true) + dash([110 - x, y], [110, 100], [110 + x, y]) + num(104, 116, p > 0.5 ? "90°" : "60°"); } },
  "lines/spline": { at: [182, 50], draw: (p) => corners([[36, 84], [82, 36], [132, 96]]) + when(p, bez("M36 84C50 58 62 36 82 36S110 96 132 96S170 60 182 50", true) + dot(182, 50)) + until(p, dash([36, 84], [82, 36], [132, 96], [182, 50])) },
  "lines/spline-closed": { at: [58, 94], draw: (p) => (p > 0.5 ? path("M58 94C30 66 78 18 112 22S188 76 166 96S84 118 58 94Z", INK, 1.8, TEAL, 'fill-opacity=".3"') : dash([58, 94], [112, 22], [166, 96])) + corners([[112, 22], [166, 96]]) + dot(58, 94, true) },
  "lines/spline-drag": { at: [82, 40], to: [82, 14], draw: (p) => bez(`M30 90C50 66 56 ${r1(mix(40, 14, p))} 82 ${r1(mix(40, 14, p))}S118 100 138 96S176 60 192 52`) + corners([[30, 90], [138, 96], [192, 52]]) + dot(82, mix(40, 14, p), true) },
  "lines/spline-add": { at: [110, 68], draw: (p) => bez("M30 90C50 66 56 40 82 40S118 96 138 96S176 60 192 52", true) + corners([[30, 90], [82, 40], [138, 96], [192, 52]]) + when(p, dot(110, 68, true)) + tag(112, 116, "+", true) },
  "lines/spline-remove": { at: [82, 40], draw: (p) => bez(p > 0.5 ? "M30 90C66 74 104 96 138 96S176 60 192 52" : "M30 90C50 66 56 40 82 40S118 96 138 96S176 60 192 52", true) + corners([[30, 90], [138, 96], [192, 52]]) + until(p, dot(82, 40, true)) + tag(112, 24, "−", true) },
  // trim, construction, offset
  "trim/trim": { at: [172, 76], draw: (p) => ln([36, 76], [142, 76]) + ln([142, 30], [142, 110]) + until(p, hl([142, 76], [186, 76])) + icon("trim", 60, 36, TEAL) },
  "trim/trim-middle": { at: [110, 70], draw: (p) => ln([36, 70], [80, 70]) + ln([140, 70], [186, 70]) + ln([80, 30], [80, 108]) + ln([140, 30], [140, 108]) + until(p, hl([80, 70], [140, 70])) },
  "trim/trim-circle": { at: [110, 26], draw: (p) => ln([46, 52], [174, 52]) + path("M70 52A46 46 0 1 0 150 52", INK, 1.8) + until(p, path("M70 52A46 46 0 0 1 150 52", TEAL, 3.2)) },
  "trim/construction": { at: [110, 34], draw: (p) => ln([52, 34], [52, 100], [168, 100], [168, 34]) + (p > 0.5 ? dash([52, 34], [168, 34]) : ln([52, 34], [168, 34]) + lit(RECT)) },
  "trim/construction-back": { at: [110, 34], draw: (p) => ln([52, 34], [52, 100], [168, 100], [168, 34]) + (p > 0.5 ? hl([52, 34], [168, 34]) + lit(RECT) : dash([52, 34], [168, 34])) },
  "trim/construction-circle": { at: [156, 66], draw: (p) => (p > 0.5 ? dashCirc(110, 66, 46) : circ(110, 66, 46, INK, 1.8, TEAL, 'fill-opacity=".3"')) + dot(110, 66) },
  "trim/offset": { at: [160, 66], to: [190, 66], draw: (p) => closed(rect(62, 44, 94, 46)) + path(d(rect(62 - 30 * p, 44 - 26 * p, 94 + 60 * p, 46 + 52 * p), true), TEAL, 2.4) + until(p, arr([156, 66], [186, 66])) },
  "trim/offset-in": { at: O, draw: (p) => closed(rect(34, 18, 154, 96)) + fade(p, path(d(rect(34 + 20 * p, 18 + 20 * p, 154 - 40 * p, 96 - 40 * p), true), TEAL, 2.6)) + tag(111, 66, written("−4"), true) },
  "trim/offset-circle": { at: O, draw: (p) => circ(104, 66, 28) + fade(p, circ(104, 66, 28 + 26 * p, TEAL, 2.6)) + tag(104, 66, written("8"), true) },
  "trim/offset-line": { at: [110, 90], draw: (p) => ln([40, 90], [176, 90]) + fade(p, hl([40, mix(90, 40, p)], [176, mix(90, 40, p)])) + arr([108, 86], [108, 46]) + tag(134, 66, written("10"), true) },
  "trim/offset-face": BLOCK((p) => fade(0.35 + p, path(d([[76, 54], [86.5, 47.7], [150.5, 47.7], [140, 54]], true), TEAL, 2.6)) + tag(174, 26, written("−4"), true), [112, 50]),
  // project
  "project/project": BLOCK((p) => (p > 0.5 ? path(d(top(46, 58, 110, 28), true), TEAL, 2.8, "none", 'stroke-dasharray="6 4"') : lit(top(46, 58, 110, 28))), [112, 50]),
  "project/project-reference": BLOCK((p) => (p > 0.5 ? path(d(top(46, 58, 110, 28), true), C.amber, 3.4) + icon("lock", 176, 30, TEAL) : lit(top(46, 58, 110, 28))), [112, 50]),
  "project/project-real": BLOCK((p) => (p > 0.5 ? fade(1, path(d(top(46, 32, 110, 28), true), TEAL, 2.8)) + arr([102, 48], [102, 28]) : lit(top(46, 58, 110, 28))), [112, 50]),
  "project/project-outline": { at: [128, 56], draw: (p) => floor(110, 102, 92) + box(62, 46, 74, 30, 22) + cyl(108, 40, 14, 16) + when(p, path(d([[62, 108], [84, 95], [158, 95], [136, 108]], true), TEAL, 2.8) + dash([62, 76], [62, 108]) + dash([136, 76], [136, 108])) },
  "project/project-faces": { at: [100, 46], draw: (p) => floor(110, 108, 92) + box(62, 68, 74, 24, 22) + cyl(108, 66, 20, 20) + ell(108, 46, 20, 6.8, "none", TEAL, 3) + when(p, ell(108, 108, 20, 6.8, "none", TEAL, 2.8) + dash([88, 66], [88, 108]) + dash([128, 66], [128, 108])) },
  // text
  "text/text": { at: [58, 82], draw: (p) => (p > 0.5 ? txt(110, 82, "Abc", 46) : dot(58, 82, true) + path("M62 48V84", TEAL, 2.4)) },
  "text/text-style": { at: O, draw: (p) => `<g transform="rotate(${r1(-20 * p)} 110 66)">${txt(110, 74, "Abc", r1(24 + 18 * p))}</g>` + tag(46, 114, written("16"), p > 0.5) + tag(104, 114, "20°", p > 0.5) + tag(162, 114, "Aa", p > 0.5) },
  "text/text-edit": { at: [164, 40], draw: (p) => txt(96, 82, p > 0.5 ? "OK" : "HI", 48) + circ(168, 40, 14, TEAL, 2, C.paper) + txt(168, 45, "T", 15) },
  "text/text-move": { at: [144, 40], draw: (p) => fade(1 - p * 0.75, txt(70, 108, "HI", 36)) + fade(p, txt(150, 50, "HI", 36)) + arr([86, 80], [122, 58]) },
  "text/text-face": BLOCK((p) => when(p, `<g transform="translate(102 55) skewX(-35) scale(1 0.62)">${txt(0, 0, "HI", 26)}</g>`), [100, 50]),
  "text/text-solid": { at: [86, 74], draw: (p) => (p > 0.5 ? [1, 2, 3, 4, 5, 6].map((k) => txt(110 + k * 2, 94 - k * 2, "HI", 68, ON)).join("") + txt(124, 80, "HI", 68, C.demoBodyTop) : txt(110, 92, "HI", 68) + lit(rect(72, 44, 10, 48))) },
  // offset plane
  "offsetplane/offsetplane": { at: [108, 62], to: [108, 26], draw: (p) => box(52, 78, 90, 34, 26) + face(top(52, mix(78, 34, p), 90, 26), C.pale) + path(d(top(52, mix(78, 34, p), 90, 26), true), TEAL, 2.4) + arr([108, mix(70, 30, p)], [108, mix(50, 10, p)]) },
  "offsetplane/offsetplane-typed": BLOCK((p) => fade(p, path(d(top(46, mix(58, 24, p), 110, 28), true), TEAL, 2.6, TEAL, 'fill-opacity=".2"') + dash([46, 58], [46, 24])) + tag(30, 38, written("15"), p > 0.5), [112, 50]),
  "offsetplane/offsetplane-in": BLOCK((p) => fade(p, path(d(top(46, mix(58, 84, p), 110, 28), true), TEAL, 2.6, TEAL, 'fill-opacity=".25"')) + tag(30, 84, written("−5"), p > 0.5), [112, 50]),
  "offsetplane/offsetplane-sketch": BLOCK((p) => closed([[72, 54], [86, 46], [118, 46], [104, 54]]) + fade(p, path(d(top(46, 26, 110, 28), true), TEAL, 2.6, TEAL, 'fill-opacity=".2"')) + tag(30, 34, written("10"), p > 0.5) + icon("offsetplane", 30, 112, TEAL), [30, 112]),
  // constraints
  "straight/horizontal": { at: [140, 56], draw: (p) => { const k = 30 * (1 - p); return ln([50, 70 + k], [170, 70 - k]) + corners([[50, 70 + k], [170, 70 - k]]) + icon("horizontal", 110, 40, TEAL); } },
  "straight/vertical": { at: [122, 46], draw: (p) => { const k = 28 * (1 - p); return ln([104 - k, 114], [104 + k, 20]) + corners([[104 - k, 114], [104 + k, 20]]) + icon("vertical", 142, 66, TEAL); } },
  "straight/parallel": { at: [70, 90], draw: (p) => ln([40, 92], [180, 92]) + ln([40, mix(54, 44, p)], [180, mix(14, 44, p)]) + icon("parallel", 110, 68, TEAL) },
  "straight/perpendicular": { at: [70, 100], draw: (p) => ln([40, 100], [180, 100]) + ln([104, 100], [mix(160, 104, p), 24]) + when(p, path("M104 86h14v14", TEAL, 2.2)) + icon("perpendicular", 72, 56, TEAL) },
  "straight/collinear": { at: [60, 76], draw: (p) => ln([30, 76], [90, 76]) + ln([124, mix(48, 76, p)], [190, mix(30, 76, p)]) + when(p, dash([90, 76], [124, 76])) + icon("collinear", 108, 108, TEAL) },
  "join/coincident": { at: [92, 62], draw: (p) => ln([34, 96], [mix(92, 110, p), mix(62, 52, p)]) + ln([mix(130, 110, p), mix(44, 52, p)], [188, 90]) + (p > 0.5 ? dot(110, 52, true) : dot(92, 62, true) + dot(130, 44, true)) },
  "join/midpoint": { at: [130, 40], draw: (p) => ln([34, 98], [186, 98]) + ln([mix(130, 110, p), mix(52, 98, p)], [mix(164, 144, p), mix(18, 40, p)]) + dot(mix(130, 110, p), mix(52, 98, p), true) + when(p, path("M72 92v12 M148 92v12", TEAL, 2.2)) },
  "join/tangent": { at: [88, 92], draw: (p) => circ(96, 76, 32) + ln([30, mix(10, 44, p)], [190, mix(24, 44, p)]) + when(p, dot(96, 44, true)) + icon("tangent", 164, 74, TEAL) },
  "join/concentric": { at: [66, 92], draw: (p) => circ(92, 66, 42) + circ(mix(162, 92, p), mix(52, 66, p), 20) + dot(mix(162, 92, p), mix(52, 66, p), true) },
  "join/symmetric": { at: [66, 40], draw: (p) => dash([110, 10], [110, 122]) + ln([40, 100], [70, 40]) + ln([mix(140, 180, p), 112], [mix(186, 150, p), mix(64, 40, p)]) + dot(70, 40, true) + dot(mix(186, 150, p), mix(64, 40, p), true) },
  "sizes/angle": { at: [96, 62], draw: (p) => ln([174, 102], [46, 102], [142, 24]) + fade(p, path("M92 102A46 46 0 0 0 82 73", TEAL, 2.4) + tag(120, 76, "39°", true)) },
  "sizes/equal": { at: [110, 100], draw: (p) => ln([40, 100], [180, 100]) + ln([mix(80, 40, p), 46], [mix(140, 180, p), 46]) + when(p, path("M110 40v12 M110 94v12", TEAL, 2.4)) + icon("equal", 110, 73, TEAL) },
  "fixcollide/fix": { at: [170, 46], draw: (p) => ln([46, 92], [170, 46]) + dot(46, 92) + dot(170, 46, true) + fade(p, icon("fixed", 170, 24, TEAL) + path("M156 62h28 M160 68l6-6 M170 68l6-6", TEAL, 2)) },
  "fixcollide/collide": { at: [52, 70], to: [80, 70], draw: (p) => box(mix(24, 66, p), 62, 48, 40, 18) + box(132, 62, 48, 40, 18) + when(p, path("M124 46l8 10 M140 40v14 M156 46l-8 10", C.amber, 2.6)) },
  // push pull
  "push-pull/sketch": { at: [110, 100], to: [110, 58], draw: (p) => (p > 0.05 ? cyl(110, 102, 40, 52 * p) : floor(110, 102, 40, true)) + arr([110, 100 - 52 * p], [110, 76 - 52 * p]) },
  "push-pull/face": { at: [108, 70], to: [108, 40], draw: (p) => box(52, 80 - 34 * p, 100, 32 + 34 * p, 24) + lit(top(52, 80 - 34 * p, 100, 24)) + arr([114, 72 - 34 * p], [114, 46 - 34 * p]) },
  "push-pull/push": { at: [108, 40], to: [108, 72], draw: (p) => box(52, 46 + 32 * p, 100, 66 - 32 * p, 24) + lit(top(52, 46 + 32 * p, 100, 24)) + arr([114, 12 + 32 * p], [114, 36 + 32 * p]) + when(p, dash([52, 46], [152, 46])) },
  // hollow
  "hollow/one": { at: [78, 44], draw: (p) => cyl(110, 108, 46, 64) + (p > 0.5 ? ell(110, 44, 36, 12, C.pale) + ell(110, 52, 30, 8, "none", TEAL, 1.6) : ell(110, 44, 46, 15.6, TEAL, TEAL, 2, 'fill-opacity=".4"')) },
  "hollow/two": { at: [146, 82], draw: (p) => cyl(110, 108, 46, 64) + (p > 0.5 ? ell(110, 44, 40, 13, C.pale) + lit([[74, 56], [96, 62], [96, 92], [74, 86]]) + path("M80 65l10 3v15l-10-3Z", ON, 1.4, C.pale) : ell(110, 44, 46, 15.6, TEAL, TEAL, 2, 'fill-opacity=".4"') + lit([[132, 66], [152, 60], [152, 98], [132, 104]])) },
  "hollow/out": { at: [110, 60], to: [110, 30], draw: (p) => fade(p, cyl(110, 112, 40 + 14 * p, 62 + 6 * p)) + (p > 0.5 ? ell(110, 44, 40, 13, C.pale) : cyl(110, 108, 40, 58)) + arr([150, 66], [188, 66]) },
  "hollow/keep": { at: [100, 52], draw: (p) => (p > 0.5 ? face([[46, 62], [74, 45], [184, 45], [156, 62]], C.pale) + face(front(46, 62, 110, 46)) + path("M74 45V92", ON, 1.4) : box(46, 58, 110, 50, 28) + lit(top(46, 58, 110, 28)) + lit(front(46, 58, 110, 50))) + icon("hollow", 186, 30, TEAL) },
  "hollow/edit": { at: [182, 40], draw: (p) => cyl(96, 108, 46, 64) + ell(96, 44, p > 0.5 ? 27 : 40, p > 0.5 ? 9 : 13.4, C.pale) + tag(182, 40, p > 0.5 ? written("5") : written("3"), true) + icon("pencil", 182, 68, TEAL) },
  "hollow/closed": { at: [110, 70], draw: (p) => (p > 0.5 ? box(46, 46, 108, 66, 26) + face(rect(46, 46, 108, 66), C.demoBody) + path(d(rect(58, 58, 84, 42), true), TEAL, 2, C.pale) : box(46, 46, 108, 66, 26) + dash([58, 58], [142, 58], [142, 100], [58, 100], [58, 58])) },
  // revolve
  "revolve/turn": { at: [110, 66], draw: (p) => (p > 0.5 ? donut(90, 46, 16, 40, 40) : AXIS(90) + closed(rect(110, 40, 36, 52), true)) + turnArrow(90, 20) },
  "revolve/angle": { at: [176, 90], to: [150, 110], draw: (p) => AXIS(96) + fade(p, path("M140 36C172 44 172 88 140 98L96 82V26Z", ON, 1.4, C.demoBody)) + closed(rect(108, 36, 34, 56), true) + tag(176, 46, "−120°", p > 0.5) + turnArrow(96, 18, true) },
  "revolve/lines": { at: [130, 104], draw: (p) => (p > 0.5 ? cyl(110, 106, 60, 0.1) + path("M50 104V76C80 70 92 56 96 34H124C128 56 140 70 170 76V104Z", ON, 1.4, C.demoBody) + dash([40, 104], [184, 104]) : AXIS(70) + closed([[70, 104], [132, 104], [132, 74], [104, 36], [70, 36]], true) + hl([70, 104], [132, 104])) },
  "revolve/rings": { at: [172, 66], draw: (p) => (p > 0.5 ? path("M52 40H150V92H52Z", ON, 1.4, C.demoBody) + ell(150, 66, 9, 26, C.demoBodyTop) : closed(rect(96, 40, 30, 34), true)) + ell(110, 66, 62, 16, "none", INK, 1.4, 'opacity=".6"') + ell(110, 66, 16, 56, "none", TEAL, 2.6) + dash([26, 66], [196, 66]) },
  "revolve/first": { at: [100, 104], draw: (p) => hl([52, 104], [168, 104]) + (p > 0.5 ? path("M70 104V60C70 44 150 44 150 60V104Z", ON, 1.4, C.demoBody) : closed(rect(84, 56, 52, 30), true)) + txt(38, 108, "1", 13, TEAL) + txt(150, 50, "2", 13, TEAL) },
  "revolve/orb": { at: [70, 66], to: [34, 66], draw: (p) => AXIS(mix(70, 34, p)) + circ(mix(70, 34, p), 66, 9, TEAL, 2.4, C.paper) + arr([mix(70, 34, p) + 12, 66], [mix(70, 34, p) + 30, 66]) + closed(rect(130, 40, 26, 52), true) + icon("lock", 186, 30, TEAL) },
  "revolve/away": { at: [52, 40], draw: (p) => hl([52, 16], [52, 112]) + (p > 0.5 ? donut(108, 56, 34, 24, 18) : circ(140, 70, 16, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "revolve/spiral": { at: [66, 40], draw: (p) => AXIS(100) + (p > 0.5 ? spring(100, 108, 34, 21, 4) : circ(136, 104, 10, INK, 1.8, TEAL, 'fill-opacity=".3"')) + tag(176, 40, written("12"), p > 0.5) + tag(176, 66, "1440°", p > 0.5) },
  "revolve/pull": { at: [100, 70], to: [100, 22], draw: (p) => AXIS(100) + spring(100, 108, 34, mix(9, 28, p), 3) + arr([100, mix(74, 22, p)], [100, mix(56, 6, p)]) + tag(180, 40, "1080°", true) },
  "revolve/twist": { at: [110, 66], draw: (p) => (p > 0.5 ? face([[66, 96], [130, 108], [150, 92], [86, 80]]) + face([[66, 96], [86, 34], [150, 46], [130, 108]], C.demoBody) + path("M66 96C92 70 70 50 86 34 M130 108C112 76 160 74 150 46", ON, 1.4) + face([[86, 34], [112, 20], [160, 30], [150, 46]], C.demoBodyTop) : closed(rect(78, 46, 56, 56), true) + dot(106, 74, true)) + tag(184, 66, written("45"), p > 0.5) },
  "revolve/holes": { at: [120, 46], draw: (p) => AXIS(80) + (p > 0.5 ? path("M80 34H166V96H80Z", ON, 1.4, C.demoBody) + ell(80, 65, 9, 31, C.demoBodyTop) + circ(136, 65, 17, ON, 1.4, C.pale) : closed(rect(104, 34, 62, 62), true) + circ(136, 65, 17, INK, 1.8, C.pale)) + tag(40, 114, "270°", true) },
  "revolve/several": { at: [116, 96], draw: (p) => AXIS(66) + (p > 0.5 ? donut(66, 84, 30, 26, 18) + donut(66, 36, 34, 14, 10) : closed(rect(98, 82, 30, 24), true) + circ(112, 38, 14, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "revolve/groove": { at: [142, 66], draw: (p) => cyl(96, 112, 40, 86) + (p > 0.5 ? path("M56 56A40 13.6 0 0 0 136 56V72A40 13.6 0 0 1 56 72Z", ON, 1.4, C.pale) : path("M136 52A12 12 0 0 1 136 76", TEAL, 2.6, TEAL, 'fill-opacity=".35"')) + dash([96, 6], [96, 124]) },
  "revolve/face": { at: [96, 74], draw: (p) => box(96, 80, 70, 30, 22) + (p > 0.5 ? path("M96 80A62 58 0 0 1 158 22L180 9A62 58 0 0 0 118 67Z", ON, 1.4, C.demoBody) : lit(top(96, 80, 70, 22))) + hl([96, 80], [118, 67]) + tag(44, 40, "90°", p > 0.5) },
  "revolve/zero": { at: [182, 30], draw: (p) => dash([36, 66], [180, 66]) + circ(mix(130, 70, p), 66, 9, TEAL, 2.4, C.paper) + dot(70, 66) + tag(70, 94, "0", p > 0.5) + tag(130, 94, p > 0.5 ? written("−10") : "0", p <= 0.5) + icon("cross", 70, 38, INK) + AXIS(mix(130, 70, p)) },
  "revolve/onface": { at: [74, 56], draw: (p) => box(40, 64, 60, 40, 22) + lit(top(40, 64, 60, 22)) + dash([80, 8], [80, 57]) + (p > 0.5 ? donut(80, 26, 40, 16, 14) : circ(150, 36, 12, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "revolve/down": { at: [66, 100], draw: (p) => AXIS(100) + (p > 0.5 ? spring(100, 76, 34, -20, 2) : circ(136, 28, 10, INK, 1.8, TEAL, 'fill-opacity=".3"')) + arr([168, 30], [168, 100]) + tag(186, 30, written("−12"), p > 0.5) },
  "revolve/join": { at: [132, 44], draw: (p) => cyl(96, 112, 34, 82) + (p > 0.5 ? donut(96, 48, 34, 18, 16) : closed(rect(130, 34, 22, 20), true)) + dash([96, 4], [96, 30]) },
  "revolve/change": { at: [184, 34], draw: (p) => (p > 0.5 ? path("M36 46V88A54 18 0 0 0 144 88V46Z", ON, 1.4, C.demoBody) + path("M36 46A54 18 0 0 0 144 46Z", ON, 1.4, C.demoBodyTop) : cyl(90, 100, 54, 54) + path("M90 46L144 46A54 18 0 0 0 112 30Z", ON, 1.4, C.pale)) + icon("pencil", 184, 34, TEAL) + tag(184, 62, p > 0.5 ? "180°" : "270°", true) },
  // loft
  "loft-sweep/loft": { at: [86, 104], draw: (p) => skin(p, seg(94, 104, 56, p <= 0.5), seg(128, 30, 24, p <= 0.5), loftSkin(94, 104, 56, 128, 30, 24)) },
  "loft-sweep/sides": { at: [86, 104], draw: (p) => (p > 0.5 ? loftSkin(96, 104, 54, 124, 30, 26) : "") + seg(96, 104, 54, p <= 0.5) + path(d([[98, 30], [111, 23], [137, 23], [150, 30], [137, 37], [111, 37]], true), INK, 1.8, p > 0.5 ? "none" : TEAL, 'fill-opacity=".3"') + icon("loft", 34, 34, TEAL) },
  "loft-sweep/three": { at: [66, 110], draw: (p) => (p > 0.5 ? loftSkin(90, 108, 48, 126, 66, 20) + loftSkin(126, 66, 20, 96, 24, 34) : "") + seg(90, 108, 48) + path(d(poly(126, 66, 22, 6).map(([x, y]): P => [x, 66 + (y - 66) * 0.35]), true)) + path(d([[62, 24], [96, 14], [130, 24], [96, 34]], true)) },
  "loft-sweep/gap": { at: [190, 66], draw: (p) => loftSkin(92, 108, 46, 120, mix(62, 18, p), 22) + dash([160, 108], [160, mix(62, 18, p)]) + arr([160, 86], [160, mix(62, 18, p)], INK) + arr([160, 86], [160, 108], INK) + tag(188, 56, p > 0.5 ? written("60") : written("30"), true) },
  "loft-sweep/tube": { at: [66, 100], draw: (p) => (p > 0.5 ? loftSkin(92, 104, 54, 126, 32, 30) : seg(92, 104, 54, true)) + seg(92, 104, 32) + ell(126, 32, p > 0.5 ? 19 : 30, p > 0.5 ? 6 : 9, C.pale, p > 0.5 ? ON : INK) + ell(126, 32, 18, 5.4, C.pale, p > 0.5 ? ON : INK) },
  "loft-sweep/again": { at: [182, 34], draw: (p) => loftSkin(70, 108, 40, 110, 66, 16, p > 0.5 ? 6 : 0) + loftSkin(110, 66, 16, 84, 24, 30, p > 0.5 ? -4 : 0) + (p > 0.5 ? path("M30 108C40 76 104 82 94 66S50 40 54 24", TEAL, 2.4) : path("M30 108L94 66L54 24", TEAL, 2.4)) + icon("pencil", 182, 34, TEAL) },
  // sweep
  "loft-sweep/sweep": { at: [34, 96], draw: (p) => (p > 0.5 ? tube(22) + ell(150, 34, 5, 11, C.demoBodyTop) : path(SPINE, TEAL, 2.6) + circ(34, 104, 13, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "loft-sweep/stay": { at: [66, 46], draw: (p) => path(SPINE, TEAL, 2.6) + circ(64, 46, 13, INK, 1.8, TEAL, 'fill-opacity=".3"') + when(p, `<g transform="translate(30 -58)">${tube(20)}</g>` + path(SPINE, TEAL, 2.6)) + icon("sweep", 184, 66, TEAL) },
  "loft-sweep/pipe": { at: [34, 96], draw: (p) => (p > 0.5 ? tube(26) + ell(150, 34, 6, 13, C.demoBodyTop) + ell(150, 34, 3.6, 8, C.pale) : path(SPINE, TEAL, 2.6) + circ(34, 104, 15, INK, 1.8, TEAL, 'fill-opacity=".3"') + circ(34, 104, 9, INK, 1.8, C.pale)) },
  "loft-sweep/groove": { at: [56, 66], draw: (p) => face([[24, 96], [58, 34], [196, 34], [162, 96]], C.demoBodyTop) + face([[24, 96], [162, 96], [162, 116], [24, 116]]) + face([[162, 96], [196, 34], [196, 54], [162, 116]]) + (p > 0.5 ? tube(14, "M48 74H96C128 74 122 52 160 52").replace(C.demoBody, C.pale) : path("M48 74H96C128 74 122 52 160 52", TEAL, 2.6) + circ(48, 70, 9, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "loft-sweep/again-sweep": { at: [184, 34], draw: (p) => `<g transform="translate(0 ${r1(-26 * p)})">${tube(18)}</g>` + path(SPINE, TEAL, 2, "none", 'stroke-dasharray="6 4"') + icon("pencil", 184, 34, TEAL) },
  // scale
  "scale/grow": { at: [160, 80], to: [190, 80], draw: (p) => box(62 - 14 * p, 64 - 14 * p, 68 + 38 * p, 40 + 12 * p, 20 + 8 * p) + arr([140 + 30 * p, 82], [170 + 30 * p, 82]) + dash([62, 104], [62, 64], [130, 64]) },
  // booleans
  "boolean/add": { at: [96, 66], draw: (p) => (p > 0.5 ? path("M42 46H96V24H172V78H132V108H42Z", ON, 1.6, C.demoBody) : A() + B()) + tag(30, 22, "+", true) },
  "boolean/subtract": { at: [150, 40], draw: (p) => (p > 0.5 ? path("M42 46H96V78H132V108H42Z", ON, 1.6, C.demoBody) + dash([96, 46], [96, 24], [172, 24], [172, 78], [132, 78]) : A() + B() + lit(rect(96, 24, 76, 54))) + tag(30, 22, "−", true) },
  "boolean/intersect": { at: [112, 62], draw: (p) => (p > 0.5 ? dash([42, 46], [132, 46], [132, 108], [42, 108], [42, 46]) + dash([96, 24], [172, 24], [172, 78], [96, 78], [96, 24]) + face(OVER, C.demoBodyTop) + lit(OVER) : A() + B() + lit(OVER)) },
  "boolean/parts": { at: [150, 40], draw: (p) => A() + B() + face(OVER, C.demoBody) + path(d(OVER, true), ON, 1.4) + tag(62, 80, "A", true) + until(p, tag(150, 40, "B", true)) + tag(114, 62, "C", true) + when(p, path(d([[132, 46], [172, 46], [172, 24], [96, 24], [96, 46]], true), INK, 1.4, C.pale, 'stroke-dasharray="4 3"')) },
  // fasteners
  "fasteners/hole": BLOCK((p) => (p > 0.5 ? [[82, 50], [132, 50]].map(([x, y]) => ell(x!, y!, 14, 5.5, C.pale) + ell(x!, y! + 2, 6, 2.6, C.demoBody)).join("") + dash([82, 52], [82, 96]) + dash([132, 52], [132, 96]) : lit(top(46, 58, 110, 28))) + icon("fastener", 186, 30, TEAL), [108, 50]),
  "fasteners/screw": { at: [146, 34], draw: (p) => box(36, 78, 90, 32, 24) + ell(92, 71, 13, 5, C.pale) + `<g transform="translate(${r1(mix(150, 92, p))} ${r1(mix(26, 62, p))})">${path("M-12 0V-12H12V0Z", ON, 1.4, C.demoBodyTop)}${path("M-5 0V30H5V0 M-5 6l10 4 M-5 14l10 4 M-5 22l10 4", ON, 1.4, C.demoBody)}</g>` },
  // fillet and chamfer
  "fillet/fillet": edgePic((p) => 30 * p, false, (p) => until(p, arr([164, 36], [188, 16]))),
  "fillet/chamfer": edgePic((p) => 30, (p) => p > 0.5, (p) => arr([174, 26], [152, 48]) + until(p, dash([130, 40], [160, 40], [160, 70]))),
  "fillet/icon": { at: [178, 46], draw: (p) => rounded(36, 44, 100, 66, 30, p > 0.5) + tag(180, 24, written("6"), true) + circ(180, 50, 12, TEAL, 2, C.paper) + icon("edge", 180, 50, TEAL) },
  "fillet/type": { at: [160, 40], draw: (p) => rounded(36, 40, 112, 70, 30 * p, false) + tag(180, 30, p > 0.5 ? written("8") : "0", true) + until(p, dot(148, 40, true)) },
  "fillet/minus": { at: [160, 40], draw: (p) => rounded(36, 40, 112, 70, 30 * p, true) + tag(180, 30, p > 0.5 ? written("−6") : "−", true) + until(p, dot(148, 40, true)) },
  "fillet/edges": { at: [102, 58], draw: (p) => box(46, 58, 110, 50, 28) + (p > 0.5 ? path("M46 68Q46 58 58 58H146Q156 58 156 70V108 M156 62L184 45", TEAL, 4) : hl([46, 58], [156, 58]) + hl([156, 58], [184, 41]) + hl([156, 58], [156, 108])) + tag(30, 26, written("3"), true) },
  "fillet/face": BLOCK((p) => (p > 0.5 ? path("M54 58Q48 54 56 52L70 44Q74 41 80 41H176Q188 42 180 46L162 56Q158 58 150 58Z", TEAL, 4) : lit(top(46, 58, 110, 28))), [110, 50]),
  "fillet/tangent": { at: [96, 66], draw: (p) => path("M40 66A22 22 0 0 0 62 88H150A22 22 0 0 0 150 44H62A22 22 0 0 0 40 66V86A22 22 0 0 0 62 108H150A22 22 0 0 0 172 86V66", ON, 1.5, C.demoBody) + path("M62 44H150A22 22 0 0 1 150 88H62A22 22 0 0 1 62 44Z", p > 0.5 ? TEAL : ON, p > 0.5 ? 6 : 1.5, C.demoBodyTop) + until(p, hl([62, 88], [150, 88])) },
  "fillet/rim": { at: [146, 40], draw: (p) => cyl(108, 112, 46, 72) + (p > 0.5 ? ell(108, 42, 43, 14, "none", TEAL, 7) : ell(108, 40, 46, 15.6, "none", TEAL, 3)) },
  "fillet/inside": { at: [110, 66], draw: (p) => face([[34, 30], [110, 30], [110, 82], [190, 82], [190, 114], [34, 114]]) + (p > 0.5 ? face([[110, 56], [110, 82], [136, 82]]) + path("M110 56Q110 82 136 82", TEAL, 4) : dot(110, 82, true)) },
  "fillet/hole": { at: [134, 50], draw: (p) => box(36, 62, 120, 40, 34) + ell(113, 52, 30, 10, C.pale) + when(p, ell(113, 52, 36, 13, "none", TEAL, 5)) + until(p, ell(113, 52, 30, 10, "none", TEAL, 3)) },
  "fillet/variable": { at: [180, 40], draw: (p) => box(36, 58, 120, 50, 30) + (p > 0.5 ? lit([[36, 58], [156, 50], [156, 80], [36, 63]]) : hl([36, 58], [156, 58])) + tag(36, 30, written("3"), p > 0.5) + tag(178, 90, written("12"), p > 0.5) },
  "fillet/varchamfer": { at: [180, 40], draw: (p) => box(36, 46, 120, 62, 30) + (p > 0.5 ? face([[36, 46], [156, 46], [156, 84], [36, 58]], C.pale) + path("M36 58L156 84", TEAL, 3) : hl([36, 46], [156, 46])) + icon("edge", 196, 30, TEAL) },
  "fillet/varrim": { at: [176, 40], draw: (p) => box(36, 62, 120, 40, 34) + ell(113, 52, 30, 10, C.pale) + (p > 0.5 ? path("M74 52C74 34 152 42 150 52C152 72 74 62 74 52Z M83 52a30 10 0 1 0 60 0a30 10 0 1 0 -60 0Z", TEAL, 1.6, TEAL, 'fill-rule="evenodd" fill-opacity=".45"') : ell(113, 52, 30, 10, "none", TEAL, 3)) + tag(184, 90, written("6"), p > 0.5) },
  "fillet/two": { at: [130, 40], to: [110, 40], draw: (p) => path(`M36 40H${r1(160 - 46 * p - 6)}L160 ${r1(40 + 22 * p + 6)}V112H36Z`, ON, 1.5, C.demoBody) + hl([154 - 46 * p, 40], [160, 46 + 22 * p]) + arr([160, 26], [112, 26], INK) + tag(134, 16, "12") + tag(188, 56, written("6")) },
  "fillet/size": { at: [146, 52], draw: (p) => rounded(36, 40, 120, 70, mix(20, 46, p), false) + tag(180, 30, p > 0.5 ? written("10") : written("6"), true) },
  "fillet/resize": { at: [146, 48], to: [176, 24], draw: (p) => rounded(36, 40, 120, 70, mix(18, 46, p), false) + arr([147 + 14 * p, 47 - 12 * p], [166 + 14 * p, 28 - 12 * p]) },
  "fillet/turn": { at: [180, 40], draw: (p) => rounded(36, 40, 120, 70, 34, p > 0.5) + tag(180, 40, p > 0.5 ? "⌐" : "◜", true) + icon("edge", 180, 68, TEAL) },
  "fillet/history": { at: [26, 26], draw: (p) => rounded(96, 40, 96, 70, p > 0.5 ? 16 : 32, false) + circ(26, 26, 14, TEAL, 2, C.paper) + icon("history", 26, 26) + when(p, `<rect x="10" y="46" width="70" height="56" rx="8" fill="${C.paper}"/>` + icon("edge", 26, 62) + icon("pencil", 58, 62, TEAL) + txt(42, 90, written("3"), 13)) },
  "fillet/remove": { at: [160, 46], draw: (p) => rounded(36, 40, 124, 70, 32 * (1 - p), false) + tag(186, 30, "0", true) },
  "fillet/even": { at: [156, 100], draw: (p) => box(46, 58, 110, 50, 28) + face([[66, 54], [82, 45], [164, 45], [148, 54]], C.pale) + (p > 0.5 ? hl([156, 66], [156, 108]) + path("M156 70Q156 58 172 49", TEAL, 4) + path("M66 54L82 45H164", INK, 2.4) : hl([156, 58], [156, 108])) + icon("hollow", 30, 26, TEAL) },
  // gears
  "gear-spur/spur": made(gear(110, 66, 48, 16)),
  "gear-ring/ring": made(ringGear(110, 66, 44, 22), [110, 100]),
  "gear-ring/rack": made(rack(36, 58, 150, 9)),
  "gear-mesh/gear": { at: [80, 66], draw: (p) => gear(80, 66, 40, 14) + fade(p, gear(147, 66, 31, 11, true, 0.25, 6, 0.28)) },
  "gear-mesh/ring": { at: [110, 66], draw: (p) => fade(p, ringGear(110, 66, 50, 26, true)) + gear(128, 66, 30, 10) },
  "gear-mesh/rack": { at: [110, 50], draw: (p) => gear(110, 52, 42, 14) + fade(p, rack(34, 90, 154, 9, true)) },
  "gear-spur/edit": { at: [182, 30], draw: (p) => gear(98, 66, 52, p > 0.5 ? 30 : 14, false, 0.25, p > 0.5 ? 5 : 8) + tag(182, 30, p > 0.5 ? "30" : "20", true) },
  "gear-spur/helix": { at: [182, 30], draw: (p) => ell(52, 66, 14, 46, C.demoBodyTop) + path("M52 20H156C176 20 176 112 156 112H52", ON, 1.4, C.demoBody) + ell(52, 66, 14, 46, C.demoBodyTop) + [24, 42, 62, 84, 104].map((y) => path(`M62 ${y}L170 ${r1(y - 20 * p)}`, ON, 1.6)).join("") + tag(188, 110, "15°", p > 0.5) },
  "gear-planetary/set": made(ringGear(110, 66, 50, 28) + gear(110, 66, 19, 9, false, 0.25, 4) + [0, 1, 2].map((i) => { const a = (i * 2 * Math.PI) / 3 - Math.PI / 2; return gear(110 + 32 * Math.cos(a), 66 + 32 * Math.sin(a), 16, 8, false, 0.25, 4); }).join("")),
  "gear-planetary/edit": { at: [184, 30], draw: (p) => ringGear(100, 66, 50, 28) + gear(100, 66, 19, 9, false, 0.25, 4) + Array.from({ length: p > 0.5 ? 4 : 3 }, (_, i) => { const a = (i * 2 * Math.PI) / (p > 0.5 ? 4 : 3) - Math.PI / 2; return gear(100 + 32 * Math.cos(a), 66 + 32 * Math.sin(a), 15, 8, true, 0.25, 4); }).join("") + tag(184, 30, p > 0.5 ? "4" : "3", true) },
  "gear-bevel/bevel": made(bevel(110, 102, 0)),
  "gear-bevel/spiral": made(bevel(110, 102, 22)),
  "gear-bevel/hypoid": made(bevel(92, 100, 20) + shaft(112, 112, 74, 7) + dash([92, 10], [92, 100])),
  "gear-bevel/crown": made(cyl(110, 106, 54, 16) + path(teeth(110, 82, 50, 38, 14, 0.3).replace(/(\d+(\.\d+)?) (\d+(\.\d+)?)/g, (_, x, _a, y) => `${x} ${r1(82 + (Number(y) - 82) * 0.36)}`), ON, 1.4, C.demoBodyTop) + ell(110, 82, 28, 10, C.pale)),
  "gear-bevel/face": made(circ(110, 66, 52, ON, 1.4, C.demoBody) + Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12; return path(d([[110 + 32 * Math.cos(a), 66 + 32 * Math.sin(a)], [110 + 49 * Math.cos(a), 66 + 49 * Math.sin(a)]]), ON, 3); }).join("") + circ(110, 66, 11, ON, 1.4, C.pale)),
  "gear-worm/worm": made(shaft(24, 66, 36, 12) + shaft(160, 66, 30, 12) + path("M60 44H160V88H60Z", ON, 1.4, C.demoBody) + [66, 84, 102, 120, 138].map((x) => path(`M${x} 40L${x + 18} 92`, ON, 5) + path(`M${x} 40L${x + 18} 92`, C.demoBodyTop, 2.4)).join("")),
  "gear-worm/wheel": made(gear(110, 56, 46, 22, false, 0.3, 5, 0.1) + path("M50 100H172V120H50Z", ON, 1.4, C.demoBody) + [62, 82, 102, 122, 142].map((x) => path(`M${x} 100L${x + 10} 120`, ON, 3)).join(""), [110, 56]),
  "gear-clock/clock": made(gear(110, 66, 50, 24, false, 0, 10, 0, true) + path("M110 66V40 M110 66L128 76", ON, 2.4)),
  "gear-clock/clockring": made(path(`M52 66a58 58 0 1 0 116 0a58 58 0 1 0 -116 0Z ${teeth(110, 66, 50, 39, 26, 0, 0, true)}`, ON, 1.4, C.demoBody, 'fill-rule="evenodd"'), [110, 108]),
  "gear-clock/clockrack": made(rack(36, 58, 150, 11, false, true)),
  "gear-pulley/gt2": made(circ(110, 66, 54, ON, 1.4, C.demoBodyTop) + gear(110, 66, 46, 30, false, 0.4, 4, 0, true) + txt(110, 100, "GT2", 12, ON)),
  "gear-pulley/gt3": made(circ(110, 66, 54, ON, 1.4, C.demoBodyTop) + gear(110, 66, 46, 20, false, 0.3, 6, 0, true) + txt(110, 98, "GT3", 12, ON)),
  "gear-pulley/htd5": made(gear(110, 66, 50, 14, false, 0.3, 9, 0, true) + txt(110, 100, "5M", 13, ON)),
  "gear-pulley/htd8": made(gear(110, 66, 54, 9, false, 0.35, 14, 0, true) + txt(110, 98, "8M", 14, ON)),
  "gear-pulley/sprocket": made(gear(110, 66, 54, 14, false, 0.08, 12) + balls(110, 66, 26, 5, 6) + txt(110, 100, "ANSI", 10, ON)),
  "gear-pulley/iso": made(gear(110, 66, 54, 11, false, 0.2, 13, 0.2) + balls(110, 66, 24, 3, 9) + txt(110, 102, "ISO", 11, ON)),
  "gear-pulley/belt": { at: [70, 66], draw: (p) => gear(70, 66, 38, 24, false, 0.4, 4, 0, true) + fade(p, gear(164, 66, 24, 15, true, 0.4, 4, 0, true) + path("M70 26L164 40 M70 106L164 92", TEAL, 3.4)) },
  // models
  "drives/gearbox": made(box(46, 46, 110, 62, 26) + shaft(20, 66, 26) + shaft(180, 82, 24) + path(d(rect(58, 56, 86, 42), true), ON, 1.2, C.pale) + gear(82, 77, 20, 10, false, 0.25, 4) + gear(116, 77, 16, 8, false, 0.25, 4)),
  "drives/differential": made(shaft(18, 66, 60) + shaft(142, 66, 60) + shaft(100, 22, 20, 6) + circ(110, 66, 38, ON, 1.4, C.demoBody) + path(teeth(84, 66, 16, 11, 9), ON, 1.4, C.demoBodyTop) + path(teeth(136, 66, 16, 11, 9), ON, 1.4, C.demoBodyTop) + path(teeth(110, 44, 11, 7, 8), ON, 1.4, C.demoBodyTop)),
  "drives/cycloidal": made(annulus(110, 66, 56, 48) + balls(110, 66, 48, 12, 5) + path(teeth(115, 66, 40, 32, 11, 0.1, 0, true), ON, 1.4, C.demoBodyTop) + balls(115, 66, 18, 6, 5) + circ(115, 66, 6, ON, 1.4, C.pale)),
  "engine/engine": made(box(46, 62, 110, 44, 22) + [58, 94, 130].map((x) => cyl(x + 6, 54, 14, 26)).join("") + shaft(178, 88, 22)),
  "engine/piston": made(cyl(110, 108, 40, 66) + ell(110, 56, 40, 13.6) + ell(110, 64, 40, 13.6) + circ(110, 88, 10, ON, 1.6, C.pale)),
  "engine/rod": made(path("M62 36L150 82L140 100L52 54Z", ON, 1.4, C.demoBody) + annulus(58, 44, 20, 10) + annulus(150, 92, 28, 16)),
  "bearing/ball": made(annulus(110, 66, 56, 42) + annulus(110, 66, 26, 14) + balls(110, 66, 34, 9, 8)),
  "wheels/wheel": made(wheelBody(110, 66, 54)),
  "wheels/spokes": { at: [110, 40], draw: (p) => (p > 0.5 ? wheelBody(110, 66, 54) : circ(110, 66, 54, ON, 1.4, C.demoBody) + circ(110, 40, 6, TEAL, 2.4)) },
  "keys/hole": { at: [110, 40], draw: (p) => circ(110, 66, 54, ON, 1.4, C.demoBody) + when(p, keyedHole(110, 68, 22)) + until(p, circ(110, 66, 22, TEAL, 2, "none", 'stroke-dasharray="4 3"')) },
  "keys/shaft": made(path("M30 48H176V86H30Z", ON, 1.4, C.demoBody) + ell(176, 67, 9, 19, C.demoBodyTop) + path("M84 48H150V58H84Z", ON, 1.4, C.pale)),
  "keys/toshaft": { at: [66, 66], draw: (p) => annulus(68, 66, 44, 0) + keyedHole(68, 68, 18) + fade(p, keyedShaft(156, 68, 18) + arr([134, 68], [96, 68])) },
  "keys/tobore": { at: [156, 68], draw: (p) => keyedShaft(150, 70, 22) + fade(p, annulus(62, 66, 44, 0) + keyedHole(62, 70, 22) + arr([124, 70], [92, 70])) },
  "keys/key": { at: [86, 46], draw: (p) => annulus(82, 70, 46, 0) + keyedHole(82, 72, 20) + keyedShaft(82, 72, 19).replace(/<path[^>]*\/>$/, "") + fade(p, face(rect(mix(176, 78, p), mix(20, 46, p), 9, 16), C.demoBodyTop) + lit(rect(mix(176, 78, p), mix(20, 46, p), 9, 16))) },
  // move
  "move/move": { at: [144, 76], to: [176, 76], draw: (p) => box(52 + 36 * p, 62, 60, 40, 20) + dash([52, 102], [52, 62], [112, 62]) + arr([122 + 36 * p, 76], [152 + 36 * p, 76]) },
  "move/rotate": { at: [164, 40], to: [166, 82], draw: (p) => `<g transform="rotate(${r1(32 * p)} 104 74)">${box(68, 62, 62, 34, 18)}</g>` + path("M150 30A64 64 0 0 1 170 90", TEAL, 2.6) + arr([168, 82], [170, 92]) },
  "move/edge": { at: [160, 58], to: [190, 58], draw: (p) => face([[46, 58], [156 + 28 * p, 58], [156, 108], [46, 108]]) + face([[156 + 28 * p, 58], [184 + 28 * p, 41], [184, 91], [156, 108]]) + face([[46, 58], [74, 41], [184 + 28 * p, 41], [156 + 28 * p, 58]], C.demoBodyTop) + hl([156 + 28 * p, 58], [184 + 28 * p, 41]) + arr([172 + 28 * p, 50], [196 + 28 * p, 50]) },
  "assemble/align": { at: [52, 72], draw: (p) => tallBox(126, p <= 0.5) + `<g transform="translate(${r1(96 * p)} ${r1(-58 * p)})">${lowBox(34, p <= 0.5)}</g>` + icon("align", 30, 28, TEAL) },
  "assemble/mates": { at: [50, 44], draw: (p) => lowBox() + tallBox() + dash([60, 68], [148, 44]) + icon("parallel", 100, 46, TEAL) + when(p, `<rect x="24" y="10" width="126" height="26" rx="8" fill="${C.paper}" stroke="${TEAL}"/>` + icon("parallel", 40, 23) + txt(92, 27, "1 — 2", 11) + icon("cross", 136, 23)) },
  "assemble/glue": { at: [52, 70], draw: (p) => box(mix(36, 74, p), 68, 52, 42, 18) + box(mix(132, 126, p), 52, 46, 58, 18) + when(p, path("M126 68V110", C.amber, 6)) + icon("glue", 40, 28, TEAL) },
  "assemble/unglue": { at: [96, 90], draw: (p) => box(mix(74, 34, p), 68, 52, 42, 18) + box(mix(126, 138, p), 52, 46, 58, 18) + until(p, path("M126 68V110", C.amber, 6)) + icon("unglue", 40, 28, TEAL) },
  "joints/pivot": { at: [128, 80], draw: (p) => cyl(108, 108, 38, 56) + fade(p, dash([108, 10], [108, 122]) + turnArrow(108, 28)) + icon("pivot", 36, 30, TEAL) },
  "joints/play": { at: [128, 80], draw: (p) => cyl(108, 108, 38, 56) + dash([108, 10], [108, 122]) + `<g transform="translate(108 52) scale(1 0.34) rotate(${r1(250 * p)})">${path("M0 0L34 0", TEAL, 7)}</g>` + turnArrow(108, 24) + path("M180 26l18 11l-18 11Z", TEAL, 2, TEAL) },
  "joints/stop": { at: [128, 80], draw: (p) => cyl(108, 108, 38, 56) + fade(1 - p, dash([108, 10], [108, 122]) + turnArrow(108, 28)) + when(p, path("M174 26h18v18h-18Z", TEAL, 2, TEAL)) + icon("pivot", 36, 30, TEAL) },
  "joints/link": { at: [66, 66], draw: (p) => `<g transform="rotate(${r1(20 * p)} 68 68)">${wheelBody(68, 68, 38)}</g><g transform="rotate(${r1(-32 * p)} 156 68)">${wheelBody(156, 68, 26)}</g>` + fade(p, path("M68 30C96 8 138 14 156 42", TEAL, 2.6, "none", 'stroke-dasharray="6 4"')) },
  // copy, mirror and repeat
  "copy/copy": { at: [66, 70], draw: (p) => box(36, 68, 52, 38, 18) + fade(p, box(128, 46, 52, 38, 18)) + icon("copy", 36, 28, TEAL) + icon("paste", 62, 28, p > 0.5 ? TEAL : INK) },
  "copy/mirror": { at: [66, 74], draw: (p) => face([[30, 106], [30, 56], [56, 56], [92, 106]]) + path("M110 14V122", TEAL, 2.4, "none", 'stroke-dasharray="6 4"') + fade(p, face([[190, 106], [190, 56], [164, 56], [128, 106]], C.demoBodyTop)) },
  "repeat/line": { at: [42, 80], draw: (p) => [0, 1, 2, 3].map((i) => (i === 0 ? box(20, 68, 28, 28, 12) : fade(p, box(20 + i * 44, 68, 28, 28, 12)))).join("") + arr([28, 112], [180, 112]) },
  "repeat/round": { at: [110, 24], draw: (p) => dashCirc(110, 70, 42) + [0, 1, 2].map((i) => { const a = (i * 2 * Math.PI) / 3 - Math.PI / 2, s = face(rect(110 + 42 * Math.cos(a) - 13, 70 + 42 * Math.sin(a) - 13, 26, 26)); return i === 0 ? s : fade(p, s); }).join("") + dot(110, 70) + tag(184, 40, "3", true) },
  "repeat/path": { at: [40, 90], draw: (p) => path("M40 100C70 30 130 130 184 44", TEAL, 2.4) + [[40, 100], [78, 74], [138, 86], [184, 44]].map(([x, y], i) => { const s = face(rect(x! - 10, y! - 10, 20, 20)); return i === 0 ? s : fade(p, s); }).join("") },
  "repeat/independent": { at: [148, 76], draw: (p) => box(36, 70, 40, 34, 14) + box(130, 70 - 22 * p, 40, 34 + 22 * p, 14) + (p > 0.5 ? path("M92 72l10 14 M108 72l-10 14", C.amber, 2.6) : path("M82 80h40", TEAL, 3, "none", 'stroke-dasharray="7 4"')) },
  // ---- the fuller chapters (`in_3251`) ----
  // constraints
  "straight/levelpoints": { at: [56, 92], draw: (p) => { const y = mix(46, 92, p); return dot(56, 92, true) + dot(164, y, true) + when(p, dash([56, 92], [164, 92])) + icon("horizontal", 110, 40, TEAL); } },
  "straight/uprightpoints": { at: [70, 40], draw: (p) => dot(70, 34, true) + dot(mix(154, 70, p), 104, true) + when(p, dash([70, 34], [70, 104])) + icon("vertical", 110, 70, TEAL) },
  "straight/more": { at: [110, 50], draw: (p) => { const k = 14 * (1 - p); return ln([46, 30 + k], [46, 104]) + ln([46, 104], [174, 104 - k]) + ln([174, 104 - k], [174, 30]) + icon("vertical", 66, 62, TEAL) + icon("horizontal", 110, 86, TEAL) + tag(112, 40, "…", true); } },
  "join/online": { at: [110, 34], draw: (p) => ln([34, 100], [186, 46]) + dot(110, mix(30, 73, p), true) + when(p, dash([110, 73], [110, 30])) },
  "join/oncircle": { at: [168, 30], draw: (p) => circ(96, 72, 40) + dot(mix(176, 131, p), mix(24, 52, p), true) },
  "join/tangentcircles": { at: [160, 66], draw: (p) => circ(72, 68, 36) + circ(mix(166, 132, p), 68, 24) + when(p, dot(108, 68, true) + icon("tangent", 110, 16, TEAL)) },
  "join/faces": { at: [66, 70], draw: (p) => box(mix(24, 66, p), 62, 48, 46, 18) + box(132, 50, 48, 58, 18) + until(p, lit(side(24, 62, 48, 46, 18))) + icon("parallel", 40, 24, TEAL) + when(p, path("M126 60V104", C.amber, 4)) },
  "join/axes": { at: [66, 66], draw: (p) => cyl(mix(56, 110, p), 112, 22, 40) + cyl(mix(156, 110, p), 60, 14, 30) + fade(p, dash([110, 6], [110, 124])) + icon("concentric", 34, 30, TEAL) },
  // sizes and dimensions
  "sizes/length": { at: [110, 76], draw: (p) => ln([34, 76], [mix(150, 184, p), 76]) + corners([[34, 76], [mix(150, 184, p), 76]]) + num(96, 46, p > 0.5 ? written("40") : written("31")) },
  "sizes/diameter": { at: [136, 40], draw: (p) => circ(90, 66, mix(46, 34, p)) + dash([90 - mix(46, 34, p), 66], [90 + mix(46, 34, p), 66]) + tag(172, 36, p > 0.5 ? `Ø ${written("24")}` : `Ø ${written("33")}`, p > 0.5) },
  "sizes/radius": { at: [110, 40], draw: (p) => bez("M46 92Q110 -10 174 92") + corners([[46, 92], [174, 92]]) + arr([110, 112], [80, 56]) + tag(146, 100, p > 0.5 ? `R ${written("24")}` : `R ${written("25")}`, p > 0.5) },
  "sizes/between": { at: [52, 96], draw: (p) => dot(52, 96, true) + dot(164, 36, true) + fade(p, dash([52, 96], [52, 36], [164, 36]) + arr([40, 66], [40, 36], INK) + arr([40, 66], [40, 96], INK) + tag(24, 66, written("30"), true)) },
  "sizes/toline": { at: [150, 36], draw: (p) => ln([34, 102], [186, 102]) + dot(120, mix(30, 54, p), true) + fade(p, dash([120, 54], [120, 102]) + path("M120 90h12v12", INK, 1.4) + tag(148, 78, written("30"), true)) },
  "sizes/tool": { at: [110, 80], draw: (p) => ln([44, 80], [176, 80]) + corners([[44, 80], [176, 80]]) + fade(p, dash([44, 76], [44, 40]) + dash([176, 76], [176, 40]) + arr([110, 46], [46, 46], INK) + arr([110, 46], [174, 46], INK) + tag(110, 46, written("56"), true)) + icon("dimension", 30, 112, TEAL) },
  "sizes/lock": { at: [146, 100], draw: (p) => ln([44, 68], [176, 68]) + corners([[44, 68], [176, 68]]) + num(96, 100, written("56"), p <= 0.5) },
  "sizes/retype": { at: [104, 104], draw: (p) => ln([30, 62], [190, 62]) + corners([[30, 62], [190, 62]]) + tag(104, 100, p > 0.5 ? written("50.8") : "2in", true) },
  "sizes/formula": { at: [104, 104], draw: (p) => ln([mix(36, 56, p), 62], [mix(184, 164, p), 62]) + corners([[mix(36, 56, p), 62], [mix(184, 164, p), 62]]) + tag(104, 100, p > 0.5 ? "width/2" : written("40"), true) + tag(150, 24, "width = 40") },
  "sizes/equalcircles": { at: [156, 66], draw: (p) => circ(64, 66, 38) + circ(160, 66, mix(20, 38, p)) + when(p, icon("equal", 112, 20, TEAL)) },
  "fixcollide/remove": { at: [110, 40], draw: (p) => ln([46, 74], [174, 74]) + corners([[46, 74], [174, 74]]) + icon("horizontal", 110, 40, TEAL) + when(p, icon("cross", 132, 40)) },
  "fixcollide/clash": { at: [160, 40], draw: (p) => ln([40, 96], [170, 96]) + ln([40, 96], [mix(96, 130, p), 34]) + tag(108, 114, written("40"), true) + tag(56, 56, p > 0.5 ? written("40") : written("30"), true) + until(p, path("M164 30l12 16 M176 30l-12 16", C.amber, 3)) },
  "fixcollide/restore": { at: [184, 40], draw: (p) => ln([40, 90], [160, mix(62, 90, p)]) + corners([[40, 90], [160, mix(62, 90, p)]]) + tag(184, 40, p > 0.5 ? "✓" : "!", true) + icon("horizontal", 100, 112, p > 0.5 ? TEAL : C.amber) },
  "fixcollide/all": { at: [184, 30], draw: (p) => closed(rect(40, 40, 110, 64)) + fade(p, icon("horizontal", 95, 26, TEAL) + icon("horizontal", 95, 118, TEAL) + icon("vertical", 24, 72, TEAL) + icon("vertical", 166, 72, TEAL)) + icon("history", 188, 26) },
  "fixcollide/fixbody": { at: [110, 66], draw: (p) => box(56, 58, 90, 46, 26) + fade(p, path("M40 112h136 M48 120l8-8 M80 120l8-8 M112 120l8-8 M144 120l8-8", TEAL, 2.4) + icon("fixed", 30, 30, TEAL)) + until(p, icon("unlock", 30, 30, INK)) },
  // push pull
  "push-pull/through": { at: [108, 40], to: [108, 116], draw: (p) => (p > 0.5 ? floor(110, 104, 58, true) : box(52, 46, 100, 62, 24) + lit(top(52, 46, 100, 24))) + arr([114, mix(12, 80, p)], [114, mix(36, 110, p)]) },
  "push-pull/type": { at: [108, 62], draw: (p) => box(52, mix(72, 44, p), 100, mix(34, 62, p), 24) + lit(top(52, mix(72, 44, p), 100, 24)) + tag(186, 40, written("30"), p > 0.5) },
  "push-pull/minus": { at: [108, 50], draw: (p) => box(52, mix(50, 70, p), 100, mix(56, 36, p), 24) + lit(top(52, mix(50, 70, p), 100, 24)) + when(p, dash([52, 50], [152, 50])) + tag(186, 40, written("−5"), p > 0.5) },
  "push-pull/faces": { at: [108, 44], draw: (p) => box(52, 62 - 18 * p, 90 + 16 * p, 44 + 18 * p, 24) + lit(top(52, 62 - 18 * p, 90 + 16 * p, 24)) + lit(side(52, 62 - 18 * p, 90 + 16 * p, 44 + 18 * p, 24)) + arr([100, 50 - 18 * p], [100, 24 - 18 * p]) + arr([168 + 16 * p, 70], [192 + 16 * p, 70]) },
  "push-pull/both": { at: [110, 66], to: [110, 30], draw: (p) => cyl(110, 66 + 38 * p, 38, Math.max(0.1, 76 * p)) + until(p, floor(110, 66, 38, true)) + arr([110, 62 - 38 * p], [110, 38 - 38 * p]) + arr([110, 70 + 38 * p], [110, 94 + 30 * p]) },
  "push-pull/cut": { at: [110, 52], to: [110, 84], draw: (p) => box(46, 62, 110, 46, 30) + (p > 0.5 ? ell(116, 52, 22, 7.5, C.pale) + ell(116, 56, 20, 6, C.demoBody) : ell(116, 52, 22, 7.5, TEAL, TEAL, 2, 'fill-opacity=".4"')) + arr([116, mix(20, 34, p)], [116, mix(42, 62, p)]) },
  "push-pull/band": { at: [110, 100], to: [110, 58], draw: (p) => (p > 0.05 ? cyl(110, 102, 46, 50 * p) + ell(110, 102 - 50 * p, 23, 7.8, C.pale) : floor(110, 98, 46, true) + floor(110, 98, 23)) + arr([174, 92], [174, 52]) },
  "push-pull/sketches": { at: [70, 100], to: [70, 60], draw: (p) => (p > 0.05 ? cyl(68, 104, 32, 48 * p) + cyl(154, 104, 32, 48 * p) : floor(68, 100, 32, true) + floor(154, 100, 32, true)) + arr([111, 90], [111, 46]) },
  "push-pull/diameter": { at: [134, 70], to: [170, 70], draw: (p) => cyl(96, 110, mix(30, 50, p), 62) + arr([96 + mix(30, 50, p) + 4, 74], [96 + mix(30, 50, p) + 30, 74]) },
  "push-pull/hole": { at: [110, 52], draw: (p) => box(36, 66, 126, 38, 34) + ell(116, 55, mix(18, 34, p), mix(6, 11.5, p), C.pale, TEAL, 2.4) + tag(190, 100, written("30"), p > 0.5) },
  "push-pull/flush": { at: [150, 66], to: [150, 40], draw: (p) => box(30, 40, 52, 68, 18) + box(118, mix(78, 40, p), 52, mix(30, 68, p), 18) + lit(top(118, mix(78, 40, p), 52, 18)) + when(p, dash([30, 40], [200, 40])) + arr([150, mix(62, 24, p)], [150, mix(44, 6, p)]) },
  "push-pull/unlock": { at: [190, 60], draw: (p) => box(46, mix(62, 46, p), 100, mix(42, 58, p), 24) + lit(top(46, mix(62, 46, p), 100, 24)) + num(184, 100, written("20"), p <= 0.5) },
  "push-pull/later": { at: [184, 34], draw: (p) => box(52, mix(72, 40, p), 90, mix(36, 68, p), 24) + icon("pencil", 184, 34, TEAL) + tag(182, 62, p > 0.5 ? written("35") : written("20"), true) },
  // scale
  "scale/factor": { at: [150, 80], draw: (p) => box(mix(66, 52, p), mix(68, 52, p), mix(60, 90, p), mix(36, 54, p), mix(20, 30, p)) + tag(188, 110, "× 1.5", p > 0.5) },
  "scale/size": { at: [110, 116], draw: (p) => box(mix(72, 46, p), mix(66, 52, p), mix(60, 102, p), mix(30, 46, p), 22) + tag(100, 116, p > 0.5 ? written("45") : written("30"), true) },
  "scale/axis": { at: [154, 82], to: [190, 82], draw: (p) => box(46, 62, mix(64, 104, p), 44, 20) + arr([mix(124, 164, p), 90], [mix(150, 190, p), 90]) },
  "scale/two": { at: [154, 82], to: [182, 82], draw: (p) => box(40, 70, mix(62, 96, p), 36, mix(16, 46, p)) + arr([mix(120, 158, p), 96], [mix(144, 182, p), 96]) + arr([mix(122, 150, p), mix(56, 36, p)], [mix(140, 168, p), mix(45, 25, p)]) },
  "scale/axissize": { at: [110, 116], draw: (p) => box(46, 58, mix(60, 112, p), 42, 24) + tag(96, 116, p > 0.5 ? written("50") : written("30"), true) + arr([152, 100], [190, 100]) },
  "scale/point": { at: [164, 40], to: [186, 24], draw: (p) => box(40, mix(68, 46, p), mix(70, 108, p), mix(40, 62, p), mix(20, 30, p)) + dot(40, 108, true) + arr([150, 36], [180, 16]) },
  "scale/bodies": { at: [150, 80], to: [176, 80], draw: (p) => box(mix(52, 24, p), mix(74, 64, p), mix(46, 62, p), mix(32, 42, p), 16) + cyl(mix(136, 160, p), 106, mix(18, 24, p), mix(42, 56, p)) },
  "scale/sketch": { at: [142, 66], to: [176, 66], draw: (p) => dashCirc(100, 66, 30) + circ(100, 66, mix(30, 52, p), TEAL, 2.4, TEAL, 'fill-opacity=".2"') + arr([mix(134, 156, p), 66], [mix(160, 186, p), 66]) },
  "scale/later": { at: [184, 34], draw: (p) => box(mix(62, 42, p), mix(72, 50, p), mix(56, 96, p), mix(30, 54, p), 22) + icon("pencil", 184, 34, TEAL) + tag(184, 62, p > 0.5 ? "× 2" : "× 1", true) },
  // booleans
  "boolean/some": { at: [96, 66], draw: (p) => (p > 0.5 ? path("M30 56H90V36H146V84H104V112H30Z", ON, 1.6, C.demoBody) : face(rect(30, 56, 74, 56)) + face(rect(90, 36, 56, 48), C.demoBodyTop)) + face(rect(166, 70, 36, 30)) + tag(30, 22, "+", true) },
  "boolean/swap": { at: [70, 90], draw: (p) => (p > 0.5 ? path("M132 46V24H172V78H96V46Z", ON, 1.6, C.demoBodyTop) + dash([96, 46], [42, 46], [42, 108], [132, 108], [132, 78]) : A() + B() + lit(rect(42, 46, 90, 62))) + icon("mirror", 30, 22, TEAL) },
  "boolean/keeptool": { at: [150, 40], draw: (p) => (p > 0.5 ? path("M32 46H86V78H122V108H32Z", ON, 1.6, C.demoBody) + face(rect(118, 20, 76, 54), C.demoBodyTop) : A() + B()) + tag(30, 22, "−", true) + tag(190, 108, "✓", p > 0.5) },
  "boolean/cutters": { at: [70, 30], draw: (p) => face(rect(36, 58, 150, 48)) + (p > 0.5 ? face(rect(62, 58, 30, 26), C.pale) + face(rect(130, 58, 30, 26), C.pale) : face(rect(62, 30, 30, 54), C.demoBodyTop) + face(rect(130, 30, 30, 54), C.demoBodyTop)) },
  "boolean/targets": { at: [110, 40], draw: (p) => face(rect(40, 46, 54, 66)) + face(rect(126, 46, 54, 66)) + (p > 0.5 ? face(rect(40, 66, 54, 20), C.pale) + face(rect(126, 66, 54, 20), C.pale) : face(rect(20, 66, 180, 20), C.demoBodyTop) + lit(rect(20, 66, 180, 20))) },
  "boolean/fuse": { at: [150, 40], draw: (p) => (p > 0.5 ? path("M30 56H90V36H146V84H104V112H30Z", ON, 1.6, C.demoBody) + ell(56, 84, 9, 9, C.pale) : face(rect(30, 56, 74, 56)) + face(rect(90, 36, 56, 48), C.demoBodyTop) + face(rect(46, 30, 20, 66), C.demoBodyTop) + lit(rect(46, 30, 20, 66))) + tag(188, 30, "+ +", p > 0.5) },
  "boolean/split": { at: [150, 40], draw: (p) => (p > 0.5 ? path("M32 46H86V78H122V108H32Z", ON, 1.6, C.demoBody) + face(rect(96, 46, 36, 32), C.demoBodyTop) + face([[104, 14], [180, 14], [180, 68], [142, 68], [142, 36], [104, 36]]) : A() + B() + lit(OVER)) },
  "boolean/takeout": { at: [184, 86], draw: (p) => (p > 0.5 ? path("M42 46H96V78H132V108H42Z", ON, 1.6, C.demoBody) : A() + B()) + face(rect(166, 70, 36, 30)) + until(p, lit(rect(166, 70, 36, 30))) },
  "boolean/askafter": { at: [150, 40], draw: (p) => A() + B() + (p > 0.5 ? lit(rect(96, 24, 76, 54)) + tag(150, 100, "1", true) + tag(56, 90, "2", true) : tag(190, 108, "?", true)) },
  "boolean/edit": { at: [184, 34], draw: (p) => path("M42 46H96V78H132V108H42Z", ON, 1.6, C.demoBody) + (p > 0.5 ? face(rect(96, 24, 76, 54), C.demoBodyTop) : dash([96, 46], [96, 24], [172, 24], [172, 78], [132, 78])) + icon("pencil", 188, 108, TEAL) },
  "boolean/overlapkeep": { at: [150, 40], draw: (p) => (p > 0.5 ? dash([42, 46], [132, 46], [132, 108], [42, 108], [42, 46]) + B() + face(OVER, C.demoBody) + lit(OVER) : A() + B() + lit(OVER)) + tag(190, 108, "✓", p > 0.5) },
  // fasteners: a plate seen from above, its holes (`h`: x, y, radius), a screw head (a cross), a nut (six sides)
  "fasteners/sunk": plate((p) => when(p, [[72, 66], [148, 66]].map(([x, y]) => head(x!, y!, 12) + circ(x!, y!, 17, ON, 1.4)).join("")) + until(p, holes([[72, 66, 8], [148, 66, 8]]))),
  "fasteners/bore": plate((p) => when(p, [[72, 66], [148, 66]].map(([x, y]) => circ(x!, y!, 19, ON, 1.4, C.pale) + circ(x!, y!, 15, TEAL, 3) + head(x!, y!, 10)).join("")) + until(p, holes([[72, 66, 8], [148, 66, 8]]))),
  "fasteners/length": { at: [110, 40], draw: (p) => face(rect(40, 36, 140, 76)) + [78, 142].map((x) => face(rect(x - 13, 30, 26, 8), C.demoBodyTop) + face(rect(x - 6, 38, 12, mix(30, 60, p)), C.demoBodyTop)).join("") + tag(188, 116, written("16"), p > 0.5) },
  "fasteners/tapped": plate((p) => holes([[72, 66, 9], [148, 66, 9]]) + when(p, circ(72, 66, 14, TEAL, 2.4, "none", 'stroke-dasharray="17 5"') + circ(148, 66, 14, TEAL, 2.4, "none", 'stroke-dasharray="17 5"'))),
  "fasteners/drill": { at: [110, 40], draw: (p) => face(rect(40, 34, 140, 34)) + face(rect(40, 68, 140, 40), C.demoBodyTop) + [78, 142].map((x) => face(rect(x - 9, 34, 18, 34), C.pale) + face(rect(x - 6, 68, 12, 40), C.pale) + when(p, path(`M${x - 6} 74l12 5 M${x - 6} 84l12 5 M${x - 6} 94l12 5`, TEAL, 2))).join("") },
  "fasteners/nut": plate((p) => [[72, 66], [148, 66]].map(([x, y]) => closed(poly(x!, y!, 17, 6)) + holes([[x!, y!, 7]]) + when(p, path(d(poly(x!, y!, 17, 6), true), TEAL, 3))).join("")),
  "fasteners/farnut": { at: [110, 40], draw: (p) => face(rect(40, 46, 140, 44)) + [78, 142].map((x) => face(rect(x - 7, 46, 14, 44), C.pale) + when(p, head(x, 38, 9) + path(d(rect(x - 14, 90, 28, 12), true), TEAL, 2.4, C.demoBodyTop))).join("") },
  "fasteners/fit": plate((p) => holes([[72, 66, mix(9, 14, p)], [148, 66, mix(9, 14, p)]]) + tag(110, 66, p > 0.5 ? written("5.5") : written("4.5"), true)),
  "fasteners/thread": plate((p) => holes([[72, 66, mix(8, 13, p)], [148, 66, mix(8, 13, p)]]) + tag(110, 66, p > 0.5 ? "M6" : "M4", true)),
  "fasteners/ownbore": plate((p) => [72, 148].map((x) => circ(x, 66, mix(14, 22, p), TEAL, 2.4, C.demoBodyTop) + holes([[x, 66, 7]])).join("") + tag(110, 24, `Ø ${written("11")}`, p > 0.5)),
  "fasteners/ownsink": plate((p) => [72, 148].map((x) => circ(x, 66, mix(13, 21, p), ON, 1.4, C.pale) + holes([[x, 66, 7]])).join("") + tag(110, 24, "90°", p > 0.5)),
  "fasteners/count": plate((p) => holes(p > 0.5 ? [[60, 66, 6], [93, 66, 6], [127, 66, 6], [160, 66, 6]] : [[72, 66, 6], [148, 66, 6]]) + tag(184, 26, p > 0.5 ? "4" : "2", true)),
  "fasteners/rows": plate((p) => holes(p > 0.5 ? [[66, 50, 7], [154, 50, 7], [66, 84, 7], [154, 84, 7]] : [[66, 66, 7], [154, 66, 7]]) + when(p, dash([44, 50], [44, 84]))),
  "fasteners/ends": plate((p) => holes(p > 0.5 ? [[50, 66, 7], [80, 66, 7], [110, 66, 7]] : [[66, 66, 7], [110, 66, 7], [154, 66, 7]]) + when(p, dash([122, 66], [182, 66]))),
  "fasteners/corners": plate((p) => holes([[mix(52, 74, p), 66, 8], [mix(168, 146, p), 66, 8]]) + arr([36, 66], [mix(42, 62, p), 66]) + arr([184, 66], [mix(178, 158, p), 66])),
  "fasteners/edge": plate((p) => hl([32, 30], [188, 30]) + holes(p > 0.5 ? [[60, 46, 7], [110, 46, 7], [160, 46, 7]] : [])),
  "fasteners/line": plate((p) => ln([50, 94], [170, 40]) + (p > 0.5 ? holes([[50, 94, 7], [90, 76, 7], [130, 58, 7], [170, 40, 7]]) : "")),
  "fasteners/places": plate((p) => circ(70, 54, 12, TEAL, 2.4) + circ(150, 82, 12, TEAL, 2.4) + (p > 0.5 ? holes([[70, 54, 7], [150, 82, 7]]) : "")),
  "fasteners/one": plate((p) => (p > 0.5 ? holes([[130, 58, 9]]) : dot(130, 58, true)) + tag(184, 26, "1", true), [130, 58]),
  "fasteners/move": plate((p) => holes([[70, mix(66, 46, p), 9]]) + until(p, holes([[150, 66, 9]])) + arr([70, 84], [70, 62]) + when(p, icon("cross", 150, 66, C.amber))),
  "fasteners/points": plate((p) => (p > 0.5 ? dot(72, 66, true) + dot(148, 66, true) : holes([[72, 66, 9], [148, 66, 9]])) + icon("fastener", 184, 26, TEAL)),
  "fasteners/round": { at: [110, 70], draw: (p) => cyl(110, 112, 46, 78) + (p > 0.5 ? [[86, 74], [110, 80], [134, 74]].map(([x, y]) => ell(x!, y!, 7, 9, C.pale)).join("") : lit([[86, 46], [134, 46], [134, 106], [86, 106]])) },
  // gears
  "gear-spur/numbers": made(gear(110, 66, 48, 24, false, 0.25, 5) + tag(36, 24, "24") + tag(36, 50, "1.5")),
  "gear-spur/tooth": { at: [182, 34], draw: (p) => gear(100, 66, 52, 12, p > 0.5, mix(0.25, 0.1, p), 11, 0, p > 0.5) + tag(184, 34, "25°", p > 0.5) + tag(184, 62, "0.3", p > 0.5) },
  "gear-spur/helical": { at: [110, 50], draw: (p) => cyl(110, 108, 52, 58) + [70, 90, 110, 130, 150].map((x) => path(`M${x} 62Q${r1(x - 20 * p)} 84 ${r1(x - 24 * p)} 112`, ON, 1.6)).join("") + tag(188, 30, "−20°", p > 0.5) },
  "gear-spur/chamfer": { at: [110, 50], draw: (p) => path("M52 44H76L84 66H100L108 44H132L140 66H156L164 44H180V104H52Z", ON, 1.4, C.demoBody) + when(p, path("M52 52L60 44 M68 44L77 52 M108 52L116 44 M124 44L133 52 M164 52L172 44", TEAL, 4)) + tag(34, 22, "0.5", p > 0.5) },
  "gear-spur/flat": { at: [110, 40], draw: (p) => path(teeth(110, 66, 52, 44, 18), TEAL, 2.4) + circ(110, 66, 12, TEAL, 2.4) + until(p, gear(110, 66, 52, 18, false, 0.25, 8)) + tag(184, 30, p > 0.5 ? "0" : "8", true) },
  "gear-spur/face": { at: [110, 50], draw: (p) => box(46, 72, 112, 36, 30) + fade(p, `<g transform="translate(110 58) scale(1 0.34)">${gear(0, 0, 46, 16)}</g>`) + until(p, lit(top(46, 72, 112, 30))) },
  "gear-ring/ringnumbers": made(ringGear(104, 66, 46, 32) + tag(186, 30, "48") + tag(186, 56, "3"), [104, 100]),
  "gear-ring/ringhelix": { at: [110, 40], draw: (p) => ringGear(110, 66, 48, 26) + [0, 1, 2, 3, 4, 5].map((i) => { const a = (i * Math.PI) / 3; return path(d([[110 + 49 * Math.cos(a), 66 + 49 * Math.sin(a)], [110 + 56 * Math.cos(a + 0.35 * p), 66 + 56 * Math.sin(a + 0.35 * p)]]), TEAL, 2.4); }).join("") + tag(188, 30, "15°", p > 0.5) },
  "gear-ring/racknumbers": made(rack(30, 62, 160, 14) + tag(70, 30, "14") + tag(140, 30, "1.5")),
  "gear-ring/rackhelix": { at: [110, 50], draw: (p) => face(rect(36, 54, 150, 40)) + [0, 1, 2, 3, 4, 5].map((i) => path(`M${48 + i * 24 + r1(14 * p)} 54L${48 + i * 24} 94`, ON, 2.4)).join("") + tag(188, 28, "20°", p > 0.5) },
  "gear-ring/ringedit": { at: [182, 30], draw: (p) => ringGear(100, 66, 48, p > 0.5 ? 34 : 22) + tag(182, 30, p > 0.5 ? "50" : "40", true) },
  "gear-mesh/ratio": { at: [66, 40], draw: (p) => gear(110, 98, 30, 12) + fade(p, gear(110, 39, 36, 20, true, 0.25, 5)) + tag(184, 40, "1:2", p > 0.5) },
  "gear-mesh/place": { at: [150, 66], draw: (p) => gear(80, 66, 40, 14) + (p > 0.5 ? gear(147, 66, 31, 11, false, 0.25, 6, 0.28) : circ(150, 66, 12, C.amber, 2.6) + dot(150, 66, true)) },
  "gear-mesh/inring": { at: [110, 60], draw: (p) => ringGear(110, 66, 50, 30) + fade(p, gear(110, 85, 31, 14, true)) },
  "gear-mesh/onrack": { at: [110, 40], draw: (p) => rack(30, 94, 160, 10) + fade(p, gear(mix(80, 128, p), 60, 36, 14, true)) + arr([60, 122], [150, 122]) },
  "gear-mesh/turn": { at: [70, 112], draw: (p) => gear(76, 62, 40, 14, false, 0.25, 6, 0.3 * p) + gear(144, 62, 31, 11, false, 0.25, 6, 0.28 - 0.38 * p) + path("M62 102l16 10l-16 10Z", TEAL, 2, TEAL) },
  "gear-mesh/key": { at: [110, 40], draw: (p) => gear(110, 66, 54, 20) + circ(110, 66, 24, ON, 1.4, C.pale) + when(p, keyedHole(110, 68, 22)) },
  "gear-mesh/flat": { at: [110, 40], draw: (p) => gear(110, 66, 54, 18) + (p > 0.5 ? path("M92 52H128A22 22 0 1 1 92 52Z", ON, 1.6, C.pale) : circ(110, 66, 22, ON, 1.4, C.pale)) },
  "gear-planetary/ratio": { at: [184, 30], draw: (p) => planets(p > 0.5 ? 4 : 3, 14) + tag(184, 30, "4", p > 0.5) + tag(184, 58, "1:4", p > 0.5) },
  "gear-planetary/teeth": { at: [184, 30], draw: (p) => planets(3, mix(15, 18, p)) + tag(184, 30, "20", p > 0.5) + tag(184, 58, "16", p > 0.5) },
  "gear-planetary/uneven": { at: [184, 30], draw: (p) => planets(p > 0.5 ? 5 : 3, 13, [0, 1.35, 2.5, 3.8, 5.05]) + tag(184, 30, "5", true) + until(p, tag(184, 58, "!", true)) },
  "gear-planetary/carrier": { at: [184, 30], draw: (p) => planets(3, 15) + fade(p, path(d(poly(100, 66, 40, 3, -Math.PI / 2), true), TEAL, 5) + [0, 1, 2].map((i) => { const [x, y] = poly(100, 66, 32, 3, -Math.PI / 2)[i]!; return circ(x, y, 4, ON, 1.4, TEAL); }).join("")) + tag(184, 30, "3", p > 0.5) },
  "gear-planetary/housing": { at: [184, 30], draw: (p) => fade(p, circ(100, 66, 64, TEAL, 6)) + planets(3, 13) + tag(188, 110, "2", p > 0.5) },
  "gear-planetary/helical": { at: [184, 30], draw: (p) => planets(3, 15) + fade(p, poly(100, 66, 32, 3, -Math.PI / 2).map(([x, y]) => path(`M${r1(x - 10)} ${r1(y + 8)}L${r1(x + 10)} ${r1(y - 8)}`, TEAL, 3)).join("")) + tag(184, 30, "15°", p > 0.5) },
  "gear-planetary/turn": { at: [70, 112], draw: (p) => planets(3, 15, undefined, 2 * p) + path("M176 98l16 10l-16 10Z", TEAL, 2, TEAL) },
  "gear-bevel/numbers": made(bevel(96, 102, 0) + tag(184, 30, "16") + tag(184, 56, "75°")),
  "gear-bevel/bevelmesh": { at: [150, 70], draw: (p) => bevel(70, 108, 0) + fade(p, `<g transform="rotate(-90 150 62)">${bevel(150, 104, 0)}</g>`) },
  "gear-bevel/crownmesh": { at: [160, 50], draw: (p) => cyl(90, 108, 62, 18) + path("M28 90A62 21 0 0 0 152 90", ON, 7, "none", 'stroke-dasharray="6 6"') + fade(p, gear(154, 54, 30, 14, true)) },
  "gear-bevel/facemesh": { at: [160, 50], draw: (p) => ell(92, 84, 70, 26, C.demoBody) + ell(92, 84, 52, 19, "none", ON, 6, 'stroke-dasharray="5 6"') + fade(p, gear(150, 46, 26, 13, true)) },
  "gear-worm/numbers": made(shaft(24, 66, 26, 14) + face(rect(50, 40, 126, 52)) + [58, 76, 94, 112, 130, 148].map((x) => path(`M${x} 38L${x + 26} 94`, ON, 5) + path(`M${x} 38L${x + 26} 94`, C.demoBodyTop, 2)).join("") + tag(196, 24, "2")),
  "gear-worm/wheelnumbers": made(gear(100, 66, 54, 30, false, 0.3, 5, 0.1) + circ(100, 66, 30, ON, 1.4, C.demoBodyTop) + tag(184, 30, "40") + tag(184, 56, "2")),
  "gear-clock/numbers": made(gear(96, 66, 50, 30, false, 0, 9, 0, true) + tag(184, 30, "2.5") + tag(184, 56, "30")),
  "gear-clock/clockmesh": { at: [150, 66], draw: (p) => gear(74, 66, 44, 22, false, 0, 9, 0, true) + fade(p, gear(140, 66, 27, 10, true, 0, 9, 0.2, true)) },
  "gear-pulley/ownchain": made(gear(110, 66, 54, 18, false, 0.1, 10) + balls(110, 66, 49, 9, 6) + tag(188, 26, "10")),
  "gear-pulley/chain": { at: [190, 66], draw: (p) => gear(60, 66, 40, 14, false, 0.08, 9) + fade(p, gear(168, 66, 26, 10, true, 0.08, 8) + path("M60 26L168 40 M60 106L168 92", TEAL, 2.4, "none", 'stroke-dasharray="5 4"')) + tag(112, 66, "100", p > 0.5) },
  // models: what is set in the box
  "drives/stages": made(box(36, 46, 134, 62, 26) + shaft(12, 66, 24) + [68, 106, 144].map((x, i) => gear(x, 77, 20 - i * 3, 10 - i, false, 0.25, 4)).join("") + tag(196, 30, "3")),
  "drives/change": { at: [184, 34], draw: (p) => box(46, 52, p > 0.5 ? 84 : 118, 56, 24) + gear(82, 80, 20, 10, false, 0.25, 4) + (p > 0.5 ? "" : gear(118, 80, 16, 8, false, 0.25, 4) + gear(146, 80, 12, 7, false, 0.25, 4)) + tag(188, 34, p > 0.5 ? "1" : "2", true) },
  "drives/diffnumbers": made(circ(96, 66, 56, ON, 1.4, C.demoBody) + path(teeth(96, 66, 56, 49, 30), ON, 1.4) + path(teeth(78, 66, 18, 13, 10), ON, 1.4, C.demoBodyTop) + path(teeth(116, 66, 18, 13, 10), ON, 1.4, C.demoBodyTop) + tag(188, 30, "50") + tag(188, 56, "20")),
  "drives/cyclonumbers": made(annulus(100, 66, 58, 50) + balls(100, 66, 50, 16, 4) + path(teeth(104, 66, 45, 39, 15, 0.1, 0, true), ON, 1.4, C.demoBodyTop) + circ(104, 66, 14, ON, 1.4, C.pale) + tag(190, 30, "16")),
  "engine/enginepreset": made(box(40, 62, 92, 44, 22) + cyl(86, 54, 22, 30) + shaft(154, 88, 30) + tag(184, 30, "GX160", true)),
  "engine/pistonshape": made(cyl(100, 108, 40, 58) + path("M60 50Q100 12 140 50", ON, 1.4, C.demoBodyTop) + ell(100, 62, 40, 13.6) + circ(100, 88, 10, ON, 1.6, C.pale)),
  "engine/pistonpin": made(path("M70 50H150V108Q132 108 132 92H88Q88 108 70 108Z", ON, 1.4, C.demoBody) + ell(110, 50, 40, 13.6, C.demoBodyTop) + circ(110, 76, 14, ON, 1.6, C.demoBodyTop) + circ(110, 76, 8, ON, 1.4, C.pale) + circ(110, 76, 17, TEAL, 2, "none", 'stroke-dasharray="40 14"')),
  "engine/rodshape": made(path("M62 36L150 82L140 100L52 54Z", ON, 1.4, C.demoBody) + path("M78 52L130 80", ON, 7) + annulus(58, 44, 22, 12) + circ(58, 44, 12, TEAL, 3) + annulus(150, 92, 28, 16) + dot(166, 68) + dot(132, 116)),
  "bearing/number": made(annulus(98, 66, 54, 40) + annulus(98, 66, 28, 16) + balls(98, 66, 34, 8, 8) + tag(184, 30, "6204", true)),
  "bearing/own": made(annulus(98, 66, 56, 46) + annulus(98, 66, 34, 24) + balls(98, 66, 40, 14, 5) + tag(184, 30, "Ø 40") + tag(184, 56, "Ø 20")),
  "wheels/spokecount": made(circ(110, 66, 54, ON, 1.4, C.demoBody) + circ(110, 66, 45, ON, 1.4, C.pale) + [0, 1, 2, 3, 4, 5].map((i) => { const a = (i * Math.PI) / 3; return path(`M110 66Q${r1(110 + 30 * Math.cos(a))} ${r1(66 + 30 * Math.sin(a))} ${r1(110 + 46 * Math.cos(a + 0.4))} ${r1(66 + 46 * Math.sin(a + 0.4))}`, ON, 4); }).join("") + circ(110, 66, 9, ON, 1.4, C.demoBodyTop)),
  "wheels/edges": { at: [164, 40], draw: (p) => rounded(56, 34, 110, 72, 26, p > 0.5) + ell(56, 70, 10, 36, C.demoBodyTop) + tag(188, 110, "C", p > 0.5) },
  "keys/flat": { at: [110, 40], draw: (p) => circ(110, 66, 54, ON, 1.4, C.demoBody) + path("M94 50H126A23 23 0 1 1 94 50Z", ON, 1.6, C.pale) + tag(188, 30, "1", p > 0.5) },
  "keys/shaftends": made(path("M30 48H176V86H30Z", ON, 1.4, C.demoBody) + ell(176, 67, 9, 19, C.demoBodyTop) + path("M116 48H176V58H116Z", ON, 1.4, C.pale) + path("M118 24H172V36H118Z", ON, 1.4, C.demoBodyTop)),
  "keys/spline": made(circ(110, 66, 50, ON, 1.4, C.pale) + path(teeth(110, 66, 40, 32, 8, 0.45), ON, 1.4, C.demoBodyTop)),
  // move and turn
  "move/typed": { at: [150, 40], draw: (p) => box(mix(46, 82, p), mix(70, 56, p), 56, 36, 20) + dash([46, 106], [46, 70]) + tag(172, 110, `${written("10")} ↹ ${written("5")}`, p > 0.5) },
  "move/axis": { at: [116, 40], to: [116, 18], draw: (p) => box(60, mix(72, 42, p), 66, 34, 20) + path("M92 122V8", TEAL, 2, "none", 'stroke-dasharray="6 4"') + arr([92, mix(62, 34, p)], [92, mix(40, 10, p)]) },
  "move/angle": { at: [164, 40], draw: (p) => `<g transform="rotate(${r1(30 * p)} 104 74)">${box(72, 62, 56, 30, 16)}</g>` + path("M150 36A60 60 0 0 1 168 84", TEAL, 2.4) + tag(184, 30, "30°", p > 0.5) },
  "move/orient": { at: [118, 62], draw: (p) => `<g transform="rotate(${r1(45 * p)} 118 62)">${box(56, 62, 62, 34, 0)}</g>` + circ(118, 62, 9, TEAL, 2.4, C.paper) + tag(184, 30, "45°", p > 0.5) },
  "move/zero": { at: [160, 46], draw: (p) => box(70, 58, 70, 42, 22) + circ(mix(60, 140, p), mix(108, 58, p), 9, TEAL, 2.4, C.paper) + tag(mix(44, 176, p), mix(108, 40, p), "0", true) },
  "move/corner": { at: [156, 58], to: [186, 40], draw: (p) => face(front(46, 58, 110, 50)) + face([[156, 58], [184, 41], [184, 91], [156, 108]]) + face([[46, 58], [74, 41], [184, 41], [mix(156, 184, p), mix(58, 20, p)]], C.demoBodyTop) + dot(mix(156, 184, p), mix(58, 20, p), true) + arr([164, 52], [184, 28]) },
  "assemble/level": { at: [60, 76], draw: (p) => box(34, mix(76, 52, p), 52, mix(34, 58, p), 18) + tallBox() + when(p, dash([20, 52], [200, 52])) },
  "assemble/centred": { at: [60, 76], draw: (p) => box(mix(24, 66, p), 80, 46, 30, 18) + box(128, 46, 56, 64, 18) + when(p, dash([20, 95], [204, 95])) + icon("align", 30, 28, TEAL) },
  "assemble/clicks": { at: [152, 40], draw: (p) => (p > 0.5 ? box(72, 76, 52, 34, 18) : lowBox(34, true)) + tallBox(126, true) + tag(54, 36, "1", true) + tag(170, 24, "2", true) },
  "assemble/gap": { at: [96, 40], draw: (p) => box(mix(30, 56, p), 72, 46, 38, 16) + box(134, 52, 46, 58, 16) + when(p, arr([120, 96], [102, 96], INK) + arr([120, 96], [134, 96], INK)) + tag(118, 30, written("5"), p > 0.5) },
  "assemble/lock": { at: [126, 34], draw: (p) => box(66, 76, 52, 34, 18) + box(118, 52, 46, 58, 18) + icon(p > 0.5 ? "fixed" : "unlock", 126, 28, TEAL) + when(p, path("M118 76V110", TEAL, 4)) },
  "assemble/flush": { at: [176, 30], draw: (p) => box(mix(40, 74, p), 76, 52, 34, 18) + tallBox() + tag(180, 24, "⫿", p > 0.5) + icon("collinear", 36, 30, TEAL) },
  "assemble/bodies": { at: [110, 24], draw: (p) => box(30, mix(78, 52, p), 56, 32, 18) + box(128, 36, 52, 64, 18) + when(p, dash([20, 68], [204, 68])) + icon("align", 108, 112, TEAL) },
  "assemble/sides": { at: [110, 112], draw: (p) => box(mix(50, 34, p), 30, 62, 30, 16) + box(34, 74, 108, 36, 16) + when(p, dash([34, 10], [34, 122])) },
  "assemble/gaps": { at: [110, 24], draw: (p) => [24, mix(64, 92, p), 160].map((x) => box(x, 68, 34, 34, 12)).join("") + when(p, arr([76, 116], [64, 116], INK) + arr([76, 116], [90, 116], INK) + arr([144, 116], [132, 116], INK) + arr([144, 116], [158, 116], INK)) },
  "assemble/ground": { at: [110, 40], draw: (p) => floor(112, 108, 88) + box(70, mix(30, 72, p), 66, 34, 20) + until(p, arr([104, 72], [104, 96])) },
  // groups and looking
  "groups/group": { at: [52, 76], draw: (p) => lowBox() + tallBox() + when(p, `<rect x="22" y="28" width="184" height="94" rx="10" fill="none" stroke="${TEAL}" stroke-width="2.4" stroke-dasharray="7 4"/>`) + tag(100, 18, key("group", "Ctrl G"), p > 0.5) },
  "groups/ungroup": { at: [52, 76], draw: (p) => box(mix(34, 26, p), 76, 52, 34, 18) + box(mix(126, 136, p), 52, 46, 58, 18) + until(p, `<rect x="22" y="28" width="184" height="94" rx="10" fill="none" stroke="${TEAL}" stroke-width="2.4" stroke-dasharray="7 4"/>`) + tag(100, 18, key("ungroup", "Ctrl ⇧ G"), p > 0.5) },
  "groups/isolate": { at: [52, 76], draw: (p) => lowBox(34, true) + fade(1 - 0.85 * p, tallBox()) + when(p, `<rect x="10" y="10" width="200" height="112" rx="8" fill="none" stroke="${TEAL}" stroke-width="2"/>`) },
  "groups/explode": { at: [110, 24], draw: (p) => box(mix(70, 22, p), mix(74, 86, p), 52, 30, 16) + box(mix(98, 146, p), mix(54, 30, p), 46, 50, 16) + tag(108, 118, "↔", p > 0.5) },
  "groups/arrange": { at: [160, 50], to: [160, 22], draw: (p) => lowBox(24) + box(140, mix(66, 34, p), 44, 46, 16) + arr([166, mix(56, 26, p)], [166, mix(32, 6, p)]) + dash([100, 110], [204, 110]) },
  // joints
  "joints/playbutton": { at: [176, 66], draw: (p) => cyl(92, 108, 38, 56) + dash([92, 10], [92, 122]) + circ(176, 66, 17, TEAL, 2.4, C.paper) + path(p > 0.5 ? "M170 59v14 M182 59v14" : "M171 57l14 9l-14 9Z", TEAL, 3, p > 0.5 ? "none" : TEAL) },
  "joints/control": { at: [70, 118], to: [150, 118], draw: (p) => cyl(110, 90, 34, 46) + `<g transform="translate(110 44) scale(1 0.34) rotate(${r1(120 * p)})">${path("M0 0L32 0", TEAL, 7)}</g>` + path("M40 118H180", INK, 2) + circ(mix(70, 150, p), 118, 8, TEAL, 2, C.paper) + path("M186 26v18 M196 26v18", TEAL, 3) },
  "joints/speed": { at: [180, 40], draw: (p) => cyl(96, 108, 38, 56) + turnArrow(96, 28) + icon("history", 180, 40, TEAL) + tag(180, 68, p > 0.5 ? "× 4" : "× 1", true) },
  "joints/ratio": { at: [184, 30], draw: (p) => `<g transform="rotate(${r1(20 * p)} 60 72)">${wheelBody(60, 72, 38)}</g><g transform="rotate(${r1(-40 * p)} 136 72)">${wheelBody(136, 72, 30)}</g>` + tag(188, 30, p > 0.5 ? "× 2" : "× 1", true) },
  // copy, mirror and repeat
  "copy/keys": { at: [66, 70], draw: (p) => box(36, 68, 52, 38, 18) + fade(p, box(128, 68, 52, 38, 18)) + tag(62, 24, key("copy", "Ctrl C")) + tag(154, 24, key("paste", "Ctrl V"), p > 0.5) },
  "copy/duplicate": { at: [66, 80], draw: (p) => box(36, 68, 52, 38, 18) + fade(p, box(mix(36, 112, p), mix(68, 58, p), 52, 38, 18)) + tag(110, 24, key("duplicate", "Ctrl D"), true) },
  "copy/plane": { at: [146, 30], to: [170, 30], draw: (p) => box(30, 70, 40, 36, 14) + path(`M${r1(mix(100, 124, p))} 14V122`, TEAL, 2.4, "none", 'stroke-dasharray="6 4"') + box(mix(130, 164, p), 70, 40, 36, 14) + tag(184, 24, written("25"), p > 0.5) },
  "copy/face": { at: [150, 50], draw: (p) => box(24, 70, 44, 36, 16) + box(92, 46, 36, 60, 16) + lit(side(92, 46, 36, 60, 16)) + fade(p, box(154, 70, 44, 36, 16)) },
  "copy/feature": { at: [70, 40], draw: (p) => box(30, 76, 140, 30, 30) + cyl(70, 68, 15, 24) + fade(p, cyl(150, 68, 15, 24)) + path("M112 20V118", TEAL, 2, "none", 'stroke-dasharray="6 4"') },
  "repeat/spacing": { at: [110, 110], draw: (p) => (p > 0.5 ? [0, 1, 2, 3].map((i) => box(16 + i * 50, 64, 26, 26, 10)).join("") : [0, 1, 2].map((i) => box(24 + i * 34, 64, 26, 26, 10)).join("")) + tag(70, 112, p > 0.5 ? written("30") : written("20"), true) + tag(150, 112, p > 0.5 ? "4" : "3", true) },
  "repeat/separate": { at: [110, 112], draw: (p) => [0, 1, 2].map((i) => box(24 + i * 68, p > 0.5 && i ? 68 - i * 14 : 68, 30, p > 0.5 && i ? 30 + i * 14 : 30, 12)).join("") + until(p, dash([54, 112], [186, 112])) },
  "repeat/switch": { at: [182, 30], draw: (p) => (p > 0.5 ? dashCirc(100, 68, 40) + poly(100, 68, 40, 3, -Math.PI / 2).map(([x, y]) => face(rect(x - 11, y - 11, 22, 22))).join("") : [0, 1, 2].map((i) => face(rect(30 + i * 56, 56, 26, 26))).join("")) + circ(182, 30, 14, TEAL, 2, C.paper) + icon(p > 0.5 ? "circular" : "linear", 182, 30, TEAL) },
  "repeat/feature": { at: [52, 40], draw: (p) => box(20, 80, 160, 28, 28) + cyl(52, 72, 13, 22) + fade(p, cyl(100, 72, 13, 22) + cyl(148, 72, 13, 22)) + tag(188, 24, "3", true) },
  "repeat/centre": { at: [150, 40], draw: (p) => dashCirc(mix(80, 118, p), 70, mix(30, 46, p)) + face(rect(44, 58, 24, 24)) + fade(p, face(rect(106, 14, 24, 24)) + face(rect(152, 72, 24, 24)) + face(rect(92, 104, 24, 24))) + dot(mix(80, 118, p), 70, true) },
};
