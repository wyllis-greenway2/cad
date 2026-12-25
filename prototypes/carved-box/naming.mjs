// Can a carving keep hold of its face with the app's own lasting names while the model changes?   node naming.mjs
// The exact body comes from the app's kernel and the faces from the app's `bodyParts`, as the page sees them.
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { bodyParts } from "../../app/src/compiler/body.ts";
import { carvingTool, Manifold, Mesh } from "./model.mjs";

await kernel.init();

const FRONT = "x_a:side:l_front", LEFT = "x_a:side:l_left";
/** What the carving step would store. */
const CARVE = { pitch: 10, width: 7, depth: 3, ripple: 0.6 };

const sketch = (points, sides) => ({ id: "s_a", type: "sketch", shape: "polygon", points, sides, plane: "XY", origin: 0 });
const block = ({ x0 = 0, x1 = 60, y0 = 0, y1 = 30, h = 40 } = {}) => [sketch([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], ["l_front", "l_right", "l_back", "l_left"]), { id: "x_a", type: "extrude", profile: "s_a", distance: h }];
const turn = (axis, value) => ({ id: "t", type: "transform", mode: "rotate", target: "x_a", axis, value, pivot: [0, 0, 0] });

const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / Math.hypot(...a));
const rot = (axis, deg) => (p) => {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), i = (axis + 1) % 3, j = (axis + 2) % 3, q = [...p];
  q[i] = c * p[i] - s * p[j]; q[j] = s * p[i] + c * p[j];
  return q;
};

const points = (part) => { const out = []; for (let i = 0; i < part.mesh.length; i += 3) out.push([part.mesh[i], part.mesh[i + 1], part.mesh[i + 2]]); return out; };
/**
 * The faces that answer to a lasting name: itself, an older name it still answers to, and every piece the app's record says it
 * was divided into (`split`, `dec_split_face_both_pieces`): a second piece has a name of its own.
 */
const named = (parts, name, result) => {
  const pieces = new Set(result.faceNames.filter((q) => q.name === name || q.split?.some(([face]) => face === name)).map((q) => q.name));
  return parts.filter((p) => p.kind === "plane" && p.stable && (pieces.has(p.stable) || p.stableAlso?.includes(name)));
};

/** Three ways of saying which way the flutes run on a face that has been found, and where they start. Each gives {o, u, v, n} or why it could not. */
const FRAMES = {
  /** from the world's directions, as the app lays a sketch plane on a face */
  world: (faces) => ({ u: faces[0].u, v: faces[0].v }),
  /** from the edge the carved face shares with its left neighbour */
  edge: (faces, parts, result, n) => {
    const e = result.edgeNames.find((x) => x.name.replace(/#\d+$/, "") === [FRONT, LEFT].sort().join("|"));
    if (!e) return "that edge is gone";
    const v = unit(sub(e.b, e.a));
    let u = unit(cross(v, n));
    const mid = mul(points(faces[0]).reduce(add), 1 / points(faces[0]).length);
    if (dot(sub(mid, e.a), u) < 0) u = mul(u, -1);
    return { u, v: cross(n, u), at: e.a };
  },
  /** from the neighbouring face itself: the flutes run along it and are counted from its plane */
  neighbour: (faces, parts, result, n) => {
    const from = named(parts, LEFT, result)[0];
    if (!from) return "that face is gone";
    const m = from.kernelPlane.n, flat = sub(m, mul(n, dot(m, n)));
    if (Math.hypot(...flat) < 0.1) return "that face no longer meets this one at an angle";
    const u = unit(mul(flat, -1));
    return { u, v: cross(n, u), at: mul(m, from.kernelPlane.d) };
  },
};

function frameOf(kind, faces, parts, result) {
  const n = faces[0].kernelPlane.n;
  const f = FRAMES[kind](faces, parts, result, n);
  if (typeof f === "string") return f;
  const pts = faces.flatMap(points), us = pts.map((p) => dot(p, f.u)), vs = pts.map((p) => dot(p, f.v));
  const u0 = f.at ? dot(f.at, f.u) : Math.min(...us), v0 = Math.min(...vs);
  const o = add(add(mul(f.u, u0), mul(f.v, v0)), mul(n, faces[0].kernelPlane.d));
  return { o, u: f.u, v: f.v, n, width: Math.max(...us) - u0, height: Math.max(...vs) - v0 };
}

/** The kernel's mesh, welded, as a Manifold. */
function solid(result) {
  const m = result.mesh, index = new Map(), verts = [], weld = [];
  for (let i = 0; i < m.vertices.length; i += 3) {
    const k = [0, 1, 2].map((j) => Math.round(m.vertices[i + j] * 1e4)).join(",");
    if (!index.has(k)) { index.set(k, verts.length / 3); verts.push(m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]); }
    weld.push(index.get(k));
  }
  const tris = [];
  for (let i = 0; i < m.triangles.length; i += 3) { const t = [0, 1, 2].map((k) => weld[m.triangles[i + k]]); if (new Set(t).size === 3) tris.push(...t); }
  return Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) }));
}

