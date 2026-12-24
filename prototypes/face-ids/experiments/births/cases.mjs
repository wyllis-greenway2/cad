// Scratch. Graphs in the app's own op format. Rectangles have sketch element ids S,E,N,W (bottom, right, top, left), so an id's words can be checked against where the face is.
export const CASES = [];
const frame = (z) => ({ origin: [0, 0, z], xDir: [1, 0, 0], normal: [0, 0, 1] });
const poly = (id, points, sides, z = 0, extra = {}) => ({ id, type: "sketch", shape: "polygon", points, sides, plane: "XY", origin: 0, frame: frame(z), ...extra });
const rectPts = (w, d, cx = 0, cy = 0) => [[cx - w / 2, cy - d / 2], [cx + w / 2, cy - d / 2], [cx + w / 2, cy + d / 2], [cx - w / 2, cy + d / 2]];
const rect = (id, w, d, z = 0, cx = 0, cy = 0, shift = 0) => { const p = rectPts(w, d, cx, cy), s = ["S", "E", "N", "W"].map((x) => `${id}.${x}`); return poly(id, p.map((_, i) => p[(i + shift) % 4]), s.map((_, i) => s[(i + shift) % 4]), z); };
const loft = (sections, extra = {}) => ({ id: "L", type: "loft", sections: sections.map((s) => ({ profile: s, holes: [] })), smooth: false, mode: "add", ...extra });

// ---------------- lofts
const two = (p) => ({ ops: [rect("a", p.w, p.d), rect("b", p.w2, p.d2, p.h, p.x, p.y, p.shift ?? 0), loft(["a", "b"], p.extra)] });
const V2 = [{ w: 20, d: 16, w2: 14, d2: 10, h: 30, x: 0, y: 0 }, { w: 40, d: 12, w2: 34, d2: 8, h: 30, x: 0, y: 0 }, { w: 20, d: 16, w2: 26, d2: 22, h: 50, x: 2, y: -1 }, { w: 9, d: 30, w2: 7, d2: 20, h: 80, x: -3, y: 4 }];
CASES.push({ name: "L1 loft ruled, 2 rectangles", graph: two, variants: V2, show: true });
const three = (smooth) => (p) => ({ ops: [rect("a", p.w, p.d), rect("b", p.m, p.m - 2, p.h1), rect("c", p.w2, p.d2, p.h2), loft(["a", "b", "c"], { smooth })] });
const V3 = [{ w: 20, d: 16, m: 24, w2: 18, d2: 14, h1: 25, h2: 50 }, { w: 30, d: 20, m: 34, w2: 26, d2: 18, h1: 25, h2: 60 }, { w: 20, d: 16, m: 17, w2: 14, d2: 12, h1: 20, h2: 55 }, { w: 12, d: 26, m: 16, w2: 10, d2: 24, h1: 40, h2: 70 }];
// (a BSpline face's normal comes back unscaled: only the direction is read)
const nz = (f) => { const n = f.normalAt(); return n.z / Math.hypot(n.x, n.y, n.z); };
const half = (f, p) => (Math.abs(nz(f)) > 0.99 ? "" : f.center.z < p.h1 ? ".lower" : ".upper");
CASES.push({ name: "L2 loft ruled, 3 rectangles", graph: three(false), variants: V3, zone: half, show: true });
CASES.push({ name: "L3 loft smooth, 3 rectangles", graph: three(true), variants: V3, show: true });
CASES.push({ name: "L4 loft, start point of section 2 moved", graph: two, variants: [V2[0], { ...V2[0], shift: 1 }, { ...V2[0], shift: 2 }], claims: false });
CASES.push({ name: "L5 loft matched (gear path, smooth, no check)", graph: two, variants: V2.map((v) => ({ ...v, extra: { matched: true, smooth: true } })) });
CASES.push({ name: "L6 loft limited degree (gear path)", graph: three(true) , variants: V3.map((v) => v) });
CASES.at(-1).graph = (p) => { const g = three(true)(p); g.ops.at(-1).maxDegree = 2; return g; };
const holed = (p) => ({ ops: [rect("a", p.w, p.d), rect("b", p.w2, p.d2, p.h), rect("ha", p.q, p.q), rect("hb", p.q - 1, p.q - 1, p.h), { id: "L", type: "loft", sections: [{ profile: "a", holes: ["ha"] }, { profile: "b", holes: ["hb"] }], smooth: false, mode: "add" }] });
CASES.push({ name: "L7 loft with a hole", graph: holed, variants: [{ w: 30, d: 30, w2: 24, d2: 24, h: 30, q: 8 }, { w: 40, d: 24, w2: 36, d2: 20, h: 30, q: 6 }, { w: 30, d: 30, w2: 34, d2: 34, h: 60, q: 12 }], claims: false, show: true,
  zone: (f) => (Math.abs(f.normalAt().z) > 0.99 ? "" : (f.center.x * f.normalAt().x + f.center.y * f.normalAt().y < 0 ? ".hole" : "")) });
