// What the two scripts here share: the app's kernel and faces, the frame a carving takes on a face, and the carving itself.
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { bodyParts } from "../../app/src/compiler/body.ts";
import { carvingTool, Manifold, Mesh, CrossSection } from "./model.mjs";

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

/**
 * The outline the carving shape may fill, in the face's own (u, v): the face, and `over` past each edge where the body falls away.
 * Where the body goes on outward (a raised wall) it stops at the edge.
 */
function reach(body, faces, f, over = 3) {
  const m = body.getMesh(), np = m.numProp, P = (i) => [0, 1, 2].map((j) => m.vertProperties[i * np + j]);
  const key = (p) => p.map((v) => Math.round(v * 1e3)).join(",");
  const onFace = new Set(faces.flatMap((p) => { const q = points(p), out = []; for (let i = 0; i < q.length; i += 3) out.push(q.slice(i, i + 3).map(key).sort().join("|")); return out; }));
  const to2 = (p) => [dot(sub(p, f.o), f.u), dot(sub(p, f.o), f.v)];
  const tris = [], edges = new Map();
  for (let t = 0; t < m.triVerts.length / 3; t++) {
    const ix = [0, 1, 2].map((k) => m.triVerts[t * 3 + k]), pts = ix.map(P), mine = onFace.has(pts.map(key).sort().join("|"));
    if (mine) tris.push(pts.map(to2));
    for (let k = 0; k < 3; k++) {
      const e = [ix[k], ix[(k + 1) % 3]].sort((a, b) => a - b).join("-");
      (edges.get(e) ?? edges.set(e, []).get(e)).push({ mine, a: pts[k], b: pts[(k + 1) % 3], third: pts[(k + 2) % 3] });
    }
  }
  const area = (q) => (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
  const face = CrossSection.ofPolygons(tris.map((q) => (area(q) < 0 ? [...q].reverse() : q)), "NonZero");
  const walls = [];
  for (const sides of edges.values()) {
    const mine = sides.find((s) => s.mine), other = sides.find((s) => !s.mine);
    if (!mine || !other || dot(sub(other.third, mine.a), f.n) < 1e-4) continue; // (not an edge of the face, or the body falls away there)
    const a = to2(mine.a), b = to2(mine.b), len = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let out = [d[1], -d[0]];
    const c = to2(mine.third);
    if ((c[0] - a[0]) * out[0] + (c[1] - a[1]) * out[1] > 0) out = [-out[0], -out[1]];
    const at = (p, along, away) => [p[0] + d[0] * along + out[0] * away, p[1] + d[1] * along + out[1] * away];
    const strip = [at(a, -over, 0), at(b, over, 0), at(b, over, 2 * over), at(a, -over, 2 * over)];
    const turned = (strip[1][0] - strip[0][0]) * (strip[2][1] - strip[0][1]) - (strip[1][1] - strip[0][1]) * (strip[2][0] - strip[0][0]);
    walls.push(turned < 0 ? strip.reverse() : strip);
  }
  let grown = face.offset(over, "Miter");
  if (walls.length) grown = grown.subtract(CrossSection.ofPolygons(walls, "NonZero"));
  return { outline: grown.add(face), walls: walls.length };
}

/** The carving as a solid to take away from this face of this body. */
function carvingFor(body, faces, f) {
  const b = { x0: 0, x1: f.width, y0: 0, z0: 0, z1: f.height }, lay = { start: 0, pitch: CARVE.pitch };
  const { outline, walls } = reach(body, faces, f);
  const prism = outline.extrude(40).translate([0, 0, -20]).rotate([90, 0, 0]); // (u, v, deep) laid as the carving tool is: x = u, z = v
  const [u, n, v, o] = [f.u, f.n, f.v, f.o];
  return { tool: carvingTool(CARVE, b, lay, 0.3, 0.001).intersect(prism).transform([...u, 0, ...mul(n, -1), 0, ...v, 0, ...o, 1]), walls };
}
const carve = (body, faces, f) => body.subtract(carvingFor(body, faces, f).tool);

const slot = (id, target, pts, distance, mode = "cut") => [{ id: `s_${id}`, type: "sketch", shape: "polygon", points: pts, sides: pts.map((_, i) => `${id}${i}`), plane: "XY", origin: 0 }, { id: `x_${id}`, type: "extrude", profile: `s_${id}`, target, distance, mode }];

export { kernel, bodyParts, Manifold, CARVE, FRONT, LEFT, sketch, block, turn, slot, add, sub, mul, dot, rot, points, named, FRAMES, frameOf, solid, carvingFor, carve };
