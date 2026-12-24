// The small picture of each mini lesson's chapter (`dec_mini_lessons`, `in_3330`: every lesson's card shows what it teaches, not one circle or cylinder for all).
// A picture is drawn on the tag's little stage (240 x 132, `ui/guidedemo.ts`) in its style and theme colours: what is there before, and at `p` = 1 what the lesson makes of it. `at` is where the pointer presses,
// `to` where a drag ends. Nothing here is words of a language (names of standards, numbers and key names only), so there is nothing to translate. The mouse stands in the bottom right corner (x over 204, y over 84).
import { iconSvg } from "./icons.ts";
import { C, FONT } from "../shared/style.ts";
import { settings } from "../interaction/api.ts";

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
  "shapes/rectangle-size": { at: O, draw: (p) => closed(RECT) + num(104, 112, "40", p > 0.5) + num(32, 66, "24", p > 0.5) },
  "shapes/rectangle-edit": { at: [96, 112], draw: (p) => closed(rect(mix(68, 46, p), 34, mix(84, 128, p), 66)) + num(104, 112, p > 0.5 ? "56" : "40") },
  "shapes/rectangle-free": { at: [52, 100], to: [30, 100], draw: (p) => closed(rect(mix(58, 34, p), 34, mix(110, 134, p), 66)) + icon("unlock", 108, 114, TEAL) + dot(mix(58, 34, p), 100, true) },
  "shapes/circle": { at: [146, 66], draw: (p) => dot(110, 66, true) + (p > 0.5 ? circ(110, 66, 36) : dash([110, 66], [146, 66])) },
  "shapes/circle-size": { at: O, draw: (p) => circ(110, 66, 40) + dash([70, 66], [150, 66]) + num(104, 116, "Ø 30", p > 0.5) },
  "shapes/circle-edit": { at: [96, 116], draw: (p) => circ(110, 60, mix(30, 44, p)) + num(100, 116, p > 0.5 ? "Ø 44" : "Ø 30") },
  "shapes/circle-free": { at: [142, 66], to: [168, 66], draw: (p) => circ(104, 66, mix(34, 56, p)) + dot(mix(138, 160, p), 66, true) + icon("unlock", 104, 66, TEAL) },
  "shapes/circle-same": { at: [110, 66], draw: (p) => circ(110, 66, 52) + dot(110, 66, true) + when(p, circ(110, 66, 24, TEAL, 2.6) + num(96, 116, "Ø 16")) },
  "shapes/put-away": { at: [180, 30], draw: (p) => circ(60, 74, 26) + circ(128, 62, 18) + until(p, `${circ(180, 30, 15, TEAL, 1.6, "none", 'stroke-dasharray="4 3"')}`) + icon(p > 0.5 ? "cross" : "circle", 180, 98, TEAL) },
  "shapes/polygon": { at: [156, 66], draw: (p) => dot(110, 66, true) + (p > 0.5 ? closed(poly(110, 66, 46, 6)) + corners(poly(110, 66, 46, 6)) : dash([110, 66], [156, 66])) },
  "shapes/polygon-sides": { at: O, draw: (p) => closed(poly(96, 66, 48, p > 0.5 ? 8 : 6)) + tag(178, 36, p > 0.5 ? "8" : "6", true) + txt(96, 71, "40", 13) },
  "shapes/polygon-late": { at: [150, 66], draw: (p) => dot(104, 66) + closed(poly(104, 66, 46, p > 0.5 ? 5 : 6)) + tag(180, 36, p > 0.5 ? "5" : "6", true) + icon("polygon", 180, 66, TEAL) },
  "shapes/polygon-keep": { at: [110, 26], draw: (p) => closed(poly(110, 72, 46, 6)) + hl([87, 32.2], [133, 32.2]) + num(104, 16, "18", p > 0.5) },
  // lines and curves
  "lines/line": { at: [168, 40], draw: (p) => dot(52, 96, true) + (p > 0.5 ? ln([52, 96], [168, 40]) + dot(168, 40) : dash([52, 96], [168, 40])) },
  "lines/line-size": { at: O, draw: (p) => ln([44, 104], [156, 34]) + dash([44, 104], [130, 104]) + path("M80 104A36 36 0 0 0 75 85", TEAL, 2) + num(90, 58, "30", p > 0.5) + tag(106, 92, "45°", p > 0.5) },
  "lines/line-chain": { at: [46, 100], draw: (p) => ln([46, 100], [174, 100], [112, 24]) + (p > 0.5 ? lit([[46, 100], [174, 100], [112, 24]]) : dash([112, 24], [46, 100])) + corners([[174, 100], [112, 24]]) + dot(46, 100, true) },
  "lines/line-edit": { at: [96, 104], draw: (p) => ln([mix(36, 62, p), 68], [mix(184, 158, p), 68]) + corners([[mix(36, 62, p), 68], [mix(184, 158, p), 68]]) + num(104, 100, p > 0.5 ? "26" : "40") },
  "lines/line-free": { at: [170, 74], to: [170, 30], draw: (p) => ln([44, 74], [170, mix(74, 30, p)]) + dot(44, 74) + dot(170, mix(74, 30, p), true) + icon("unlock", 108, 106, TEAL) },
  "lines/arc": { at: [110, 30], draw: (p) => corners([[46, 92], [174, 92]]) + (p > 0.5 ? bez("M46 92Q110 -18 174 92", true) + dot(110, 37) : dash([46, 92], [174, 92])) },
  "lines/arc-radius": { at: [110, 40], draw: (p) => bez("M46 92Q110 -10 174 92") + corners([[46, 92], [174, 92]]) + dash([110, 112], [68, 62]) + num(108, 112, "R 25", p > 0.5) },
  "lines/arc-edit": { at: [104, 112], draw: (p) => bez(`M46 88Q110 ${r1(mix(-4, 30, p))} 174 88`) + corners([[46, 88], [174, 88]]) + num(104, 112, p > 0.5 ? "R 30" : "R 25") },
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
  "trim/offset-in": { at: O, draw: (p) => closed(rect(34, 18, 154, 96)) + fade(p, path(d(rect(34 + 20 * p, 18 + 20 * p, 154 - 40 * p, 96 - 40 * p), true), TEAL, 2.6)) + tag(111, 66, "−4", true) },
  "trim/offset-circle": { at: O, draw: (p) => circ(104, 66, 28) + fade(p, circ(104, 66, 28 + 26 * p, TEAL, 2.6)) + tag(104, 66, "8", true) },
  "trim/offset-line": { at: [110, 90], draw: (p) => ln([40, 90], [176, 90]) + fade(p, hl([40, mix(90, 40, p)], [176, mix(90, 40, p)])) + arr([108, 86], [108, 46]) + tag(134, 66, "10", true) },
  "trim/offset-face": BLOCK((p) => fade(0.35 + p, path(d([[76, 54], [86.5, 47.7], [150.5, 47.7], [140, 54]], true), TEAL, 2.6)) + tag(174, 26, "−4", true), [112, 50]),
  // project
  "project/project": BLOCK((p) => (p > 0.5 ? path(d(top(46, 58, 110, 28), true), TEAL, 2.8, "none", 'stroke-dasharray="6 4"') : lit(top(46, 58, 110, 28))), [112, 50]),
  "project/project-reference": BLOCK((p) => (p > 0.5 ? path(d(top(46, 58, 110, 28), true), C.amber, 3.4) + icon("lock", 176, 30, TEAL) : lit(top(46, 58, 110, 28))), [112, 50]),
  "project/project-real": BLOCK((p) => (p > 0.5 ? fade(1, path(d(top(46, 32, 110, 28), true), TEAL, 2.8)) + arr([102, 48], [102, 28]) : lit(top(46, 58, 110, 28))), [112, 50]),
  "project/project-outline": { at: [128, 56], draw: (p) => floor(110, 102, 92) + box(62, 46, 74, 30, 22) + cyl(108, 40, 14, 16) + when(p, path(d([[62, 108], [84, 95], [158, 95], [136, 108]], true), TEAL, 2.8) + dash([62, 76], [62, 108]) + dash([136, 76], [136, 108])) },
  "project/project-faces": { at: [100, 46], draw: (p) => floor(110, 108, 92) + box(62, 68, 74, 24, 22) + cyl(108, 66, 20, 20) + ell(108, 46, 20, 6.8, "none", TEAL, 3) + when(p, ell(108, 108, 20, 6.8, "none", TEAL, 2.8) + dash([88, 66], [88, 108]) + dash([128, 66], [128, 108])) },
  // text
  "text/text": { at: [58, 82], draw: (p) => (p > 0.5 ? txt(110, 82, "Abc", 46) : dot(58, 82, true) + path("M62 48V84", TEAL, 2.4)) },
  "text/text-style": { at: O, draw: (p) => `<g transform="rotate(${r1(-20 * p)} 110 66)">${txt(110, 74, "Abc", r1(24 + 18 * p))}</g>` + tag(46, 114, "16", p > 0.5) + tag(104, 114, "20°", p > 0.5) + tag(162, 114, "Aa", p > 0.5) },
  "text/text-edit": { at: [164, 40], draw: (p) => txt(96, 82, p > 0.5 ? "OK" : "HI", 48) + circ(168, 40, 14, TEAL, 2, C.paper) + txt(168, 45, "T", 15) },
  "text/text-move": { at: [144, 40], draw: (p) => fade(1 - p * 0.75, txt(70, 108, "HI", 36)) + fade(p, txt(150, 50, "HI", 36)) + arr([86, 80], [122, 58]) },
  "text/text-face": BLOCK((p) => when(p, `<g transform="translate(102 55) skewX(-35) scale(1 0.62)">${txt(0, 0, "HI", 26)}</g>`), [100, 50]),
  "text/text-solid": { at: [86, 74], draw: (p) => (p > 0.5 ? [1, 2, 3, 4, 5, 6].map((k) => txt(110 + k * 2, 94 - k * 2, "HI", 68, ON)).join("") + txt(124, 80, "HI", 68, C.demoBodyTop) : txt(110, 92, "HI", 68) + lit(rect(72, 44, 10, 48))) },
  // offset plane
  "offsetplane/offsetplane": { at: [108, 62], to: [108, 26], draw: (p) => box(52, 78, 90, 34, 26) + face(top(52, mix(78, 34, p), 90, 26), C.pale) + path(d(top(52, mix(78, 34, p), 90, 26), true), TEAL, 2.4) + arr([108, mix(70, 30, p)], [108, mix(50, 10, p)]) },
  "offsetplane/offsetplane-typed": BLOCK((p) => fade(p, path(d(top(46, mix(58, 24, p), 110, 28), true), TEAL, 2.6, TEAL, 'fill-opacity=".2"') + dash([46, 58], [46, 24])) + tag(30, 38, "15", p > 0.5), [112, 50]),
  "offsetplane/offsetplane-in": BLOCK((p) => fade(p, path(d(top(46, mix(58, 84, p), 110, 28), true), TEAL, 2.6, TEAL, 'fill-opacity=".25"')) + tag(30, 84, "−5", p > 0.5), [112, 50]),
  "offsetplane/offsetplane-sketch": BLOCK((p) => closed([[72, 54], [86, 46], [118, 46], [104, 54]]) + fade(p, path(d(top(46, 26, 110, 28), true), TEAL, 2.6, TEAL, 'fill-opacity=".2"')) + tag(30, 34, "10", p > 0.5) + icon("offsetplane", 30, 112, TEAL), [30, 112]),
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
  "sizes/dimension": { at: [110, 80], draw: (p) => ln([44, 80], [176, 80]) + corners([[44, 80], [176, 80]]) + fade(p, dash([44, 76], [44, 40]) + dash([176, 76], [176, 40]) + arr([110, 46], [46, 46], INK) + arr([110, 46], [174, 46], INK) + tag(110, 46, "56", true)) },
  "sizes/angle": { at: [96, 62], draw: (p) => ln([174, 102], [46, 102], [142, 24]) + fade(p, path("M92 102A46 46 0 0 0 82 73", TEAL, 2.4) + tag(120, 76, "39°", true)) },
  "sizes/equal": { at: [110, 100], draw: (p) => ln([40, 100], [180, 100]) + ln([mix(80, 40, p), 46], [mix(140, 180, p), 46]) + when(p, path("M110 40v12 M110 94v12", TEAL, 2.4)) + icon("equalLength", 110, 73, TEAL) },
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
  "hollow/edit": { at: [182, 40], draw: (p) => cyl(96, 108, 46, 64) + ell(96, 44, p > 0.5 ? 27 : 40, p > 0.5 ? 9 : 13.4, C.pale) + tag(182, 40, p > 0.5 ? "5" : "3", true) + icon("pencil", 182, 68, TEAL) },
  "hollow/closed": { at: [110, 70], draw: (p) => (p > 0.5 ? box(46, 46, 108, 66, 26) + face(rect(46, 46, 108, 66), C.demoBody) + path(d(rect(58, 58, 84, 42), true), TEAL, 2, C.pale) : box(46, 46, 108, 66, 26) + dash([58, 58], [142, 58], [142, 100], [58, 100], [58, 58])) },
  // revolve
  "revolve/turn": { at: [110, 66], draw: (p) => (p > 0.5 ? donut(90, 46, 16, 40, 40) : AXIS(90) + closed(rect(110, 40, 36, 52), true)) + turnArrow(90, 20) },
  "revolve/angle": { at: [176, 90], to: [150, 110], draw: (p) => AXIS(96) + fade(p, path("M140 36C172 44 172 88 140 98L96 82V26Z", ON, 1.4, C.demoBody)) + closed(rect(108, 36, 34, 56), true) + tag(176, 46, "−120°", p > 0.5) + turnArrow(96, 18, true) },
  "revolve/lines": { at: [130, 104], draw: (p) => (p > 0.5 ? cyl(110, 106, 60, 0.1) + path("M50 104V76C80 70 92 56 96 34H124C128 56 140 70 170 76V104Z", ON, 1.4, C.demoBody) + dash([40, 104], [184, 104]) : AXIS(70) + closed([[70, 104], [132, 104], [132, 74], [104, 36], [70, 36]], true) + hl([70, 104], [132, 104])) },
  "revolve/rings": { at: [172, 66], draw: (p) => (p > 0.5 ? path("M52 40H150V92H52Z", ON, 1.4, C.demoBody) + ell(150, 66, 9, 26, C.demoBodyTop) : closed(rect(96, 40, 30, 34), true)) + ell(110, 66, 62, 16, "none", INK, 1.4, 'opacity=".6"') + ell(110, 66, 16, 56, "none", TEAL, 2.6) + dash([26, 66], [196, 66]) },
  "revolve/first": { at: [100, 104], draw: (p) => hl([52, 104], [168, 104]) + (p > 0.5 ? path("M70 104V60C70 44 150 44 150 60V104Z", ON, 1.4, C.demoBody) : closed(rect(84, 56, 52, 30), true)) + txt(38, 108, "1", 13, TEAL) + txt(150, 50, "2", 13, TEAL) },
  "revolve/orb": { at: [70, 66], to: [34, 66], draw: (p) => AXIS(mix(70, 34, p)) + circ(mix(70, 34, p), 66, 9, TEAL, 2.4, C.paper) + arr([mix(70, 34, p) + 12, 66], [mix(70, 34, p) + 30, 66]) + closed(rect(130, 40, 26, 52), true) + icon("lock", 186, 30, TEAL) },
  "revolve/away": { at: [52, 40], draw: (p) => hl([52, 16], [52, 112]) + (p > 0.5 ? donut(108, 56, 34, 24, 18) : circ(140, 70, 16, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "revolve/spiral": { at: [66, 40], draw: (p) => AXIS(100) + (p > 0.5 ? spring(100, 108, 34, 21, 4) : circ(136, 104, 10, INK, 1.8, TEAL, 'fill-opacity=".3"')) + tag(176, 40, "12", p > 0.5) + tag(176, 66, "1440°", p > 0.5) },
  "revolve/pull": { at: [100, 70], to: [100, 22], draw: (p) => AXIS(100) + spring(100, 108, 34, mix(9, 28, p), 3) + arr([100, mix(74, 22, p)], [100, mix(56, 6, p)]) + tag(180, 40, "1080°", true) },
  "revolve/twist": { at: [110, 66], draw: (p) => (p > 0.5 ? face([[66, 96], [130, 108], [150, 92], [86, 80]]) + face([[66, 96], [86, 34], [150, 46], [130, 108]], C.demoBody) + path("M66 96C92 70 70 50 86 34 M130 108C112 76 160 74 150 46", ON, 1.4) + face([[86, 34], [112, 20], [160, 30], [150, 46]], C.demoBodyTop) : closed(rect(78, 46, 56, 56), true) + dot(106, 74, true)) + tag(184, 66, "45", p > 0.5) },
  "revolve/holes": { at: [120, 46], draw: (p) => AXIS(80) + (p > 0.5 ? path("M80 34H166V96H80Z", ON, 1.4, C.demoBody) + ell(80, 65, 9, 31, C.demoBodyTop) + circ(136, 65, 17, ON, 1.4, C.pale) : closed(rect(104, 34, 62, 62), true) + circ(136, 65, 17, INK, 1.8, C.pale)) + tag(40, 114, "270°", true) },
  "revolve/several": { at: [116, 96], draw: (p) => AXIS(66) + (p > 0.5 ? donut(66, 84, 30, 26, 18) + donut(66, 36, 34, 14, 10) : closed(rect(98, 82, 30, 24), true) + circ(112, 38, 14, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "revolve/groove": { at: [142, 66], draw: (p) => cyl(96, 112, 40, 86) + (p > 0.5 ? path("M56 56A40 13.6 0 0 0 136 56V72A40 13.6 0 0 1 56 72Z", ON, 1.4, C.pale) : path("M136 52A12 12 0 0 1 136 76", TEAL, 2.6, TEAL, 'fill-opacity=".35"')) + dash([96, 6], [96, 124]) },
  "revolve/face": { at: [96, 74], draw: (p) => box(96, 80, 70, 30, 22) + (p > 0.5 ? path("M96 80A62 58 0 0 1 158 22L180 9A62 58 0 0 0 118 67Z", ON, 1.4, C.demoBody) : lit(top(96, 80, 70, 22))) + hl([96, 80], [118, 67]) + tag(44, 40, "90°", p > 0.5) },
  "revolve/zero": { at: [182, 30], draw: (p) => dash([36, 66], [180, 66]) + circ(mix(130, 70, p), 66, 9, TEAL, 2.4, C.paper) + dot(70, 66) + tag(70, 94, "0", p > 0.5) + tag(130, 94, p > 0.5 ? "−10" : "0", p <= 0.5) + icon("cross", 70, 38, INK) + AXIS(mix(130, 70, p)) },
  "revolve/onface": { at: [74, 56], draw: (p) => box(40, 64, 60, 40, 22) + lit(top(40, 64, 60, 22)) + dash([80, 8], [80, 57]) + (p > 0.5 ? donut(80, 26, 40, 16, 14) : circ(150, 36, 12, INK, 1.8, TEAL, 'fill-opacity=".3"')) },
  "revolve/down": { at: [66, 100], draw: (p) => AXIS(100) + (p > 0.5 ? spring(100, 76, 34, -20, 2) : circ(136, 28, 10, INK, 1.8, TEAL, 'fill-opacity=".3"')) + arr([168, 30], [168, 100]) + tag(186, 30, "−12", p > 0.5) },
  "revolve/join": { at: [132, 44], draw: (p) => cyl(96, 112, 34, 82) + (p > 0.5 ? donut(96, 48, 34, 18, 16) : closed(rect(130, 34, 22, 20), true)) + dash([96, 4], [96, 30]) },
  "revolve/change": { at: [184, 34], draw: (p) => (p > 0.5 ? path("M36 46V88A54 18 0 0 0 144 88V46Z", ON, 1.4, C.demoBody) + path("M36 46A54 18 0 0 0 144 46Z", ON, 1.4, C.demoBodyTop) : cyl(90, 100, 54, 54) + path("M90 46L144 46A54 18 0 0 0 112 30Z", ON, 1.4, C.pale)) + icon("pencil", 184, 34, TEAL) + tag(184, 62, p > 0.5 ? "180°" : "270°", true) },
  // loft
  "loft-sweep/loft": { at: [86, 104], draw: (p) => skin(p, seg(94, 104, 56, p <= 0.5), seg(128, 30, 24, p <= 0.5), loftSkin(94, 104, 56, 128, 30, 24)) },
  "loft-sweep/sides": { at: [86, 104], draw: (p) => (p > 0.5 ? loftSkin(96, 104, 54, 124, 30, 26) : "") + seg(96, 104, 54, p <= 0.5) + path(d([[98, 30], [111, 23], [137, 23], [150, 30], [137, 37], [111, 37]], true), INK, 1.8, p > 0.5 ? "none" : TEAL, 'fill-opacity=".3"') + icon("loft", 34, 34, TEAL) },
  "loft-sweep/three": { at: [66, 110], draw: (p) => (p > 0.5 ? loftSkin(90, 108, 48, 126, 66, 20) + loftSkin(126, 66, 20, 96, 24, 34) : "") + seg(90, 108, 48) + path(d(poly(126, 66, 22, 6).map(([x, y]): P => [x, 66 + (y - 66) * 0.35]), true)) + path(d([[62, 24], [96, 14], [130, 24], [96, 34]], true)) },
  "loft-sweep/gap": { at: [190, 66], draw: (p) => loftSkin(92, 108, 46, 120, mix(62, 18, p), 22) + dash([160, 108], [160, mix(62, 18, p)]) + arr([160, 86], [160, mix(62, 18, p)], INK) + arr([160, 86], [160, 108], INK) + tag(188, 56, p > 0.5 ? "60" : "30", true) },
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
  "fillet/icon": { at: [178, 46], draw: (p) => rounded(36, 44, 100, 66, 30, p > 0.5) + tag(180, 24, "6", true) + circ(180, 50, 12, TEAL, 2, C.paper) + icon(p > 0.5 ? "chamfer" : "edge", 180, 50, TEAL) },
  "fillet/type": { at: [160, 40], draw: (p) => rounded(36, 40, 112, 70, 30 * p, false) + tag(180, 30, p > 0.5 ? "8" : "0", true) + until(p, dot(148, 40, true)) },
  "fillet/minus": { at: [160, 40], draw: (p) => rounded(36, 40, 112, 70, 30 * p, true) + tag(180, 30, p > 0.5 ? "−6" : "−", true) + until(p, dot(148, 40, true)) },
  "fillet/edges": { at: [102, 58], draw: (p) => box(46, 58, 110, 50, 28) + (p > 0.5 ? path("M46 68Q46 58 58 58H146Q156 58 156 70V108 M156 62L184 45", TEAL, 4) : hl([46, 58], [156, 58]) + hl([156, 58], [184, 41]) + hl([156, 58], [156, 108])) + tag(30, 26, "3", true) },
  "fillet/face": BLOCK((p) => (p > 0.5 ? path("M54 58Q48 54 56 52L70 44Q74 41 80 41H176Q188 42 180 46L162 56Q158 58 150 58Z", TEAL, 4) : lit(top(46, 58, 110, 28))), [110, 50]),
  "fillet/tangent": { at: [96, 66], draw: (p) => path("M40 66A22 22 0 0 0 62 88H150A22 22 0 0 0 150 44H62A22 22 0 0 0 40 66V86A22 22 0 0 0 62 108H150A22 22 0 0 0 172 86V66", ON, 1.5, C.demoBody) + path("M62 44H150A22 22 0 0 1 150 88H62A22 22 0 0 1 62 44Z", p > 0.5 ? TEAL : ON, p > 0.5 ? 6 : 1.5, C.demoBodyTop) + until(p, hl([62, 88], [150, 88])) },
  "fillet/rim": { at: [146, 40], draw: (p) => cyl(108, 112, 46, 72) + (p > 0.5 ? ell(108, 42, 43, 14, "none", TEAL, 7) : ell(108, 40, 46, 15.6, "none", TEAL, 3)) },
  "fillet/inside": { at: [110, 66], draw: (p) => face([[34, 30], [110, 30], [110, 82], [190, 82], [190, 114], [34, 114]]) + (p > 0.5 ? face([[110, 56], [110, 82], [136, 82]]) + path("M110 56Q110 82 136 82", TEAL, 4) : dot(110, 82, true)) },
  "fillet/hole": { at: [134, 50], draw: (p) => box(36, 62, 120, 40, 34) + ell(113, 52, 30, 10, C.pale) + when(p, ell(113, 52, 36, 13, "none", TEAL, 5)) + until(p, ell(113, 52, 30, 10, "none", TEAL, 3)) },
  "fillet/variable": { at: [180, 40], draw: (p) => box(36, 58, 120, 50, 30) + (p > 0.5 ? lit([[36, 58], [156, 50], [156, 80], [36, 63]]) : hl([36, 58], [156, 58])) + tag(36, 30, "3", p > 0.5) + tag(178, 90, "12", p > 0.5) },
  "fillet/varchamfer": { at: [180, 40], draw: (p) => box(36, 46, 120, 62, 30) + (p > 0.5 ? face([[36, 46], [156, 46], [156, 84], [36, 58]], C.pale) + path("M36 58L156 84", TEAL, 3) : hl([36, 46], [156, 46])) + icon("chamfer", 196, 30, TEAL) },
  "fillet/varrim": { at: [176, 40], draw: (p) => box(36, 62, 120, 40, 34) + ell(113, 52, 30, 10, C.pale) + (p > 0.5 ? path("M74 52C74 34 152 42 150 52C152 72 74 62 74 52Z M83 52a30 10 0 1 0 60 0a30 10 0 1 0 -60 0Z", TEAL, 1.6, TEAL, 'fill-rule="evenodd" fill-opacity=".45"') : ell(113, 52, 30, 10, "none", TEAL, 3)) + tag(184, 90, "6", p > 0.5) },
  "fillet/two": { at: [130, 40], to: [110, 40], draw: (p) => path(`M36 40H${r1(160 - 46 * p - 6)}L160 ${r1(40 + 22 * p + 6)}V112H36Z`, ON, 1.5, C.demoBody) + hl([154 - 46 * p, 40], [160, 46 + 22 * p]) + arr([160, 26], [112, 26], INK) + tag(134, 16, "12") + tag(188, 56, "6") },
  "fillet/size": { at: [146, 52], draw: (p) => rounded(36, 40, 120, 70, mix(20, 46, p), false) + tag(180, 30, p > 0.5 ? "10" : "6", true) },
  "fillet/resize": { at: [146, 48], to: [176, 24], draw: (p) => rounded(36, 40, 120, 70, mix(18, 46, p), false) + arr([147 + 14 * p, 47 - 12 * p], [166 + 14 * p, 28 - 12 * p]) },
  "fillet/turn": { at: [180, 40], draw: (p) => rounded(36, 40, 120, 70, 34, p > 0.5) + tag(180, 40, p > 0.5 ? "⌐" : "◜", true) + icon("chamfer", 180, 68, TEAL) },
  "fillet/history": { at: [26, 26], draw: (p) => rounded(96, 40, 96, 70, p > 0.5 ? 16 : 32, false) + circ(26, 26, 14, TEAL, 2, C.paper) + icon("history", 26, 26) + when(p, `<rect x="10" y="46" width="70" height="56" rx="8" fill="${C.paper}"/>` + icon("edge", 26, 62) + icon("pencil", 58, 62, TEAL) + txt(42, 90, "3", 13)) },
  "fillet/remove": { at: [160, 46], draw: (p) => rounded(36, 40, 124, 70, 32 * (1 - p), false) + tag(186, 30, "0", true) },
  "fillet/even": { at: [156, 100], draw: (p) => box(46, 58, 110, 50, 28) + face([[66, 54], [82, 45], [164, 45], [148, 54]], C.pale) + (p > 0.5 ? hl([156, 66], [156, 108]) + path("M156 70Q156 58 172 49", TEAL, 4) + path("M66 54L82 45H164", INK, 2.4) : hl([156, 58], [156, 108])) + icon("hollow", 30, 26, TEAL) },
  // gears
  "gear-spur/spur": made(gear(110, 66, 48, 16)),
  "gear-spur/ring": made(ringGear(110, 66, 44, 22), [110, 100]),
  "gear-spur/rack": made(rack(36, 58, 150, 9)),
  "gear-spur/meshgear": { at: [80, 66], draw: (p) => gear(80, 66, 40, 14) + fade(p, gear(147, 66, 31, 11, true, 0.25, 6, 0.28)) },
  "gear-spur/meshring": { at: [110, 66], draw: (p) => fade(p, ringGear(110, 66, 50, 26, true)) + gear(128, 66, 30, 10) },
  "gear-spur/meshrack": { at: [110, 50], draw: (p) => gear(110, 52, 42, 14) + fade(p, rack(34, 90, 154, 9, true)) },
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
  "gear-pulley/isosprocket": made(gear(110, 66, 54, 11, false, 0.2, 13, 0.2) + balls(110, 66, 24, 3, 9) + txt(110, 102, "ISO", 11, ON)),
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
};