// rectangle to circle: the app's "split to match" gives the circle four arcs
const arcs = (id, r, z, turn = 0) => { const at = (a) => [r * Math.cos(((a + turn) * Math.PI) / 180), r * Math.sin(((a + turn) * Math.PI) / 180)]; const c = [225, 315, 45, 135]; return poly(id, c.map(at), ["S", "E", "N", "W"].map((s) => `circle~${s}`), z, { mids: [270, 0, 90, 180].map(at) }); };
CASES.push({ name: "L8 loft rectangle to split circle", graph: (p) => ({ ops: [rect("a", p.w, p.d), arcs("b", p.r, p.h), loft(["a", "b"])] }), variants: [{ w: 20, d: 20, r: 7, h: 30 }, { w: 30, d: 16, r: 6, h: 40 }, { w: 14, d: 14, r: 9, h: 60 }], show: true });
const circ = (id, radius, z) => ({ id, type: "sketch", shape: "circle", sides: [id + "c"], radius, plane: "XY", origin: 0, frame: frame(z) });
CASES.push({ name: "L9 loft circle to circle", graph: (p) => ({ ops: [circ("a", p.r, 0), circ("b", p.s, p.h), loft(["a", "b"])] }), variants: [{ r: 10, s: 7, h: 30 }, { r: 12, s: 14, h: 30 }, { r: 5, s: 4, h: 50 }], claims: false, halves: true, show: true });
CASES.push({ name: "L10 loft 4 sides to 5 sides (kernel splits)", graph: (p) => ({ ops: [rect("a", p.w, p.w), poly("b", [0, 1, 2, 3, 4].map((i) => [p.r * Math.cos(-2 + i * 1.2566), p.r * Math.sin(-2 + i * 1.2566)]), ["p0", "p1", "p2", "p3", "p4"], p.h), loft(["a", "b"])] }), variants: [{ w: 20, r: 9, h: 30 }, { w: 30, r: 9, h: 40 }], claims: false });

