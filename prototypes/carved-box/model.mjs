// THROWAWAY prototype (CLAUDE.md rule 9). A recipe is the only thing stored; the exact box and the cutting shapes are made by the
// app's kernel (OCCT), the carving and the cuts are made on a mesh (Manifold). Nothing goes from the mesh back into the kernel.
import Module from "manifold-3d";
import { loadOC } from "../../app/src/compiler/kernel/occt/oc.mjs";

await loadOC();
const { makeBox, makeCylinder } = await import("../../app/node_modules/replicad/dist/replicad.js");
const wasm = await Module();
wasm.setup();
export const { Manifold, Mesh, CrossSection } = wasm;

export const NAMES = ["front", "back", "left", "right", "top", "bottom", "fillet", "carving", "hole"];
const id = (name) => NAMES.indexOf(name);

/** A kernel shape as a Manifold: its corners welded, every triangle carrying the id of the face it came from. */
export function toMesh(shape, nameOf, tolerance) {
  const m = shape.mesh({ tolerance, angularTolerance: 0.1 });
  const index = new Map(), verts = [], weld = [];
  for (let i = 0; i < m.vertices.length; i += 3) {
    const p = [m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]];
    const k = p.map((v) => Math.round(v * 1e5)).join(",");
    if (!index.has(k)) { index.set(k, verts.length / 3); verts.push(...p); }
    weld.push(index.get(k));
  }
  const tris = [], faceID = [];
  for (const g of m.faceGroups) {
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const t = [0, 1, 2].map((k) => weld[m.triangles[i + k]]);
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
      tris.push(...t);
    }
    const first = faceID.length;
    const name = nameOf(tris.slice(first * 3).map((v) => verts.slice(v * 3, v * 3 + 3)));
    while (faceID.length < tris.length / 3) faceID.push(id(name));
  }
  return Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris), faceID: new Uint32Array(faceID) }));
}

/** Which side of the box a kernel face is on, read from where its corners are. */
const sideName = (b) => (pts) => {
  const on = (axis, v) => pts.every((p) => Math.abs(p[axis] - v) < 1e-4);
  return on(1, b.y0) ? "front" : on(1, b.y1) ? "back" : on(0, b.x0) ? "left" : on(0, b.x1) ? "right" : on(2, b.z1) ? "top" : on(2, b.z0) ? "bottom" : "fillet";
};

/** Where the flutes start and how far apart they are, for the three ways a pattern can follow its face. */
export function layout(carve, b) {
  const width = b.x1 - b.x0;
  if (carve.follow === "refit") {
    const count = Math.floor(width / carve.pitch);
    return { start: b.x0, pitch: width / Math.max(count, 1), count };
  }
  const start = carve.follow === "model" ? 0 : b.x0; // "model": fixed in space; "edge": fixed to the face's left edge
  return { start, pitch: carve.pitch, count: Math.floor(width / carve.pitch) };
}

/** How deep the carving goes at (x, z), measured from the plain face. Vertical flutes, with an optional uneven ripple over them. */
export function depthAt(carve, lay, x, z) {
  const u = x - lay.start;
  const t = (((u % lay.pitch) + lay.pitch) % lay.pitch) - lay.pitch / 2; // from the middle of the flute's bay
  const s = (2 * t) / carve.width;
  const flute = Math.abs(s) < 1 ? carve.depth * Math.sqrt(1 - s * s) : 0;
  const ripple = carve.ripple * (0.5 + 0.25 * Math.sin(0.9 * u + 1.7 * Math.sin(0.31 * z)) + 0.25 * Math.sin(0.73 * z + 1.3 * Math.sin(0.47 * u)));
  return flute + ripple;
}