function carve(body, f) {
  const b = { x0: 0, x1: f.width, y0: 0, z0: 0, z1: f.height }, lay = { start: 0, pitch: CARVE.pitch };
  const [u, n, v, o] = [f.u, f.n, f.v, f.o];
  const tool = carvingTool(CARVE, b, lay, 0.3, 0.001).transform([...u, 0, ...mul(n, -1), 0, ...v, 0, ...o, 1]);
  return body.subtract(tool);
}

const slot = (id, target, pts, distance, mode = "cut") => [{ id: `s_${id}`, type: "sketch", shape: "polygon", points: pts, sides: pts.map((_, i) => `${id}${i}`), plane: "XY", origin: 0 }, { id: `x_${id}`, type: "extrude", profile: `s_${id}`, target, distance, mode }];

// [name, ops, how the same place on the body is carried to where it now is]
const same = (p) => p;
const cases = [
  ["as made", block(), same],
  ["made taller", block({ h: 55 }), same],
  ["right side pulled in (sketch)", block({ x1: 46 }), same],
  ["left side pulled in (sketch)", block({ x0: 14 }), (p) => add(p, [14, 0, 0])],
  ["front pushed in 8 by its name", [...block(), { id: "p", type: "faceExtrude", target: "x_a", ref: { name: FRONT, n: [0, -1, 0], d: 0, point: [30, 0, 20] }, distance: -8 }], (p) => add(p, [0, 8, 0])],
  ["a back corner cut off (new sketch line)", [sketch([[0, 0], [60, 0], [60, 20], [50, 30], [0, 30]], ["l_front", "l_right", "l_new", "l_back", "l_left"]), block()[1]], same],
  ["moved", [...block(), { id: "t", type: "transform", mode: "move", target: "x_a", vec: [25, -10, 5], axis: 0, value: 0 }], (p) => add(p, [25, -10, 5])],
  ["turned 90 about upright", [...block(), turn(2, 90)], rot(2, 90)],
  ["turned 30 about upright", [...block(), turn(2, 30)], rot(2, 30)],
  ["turned 180 about upright", [...block(), turn(2, 180)], rot(2, 180)],
  ["tipped over 90", [...block(), turn(0, 90)], rot(0, 90)],
  ["turned 90 about the face's own direction", [...block(), turn(1, 90)], rot(1, 90)],
  ["front left edge rounded 5", [...block(), { id: "f", type: "edgeMod", target: "x_a", mode: "fillet", value: 5, ref: [{ name: [FRONT, LEFT].sort().join("|"), a: [0, 0, 0], b: [0, 0, 40], mid: [0, 0, 20] }] }], same],
  ["slot down through the front", [...block(), ...slot("cut", "x_a", [[25, -5], [35, -5], [35, 12], [25, 12]], 40)], same],
  ["notch in the front, from the bottom", [...block(), ...slot("cut", "x_a", [[25, -5], [35, -5], [35, 12], [25, 12]], 15)], same],
  ["split in two by the part splitter", [...block(), { id: "g", type: "split", target: "x_a", grid: { x: [30], y: [], z: [] }, spread: 10 }], null],
  ["front line drawn again (new id)", [sketch([[0, 0], [60, 0], [60, 30], [0, 30]], ["l_again", "l_right", "l_back", "l_left"]), block()[1]], same],
];