// ---------------- extrude base, then round or bevel
const box = (p) => [rect("k", p.w, p.d), { id: "B", type: "extrude", profile: "k", distance: p.h, mode: "add" }];
const P3 = (p, c) => [(c[0] * p.w) / 2, (c[1] * p.d) / 2, c[2] * p.h];
const edge = (p, a, b) => ({ a: P3(p, a), b: P3(p, b), mid: P3(p, a.map((v, i) => (v + b[i]) / 2)) });
const TOP = [[[-1, -1, 1], [1, -1, 1]], [[1, -1, 1], [1, 1, 1]], [[1, 1, 1], [-1, 1, 1]], [[-1, 1, 1], [-1, -1, 1]]];
const BOT = TOP.map((e) => e.map((c) => [c[0], c[1], 0]));
const UP = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [[x, y, 0], [x, y, 1]]);
const mod = (id, target, ref, value, mode = "fillet") => ({ id, type: "edgeMod", target, ref, mode, value });
const VB = [{ w: 30, d: 20, h: 10, r: 2 }, { w: 50, d: 20, h: 10, r: 3 }, { w: 30, d: 44, h: 25, r: 1 }, { w: 16, d: 16, h: 16, r: 2.5 }];
const rounded = (name, picks, mode, variants = VB) => CASES.push({ name, graph: (p) => ({ ops: [...box(p), mod("F", "B", picks.map((e) => edge(p, ...e)), p.r, mode)] }), variants, show: name.startsWith("F3") });
rounded("F1 fillet one edge", [TOP[1]], "fillet");
rounded("F2 fillet top four (chain)", TOP, "fillet");
rounded("F3 fillet all twelve (corner patches)", [...TOP, ...BOT, ...UP], "fillet");
rounded("F4 fillet three edges at one corner", [TOP[0], TOP[1], UP[1]], "fillet");
rounded("F5 chamfer three edges at one corner", [TOP[0], TOP[1], UP[1]], "chamfer");
rounded("F6 chamfer all twelve", [...TOP, ...BOT, ...UP], "chamfer");
// fillet after fillet
CASES.push({ name: "F7 fillet upright, then top chain", graph: (p) => { const r = p.r; const g = [...box(p), mod("F", "B", [edge(p, ...UP[1])], r + 1)];
  const [w, d, h, s] = [p.w / 2, p.d / 2, p.h, r + 1]; return { ops: [...g, mod("G", "F", [{ a: [-w, -d, h], b: [w - s, -d, h], mid: [-s / 2, -d, h] }], r)] }; }, variants: VB, show: true });
// region (hand-built) path: a fillet bigger than the face it runs into
CASES.push({ name: "R1 region fillet, one edge, radius past the face", graph: (p) => ({ ops: [...box(p), mod("F", "B", [edge(p, ...TOP[1])], p.r)] }), variants: [{ w: 30, d: 20, h: 4, r: 6 }, { w: 50, d: 20, h: 4, r: 7 }, { w: 30, d: 40, h: 5, r: 8 }], claims: false, show: true });
CASES.push({ name: "R2 region fillet, two edges", graph: (p) => ({ ops: [...box(p), mod("F", "B", [edge(p, ...TOP[1]), edge(p, ...TOP[3])], p.r)] }), variants: [{ w: 30, d: 20, h: 4, r: 6 }, { w: 50, d: 20, h: 4, r: 7 }], claims: false });
CASES.push({ name: "R3 fillet size crossing kernel to region", graph: (p) => ({ ops: [...box(p), mod("F", "B", [edge(p, ...TOP[1])], p.r)] }), variants: [{ w: 30, d: 20, h: 4, r: 2 }, { w: 30, d: 20, h: 4, r: 6 }], claims: false, expectGone: ["B:side(k.E)"], show: true }); // (at r=6 the round takes the whole 4 mm side face: it really is gone)
// fillet after loft
const LP = (p, i, top) => { const [w, d, z] = top ? [p.w2, p.d2, p.h] : [p.w, p.d, 0]; const c = rectPts(w, d)[i % 4]; return [c[0], c[1], z]; };
const ledge = (p, i, top) => { const a = LP(p, i, top), b = LP(p, i + 1, top); return { a, b, mid: a.map((v, k) => (v + b[k]) / 2) }; };
const VL = [{ w: 30, d: 24, w2: 26, d2: 20, h: 30, r: 2 }, { w: 40, d: 20, w2: 36, d2: 16, h: 30, r: 3 }, { w: 30, d: 24, w2: 34, d2: 28, h: 40, r: 1.5 }];
const lf = (p, refs, mode = "fillet", smooth = false) => ({ ops: [rect("a", p.w, p.d), rect("b", p.w2, p.d2, p.h), loft(["a", "b"], { smooth }), mod("F", "L", refs, p.r, mode)] });
CASES.push({ name: "F8 loft, fillet one top edge", graph: (p) => lf(p, [ledge(p, 1, true)]), variants: VL, show: true });
CASES.push({ name: "F9 loft, fillet all top and bottom edges", graph: (p) => lf(p, [0, 1, 2, 3].flatMap((i) => [ledge(p, i, true), ledge(p, i, false)])), variants: VL });
CASES.push({ name: "F10 loft, chamfer top edges", graph: (p) => lf(p, [0, 1, 2, 3].map((i) => ledge(p, i, true)), "chamfer"), variants: VL });