/** The carving as a closed solid to take away: from outside the face down to the depth, running past every edge of the face. */
export function carvingTool(carve, b, lay, step, lift) {
  const over = 3;
  const nx = Math.ceil((b.x1 - b.x0 + 2 * over) / step), nz = Math.ceil((b.z1 - b.z0 + 2 * over) / step);
  const X = (i) => b.x0 - over + ((b.x1 - b.x0 + 2 * over) * i) / nx;
  const Z = (k) => b.z0 - over + ((b.z1 - b.z0 + 2 * over) * k) / nz;
  const n = (nx + 1) * (nz + 1), verts = new Float32Array(n * 6), tris = [];
  const at = (i, k, deep) => k * (nx + 1) + i + (deep ? n : 0);
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const d = depthAt(carve, lay, X(i), Z(k));
    verts.set([X(i), b.y0 - over, Z(k)], at(i, k, false) * 3);
    verts.set([X(i), b.y0 + (d > 0 ? d : -lift), Z(k)], at(i, k, true) * 3);
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    for (const deep of [false, true]) {
      const a = at(i, k, deep), c = at(i + 1, k, deep), d = at(i + 1, k + 1, deep), e = at(i, k + 1, deep);
      if (deep) tris.push(a, d, c, a, e, d); else tris.push(a, c, d, a, d, e);
    }
  }
  const wall = (p, q) => tris.push(p, q + n, p + n, p, q, q + n);
  for (let i = 0; i < nx; i++) { wall(at(i + 1, 0), at(i, 0)); wall(at(i, nz), at(i + 1, nz)); }
  for (let k = 0; k < nz; k++) { wall(at(0, k), at(0, k + 1)); wall(at(nx, k + 1), at(nx, k)); }
  return Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: verts, triVerts: new Uint32Array(tris), faceID: new Uint32Array(tris.length / 3).fill(id("carving")) }));
}

/**
 * The whole model made again from its recipe.
 * recipe: { box: {x0,x1,y0,y1,z0,z1}, fillet?: radius on the top front edge, carve?: {pitch,width,depth,ripple,follow}, holes?: [{x,z,r,deep}] }
 * `lift`: how far the tool stands off the plain face where nothing is carved (0 = lying exactly on it).
 */
export function build(recipe, { step = 0.3, tolerance = 0.01, lift = 0.001 } = {}) {
  const b = recipe.box;
  const t0 = performance.now();
  let exact = makeBox([b.x0, b.y0, b.z0], [b.x1, b.y1, b.z1]);
  if (recipe.fillet) exact = exact.fillet(recipe.fillet, (e) => e.inDirection("X").containsPoint([(b.x0 + b.x1) / 2, b.y0, b.z1]));
  let mesh = toMesh(exact, sideName(b), tolerance);
  const kernelMs = performance.now() - t0;
  const notes = [];
  let lay = null;
  if (recipe.carve) {
    lay = layout(recipe.carve, b);
    if (lay.count < 1) notes.push("BROKEN STEP: the face is narrower than one flute");
    else mesh = mesh.subtract(carvingTool(recipe.carve, b, lay, step, lift));
  }
  for (const h of recipe.holes ?? []) {
    const out = 5; // the tool starts this far outside the plain face, so it also goes through whatever stands there
    const tool = makeCylinder(h.r, h.deep + out, [h.x, b.y0 - out, h.z], [0, 1, 0]);
    mesh = mesh.subtract(toMesh(tool, () => "hole", tolerance));
  }
  return { mesh, exact, lay, notes, ms: performance.now() - t0, kernelMs };
}

/** Area of the triangles of each source face, and whether the mesh is closed and in one piece. */
export function report(mesh) {
  const m = mesh.getMesh(), np = m.numProp, area = Object.fromEntries(NAMES.map((n) => [n, 0]));
  const P = (i) => [m.vertProperties[i * np], m.vertProperties[i * np + 1], m.vertProperties[i * np + 2]];
  for (let t = 0; t < m.triVerts.length / 3; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => P(m.triVerts[t * 3 + k]));
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    area[NAMES[m.faceID[t]]] += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
  }
  const parts = mesh.decompose();
  return { status: mesh.status(), pieces: parts.length, smallest: Math.min(...parts.map((p) => p.volume())), genus: mesh.genus(), volume: mesh.volume(), triangles: m.triVerts.length / 3, area };
}