let base = null;
for (const [name, ops, carried] of cases) {
  const result = kernel.evaluate({ params: {}, names: true, ops }, { tolerance: 0.01, angular: 0.1 });
  const failed = result.ops.filter((o) => o.error);
  console.log(`\n${name}${failed.length ? "  STEP ERROR: " + failed.map((o) => o.error).join("; ") : ""}`);
  const parts = bodyParts(result), faces = named(parts, FRONT, result);
  if (!faces.length) { console.log(`  face NOT FOUND: the step would be marked broken. Flat faces now: ${parts.filter((p) => p.kind === "plane" && p.stable).map((p) => p.stable).join(", ")}`); continue; }
  console.log(`  face found: ${faces.length} piece(s): ${faces.map((p) => p.stable).join(", ")}${result.bodies?.length > 1 ? ` on ${new Set(faces.map((p) => p.of)).size} of ${result.bodies.length} bodies` : ""}`);
  // every flat face that looks the way the carved face does, to see what the pieces of a divided face are called
  if (/slot down|splitter/.test(name)) for (const p of parts.filter((p) => p.kind === "plane" && p.stable && dot(p.kernelPlane.n, faces[0].kernelPlane.n) > 0.999)) { const xs = points(p).map((q) => q[0]); console.log(`    facing the same way: ${p.stable}  x ${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)}${p.of ? "  body " + p.of : ""}`); }
  base ??= Object.fromEntries(Object.keys(FRAMES).map((k) => [k, frameOf(k, faces, parts, result)]));
  for (const kind of Object.keys(FRAMES)) {
    const f = frameOf(kind, faces, parts, result);
    if (typeof f === "string") { console.log(`  ${kind.padEnd(9)} LOST: ${f}`); continue; }
    if (!carried) { console.log(`  ${kind.padEnd(9)} one pattern ${f.width.toFixed(1)} wide from x ${f.o[0].toFixed(1)}`); continue; }
    // where the pattern should be: the first one, carried as the body was
    const was = base[kind], u = sub(carried(add(was.o, was.u)), carried(was.o));
    const angle = (Math.acos(Math.max(-1, Math.min(1, dot(u, f.u)))) * 180) / Math.PI, slid = dot(sub(f.o, carried(was.o)), u);
    console.log(`  ${kind.padEnd(9)} ${angle < 0.01 && Math.abs(slid) < 0.01 ? "stays put" : `WRONG: turned ${angle.toFixed(0)} deg, slid ${slid.toFixed(1)} mm`}`);
  }
  const f = frameOf("neighbour", faces, parts, result);
  if (typeof f !== "string") {
    try {
      const out = carve(solid(result), f);
      console.log(`  carved: ${out.status()}, ${out.decompose().length} piece(s)`);
    } catch (e) { console.log(`  carve failed: ${e.message}`); }
  }
}

// a face that runs into a raised wall: the carving shape reaches 3 mm past the face's edges
const step = [sketch([[0, 0], [40, 0], [40, -10], [60, -10], [60, 30], [0, 30]], ["l_front", "l_wall", "l_low", "l_right", "l_back", "l_left"]), block()[1]];
const result = kernel.evaluate({ params: {}, names: true, ops: step }, { tolerance: 0.01, angular: 0.1 });
const parts = bodyParts(result), f = frameOf("neighbour", named(parts, FRONT, result), parts, result), body = solid(result);
const beside = Manifold.cube([15, 12, 40]).translate([40.001, -10, 0]);
console.log(`\nthe face ends against a raised wall\n  material lost beyond the wall: ${(body.intersect(beside).volume() - carve(body, f).intersect(beside).volume()).toFixed(0)} mm3 (should be 0)`);