// ---------------- push and pull a face
const push = (id, target, n, point, distance) => ({ id, type: "faceExtrude", target, ref: { n, d: n[0] * point[0] + n[1] * point[1] + n[2] * point[2], point }, distance });
const VP = [{ w: 30, d: 20, h: 10, t: 5 }, { w: 50, d: 24, h: 10, t: 12 }, { w: 14, d: 40, h: 25, t: 3 }];
const top = (p) => push("P", "B", [0, 0, 1], [0, 0, p.h], p.t);
CASES.push({ name: "P1 pull the top of a box", graph: (p) => ({ ops: [...box(p), top(p)] }), variants: VP, show: true });
CASES.push({ name: "P2 push the top in", graph: (p) => ({ ops: [...box(p), { ...top(p), distance: -p.t / 2 }] }), variants: VP, show: true });
CASES.push({ name: "P3 pull the top, sign changes between edits", graph: (p) => ({ ops: [...box(p), { ...top(p), distance: p.s * p.t / 2 }] }), variants: [{ ...VP[0], s: 1 }, { ...VP[0], s: -1 }], show: true });
CASES.push({ name: "P4 pull a side", graph: (p) => ({ ops: [...box(p), push("P", "B", [1, 0, 0], [p.w / 2, 0, p.h / 2], p.t)] }), variants: VP, show: true });
const boss = (p) => [...box(p), rect("m", p.a, p.a, p.h), { id: "C", type: "extrude", profile: "m", distance: p.a, mode: "add", target: "B" }];
const VS = [{ w: 40, d: 40, h: 10, a: 12, t: 4 }, { w: 60, d: 40, h: 12, a: 16, t: 9 }, { w: 30, d: 30, h: 6, a: 8, t: 2 }];
const bz = (f, p) => (f.center.z > p.h + 0.1 || (f.center.z > p.h - 0.01 && Math.abs(f.center.x) <= p.a / 2 + 2 && f.normalAt().z > 0.99 && f.center.z > p.h) ? ".boss" : "");
CASES.push({ name: "P5 pull the side of a boss", graph: (p) => ({ ops: [...boss(p), push("P", "C", [1, 0, 0], [p.a / 2, 0, p.h + p.a / 2], p.t)] }), variants: VS, zone: bz, claims: false, show: true });
CASES.push({ name: "P6 push the side of a boss in", graph: (p) => ({ ops: [...boss(p), push("P", "C", [1, 0, 0], [p.a / 2, 0, p.h + p.a / 2], -p.t / 2)] }), variants: VS, zone: bz, claims: false });
const holedBox = (p) => [rect("k", p.w, p.d), rect("o", p.q, p.q), { id: "B", type: "extrude", profile: "k", holes: ["o"], distance: p.h, mode: "add" }];
CASES.push({ name: "P7 pull a top with a hole in it", graph: (p) => ({ ops: [...holedBox(p), push("P", "B", [0, 0, 1], [p.w / 2 - 1, 0, p.h], p.t)] }), variants: [{ w: 30, d: 30, h: 10, q: 8, t: 5 }, { w: 40, d: 30, h: 12, q: 12, t: 9 }], claims: false,
  zone: (f) => (Math.abs(f.normalAt().z) > 0.99 ? "" : (f.center.x * f.normalAt().x + f.center.y * f.normalAt().y < 0 ? ".hole" : "")), show: true });
CASES.push({ name: "P8 pull a top after its edges were filleted", graph: (p) => ({ ops: [...box(p), mod("F", "B", TOP.map((e) => edge(p, ...e)), p.r), push("P", "F", [0, 0, 1], [0, 0, p.h], p.t)] }), variants: VB.map((v) => ({ ...v, t: 4 })), claims: false, zone: (f, p) => (Math.abs(f.normalAt().z) < 0.45 && f.center.z > p.h + 0.1 ? ".pulled" : ""), show: true });
CASES.push({ name: "P9 pull the top of a loft", graph: (p) => ({ ops: [rect("a", p.w, p.d), rect("b", p.w2, p.d2, p.h), loft(["a", "b"]), push("P", "L", [0, 0, 1], [0, 0, p.h], p.t)] }), variants: VL.map((v) => ({ ...v, t: 6 })), show: true,
  zone: (f, p) => (Math.abs(f.normalAt().z) > 0.99 ? "" : f.center.z > p.h ? ".pulled" : "") });
CASES.push({ name: "P10 pull the top twice", graph: (p) => ({ ops: [...box(p), top(p), { ...push("Q", "P", [0, 0, 1], [0, 0, p.h + p.t], p.t) }] }), variants: VP });
CASES.push({ name: "P11 fillet the top edges of a pulled top", graph: (p) => ({ ops: [...box(p), top(p), mod("F", "P", TOP.map((e) => { const q = { ...p, h: p.h + p.t }; return edge(q, ...e); }), 1)] }), variants: VP });

// ---------------- further probes of the app's other paths
const withHoles = (p) => { const hs = ["ha", "hm", "hb"]; return { ops: [rect("a", p.w, p.w), rect("b", p.m, p.m, p.h1), rect("c", p.w, p.w, p.h2), rect("ha", p.q, p.q), rect("hm", p.q + 3, p.q + 3, p.h1), rect("hb", p.q, p.q, p.h2), { id: "L", type: "loft", sections: [["a", "ha"], ["b", "hm"], ["c", "hb"]].map(([profile, h]) => ({ profile, holes: [h] })), smooth: false, mode: "add" }] }; };
CASES.push({ name: "L11 loft ruled 3 sections with a hole", graph: withHoles, variants: [{ w: 30, m: 36, q: 8, h1: 20, h2: 40 }, { w: 40, m: 34, q: 12, h1: 30, h2: 50 }], claims: false,
  zone: (f, p) => (Math.abs(nz(f)) > 0.99 ? "" : (f.center.x * f.normalAt().x + f.center.y * f.normalAt().y < 0 ? ".hole" : "") + (f.center.z < p.h1 ? ".lower" : ".upper")) });
CASES.push({ name: "L12 loft ruled: a middle section is added (structural edit)", graph: (p) => (p.mid ? three(false)(p) : { ops: [rect("a", p.w, p.d), rect("c", p.w2, p.d2, p.h2), loft(["a", "c"])] }), variants: [{ ...V3[0], mid: false }, { ...V3[0], mid: true }], claims: false, zone: half });
CASES.push({ name: "L13 loft smooth: a middle section is added", graph: (p) => (p.mid ? three(true)(p) : { ops: [rect("a", p.w, p.d), rect("c", p.w2, p.d2, p.h2), loft(["a", "c"], { smooth: true })] }), variants: [{ ...V3[0], mid: false }, { ...V3[0], mid: true }] });
// cylinder rim
const cyl = (p) => [circ("k", p.R, 0), { id: "B", type: "extrude", profile: "k", distance: p.h, mode: "add" }];
const rim = (p, mode = "fillet") => ({ ops: [...cyl(p), mod("F", "B", [{ a: [-p.R, 0, p.h], b: [p.R, 0, p.h], mid: [0, p.R, p.h] }], p.r, mode)] });
CASES.push({ name: "C1 cylinder rim fillet (kernel)", graph: rim, variants: [{ R: 10, h: 12, r: 2 }, { R: 16, h: 30, r: 4 }], claims: false, halves: true, show: true });
CASES.push({ name: "C2 cylinder rim fillet bigger than the wall (region, revolved tool)", graph: rim, variants: [{ R: 20, h: 3, r: 5 }, { R: 24, h: 3, r: 6 }], claims: false, halves: true, show: true });
// two edges between the same two faces: a slot through the middle of the top front edge
const slot = (p) => [...box(p), rect("s", p.q, p.q, p.h, 0, -p.d / 2), { id: "S", type: "extrude", profile: "s", distance: -p.h / 2, mode: "cut", target: "B" }];
const seg = (p, x0, x1) => ({ a: [x0, -p.d / 2, p.h], b: [x1, -p.d / 2, p.h], mid: [(x0 + x1) / 2, -p.d / 2, p.h] });
CASES.push({ name: "N1 two edges between the same two faces, both filleted", graph: (p) => ({ ops: [...slot(p), mod("F", "S", [seg(p, -p.w / 2, -p.q / 2), seg(p, p.q / 2, p.w / 2)], p.r)] }), variants: [{ w: 30, d: 20, h: 10, q: 8, r: 1.5 }, { w: 40, d: 24, h: 12, q: 10, r: 2 }], claims: false,
  zone: (f) => (f.center.x < -1 ? ".left" : f.center.x > 1 ? ".right" : ""), show: true });
// boss: concave edge at its foot
CASES.push({ name: "H1 fillet at the foot of a boss (concave)", graph: (p) => ({ ops: [...boss(p), mod("F", "C", [{ a: [p.a / 2, -p.a / 2, p.h], b: [p.a / 2, p.a / 2, p.h], mid: [p.a / 2, 0, p.h] }], 1.5)] }), variants: VS, claims: false, zone: bz, show: true });
// a size that changes along the edge
CASES.push({ name: "V1 fillet with sizes along the edge", graph: (p) => { const g = mod("F", "B", [edge(p, ...TOP[1])], p.r); g.stations = [[0, p.r], [0.5, p.r * 1.5], [1, p.r]]; return { ops: [...box(p), g] }; }, variants: VB });
// the other way a face is pulled in the app: faceExtend (slab, not a prism)
CASES.push({ name: "X1 faceExtend on a box top", graph: (p) => ({ ops: [...box(p), { ...top(p), type: "faceExtend" }] }), variants: VP, show: true });
CASES.push({ name: "X2 faceExtend pushes a box top in", graph: (p) => ({ ops: [...box(p), { ...top(p), type: "faceExtend", distance: -p.t / 2 }] }), variants: VP, show: true });
CASES.push({ name: "X3 faceExtend pulls a chamfered top (neighbours carried on)", graph: (p) => ({ ops: [...box(p), mod("F", "B", TOP.map((e) => edge(p, ...e)), p.r, "chamfer"), { ...push("P", "F", [0, 0, 1], [0, 0, p.h], p.r / 2), type: "faceExtend" }] }), variants: VB, claims: false, show: true });
// a rod with a flat: the flat meets the round wall in two upright lines whose end faces are the same too
const flat = (p) => [...cyl(p), rect("s", 2 * p.R, 2 * p.R, 0, p.R + p.c, 0), { id: "S", type: "extrude", profile: "s", distance: p.h, mode: "cut", target: "B" }];
const fl = (p, y) => ({ a: [p.c, y, 0], b: [p.c, y, p.h], mid: [p.c, y, p.h / 2] });
CASES.push({ name: "N2 rod with a flat: both flat edges filleted", graph: (p) => { const y = Math.sqrt(p.R * p.R - p.c * p.c); return { ops: [...flat(p), mod("F", "S", [fl(p, y), fl(p, -y)], p.r)] }; }, variants: [{ R: 10, h: 12, c: 6, r: 1.5 }, { R: 16, h: 30, c: 8, r: 2 }], claims: false, zone: (f) => (f.center.y < -1 ? ".south" : f.center.y > 1 ? ".north" : ""), show: true });
