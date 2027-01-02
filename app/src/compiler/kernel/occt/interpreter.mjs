// THROWAWAY prototype: compiles a JSON operation graph into OCCT solids via replicad.
// Every op runs in a try/catch so one failure is local: independent ops still build,
// dependents report "upstream failed" (blueprint: failures are non-fatal).
import { surfacesOfMesh } from "./meshdata.mjs";
import { TOO_BIG_SAID, isMemoryError } from "../../../shared/toobig.mjs";
import { restoredSolids, smoothedShells } from "./surfacesolid.mjs";
import { unpack } from "./pack.mjs";
import { primitiveSolid } from "./primitives.mjs";
import { readIgesSolids } from "./igesio.mjs";
import {
  drawRectangle,
  drawRoundedRectangle,
  drawCircle,
  draw,
  makeCylinder,
  measureArea,
  measureDistanceBetween,
  makeSphere,
  makeBox,
  makeCompound,
  makeSolid,
  EdgeFinder,
  FaceFinder,
  measureVolume,
  measureShapeVolumeProperties,
  getOC,
  Plane,
  Vector,
  basicFaceExtrusion,
  makeLine,
  makeThreePointArc,
  assembleWire,
  cast,
  makeAx3,
  genericSweep,
  revolution,
  Wire,
  localGC,
  makePolygon,
  twistExtrude,
  makeFace,
  addHolesInFace,
  loft,
  makeCircle,
  makeVertex,
  DistanceTool,
} from "replicad";
import { boardJoint, frameOf, rail, hook } from "./joints.mjs";
import { decodeMesh } from "./meshdata.mjs";
import { facesOf, edgesOf, shellsOf, solidsOf, withCavity } from "./topo.mjs";
import { reshape } from "./reshape.mjs";
import { findCrossing } from "./selfcross.mjs";
import { stage, beginStages, endStages } from "./stages.mjs";
import { fuseMany, deepCopy, watchRounds, recordLineage, clearLineage, lineageOf } from "./booleans.mjs"; // (the library's fuse, cut and intersect, made once instead of twice)
import { faceNow, piecesOf, pieceBeside, withHalves, stepOfCut, wallPlace, pieceUnder, turnedBack, TURNED_BACK, UNSURE_SKETCH, MOVED_SKETCH } from "../splitfaces.mjs";
import { piecesWithin, sidesOf, flatten } from "../faceoutline.mjs";
import { spin, turnsOf, placeOn, placeOfText, stretched } from "../facefit.mjs";
import { pieceSides } from "./piecesides.mjs";
import { clearNameCaches, turnedAbout, nameFaces, wallsOf, surfacesOf, refOfName, namedEdgeRefs, turnedBackEdge, figureRoles, edgeEnds, edgeRoles, shellRoles, combineRoles, revolveRoles, loftRoles, sweepRoles, sweptRoles, endTangent, creaseOf } from "./facenames.mjs";
import { flatJoint, roundJoint, placeDowels, strokeCuts, inStages, heldPieces } from "../joints.mjs";
import { lumpsOf, lumpAt, lumpOf, lumpsByName, trackBodies, moveMarkers, cameFrom, box as boxOf, quickBox, solidKey, BOX_SLACK, bodyTie } from "./bodies.mjs";
import { netOf, netOfFace } from "../../../math/cage.ts";
import { facePatches } from "./patches.mjs";

/** The imported solids scaled about the origin by `op.scale` and then placed: `op.place` "center" brings the middle of their box to the origin, "floor" brings the middle of the box to the z axis and the bottom to z = 0 (a part that sits on the build plate). */
function placedSolids(solids, op) {
  const k = Number(op.scale ?? 1);
  let out = solids;
  if (k !== 1) { if (!(k > 1e-6 && k < 1e4)) throw new Error("the scale of the import must be more than nothing"); out = out.map((x) => x.scale(k, [0, 0, 0])); }
  if (op.place === "center" || op.place === "floor") {
    const boxes = out.map(bounds);
    const [lo, hi] = [0, 1, 2].map((i) => [Math.min(...boxes.map((b) => b.min[i])), Math.max(...boxes.map((b) => b.max[i]))]).reduce((a, r) => [[...a[0], r[0]], [...a[1], r[1]]], [[], []]);
    const by = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, op.place === "floor" ? -lo[2] : -(lo[2] + hi[2]) / 2];
    out = out.map((x) => x.translate(by));
  }
  if (Array.isArray(op.shift) && op.shift.some((v) => v !== 0)) out = out.map((x) => x.translate(op.shift)); // (a copy of a body made to stand beside it: the shape as it was, moved, `in_2685`)
  if (Array.isArray(op.places) && op.places.length) { // (a repeat that stands alone: the shape once for each place, a turn about a point first and then a move, as a path repeat does, `in_2685`)
    if (op.places.length > 200) throw new Error("that is more than 200 copies");
    out = op.places.flatMap((q) => out.map((x) => { let c = x.clone(); if (q.turn) c = c.rotate(q.turn.angle, q.turn.pivot, q.turn.dir); return c.translate(q.move); }));
  }
  return out;
}

/** What an import makes: the solids beside the bodies already there (as a piece of its own each), or alone. */
function importedSolids(op, ctx, solids) {
  const target = op.target ? ctx.peek(op.target, "solid") : null;
  const all = [...(target ? target.shape.solids : []), ...solids];
  return { kind: "solid", shape: all.length === 1 ? all[0] : makeCompound(all), checked: true };
}

/** A body with a sealed cavity in it. */
const hollowedBy = (body, cavity) => { const out = withCavity(body, cavity); if (!isValidSolid(out)) throw new Error("this mesh could not be made into a valid solid (its triangles do not close up cleanly)"); return out; };

/**
 * A solid from a closed triangle mesh whose triangles all run the same way (counter-clockwise seen from outside): a face for each triangle, sewn into a shell and made a solid, then the neighbouring faces that lie in
 * one plane (and edges that run on in one line) are joined, so a flat face of the part is one face again. Throws with the reason when it does not make a valid solid.
 */
function solidOfMesh(mesh) {
  const [outer, ...cavities] = surfacesOfMesh(mesh);
  return cavities.reduce((body, c) => hollowedBy(body, solidOfSurface(c)), solidOfSurface(outer));
}
function solidOfSurface({ vertices: v, triangles: t }) {
  const at = (i) => [v[3 * i], v[3 * i + 1], v[3 * i + 2]];
  const faces = [];
  for (let i = 0; i < t.length; i += 3) faces.push(makePolygon([at(t[i]), at(t[i + 1]), at(t[i + 2])]));
  let solid = makeSolid(faces);
  try {
    const oc = getOC();
    const [r, gc] = localGC();
    const up = r(new oc.ShapeUpgrade_UnifySameDomain(solid.wrapped, true, true, false));
    up.Build();
    const joined = cast(up.Shape());
    gc();
    if ((joined.solids ?? []).length === 1 && isValidSolid(joined.solids[0])) solid = joined.solids[0];
  } catch { /* the triangles stay as faces: still a solid */ }
  if (!isValidSolid(solid) || !(measureVolume(solid) > 1e-9)) throw new Error("this mesh could not be made into a valid solid (its triangles do not close up cleanly)");
  return solid;
}

/**
 * A figure with figures inside it, carried along its normal by `h` while it turns `twist` degrees about the line through `origin`: one sweep for the figure and one for each hole, joined into a solid with the holes' walls turned
 * to face into the hole (the library's own joining leaves them the way of the outer wall, which gives a solid that measures as more than the figure, and that the validity check does not catch).
 */
function twistedSolid(outer, holes, h, twist, origin) {
  const sweep = (sk) => twistExtrude(sk.wire, twist, origin, new Vector(sk.defaultDirection).normalized().multiply(h), undefined, true);
  const [shell, start, end] = sweep(outer);
  const inner = holes.map(sweep);
  const reversed = inner.map(([sh]) => cast(sh.wrapped.Reversed()));
  const face = (outerWire, ws) => addHolesInFace(makeFace(outerWire), ws);
  return makeSolid([face(start, inner.map((x) => x[1])), shell, ...reversed, face(end, inner.map((x) => x[2]))]);
}

/** The solids in the text of a STEP file, in millimetres (the reader converts the file's own units); each is checked. Throws with the reason when there is none or one is not a valid solid. */
function readStep(text) {
  if (!/^\s*ISO-10303-21/.test(text)) throw new Error("this is not a STEP file (it does not start with ISO-10303-21)");
  if (!/END-ISO-10303-21/.test(text)) throw new Error("this STEP file is cut short (it has no END-ISO-10303-21 at its end): it may not have been copied or saved whole"); // (`files-07`)
  const oc = getOC();
  const [r, gc] = localGC();
  const file = `import-${Math.random().toString(36).slice(2)}.step`;
  oc.FS.writeFile(`/${file}`, new TextEncoder().encode(text));
  let shape;
  try {
    const reader = r(new oc.STEPControl_Reader());
    if (!reader.ReadFile(file)) throw new Error("the STEP file could not be read (it may be damaged, or not a version the kernel knows)");
    reader.TransferRoots();
    try { shape = cast(r(reader.OneShape())); } catch { throw new Error("the STEP file holds no shape the kernel can read (it may be damaged)"); }
  } finally {
    try { oc.FS.unlink(`/${file}`); } catch { /* it was not written */ }
  }
  const solids = shape.solids ?? [];
  gc();
  if (!solids.length) throw new Error("this STEP file has no solid bodies in it (only surfaces or curves): the app imports solids");
  solids.forEach((sd, i) => { if (!isValidSolid(sd)) throw new Error(`body ${i + 1} of the STEP file is not a valid solid (it has gaps or folds)`); });
  return solids;
}

/** The solids in the text of a BREP file (OpenCASCADE's own format, also what FreeCAD keeps its shapes in), or in several, joined by a NUL: BREP has no unit, so the numbers are millimetres. Each is checked. Throws with the reason when there is none or one is not valid. */
function readBrep(text) {
  const oc = getOC();
  const [r, gc] = localGC();
  const solids = [];
  let bad = 0;
  for (const part of String(text).split("\0")) {
    if (!part.trim()) continue;
    let shape;
    try { const raw = oc.BRepToolsWrapper.Read(part); if (raw.IsNull()) throw new Error("null"); shape = cast(r(raw)); } catch { bad++; continue; }
    solids.push(...(shape.solids ?? []));
  }
  gc();
  if (!solids.length) throw new Error(bad ? "this BREP data could not be read (it may be damaged)" : "this BREP data has no solid bodies in it (only surfaces or curves): the app imports solids");
  solids.forEach((sd, i) => { if (!isValidSolid(sd)) throw new Error(`body ${i + 1} of the BREP data is not a valid solid (it has gaps or folds)`); });
  return solids;
}

/**
 * The volume of a body from its own mesh (the signed tetrahedra to the origin), which is the shape the person sees. The kernel's `measureVolume` (the integral over the faces) can pass a body with a face that meshes badly
 * (the gear's round with spikes at its corners: 1627.9 by the integral, 1622.5 by the mesh), and the validity check passes it too.
 */
export function meshVolume(shape) {
  const m = shape.mesh({ tolerance: MESH_VOLUME_TOLERANCE, angularTolerance: MESH_VOLUME_ANGLE });
  const v = m.vertices, tr = m.triangles;
  let sum = 0;
  for (let i = 0; i < tr.length; i += 3) {
    const [a, b, c] = [tr[i] * 3, tr[i + 1] * 3, tr[i + 2] * 3];
    sum += (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) / 6;
  }
  return sum;
}
const MESH_VOLUME_TOLERANCE = 0.005;
const MESH_VOLUME_ANGLE = 0.05;
/** A body whose mesh volume and integral volume differ by more than this share is not sound (sound bodies: 0.01 per cent; the flawed gear round: 0.33). */
export const VOLUME_AGREE = 1e-3;
/** Whether the two volumes of a body agree: it is made of faces that mesh as they integrate. */
export function volumesAgree(shape) {
  try { const a = measureVolume(shape); return Math.abs(meshVolume(shape) - a) <= VOLUME_AGREE * Math.abs(a); } catch { return false; }
}

/** OCCT's own topology/geometry check. Operations can return garbage without throwing. */
export function isValidSolid(shape) {
  const oc = getOC();
  const analyzed = (sh) => { const a = new oc.BRepCheck_Analyzer(sh.wrapped, true, false); try { return a.IsValid(); } finally { a.delete(); } };
  // several bodies: a compound is valid when each of its solids is (the library checks each part of a compound on its own), so a solid that was found valid before (the same solid, found again by its identity) is not checked again,
  // and a new body costs what it is, not what all the others are (`dec_per_body_checks`)
  const type = oc.TopAbs_ShapeEnum ? shape.wrapped.ShapeType() : null;
  if (type === oc.TopAbs_ShapeEnum?.TopAbs_COMPOUND || type === oc.TopAbs_ShapeEnum?.TopAbs_SOLID) {
    const solids = shape.solids;
    // (one solid alone in a compound, which is what a round or a boolean hands back, is that solid: it is kept by its identity too and not checked again as a compound, `dec_speed_audit_fixes`)
    if (solids.length > 1 || (solids.length === 1 && (type === oc.TopAbs_ShapeEnum.TopAbs_SOLID || onlySolid(shape, solids[0])))) {
      for (const s of solids) {
        const key = solidKey(s);
        if (validSolids.has(key)) continue;
        if (!(analyzed(s) && cavitiesInside(s))) return false;
        validSolids.add(key);
        while (validSolids.size > 200) validSolids.delete(validSolids.values().next().value);
      }
      return true;
    }
  }
  return analyzed(shape) && cavitiesInside(shape);
}
/** Whether a compound holds its one solid and nothing loose beside it (no face or edge of its own). */
const onlySolid = (shape, solid) => facesOf(shape).length === facesOf(solid).length && edgesOf(shape).length === edgesOf(solid).length;
const validSolids = new Set(); // (the identities of solids that have passed the check)

/**
 * A hollow body's cavities lie inside its outer shell. The library's own check says a body is valid when its faces close up, even when a round or a bevel of a size larger than the wall has cut the
 * outer skin away past a cavity's corner and left the cavity sticking out through it (a chamfer of 1.7 mm on the corner of a hollow body with 0.5 mm walls). Each cavity (a shell inside the outer one)
 * must be wholly within the outer shell: the part of it that the outer shell holds is all of it.
 */
export function cavitiesInside(shape) {
  for (const solid of solidsOf(shape)) {
    const shells = shellsOf(solid);
    if (shells.length < 2) continue;
    let parts;
    try { parts = shells.map((sh) => { const s = makeSolid(facesOf(sh)); return { s, v: Math.abs(measureVolume(s)) }; }); } catch { continue; } // (a shell that does not close into a solid on its own: the check above has the say)
    const outer = parts.reduce((a, b) => (b.v > a.v ? b : a));
    for (const inner of parts) {
      if (inner === outer || !(inner.v > 1e-12)) continue;
      let held;
      try { held = Math.abs(measureVolume(outer.s.clone().intersect(inner.s.clone()))); } catch { continue; }
      if (Math.abs(held - inner.v) > 1e-6 * Math.max(inner.v, 1e-9) + 1e-9) return false;
    }
  }
  return true;
}

/**
 * Is what a fillet or a chamfer of `size` made of the selected edges (`set`: their hash codes) believable? A round takes material off a corner, or puts it in, and never more than about `size` squared
 * along the edge (a bevel of the legs `size` is half that, a round less); at the corners where edges meet there is a little more (`size` cubed). A body whose volume changed by far more than that is not
 * what the round makes: the kernel's round on a thin wall can come out "valid" and with the hollow of the body gone (a chamfer of 1.7 mm on a box with a 0.5 mm wall made by subtracting: 271 mm3 became 985).
 * The kernel carries a round on along the edges that continue the selected one smoothly (a rim, the edges of an arc), so the length counted is first that of the edges selected and, if that does not
 * hold the change, all the edges of the faces they bound (the most the round can follow).
 */
export function roundIsSane(before, after, size, set) {
  const [v0, v1] = [Math.abs(measureVolume(before)), Math.abs(measureVolume(after))];
  const room = (length) => 1.05 * size * size * (length + 2 * size) + 1e-9 * v0;
  const change = Math.abs(v1 - v0);
  const selected = edgesOf(before).filter((x) => set.has(x.hashCode));
  if (change <= room(selected.reduce((a, x) => a + x.length, 0))) return true;
  const seen = new Set();
  let around = 0;
  for (const f of facesOf(before)) {
    const edges = edgesOf(f);
    if (!edges.some((x) => set.has(x.hashCode))) continue;
    for (const x of edges) if (!seen.has(x.hashCode)) { seen.add(x.hashCode); around += x.length; }
  }
  return change <= room(around);
}

/**
 * Does a solid of `shape` that is not one of the solids of `before` pass through itself (`dec_self_crossing_check`, `in_500`)? The library's validity check does not say: a round larger than the wall of a hollow can leave the hollow sticking
 * out through the outer skin and the body is "valid". Each solid is meshed coarsely and its triangles looked at (`selfcross.mjs`); the first crossing is returned, as where it is, or null. A body of
 * more than `MAX_FACES_CHECKED` faces is not looked at (a body that large is a lot of work for a check, and nothing is lost by it but the check).
 */
const MAX_FACES_CHECKED = 600;
export function crossesItself(shape, before) {
  // (a solid the operation did not touch is the very same solid as before, copies of a shape share what they are made of: it was looked at when it was made, and a loft beside an edited block is not meshed again)
  const known = new Set(before ? solidsOf(before).map((s) => s.hashCode) : []);
  for (const solid of solidsOf(shape)) {
    if (known.has(solid.hashCode)) continue;
    const kept = solidKey(solid); // (a solid found to cross itself nowhere is not looked at again, however the steps round it change: a body rebuilt after an earlier step changed is the same solid)
    if (uncrossed.has(kept)) continue;
    if (facesOf(solid).length > MAX_FACES_CHECKED) continue;
    const [lo, hi] = solid.boundingBox.bounds;
    const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const tol = Math.max(0.005, diag * 0.003);
    const m = solid.mesh({ tolerance: tol, angularTolerance: 0.5 });
    getOC().BRepTools.Clean(solid.wrapped, true); // (the meshing leaves its triangles on the faces, which the shape is then checked and worked on with: they are taken off)
    const hit = findCrossing(m.vertices, m.triangles, 3 * tol + 1e-4 * diag);
    if (hit) return hit;
    uncrossed.add(kept);
    while (uncrossed.size > 200) uncrossed.delete(uncrossed.values().next().value);
  }
  return null;
}
const uncrossed = new Set(); // (the identities of solids that were looked at and cross themselves nowhere)

/** Resolve "$name" references against graph.params. Everything is a named parameter. */
function resolve(value, params) {
  if (typeof value === "string" && value.startsWith("$")) {
    const key = value.slice(1);
    if (!(key in params)) throw new Error(`unknown parameter ${value}`);
    return params[key];
  }
  if (Array.isArray(value)) return value.map((v) => resolve(v, params));
  return value;
}

/** bbox as {min:[x,y,z], max:[x,y,z]} */
export function bounds(shape) {
  const b = shape.boundingBox.bounds;
  return { min: b[0], max: b[1] };
}

/**
 * Edge query (JSON, not an index):
 *   { all: true }
 *   { direction: "Z" }                       edges parallel to an axis
 *   { direction: "Z", within: "outer" }      ...whose midpoint lies on the solid's outer XY boundary box
 *   { inPlane: "XY", at: "max" | "min" }     edges lying in the top/bottom plane of the target's bbox
 *   { index: 4 }                             FRAGILE index form, kept only to demonstrate why not
 */
/** A finder narrowed to the plane a query names (XY, XZ or YZ) at the top or the bottom of the shape's box: one copy for edges and for faces (`in_282`). */
const inQueryPlane = (f, shape, query) => {
  const b = bounds(shape);
  const axis = { XY: 2, XZ: 1, YZ: 0 }[query.inPlane];
  return f.inPlane(query.inPlane, query.at === "min" ? b.min[axis] : b.max[axis]);
};

/** Apply an edge query to a replicad EdgeFinder (so fillet/chamfer can use it as their filter). */
function edgeFinder(f, shape, query) {
  if (query.direction) f = f.inDirection(query.direction);
  if (query.inPlane) {
    f = inQueryPlane(f, shape, query);
  }
  if (query.within === "outer") {
    const b = bounds(shape);
    const eps = 1e-6;
    f = f.when(({ element }) => {
      const c = element.boundingBox.center;
      return (
        Math.abs(Math.abs(c[0]) - Math.max(Math.abs(b.min[0]), Math.abs(b.max[0]))) < eps &&
        Math.abs(Math.abs(c[1]) - Math.max(Math.abs(b.min[1]), Math.abs(b.max[1]))) < eps
      );
    });
  }
  return f;
}

export function selectEdges(shape, query) {
  if (query.index !== undefined) return [new EdgeFinder().find(shape)[query.index]];
  return edgeFinder(new EdgeFinder(), shape, query).find(shape);
}

export function selectFaces(shape, query) {
  let f = new FaceFinder();
  if (query.parallelTo) f = f.parallelTo(query.parallelTo);
  if (query.inPlane) {
    f = inQueryPlane(f, shape, query);
  }
  return f.find(shape);
}

/**
 * The face an operation names (`dec_stable_reference_mechanism`): by the name it carries when the body has names, else by the numbers it carries; a name the body no longer has is an error, not another face.
 * A pull made before the moves and turns it was recorded after (`ref.moved`, `floatRounds` in `graph.ts`; `in_2992`, as a round wall's, `namedCyl`) has numbers of another place: there only the name finds the
 * face, a body that keeps no names is an error too, and the error says "flat face".
 */
function namedRef(op, ctx) {
  const name = op.ref?.name;
  if (!name) return op.ref;
  const names = op.target ? ctx.peek(op.target, "solid").faceNames : undefined;
  const found = refOfName(names, name);
  if (found) return found;
  if (op.ref.moved) throw new Error(`flat face not found (${name} is not a face of the body any more)`);
  if (!names) return op.ref; // (no names kept for this body: the numbers it carries)
  throw new Error(`face not found (${name} is not a face of the body any more)`);
}

/** How near two numbers of a named round face and a face of the body must be to be the same face: both are read from the same body, so only rounding stands between them. */
const NAMED_WALL_SAME = 1e-6;

/**
 * Where a round face of the body ends along its own axis `n` (a unit vector), as the two heights `n . p`: read from the face named `m` itself (the face of that axis and radius with `m`'s point on it), by the
 * face's own bounds along the cylinder. Null when the body has no such face. Only asked for a wall about a tilted axis: the box of such a face does not say where it ends along the axis.
 */
function axisEnds(shape, m) {
  for (const f of facesOf(shape)) {
    if (f.geomType !== "CYLINDRE") continue;
    const p = f.pointOnSurface(0.5, 0.5);
    if (Math.hypot(p.x - m.c[0], p.y - m.c[1], p.z - m.c[2]) > NAMED_WALL_SAME) continue;
    const cyl = f._geomAdaptor().Cylinder();
    const loc = cyl.Axis().Location(), dir = cyl.Axis().Direction();
    const d = [dir.X(), dir.Y(), dir.Z()];
    // (the cylinder's own direction may be the name's or its opposite: the heights are along the name's)
    const sign = d[0] * m.n[0] + d[1] * m.n[1] + d[2] * m.n[2] < 0 ? -1 : 1;
    const base = loc.X() * m.n[0] + loc.Y() * m.n[1] + loc.Z() * m.n[2];
    const uv = f.UVBounds;
    const [a, b] = [base + sign * uv.vMin, base + sign * uv.vMax];
    return { lo: Math.min(a, b), hi: Math.max(a, b) };
  }
  return null;
}

/**
 * The round wall an operation names (`dec_stable_reference_mechanism`, round walls by name): the numbers it carries (axis, centre, radius, ends) are replaced by what the body has now for that name, so a wall pulled or moved
 * keeps to its own wall after the circle behind it was resized or moved, and after the body was moved or turned (`in_2977`): the axis is the named face's own, in any direction, not the one the step remembers. A name
 * the body does not have (or one that is not a straight round face) leaves the numbers as they are: they find the wall as they did, and `findCylinder` refuses what is not clear. But a step made before the moves and
 * turns it was recorded after (`ref.moved`, `floatRounds` in `graph.ts`) has numbers of another place: there a name the body has lost is an error, never another wall.
 */
/** The round face of that lasting name among the names a body keeps, or undefined. */
const namedWall = (names, name) => (names ?? []).find((x) => x.name === name && x.kind === "cyl") ?? (names ?? []).find((x) => x.kind === "cyl" && x.also?.includes(name));
/**
 * A named round wall's step, for choosing its body among several (`run`; `in_2977`, after review): the named face as the model has it now, or null (no such step, or the name is gone: the step says so itself). The
 * centre the step carries is of where the wall was when the step was made: after turns made before it (`ref.moved`), or after the wall's body was moved upstream, another body may stand there.
 */
function wallOfStep(op, ctx) {
  if (!op.ref?.name || !op.target) return null;
  try { return namedWall(ctx.peek(op.target, "solid").faceNames, op.ref.name) ?? null; } catch { return null; }
}
/** How well a solid has the named round face `m` (for `lumpAt`, as `faceFit`): 0 when one of its round faces has the name's own point, null when none has. */
const wallFit = (m) => (solid) => (facesOf(solid).some((f) => { if (f.geomType !== "CYLINDRE") return false; const p = f.pointOnSurface(0.5, 0.5); return Math.hypot(p.x - m.c[0], p.y - m.c[1], p.z - m.c[2]) <= NAMED_WALL_SAME; }) ? 0 : null);
function namedCyl(op, ctx) {
  const ref = op.ref, name = ref?.name;
  if (!name) return ref;
  const target = op.target ? ctx.peek(op.target, "solid") : undefined;
  const names = target?.faceNames;
  const m = namedWall(names, name);
  // (a name the body has lost is an error whenever the body keeps names; the stored numbers stand in only for a body that has none at all, as an old file's, or the nearest wall of that size on that axis line was pulled instead, `in_3037`, item 14)
  const lost = () => { if (ref.moved || (!m && names?.length)) throw new Error(`round face not found (${name} is not a face of the body any more)`); return ref; };
  if (!m || !m.lo) return lost();
  const axis = m.n.findIndex((v) => Math.abs(Math.abs(v) - 1) <= NAMED_WALL_SAME);
  if (axis >= 0) {
    // along a world axis: the face's box says where it ends
    const center = [...m.o];
    center[axis] = m.lo[axis];
    return { ...ref, axis, dir: undefined, center, radius: m.r, lo: m.lo[axis], hi: m.hi[axis] };
  }
  // about a tilted axis (`inAxisFrame` turns the body so it lies along the nearest world axis; the ends are heights along the direction)
  const ends = axisEnds(target.shape, m);
  if (!ends) return lost();
  const a = m.n.map(Math.abs);
  return { ...ref, axis: a.indexOf(Math.max(...a)), dir: [...m.n], center: [...m.o], radius: m.r, lo: ends.lo, hi: ends.hi };
}

/** The plane of a face reference: unit normal n and offset d (n . p = d). A ref is { n, d, point } (any angle) or the older { axis, sign, offset, point }. */
const refPlane = (ref) => {
  if (ref.n) return { n: ref.n, d: ref.d };
  const n = [0, 0, 0];
  n[ref.axis] = ref.sign;
  return { n, d: ref.sign * ref.offset };
};

/** The flat faces of `shape` that face along the unit normal n (turned by no more than a hair): one copy for both searches below (`in_282`). */
const flatFacing = (shape, n) => facesOf(shape).filter((f) => {
  if (f.geomType !== "PLANE") return false;
  const fn = f.normalAt();
  const l = Math.hypot(fn.x, fn.y, fn.z);
  return (fn.x * n[0] + fn.y * n[1] + fn.z * n[2]) / l >= 1 - 1e-5;
});

/**
 * What a step says when the face, edge or body it works on was not told by good evidence but by nearness or likeness (`in_3487`: go ahead and say "?"). `note` in the searches below is `ctx.note` at the call
 * that makes the step's own choice; other calls (choosing a body, trying sizes) pass none.
 */
const FACE_GUESS = "the model changed since this step was made: check it is on the face you meant";
const EDGE_GUESS = "the model changed since this step was made: check the edges are the ones you meant";
/** A figure made to be joined to the body that stands clear of it now (its own figure or the body changed): it is one more body, and the step says so. A piece meant to stand apart is made as `new`. */
const stoodApart = (op, target, made) => (op.mode === "add" && (made.shape.solids?.length ?? 1) > (target.solids?.length ?? 1) ? { ...made, doubt: allDoubts([made.doubt, "this no longer touches the body: it stands apart as a body of its own"]) } : made);
/** Steps that cut no body in pieces: what stands apart after them is a copy or what was moved or read in, named by their own rules. */
const PLACES = new Set(["transform", "pattern", "reshape", "sculpt", "cage", "import", "importMesh", "solid", "sewBodies"]);
const BODY_GUESS = "more than one body could be meant here: check which one was changed";
const CHAMFER_GUESS = "check which face each chamfer distance is measured along";
const HIDDEN_GUESS = "a hidden body could not be told apart, so this step may have changed it: check";

/** The flat face of `shape` described by ref: facing along n, on the plane n . p = d, its box containing the point. */
function findFace(shape, ref, note) {
  const { n, d } = refPlane(ref);
  const tol = 1e-3;
  let best = null, count = 0, next = Infinity; // (`count`: faces that hold the point; `next`: the size of the second best of them)
  for (const f of flatFacing(shape, n)) {
    const c = f.center;
    if (Math.abs(n[0] * c.x + n[1] * c.y + n[2] * c.z - d) > tol) continue;
    const [lo, hi] = f.boundingBox.bounds;
    if (ref.point.some((p, i) => p < lo[i] - tol || p > hi[i] + tol)) continue;
    // (the smallest box that holds the point; but a ring and the island in it, in one plane round one middle, both hold it, and the smallest is always the island: with the name's own box, the face whose box is most like it, `in_3041`)
    const area = ref.lo && ref.hi ? Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(lo[k] - ref.lo[k]), Math.abs(hi[k] - ref.hi[k])])) : (hi[0] - lo[0] + 1e-6) * (hi[1] - lo[1] + 1e-6) * (hi[2] - lo[2] + 1e-6);
    count++;
    if (!best || area < best.area) { next = best ? best.area : next; best = { f, area }; } else next = Math.min(next, area);
  }
  // (of several that hold the point only the name's own box tells which; with none, or two as like it, the choice is a guess)
  if (best) { if (count > 1 && (!(ref.lo && ref.hi) || next - best.area <= tol)) note?.(FACE_GUESS); return best.f; }
  // the plane is where it was but the point the face was found by is no longer on it (a pull shrank the face past the point): the one face of that plane is it
  const onPlane = flatFacing(shape, n).filter((f) => Math.abs(n[0] * f.center.x + n[1] * f.center.y + n[2] * f.center.z - d) <= tol);
  if (onPlane.length === 1) {
    const [lo, hi] = onPlane[0].boundingBox.bounds;
    if (!(ref.lo && ref.hi && [0, 1, 2].every((k) => Math.min(hi[k], ref.hi[k]) - Math.max(lo[k], ref.lo[k]) >= -tol))) note?.(FACE_GUESS); // (where the face's box was not kept, it may be another boss on the same plane)
    return onPlane[0];
  }
  // not where it was: an earlier step (a sketch resized, a face pulled) moved it. The face facing the same way that is nearest to where it was and under the point it was found by,
  // if clearly the nearest, is the same face (`in_175`)
  const bb = shape.boundingBox.bounds;
  const diag = Math.hypot(bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]);
  const cands = [];
  for (const f of flatFacing(shape, n)) {
    const c = f.center;
    const off = n[0] * c.x + n[1] * c.y + n[2] * c.z - d; // how far it is from where it was, along its normal
    const p = ref.point.map((v, k) => v + n[k] * off); // the point carried along with it
    const [lo, hi] = f.boundingBox.bounds;
    if (p.some((v, k) => v < lo[k] - 0.05 * diag - 1e-3 || v > hi[k] + 0.05 * diag + 1e-3)) continue;
    cands.push({ f, dist: Math.abs(off) });
  }
  cands.sort((x, y) => x.dist - y.dist);
  if (!cands.length || cands[0].dist > 0.35 * diag || (cands[1] && cands[1].dist < cands[0].dist * 1.5)) throw new Error("face not found (the model changed since this step was made)");
  note?.(FACE_GUESS);
  return cands[0].f;
}

/** How far (mm) a point taken on the picture of a curved face may be from the face and still be on it. */
const PICKED_ON = 0.05;
/**
 * The curved faces of `shape` that a hollow's reference `ref` stands for (`in_3179`: a round face can be left open too). A round wall that has a lasting name among `names` is every cylinder face on that
 * wall's axis, of its radius, within its box, so a wall the kernel keeps in pieces is all of it. Any other curved face is found by the points the step took on it (`ref.points`, the middles of triangles of
 * the picture, so a hair off the surface): the nearest curved face to each.
 */
function curvedFacesOf(shape, ref, names, note) {
  const curved = facesOf(shape).filter((f) => f.geomType !== "PLANE");
  // (a name the body has lost is an error, as for a flat face, not the nearest curved face to where it was)
  if (ref.name && names?.length && !names.some((x) => x.name === ref.name || x.also?.includes(ref.name))) throw new Error(`face not found (${ref.name} is not a face of the body any more)`);
  const m = ref.name ? namedWall(names, ref.name) : null;
  if (m?.o && m.lo) {
    const l = Math.hypot(...m.n), d = m.n.map((v) => v / l);
    const same = curved.filter((f) => {
      if (f.geomType !== "CYLINDRE") return false;
      const cyl = f._geomAdaptor().Cylinder(), D = cyl.Axis().Direction(), L = cyl.Axis().Location();
      if (1 - Math.abs(D.X() * d[0] + D.Y() * d[1] + D.Z() * d[2]) > WALL_AXIS.along || Math.abs(cyl.Radius() - m.r) > 1e-4) return false;
      const o = [L.X() - m.o[0], L.Y() - m.o[1], L.Z() - m.o[2]], t = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
      if (Math.hypot(o[0] - t * d[0], o[1] - t * d[1], o[2] - t * d[2]) > WALL_AXIS.off) return false;
      const [lo, hi] = f.boundingBox.bounds;
      return [0, 1, 2].every((i) => Math.min(hi[i], m.hi[i]) - Math.max(lo[i], m.lo[i]) > -1e-3);
    });
    if (same.length) return same;
    note?.(FACE_GUESS); // (the name is there and no face matches it: the points alone say which)
  }
  const [lo, hi] = shape.boundingBox.bounds;
  const far = Math.max(0.5, 0.02 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  const found = new Map();
  for (const q of ref.points) {
    let best = null;
    for (const f of curved) { const gap = measureDistanceBetween(f, makeVertex(q)); if (!best || gap < best.gap) best = { f, gap }; }
    if (best && best.gap <= far) found.set(best.f.hashCode, best.f);
    if (!best || best.gap > PICKED_ON) note?.(FACE_GUESS); // (the points are on the picture of the face, a hair off it: farther than that is another face)
  }
  if (!found.size) throw new Error("face not found (the model changed since this step was made)");
  return [...found.values()];
}

/**
 * A diameter change checked (`in_2905`'s fault met again on other bodies): the kernel's cut or fuse of the ring can hand back the body unchanged, or in pieces with the ring's own part of it kept, as a valid
 * solid and with no word. What a right answer must be, whatever the body: the old wall lies inside the ring (the ring reaches a hair past it), so none of it is left as a surface of the result; the volume
 * grows (a fuse) or shrinks (a cut), never the other way, and by no more than the ring's own; and a ring fused to the body makes no new body.
 * Between two ends the ring is all the way round, so any face on the old wall's cylinder that reaches into the wall's length is the old wall (`ofFace` null). A ring ended by the faces carried on to it
 * (`carriedWallRing`) is only where the wall was: there it is points of the old wall `ofFace` that must be gone, as another wall of the same cylinder may rightly stand beside it. Its pieces' own volume is not
 * held against the change: the kernel measured one of them smaller than what it rightly took (a wall with a crossing hole of its own size). The volume is held only to half a hundredth of the body's: an
 * earlier boolean can have left a face of the body handed in wrong (a diameter changed twice: 5 mm3 of 16421), and a right answer of it is not to be refused for that; the answers that are wrong in volume
 * alone are wrong by far more (the body gone, or only the ring left).
 */
const RING_FAILED = "the kernel could not make that size (it may be too small, too big, or run into another part of the model)";
const RING_CHECK = { least: 1e-5, radius: 1e-6, off: 1e-5, end: 2e-3, volume: 5e-3, on: 1e-6, rim: 1e-2 };
/** The faces of a shape on the cylinder of the old wall that reach into the wall's own length. */
function oldWallFaces(shape, { exact, axis, R2 }) {
  const near = Math.min(RING_CHECK.radius, Math.abs(R2 - exact.radius) / 2), margin = Math.min(RING_CHECK.end, (exact.hi - exact.lo) / 4);
  return facesOf(shape).filter((f) => {
    if (f.geomType !== "CYLINDRE") return false;
    const cyl = f._geomAdaptor().Cylinder(), ax = cyl.Axis();
    if (!(Math.abs(cyl.Radius() - exact.radius) <= near)) return false;
    const L = ax.Location(), D = ax.Direction(), l = [L.X(), L.Y(), L.Z()], d = [D.X(), D.Y(), D.Z()];
    if (Math.abs(Math.abs(d[axis]) - 1) > 1e-6 || [0, 1, 2].some((i) => i !== axis && Math.abs(l[i] - exact.center[i]) > RING_CHECK.off)) return false;
    const [a, b] = f.boundingBox.bounds;
    return Math.min(b[axis], exact.hi) - Math.max(a[axis], exact.lo) > margin;
  });
}
/** Points well inside a face (on it, and away from its rim). */
function pointsInside(f) {
  const out = [], rim = edgesOf(f);
  const clear = Math.min(RING_CHECK.rim, Math.sqrt(faceArea(f) || 0) / 20);
  for (const u of [0.13, 0.37, 0.61, 0.87]) for (const v of [0.29, 0.5, 0.71]) {
    const p = f.pointOnSurface(u, v), q = makeVertex([p.x, p.y, p.z]);
    if (measureDistanceBetween(q, f) <= RING_CHECK.on && rim.every((e) => measureDistanceBetween(q, e) > clear)) out.push(q);
  }
  return out;
}
/** Whether `out` is what the ring of a new size makes of a body that was `was` (its volume and number of bodies, read before the boolean). */
function ringDone(out, was, { add, exact, axis, R2, ringVolume = 0, ofFace = null }) {
  const v = measureVolume(out), slack = RING_CHECK.volume * (was.v + ringVolume) + 1e-9;
  const most = ofFace ? Infinity : ringVolume + slack;
  if (add ? v < was.v - slack || v - was.v > most : v > was.v + slack || was.v - v > most) return false;
  if (add && solidsOf(out).length > was.n) return false;
  if (!(Math.abs(R2 - exact.radius) > RING_CHECK.least)) return true; // (too small a change to tell the two walls apart)
  const left = oldWallFaces(out, { exact, axis, R2 });
  if (!left.length || !ofFace) return !left.length;
  return !pointsInside(ofFace).some((q) => left.some((f) => measureDistanceBetween(q, f) <= RING_CHECK.on));
}
/**
 * The ring of a new size made again when the first answer was not right (`ringDone`), each time on a copy of the body as it was. Every way is the same ring, so a right answer is the same shape: the ring
 * mirrored or turned about its own axis (its seam elsewhere), run on past the wall's ends where only air is there (`longer`), or the body fused to it rather than it to the body. The first answer that
 * is a valid solid and passes the same check is taken; with none the step fails.
 */
function ringAgain(spare, was, how, ring, longer) {
  const { add, exact, axis } = how;
  const dir = [0, 1, 2].map((k) => (k === axis ? 1 : 0));
  const join = (body, r) => (add ? body.fuse(r) : body.cut(r));
  const ways = [
    (body) => join(body, ring().mirror(["XZ", "XY", "XZ"][axis], exact.center)),
    (body) => join(body, ring().rotate(180, exact.center, dir)),
    (body) => join(body, ring().rotate(90, exact.center, dir)),
    (body) => join(body, ring().rotate(37, exact.center, dir)),
    ...(longer ? [(body) => join(body, longer())] : []),
    ...(add ? [(body) => ring().fuse(body)] : []),
  ];
  for (const way of ways) {
    try {
      const out = way(deepCopy(spare));
      if (ringDone(out, was, how) && isValidSolid(out)) return out;
    } catch { /* (the next way) */ }
  }
  throw new Error(RING_FAILED);
}

/**
 * Whether a taper or a move of a round wall may take the checked path (`cylMoveSquare`, `cylDraftSquare`): the part is square to the world axes. The wall's axis is one of them, every flat face looks along
 * one, and every cylinder, cone and torus stands on one (a ball has no axis to tell). A part turned by any angle, a chamfer or a slant in a flat face, and any other surface (a spline, a swept one) say no:
 * such a part is made as it was before the checks, faults and all, since the other ways of building passed cracked and two-piece bodies on turned parts. It only reads.
 */
const SQUARE = 1e-7; // (radians)
const alongAxis = (v) => { const m = v.map(Math.abs).sort((a, b) => b - a); return Math.hypot(m[1], m[2]) <= SQUARE * m[0]; };
function squareToAxes(shape, ref) {
  if (ref.dir) return false;
  return facesOf(shape).every((f) => {
    const kind = f.geomType;
    if (kind === "SPHERE") return true;
    if (kind === "PLANE") return alongAxis(xyz(f.normalAt()));
    if (kind === "CYLINDRE") { const D = f._geomAdaptor().Cylinder().Axis().Direction(); return alongAxis([D.X(), D.Y(), D.Z()]); }
    if (kind !== "CONE" && kind !== "TORUS") return false;
    // (this build of the kernel does not hand out the axis of a cone or a torus: round its axis the normal keeps one part the same, the part along the axis, so that part is along a world axis)
    return [0.23, 0.71].every((v) => {
      const n = [0.1, 0.37, 0.62, 0.89].map((u) => unit3(xyz(f.normalAt(f.pointOnSurface(u, v)))));
      return n.every(Boolean) && [0, 1, 2].some((k) => n.every((m) => Math.abs(m[k] - n[0][k]) <= SQUARE));
    });
  });
}
/**
 * A taper or a move of a round wall checked, as a diameter change is (`ringDone`). Both are made by booleans with a solid of the wall's own (the taper's wedge, the move's cylinder), which is right only when
 * what meets the wall lets it be, and which the kernel can get wrong with no word (a body emptied, the body handed back as it was). So: the faces next to the wall are read first (`taperFits`, `moveFits`),
 * and the answer must add up in volume and in where that volume is to what the booleans on the way to it say (`addsUp`), with the old wall gone. A right answer is made as it always was.
 */
const MOVE_FAILED = "this wall cannot be moved by itself: a face next to it would not follow";
const MOVES_BOTH = "this piece of the face cannot be moved by itself: the other piece would move with it";
const COVER = 64; // (how many steps a floor's opening is read at, to tell whether the new place covers it)
const WALL_DONE = { near: 1e-3, volume: 1e-5, least: 1e-7, part: 1e-2, change: 0.2, clear: 2e-2 };
/** The heights along the axis of the points where a neighbour meets the wall, and whether it is a flat face square to the axis. */
function meeting(nb, exact, axis) {
  const zs = nb.meets.map((p) => p[axis]), at = (z) => zs.every((q) => Math.abs(q - z) <= WALL_DONE.near);
  const m = nb.f.geomType === "PLANE" ? unit3(xyz(nb.f.normalAt())) : null;
  const square = !!m && Math.abs(m[axis]) >= 1 - WALL_CARRY.aligned;
  const c = square ? xyz(nb.f.center)[axis] : NaN;
  return { atLo: at(exact.lo), atHi: at(exact.hi), beyond: zs.every((q) => q < exact.lo - WALL_DONE.near) || zs.every((q) => q > exact.hi + WALL_DONE.near), flatLo: Math.abs(c - exact.lo) <= WALL_DONE.near, flatHi: Math.abs(c - exact.hi) <= WALL_DONE.near };
}
/**
 * Whether the plain wedge is the tapered wall. The taper keeps the low end, so what meets the wall only there is not touched; a flat face square to the axis at the high end goes on to the new wall. Any other
 * face beside the wall must be one the wedge passes by rightly: material added fills nothing that was cut (every such face stands in front of the wall: a box or a rib fused on), material taken cuts nothing
 * that was added (every such face falls away behind it: a hole, a slot, a flat). A chamfer, a round or a countersink at the high end would be left as a ledge.
 */
function taperFits(t, face, exact, axis, add) {
  return wallNeighbours(t, face, exact, axis).next.every((nb) => {
    const m = meeting(nb, exact, axis);
    if (m.atLo || m.beyond || m.flatHi) return true;
    return !m.atHi && nb.corner === (add ? "concave" : "convex");
  });
}
/**
 * Whether the wall can be moved by its own cylinder: every face next to it is either a flat face square to the axis at one of its ends (the plate a post stands on, the faces a hole goes through), which
 * stays, or lies wholly within the cylinder (the pocket in a post, the floor of a blind hole), which goes with the wall. A face that reaches out of it (a cross hole, a rib, a countersink, a slanted
 * end, a round at the foot) would be left behind, cut in two, or covered. But a face on the post's side that the new place covers along the whole of where they met loses nothing.
 */
function moveFits(neighbours, exact, axis, convex, d) {
  return neighbours().next.every((nb) => {
    const m = meeting(nb, exact, axis);
    if (m.flatLo || m.flatHi || m.beyond) return true;
    // a face that stands on the side of a post (or is cut into the side of a hole) and meets the wall only where the new place covers it: nothing of it is bitten
    if (nb.corner === (convex ? "concave" : "convex")) {
      const off = (p, c) => Math.hypot(...[0, 1, 2].map((i) => (i === axis ? 0 : p[i] - c[i])));
      const met = edgesOf(nb.f).map((e) => Array.from({ length: 9 }, (_, k) => xyz(e.pointAt(k / 8)))).filter((ps) => ps.every((p) => Math.abs(off(p, exact.center) - exact.radius) <= WALL_DONE.near && p[axis] >= exact.lo - WALL_DONE.near && p[axis] <= exact.hi + WALL_DONE.near));
      const centre = exact.center.map((v, i) => v + d[i]);
      if (met.length && met.every((ps) => ps.every((p) => off(p, centre) <= exact.radius + 1e-6))) return true;
    }
    const [a, b] = nb.f.boundingBox.bounds;
    if (a[axis] < exact.lo - WALL_DONE.near || b[axis] > exact.hi + WALL_DONE.near) return false;
    return edgesOf(nb.f).every((e) => [0, 0.25, 0.5, 0.75, 1].every((k) => { const p = xyz(e.pointAt(k)); return Math.hypot(...[0, 1, 2].map((i) => (i === axis ? 0 : p[i] - exact.center[i]))) <= exact.radius + WALL_DONE.near; }));
  });
}
/** The volume of a shape and its first moments about `o` (volume times the way from `o` to its centre): both add up over the pieces of a body. */
function massOf(shape, o) {
  const v = measureVolume(shape);
  if (!(Math.abs(v) > 1e-12)) return [0, 0, 0, 0];
  const c = measureShapeVolumeProperties(shape).centerOfMass;
  return [v, ...[0, 1, 2].map((i) => v * (c[i] - o[i]))];
}
const plus = (a, b) => a.map((v, i) => v + b[i]);
const minus = (a, b) => a.map((v, i) => v - b[i]);
/** Whether two such sums agree. `reach` is the size of the body, `part` the volume of the solid the op works with, `change` about what the op changes: an error near that would be a wrong answer however big the body. */
function addsUp(got, want, reach, part, change) {
  const slack = Math.min(WALL_DONE.volume * (Math.abs(want[0]) + part), WALL_DONE.change * change) + WALL_DONE.least;
  return got.every((v, i) => Math.abs(v - want[i]) <= (i ? slack * reach : slack));
}
/** The solids of a body that the picked face is not on: a taper or a move takes nothing from another body. */
function otherSolids(t, face) {
  const all = solidsOf(t);
  return all.length < 2 ? [] : all.filter((s) => !facesOf(s).some((f) => f.hashCode === face.hashCode));
}
/** Whether a taper's wedge cuts into a body that stands in the body of the wall (two bodies may overlap): pieces of one body cut apart do not, and are cut as they were. */
function cutsAnother(t, face, wedge) {
  const others = otherSolids(t, face);
  if (!others.length) return false;
  const mine = solidsOf(t).filter((s) => !others.some((q) => q.hashCode === s.hashCode));
  return others.some((s) => overlaps(s, wedge) && mine.some((m) => overlaps(s, m)));
}
/** Whether where two solids meet is no more than either of them: the kernel has reported more, for surfaces that nearly lie on each other. */
const within = (met, a, b) => met >= -WALL_DONE.least && met <= Math.min(a, b) * (1 + WALL_DONE.part) + WALL_DONE.least;
/** Pairs of faces of one solid that are of one kind and one area and lie within `WALL_DONE.near` of each other (by their centres). */
function twinFaces(shape) {
  const out = [];
  for (const solid of solidsOf(shape)) {
    const faces = facesOf(solid).map((f) => ({ area: faceArea(f), kind: f.geomType, c: xyz(f.center) })).sort((a, b) => a.area - b.area);
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length && faces[j].area - faces[i].area <= 1e-5 * faces[j].area; j++) {
        if (faces[i].area > 1e-3 && faces[i].kind === faces[j].kind && faces[i].c.every((v, k) => Math.abs(v - faces[j].c[k]) <= WALL_DONE.near)) out.push(faces[i]);
      }
    }
  }
  return out;
}
/**
 * Whether a body that was one solid has come out with a fault its volume does not show: a crack or a face made twice (`twinFaces`, found so after a move along a tilted axis), or two solids that lie
 * against each other and should be one. A part can have such a pair of faces by design (a disc inside a ring of the same area): only a pair the body `was` did not have counts, where it was or moved by `d`.
 */
function faulty(shape, was, d) {
  const twins = twinFaces(shape);
  if (twins.length) {
    const had = twinFaces(was);
    const same = (t, h, by) => h.kind === t.kind && Math.abs(h.area - t.area) <= 1e-5 * t.area && t.c.every((v, k) => Math.abs(v - h.c[k] - by[k]) <= WALL_DONE.near);
    if (twins.some((t) => !had.some((h) => same(t, h, [0, 0, 0]) || same(t, h, d)))) return true;
  }
  const all = solidsOf(shape);
  return all.some((a, i) => all.slice(i + 1).some((b) => measureDistanceBetween(a, b) <= 1e-7 && solidsOf(deepCopy(a).fuse(deepCopy(b))).length === 1));
}
/**
 * Points in and round a cylinder about the line through `o` along `axis` (from `lo` to `hi`), at parts of the radius that `radius` gives for a height: for asking a few of them which side of a body they are.
 * The volumes above are sums of the kernel's own booleans, and two of them can fail alike; where a point lies is asked of the body itself.
 */
function probes(o, axis, lo, hi, radius, parts) {
  const [a, b] = [0, 1, 2].filter((i) => i !== axis), out = [];
  for (const k of [0.173, 0.519, 0.831]) {
    const z = lo + k * (hi - lo);
    for (let n = 0; n < 5; n++) for (const part of parts) {
      const turn = 0.137 + (n * 2 * Math.PI) / 5, r = radius(z, part), q = [o[0], o[1], o[2]];
      q[axis] = z; q[a] += r * Math.cos(turn); q[b] += r * Math.sin(turn);
      out.push(q);
    }
  }
  return out;
}
/** Whether each point is within the body (or on it). */
function pointsWithin(shape, points) {
  const tool = new DistanceTool();
  try {
    const solids = solidsOf(shape);
    return points.map((q) => { const v = makeVertex(q); try { return solids.some((s) => tool.distanceBetween(v, s) <= 1e-7); } finally { v.delete(); } });
  } finally { tool.delete(); }
}
/**
 * Which side of a body a point is, told from the face nearest to it and that face's outward normal there, and how far that face is. The kernel's own answer for a point in a solid (`pointsWithin`, quick)
 * has been wrong next to a spline side (a point 1.7 mm up in open air called inside), so a point that seems wrong is asked again in this way before it counts.
 */
function sideByFaces(faces, q) {
  const tool = new DistanceTool(), v = makeVertex(q);
  try {
    const gap = ([a, b]) => Math.hypot(...[0, 1, 2].map((i) => Math.max(a[i] - q[i], 0, q[i] - b[i])));
    let near = Infinity, lean = 0;
    for (const { f, at } of faces.map((f) => ({ f, at: gap(f.boundingBox.bounds) })).sort((x, y) => x.at - y.at)) {
      if (at > near + 1e-6) break;
      const far = tool.distanceBetween(v, f);
      if (far > near + 1e-6) continue;
      const p = tool.wrapped.PointOnShape2(1), foot = [p.X(), p.Y(), p.Z()];
      const n = unit3(xyz(f.normalAt(foot)));
      const s = n ? n.reduce((sum, c, i) => sum + c * (q[i] - foot[i]), 0) : 0;
      // (where the nearest place is an edge, the face that looks most squarely at the point says it)
      if (far < near - 1e-6 || Math.abs(s) > Math.abs(lean)) lean = s;
      near = Math.min(near, far);
    }
    return { within: near <= 1e-7 || lean < 0, far: near };
  } finally { v.delete(); tool.delete(); }
}
/**
 * Whether the points are on the sides of `shape` that `truth` says of them (`truth(points, within)` asks the body as it was by `within`; `first` is its answer by the quick way). Near a face the answer for
 * a point is not to be trusted, so a point that disagrees there says nothing.
 */
function sidesRight(shape, points, truth, first) {
  const got = pointsWithin(shape, points);
  const doubt = points.filter((_q, k) => got[k] !== first[k]);
  if (!doubt.length) return true;
  const faces = facesOf(shape);
  if (!faces.length) return false;
  const surely = (body, asked) => { const of = body === shape ? faces : facesOf(body); return asked.map((q) => sideByFaces(of, q).within); };
  return doubt.every((q) => { const here = sideByFaces(faces, q); return here.far <= WALL_DONE.clear || here.within === truth([q], surely)[0]; });
}
/**
 * Whether a move by the wall's own cylinder leaves nothing sheared or covered that `moveFits`, which reads only the faces next to the wall, does not see:
 * 1. a face that does not touch the wall can reach from inside it out past one of its ends (a pin that stands out of a pocket, a hole that runs through a post and the plate under it): the cylinder
 *    would cut it at that end and carry off the part within;
 * 2. the same reach can be made through several faces, none of which does it alone (a pin in a pocket with a head over the pocket's mouth, or one whose side is split there): `goesOnPast`;
 * 3. a hole's floor can have an opening that goes on beyond it (the hole under a counterbore): it is capped where the new place does not cover it. A rib, a boss or a step over part of a mouth has a flat
 *    underside that looks just like a floor and is none (`mouthAt`).
 */
function moveClear(t, neighbours, exact, axis, convex, d) {
  const inset = WALL_DONE.near, h = exact.hi - exact.lo, R = exact.radius;
  const off = (p, c) => Math.hypot(...[0, 1, 2].map((i) => (i === axis ? 0 : p[i] - c[i])));
  if (R > 2 * inset && h > 2 * inset) {
    const at = [...exact.center]; at[axis] = exact.lo + inset;
    let inner = null;
    for (const f of facesOf(t)) {
      const [a, b] = f.boundingBox.bounds;
      if (!(a[axis] < exact.lo - inset || b[axis] > exact.hi + inset)) continue;
      if (!(a[axis] < exact.hi - inset && b[axis] > exact.lo + inset)) continue;
      if ([0, 1, 2].some((i) => i !== axis && (a[i] > exact.center[i] + R - inset || b[i] < exact.center[i] - R + inset))) continue;
      inner ??= revolved([[0, 0], [R - inset, 0], [R - inset, h - 2 * inset], [0, h - 2 * inset]], axis, at);
      if (measureDistanceBetween(f, inner) <= 1e-7) return false;
    }
  }
  if (goesOnPast(t, neighbours, exact, axis, convex)) return false;
  if (convex) return true; // (what a post would leave behind above or below it is seen by what is left when the post is taken away)
  const { over } = mouthAt(neighbours, exact, axis);
  const all = facesOf(t), centre = exact.center.map((v, i) => v + d[i]);
  const along = (e) => Array.from({ length: 9 }, (_, k) => xyz(e.pointAt(k / 8)));
  // (points along a rim closely enough that a round one does not bulge out of the new place between two of them)
  const covered = (e) => Array.from({ length: COVER + 1 }, (_, k) => xyz(e.pointAt(k / COVER))).every((p) => off(p, centre) <= R + 1e-6);
  return neighbours().next.every((nb) => {
    const m = meeting(nb, exact, axis);
    if (!m.flatLo && !m.flatHi) return true;
    const rim = edgesOf(nb.f).map((e) => ({ e, id: e.hashCode, ps: along(e) }));
    if (rim.some(({ ps }) => ps.some((p) => off(p, exact.center) > R + WALL_DONE.near))) return true; // (not a floor: it reaches out round the hole's mouth)
    if (over(nb.f, m.flatLo ? 0 : 1)) return true; // (not a floor either: what hangs over part of the mouth, whose openings are not the hole's)
    return rim.every(({ e, id, ps }) => {
      if (ps.every((p) => off(p, exact.center) >= R - WALL_DONE.near)) return true; // (the edge the floor has with the wall itself; an opening that only touches the wall is read)
      const onward = all.some((f) => {
        if (f.hashCode === nb.f.hashCode || !edgesOf(f).some((e) => e.hashCode === id)) return false;
        const [a, b] = f.boundingBox.bounds;
        return m.flatLo ? a[axis] < exact.lo - WALL_DONE.near : b[axis] > exact.hi + WALL_DONE.near;
      });
      return !onward || covered(e);
    });
  });
}
/** Which way a flat face square to the axis faces along it (-1, 0 or 1). */
const facingAlong = (f, axis) => Math.sign(unit3(xyz(f.normalAt()))?.[axis] ?? 0);
/**
 * For a hole: whether a face that meets the wall at end `k` (0 the low one) hangs over the hole's mouth there rather than being a floor of it. An end is a mouth when a flat face that meets the wall in
 * that plane faces out of the end and reaches out round it (the plate's own top). A rib, a boss or a step over part of such a mouth meets the wall like a floor, and touches that face (`over`): a floor
 * does not. And what stands on that face, wholly beyond the end, and shares an edge with it is the plate's (`stands`), even where it rests on a pin in the hole too.
 */
function mouthAt(neighbours, exact, axis) {
  const off = (p) => Math.hypot(...[0, 1, 2].map((i) => (i === axis ? 0 : p[i] - exact.center[i])));
  const ends = (f) => edgesOf(f).flatMap((e) => [xyz(e.startPoint), xyz(e.endPoint)]);
  const corners = [[], []], rims = [new Set(), new Set()];
  for (const nb of neighbours().next) {
    const m = meeting(nb, exact, axis);
    if (!m.flatLo && !m.flatHi) continue;
    if (facingAlong(nb.f, axis) !== (m.flatLo ? -1 : 1)) continue;
    if (!edgesOf(nb.f).some((e) => [0, 0.25, 0.5, 0.75].some((u) => off(xyz(e.pointAt(u))) > exact.radius + WALL_DONE.near))) continue;
    corners[m.flatLo ? 0 : 1].push(...ends(nb.f));
    for (const e of edgesOf(nb.f)) rims[m.flatLo ? 0 : 1].add(e.hashCode);
  }
  return {
    over: (f, k) => corners[k].length > 0 && ends(f).some((p) => corners[k].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= WALL_DONE.near)),
    stands: (f) => {
      const [a, b] = f.boundingBox.bounds;
      return [b[axis] <= exact.lo + WALL_DONE.near, a[axis] >= exact.hi - WALL_DONE.near].some((beyond, k) => beyond && edgesOf(f).some((e) => rims[k].has(e.hashCode)));
    },
  };
}
/**
 * Whether what is inside the wall goes on past one of its ends: from each face inside it that stands between the two ends, every face reached over shared edges, stopping at the wall and at the flat
 * faces at its ends that meet it (the floor, the face round the mouth, which stay). None of those reached may lie beyond an end: the cylinder would cut there and move only the part within.
 * At an end closed by a floor (a face that meets the wall there, keeps within it and faces the space between the ends) what lies under the floor is not the wall's: every flat face in that plane which
 * faces the same way is floor too (the top of an island in a groove), and is not passed.
 * A post's ledge in the plane of one of its ends can be the mouth of a hole that goes on in what carries the post (a stepped bore over the plate's hole, the bore wider or narrower than it): the walk does
 * not follow that hole (`intoHole`). It stays where it is, as the plate does.
 */
function goesOnPast(t, neighbours, exact, axis, convex) {
  const near = WALL_DONE.near, R = exact.radius, { lo, hi, center } = exact;
  const cross = [0, 1, 2].filter((i) => i !== axis);
  const off = (p) => Math.hypot(...cross.map((i) => p[i] - center[i]));
  const faces = facesOf(t);
  /** Whether a face's edges keep within the wall's radius. */
  const within = (f) => edgesOf(f).every((e) => [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].every((k) => off(xyz(e.pointAt(k))) <= R + near));
  const seeds = faces.filter((f) => {
    const [a, b] = f.boundingBox.bounds;
    if (!(a[axis] < hi - near && b[axis] > lo + near)) return false;
    if (cross.some((i) => a[i] > center[i] + R - near || b[i] < center[i] - R + near)) return false;
    return within(f);
  });
  if (!seeds.length) return false;
  const { wall, next } = neighbours();
  const stop = new Set(wall.map((f) => f.hashCode)), floor = [false, false];
  const facing = (f) => facingAlong(f, axis), { over, stands } = convex ? { over: () => false, stands: () => false } : mouthAt(neighbours, exact, axis);
  for (const nb of next) {
    const m = meeting(nb, exact, axis);
    if (!m.flatLo && !m.flatHi) continue;
    stop.add(nb.f.hashCode);
    if (within(nb.f) && facing(nb.f) === (m.flatLo ? 1 : -1) && !over(nb.f, m.flatLo ? 0 : 1)) floor[m.flatLo ? 0 : 1] = true;
  }
  for (const [k, z] of [lo, hi].entries()) {
    if (!floor[k]) continue;
    for (const f of faces) {
      const [a, b] = f.boundingBox.bounds;
      if (f.geomType === "PLANE" && Math.abs(a[axis] - z) <= near && Math.abs(b[axis] - z) <= near && facing(f) === (k ? -1 : 1)) stop.add(f.hashCode);
    }
  }
  const byEdge = new Map();
  for (const f of faces) for (const e of edgesOf(f)) byEdge.set(e.hashCode, [...(byEdge.get(e.hashCode) ?? []), f]);
  /** Whether a face has a part beyond an end. Its box may be wider than it is (a spline), so the face itself is asked. */
  const beyond = (f) => {
    const [a, b] = f.boundingBox.bounds;
    const wide = R + Math.hypot(...[0, 1, 2].map((i) => b[i] - a[i]));
    const past = (from, to) => { const at = [...center]; at[axis] = from; return measureDistanceBetween(f, revolved([[0, 0], [wide, 0], [wide, to - from], [0, to - from]], axis, at)) <= 1e-7; };
    return (b[axis] > hi + near && past(hi + near, b[axis] + 1)) || (a[axis] < lo - near && past(a[axis] - 1, lo - near));
  };
  /** Whether `g`, met at the edge `e` of the flat face `f`, goes on past the end `f` is in as the wall of a hole: inside an inner rim with the material turning away, or round the outer one with it rising. */
  const intoHole = (f, g, e) => {
    if (f.geomType !== "PLANE") return false;
    const [a, b] = f.boundingBox.bounds;
    if (!([lo, hi].some((z) => Math.abs(a[axis] - z) <= near && Math.abs(b[axis] - z) <= near)) || !beyond(g)) return false;
    const corner = cornerAt(f, g, edgesOf(g).find((x) => x.hashCode === e.hashCode));
    const inner = f.clone().innerWires().some((w) => edgesOf(w).some((x) => x.hashCode === e.hashCode));
    return corner === (inner ? "convex" : "concave");
  };
  const seen = new Set(), todo = seeds.filter((f) => !stop.has(f.hashCode));
  for (const f of todo) seen.add(f.hashCode);
  while (todo.length) {
    const f = todo.pop();
    if (beyond(f)) return true;
    for (const e of edgesOf(f)) for (const g of byEdge.get(e.hashCode) ?? []) {
      if (seen.has(g.hashCode) || stop.has(g.hashCode)) continue;
      if (stands(g) || (convex && intoHole(f, g, e))) continue;
      seen.add(g.hashCode); todo.push(g);
    }
  }
  return false;
}
/** A wall that is not the kind the step was made on (a post for a hole, where a pin stands in the hole the step meant) is never tapered or moved in its place. */
const otherKind = (ref, convex) => ref.convex !== undefined && ref.convex !== convex;
const overlaps = (a, b) => measureVolume(deepCopy(a).intersect(deepCopy(b))) > 1e-6;

/** A profile (points in the XZ plane: x = distance from the axis, y = height) revolved once about Z, then put on an axis (0 X, 1 Y, 2 Z) starting at `at`. */
function revolved(points, axis, at) {
  let pen = draw(points[0]);
  for (let i = 1; i < points.length; i++) pen = pen.lineTo(points[i]);
  let solid = pen.close().sketchOnPlane("XZ").revolve("Z");
  if (axis === 0) solid = solid.rotate(90, [0, 0, 0], [0, 1, 0]);
  else if (axis === 1) solid = solid.rotate(-90, [0, 0, 0], [1, 0, 0]);
  return solid.translate(at);
}

/** `revolved` for a profile with arcs: each item is a point [r, z] reached by a straight line, or { to, via } reached by the arc through `via`. */
function revolvedArcs(items, axis, at) {
  let pen = draw(items[0]);
  for (let i = 1; i < items.length; i++) pen = Array.isArray(items[i]) ? pen.lineTo(items[i]) : pen.threePointsArcTo(items[i].to, items[i].via);
  let solid = pen.close().sketchOnPlane("XZ").revolve("Z");
  if (axis === 0) solid = solid.rotate(90, [0, 0, 0], [0, 1, 0]);
  else if (axis === 1) solid = solid.rotate(-90, [0, 0, 0], [1, 0, 0]);
  return solid.translate(at);
}

/** The area of a face, or NaN when the kernel cannot say. */
function faceArea(f) { try { return measureArea(f); } catch { return NaN; } }
/** A face of next to no area (under a thousandth of a mm2): a ring or a strip a millionth wide, left where two walls that should be one are a hair apart. */
const NO_AREA = 1e-3;
function hasNoAreaFace(shape) { try { return facesOf(shape).some((f) => faceArea(f) < NO_AREA); } catch { return false; } }

/** How near a tilted wall's recorded axis must be to a round face's own for the face's to be taken (`ownAxis`): `along`, one less the cosine between them; `off`, the recorded centre's distance from the face's axis in mm. The same as `findCylinder` allows once the body is turned. */
const WALL_AXIS = { along: 1e-6, off: 1e-3 };
/**
 * The axis a tilted wall really has (the owner's file of `in_2942`, the fallback note of `in_2977`): a step that keeps its wall by numbers (no lasting name) has the direction rounded to six places, a
 * millionth of a turn off the wall's own. The body was then turned by that, the wall stood a few hundred-thousandths of a mm askew in the turned frame, and the faces carried on to its new place (a
 * chamfer's cone, made about the frame's axis) no longer joined it: "the kernel could not join the wall at its new place to the faces it ends on", and the wall was moved between its two ends only. So
 * the direction and the centre are taken from the body's own round face about that axis (any of them: the walls of one axis share it); the recorded ones stand when there is none. A wall found by its
 * name has its own numbers already.
 */
function ownAxis(t, ref) {
  const want = ref.dir.map(Number), len = Math.hypot(...want), c0 = ref.center.map(Number);
  let best = null;
  for (const f of facesOf(t)) {
    if (f.geomType !== "CYLINDRE") continue;
    const ax = f._geomAdaptor().Cylinder().Axis(), D = ax.Direction(), L = ax.Location();
    let d = [D.X(), D.Y(), D.Z()];
    const cos = (d[0] * want[0] + d[1] * want[1] + d[2] * want[2]) / len;
    if (!(1 - Math.abs(cos) <= WALL_AXIS.along)) continue;
    if (cos < 0) d = d.map((v) => -v);
    const o = [c0[0] - L.X(), c0[1] - L.Y(), c0[2] - L.Z()], along = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
    const off = Math.hypot(o[0] - along * d[0], o[1] - along * d[1], o[2] - along * d[2]);
    if (off <= WALL_AXIS.off && (!best || off < best.off)) best = { off, dir: d, center: [L.X() + along * d[0], L.Y() + along * d[1], L.Z() + along * d[2]] };
  }
  return best ? { dir: best.dir, center: best.center } : {};
}

/**
 * A round-wall op on a wall about a tilted axis (`ref.dir`, a turned body, `dec_surfaces_by_geometry`): the shape is turned so the axis lies along the nearest world axis, `fn(shape, ref, turn)` is done there
 * (`turn` carries a vector from the model's axes into the turned ones), and the result is turned back. `ref.lo` and `ref.hi` are then taken along the axis direction.
 */
function inAxisFrame(t, ref, fn) {
  const plain = ({ uncarried: _uncarried, ...r }) => r;
  if (!ref.dir) return plain(fn(t, ref, null));
  // The recorded axis first: a wall that was made with it is made as it was (the owner's file of `in_2977` is the same body to the last digit). Only when the faces the wall ends on could not be carried on
  // with it because the kernel could not join them (`uncarried`: not a wall that has no such faces to carry, which the axis does not change), or the wall was not found, is the wall's own axis taken (`ownAxis`) and the op done again; where the body has no such face the first answer stands.
  // (turning a shape uses it up, so the first try is made of a copy and the body itself is given up once an answer stands, as it always was)
  let first = null, failed = null;
  try { first = inAxisFrameAt(t.clone(), ref, fn); } catch (e) { failed = e; }
  const spent = (r) => { try { t.delete(); } catch { /* already given up */ } return plain(r); };
  if (first && !first.uncarried) return spent(first);
  const own = ownAxis(t, ref);
  if (!own.dir) { if (failed) throw failed; return spent(first); }
  try { return plain(inAxisFrameAt(t, { ...ref, ...own }, fn)); } catch { if (failed) throw failed; return plain(first); }
}
function inAxisFrameAt(t, ref, fn) {
  let dir = ref.dir.map(Number);
  const len = Math.hypot(...dir);
  dir = dir.map((v) => v / len);
  const e = [0, 0, 0];
  e[ref.axis] = 1;
  let { lo, hi } = ref;
  if (dir[ref.axis] < 0) { dir = dir.map((v) => -v); [lo, hi] = [-hi, -lo]; }
  const k = [dir[1] * e[2] - dir[2] * e[1], dir[2] * e[0] - dir[0] * e[2], dir[0] * e[1] - dir[1] * e[0]];
  const sin = Math.hypot(...k), cos = dir[ref.axis];
  if (sin < 1e-9) return fn(t, { ...ref, dir: undefined, lo, hi }, null);
  const kn = k.map((v) => v / sin);
  const rad = Math.atan2(sin, cos), deg = (rad * 180) / Math.PI;
  const rodrigues = (v, a) => { const c = Math.cos(a), sn = Math.sin(a); const kv = kn[0] * v[0] + kn[1] * v[1] + kn[2] * v[2]; const cr = [kn[1] * v[2] - kn[2] * v[1], kn[2] * v[0] - kn[0] * v[2], kn[0] * v[1] - kn[1] * v[0]]; return v.map((x, i) => x * c + cr[i] * sn + kn[i] * kv * (1 - c)); };
  const turned = t.rotate(deg, [0, 0, 0], kn);
  const ref2 = { ...ref, dir: undefined, center: rodrigues(ref.center.map(Number), rad), lo, hi };
  const r = fn(turned, ref2, (v) => rodrigues(v, rad));
  const out = { ...r, shape: r.shape.rotate(-deg, [0, 0, 0], kn) };
  if (r.pulled) out.pulled = { ...r.pulled, o: rodrigues(r.pulled.o, -rad), ...(r.pulled.o1 ? { o1: rodrigues(r.pulled.o1, -rad) } : {}), n: dir };
  return out;
}

/** Whether a round face of a solid is a wall with the air inside its cylinder (a hole, a notch, a channel), not a post or a rounded corner. */
function concaveWall(f) {
  if (!/^CYLINDR/.test(f.geomType)) return false;
  const cy = f._geomAdaptor().Cylinder();
  const [L, D] = [cy.Location(), cy.Axis().Direction()];
  const pt = f.pointOnSurface(0.25, 0.5);
  const nn = f.normalAt(pt);
  const o = [pt.x - L.X(), pt.y - L.Y(), pt.z - L.Z()];
  const along = o[0] * D.X() + o[1] * D.Y() + o[2] * D.Z();
  const radial = [o[0] - along * D.X(), o[1] - along * D.Y(), o[2] - along * D.Z()];
  return nn.x * radial[0] + nn.y * radial[1] + nn.z * radial[2] < 0;
}

/** A full round (cylindrical) face described by ref = { axis, center (on the axis, at its low end), radius, lo, hi }; returns { face, convex }. */
function findCylinder(shape, ref, note) {
  const tol = 1e-3;
  const found = [];
  for (const f of facesOf(shape)) {
    if (f.geomType !== "CYLINDRE") continue;
    const cyl = f._geomAdaptor().Cylinder();
    const loc = cyl.Axis().Location();
    const dir = cyl.Axis().Direction();
    const d = [dir.X(), dir.Y(), dir.Z()];
    const l = [loc.X(), loc.Y(), loc.Z()];
    if (Math.abs(Math.abs(d[ref.axis]) - 1) > 1e-6) continue;
    if ([0, 1, 2].some((i) => i !== ref.axis && Math.abs(l[i] - ref.center[i]) > tol)) continue;
    const [lo, hi] = f.boundingBox.bounds;
    const exactly = Math.abs(cyl.Radius() - ref.radius) <= tol && Math.abs(lo[ref.axis] - ref.lo) <= tol && Math.abs(hi[ref.axis] - ref.hi) <= tol;
    const pt = f.pointOnSurface(0.25, 0.5);
    const nn = f.normalAt(pt);
    const rad = [pt.x - (ref.axis === 0 ? pt.x : l[0]), pt.y - (ref.axis === 1 ? pt.y : l[1]), pt.z - (ref.axis === 2 ? pt.z : l[2])];
    found.push({ f, cyl, l, lo: lo[ref.axis], hi: hi[ref.axis], exactly, off: Math.abs(cyl.Radius() - ref.radius), convex: nn.x * rad[0] + nn.y * rad[1] + nn.z * rad[2] > 0 });
  }
  // a post stays a post and a hole a hole: a wall that grew past its neighbour's size is not taken for the neighbour (a ring's outer wall for its bore)
  if (ref.convex !== undefined && found.length && !found.some((c) => c.convex === ref.convex)) throw new Error("round face not found (the model changed since this step was made)"); // (only a wall of the other kind is left: a hole step does not go to a post, `in_3487`)
  if (ref.convex !== undefined) for (let i = found.length - 1; i >= 0; i--) if (found[i].convex !== ref.convex) found.splice(i, 1);
  // the one the step means; else a wall that is made of several faces one above another (a pull of the top of a post adds a new face of the same radius): all of them that lie within the step's
  // range, if they cover it; else the hole or post on the same axis whose size is not what the step remembers (an earlier step changed it), the nearest in size
  const whole = found.find((c) => c.exactly);
  // (a face of the stack may run past the end the step remembers, as the top of a wall that goes on under a round does: the faces that overlap the range count, and they cover it if they join end to end from its bottom to its top)
  const stacked = whole ? [] : found.filter((c) => Math.abs(c.cyl.Radius() - ref.radius) <= tol && c.hi > ref.lo + tol && c.lo < ref.hi - tol).sort((x, y) => x.lo - y.lo);
  const covers = stacked.length > 1 && stacked[0].lo <= ref.lo + tol && stacked.at(-1).hi >= ref.hi - tol && stacked.every((c, k) => k === 0 || Math.abs(c.lo - stacked[k - 1].hi) <= tol);
  const byNearness = found.sort((x, y) => x.off - y.off);
  const other = byNearness.find((c) => Math.abs(c.cyl.Radius() - byNearness[0].cyl.Radius()) > 1e-4); // (the two halves of one wall are one wall: only a wall of another size can be the rival)
  if (!whole && !covers && other && other.off < byNearness[0].off * 1.5) throw new Error("round face not found (two walls are about as near to where it was: the model changed since this step was made)"); // (better no answer than the wrong wall)
  // none is the wall whole and they do not cover it: of the faces of the wall's size the one that lies most within the range the step remembers is it; two of different extent that are equally within it
  // cannot be told apart, and picking one (as the first of the list) moved the upper part of a wall and left the lower (`in_2488`): better no answer than half the wall (the two halves of a round face, of one extent, are not this)
  let nearest = byNearness[0];
  if (!whole && !covers && nearest) {
    const within = (c) => Math.max(0, Math.min(c.hi, ref.hi) - Math.max(c.lo, ref.lo));
    const same = byNearness.filter((c) => Math.abs(c.cyl.Radius() - nearest.cyl.Radius()) <= 1e-4).sort((x, y) => within(y) - within(x));
    const rival = same.find((c) => Math.abs(c.lo - same[0].lo) > tol || Math.abs(c.hi - same[0].hi) > tol);
    if (rival && Math.abs(within(rival) - within(same[0])) <= tol) throw new Error("round face not found (two faces of the wall are equally near to where it was: the model changed since this step was made)");
    nearest = same[0];
  }
  const best = whole ?? (covers ? stacked[0] : nearest);
  if (covers) best.lo = stacked[0].lo, best.hi = stacked.at(-1).hi;
  if (!best) throw new Error("round face not found (the model changed since this step was made)");
  // (a wall of another size, or none of it where the step's was, is taken by its axis alone: said)
  const shared = Math.min(best.hi, ref.hi) - Math.max(best.lo, ref.lo); // (a step that kept a ring of no height, `lo` = `hi`, shares it by touching it)
  if (!whole && !covers && (Math.abs(best.cyl.Radius() - ref.radius) > tol || !(ref.hi - ref.lo > tol ? shared > tol : shared >= -tol))) note?.(FACE_GUESS);
  const pt = best.f.pointOnSurface(0.25, 0.5);
  const n = best.f.normalAt(pt);
  const radial = [pt.x - (ref.axis === 0 ? pt.x : ref.center[0]), pt.y - (ref.axis === 1 ? pt.y : ref.center[1]), pt.z - (ref.axis === 2 ? pt.z : ref.center[2])];
  // the face's own numbers, not the rounded ones of the reference: a radius or an end that is off by a hair leaves a paper-thin sheet when the ring is cut or fused
  return { face: best.f, convex: n.x * radial[0] + n.y * radial[1] + n.z * radial[2] > 0, exact: { radius: best.cyl.Radius(), center: best.l, lo: best.lo, hi: best.hi, area: faceArea(best.f) } };
}

/** Does this edge match ref = { a, b, mid } (its end points and its middle)? */
const edgeMatches = (e, ref) => {
  const m = e.pointAt(0.5);
  if (Math.hypot(m.x - ref.mid[0], m.y - ref.mid[1], m.z - ref.mid[2]) > 1e-3) return false;
  const a = e.startPoint;
  const b = e.endPoint;
  const d = (p, q) => Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]);
  return (d(a, ref.a) < 1e-3 && d(b, ref.b) < 1e-3) || (d(a, ref.b) < 1e-3 && d(b, ref.a) < 1e-3);
};

/** A unit normal as it is written in the signature of an edge (to the thousandth). */
const normalKey = (n) => n.map((v) => (Math.round(v * 1e3) / 1e3 || 0).toString()).join(":");
/** The signature of each edge of a body (`rims.ts` `edgeSignatures`): the outward normals of the two flat faces it lies between, sorted. */
function signaturesOf(shape) {
  const by = new Map();
  for (const f of facesOf(shape)) {
    if (f.geomType !== "PLANE") continue;
    const n = f.normalAt();
    const l = Math.hypot(n.x, n.y, n.z) || 1;
    const key = normalKey([n.x / l, n.y / l, n.z / l]);
    for (const e of f.edges) by.set(e.hashCode, [...(by.get(e.hashCode) ?? []), key]);
  }
  return new Map([...by].map(([h, ns]) => [h, ns.length === 2 ? ns.sort().join("/") : ""]));
}

/** A straight edge that a step meant, told by the two flat faces it lies between (and its direction): the one such edge of the body now, or, of several, the one nearest to where it was if clearly so. Null if that cannot be told. */
function edgeBySignature(shape, edges, ref) {
  const sigs = signaturesOf(shape);
  const dir = [ref.b[0] - ref.a[0], ref.b[1] - ref.a[1], ref.b[2] - ref.a[2]];
  const dl = Math.hypot(...dir);
  if (dl < 1e-9) return null;
  const same = edges.filter((e) => {
    if (sigs.get(e.hashCode) !== ref.sig) return false;
    const [a, z] = [e.startPoint, e.endPoint];
    const d = [z.x - a.x, z.y - a.y, z.z - a.z];
    const l = Math.hypot(...d);
    return l > 1e-9 && Math.abs((d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / (l * dl)) > 0.999;
  });
  if (same.length === 1) return same[0];
  if (same.length < 2) return null;
  const score = (e) => { const m = e.pointAt(0.5); return Math.hypot(m.x - ref.mid[0], m.y - ref.mid[1], m.z - ref.mid[2]); };
  same.sort((x, y) => score(x) - score(y));
  return score(same[1]) >= score(same[0]) * 1.5 ? same[0] : null;
}

/** A round edge: its centre, axis and radius. */
function circleOfEdge(e) {
  if (e.geomType !== "CIRCLE") return null;
  try {
    const ci = e._geomAdaptor().Circle();
    const [lc, ax] = [ci.Location(), ci.Axis().Direction()];
    return { c: [lc.X(), lc.Y(), lc.Z()], n: [ax.X(), ax.Y(), ax.Z()], r: ci.Radius() };
  } catch { return null; }
}

/**
 * A round rim that a step meant (ref.rank = "k/n": the k-th of n rims on one axis line, lowest first and, at one height, smallest first, when the step was made): after sizes changed it is the k-th of the
 * rims on that axis line now, if there are still n of them, whatever they have grown, shrunk or moved up to. Null if that cannot be told (then the nearest edge is looked for).
 */
function edgeByRank(edges, ref, note) {
  const [k, n] = ref.rank.split("/").map(Number);
  if (!(n >= 1)) return null;
  // the centre of the circle the ref lies on: a whole rim has one point for both ends, the middle is across from it; a half rim is found from three points
  const closed = Math.hypot(ref.a[0] - ref.b[0], ref.a[1] - ref.b[1], ref.a[2] - ref.b[2]) < 1e-6;
  const centre = closed ? ref.a.map((v, i) => (v + ref.mid[i]) / 2) : circumcentre3(ref.a, ref.mid, ref.b);
  if (!centre) return null;
  const all = edges.map((e) => ({ e, ci: circleOfEdge(e) })).filter((x) => x.ci);
  // the axis the rims share: a candidate's axis line passes through the centre the ref had (up to a slide along the axis)
  const onAxis = (x) => { const d = [centre[0] - x.ci.c[0], centre[1] - x.ci.c[1], centre[2] - x.ci.c[2]]; const t = d[0] * x.ci.n[0] + d[1] * x.ci.n[1] + d[2] * x.ci.n[2]; return Math.hypot(d[0] - t * x.ci.n[0], d[1] - t * x.ci.n[1], d[2] - t * x.ci.n[2]) < 1e-3; };
  const rim = all.filter(onAxis);
  if (!rim.length) return null;
  const ax = rim[0].ci.n.map(Math.abs).indexOf(Math.max(...rim[0].ci.n.map(Math.abs)));
  const same = rim.filter((x) => x.ci.n.map(Math.abs).indexOf(Math.max(...x.ci.n.map(Math.abs))) === ax && Math.abs(Math.abs(x.ci.n[ax]) - 1) < 1e-6);
  const slot = (x) => `${Math.round(x.ci.c[ax] * 1e3)}/${Math.round(x.ci.r * 1e3)}`;
  const places = [...new Map(same.map((x) => [slot(x), x])).values()].sort((a, b) => a.ci.c[ax] - b.ci.c[ax] || a.ci.r - b.ci.r);
  if (places.length !== n || k >= n) return null;
  const at = places[k];
  const rr = Math.hypot(ref.mid[0] - centre[0], ref.mid[1] - centre[1], ref.mid[2] - centre[2]);
  const want = at.ci.c.map((v, i) => v + ((ref.mid[i] - centre[i]) * at.ci.r) / (rr || 1)); // where the middle of the edge is, carried along as the rim grew and moved
  const here = same.filter((x) => slot(x) === slot(at));
  here.sort((x, y) => { const m = (e) => { const p = e.pointAt(0.5); return Math.hypot(p.x - want[0], p.y - want[1], p.z - want[2]); }; return m(x.e) - m(y.e); });
  if (here[0] && (Math.abs(at.ci.c[ax] - centre[ax]) > 1e-3 || Math.abs(at.ci.r - rr) > 1e-3)) note?.(EDGE_GUESS); // (the rim is not where or as large as it was: only its place among the rims says it is the one)
  return here[0]?.e ?? null;
}
/**
 * A round rim of a step made before ranks were kept, found again after the part was made taller or shorter: the rim of the same size on the same axis line, the nearest one along it if it is clearly the nearest.
 * Null if the rim is not a circle, or two are about as near.
 */
function edgeSlid(edges, ref, note) {
  const closed = Math.hypot(ref.a[0] - ref.b[0], ref.a[1] - ref.b[1], ref.a[2] - ref.b[2]) < 1e-6;
  const centre = closed ? ref.a.map((v, i) => (v + ref.mid[i]) / 2) : circumcentre3(ref.a, ref.mid, ref.b);
  if (!centre) return null;
  const radius = Math.hypot(ref.mid[0] - centre[0], ref.mid[1] - centre[1], ref.mid[2] - centre[2]);
  const found = [];
  for (const e of edges) {
    const ci = circleOfEdge(e);
    if (!ci || Math.abs(ci.r - radius) > 1e-3) continue;
    const d = [centre[0] - ci.c[0], centre[1] - ci.c[1], centre[2] - ci.c[2]];
    const t = d[0] * ci.n[0] + d[1] * ci.n[1] + d[2] * ci.n[2];
    if (Math.hypot(d[0] - t * ci.n[0], d[1] - t * ci.n[1], d[2] - t * ci.n[2]) > 1e-3) continue;
    // the ref's middle point must lie in a plane across the axis (it is a rim of that axis, not a circle of another direction)
    const m = [ref.mid[0] - centre[0], ref.mid[1] - centre[1], ref.mid[2] - centre[2]];
    if (Math.abs(m[0] * ci.n[0] + m[1] * ci.n[1] + m[2] * ci.n[2]) > 1e-3) continue;
    const p = e.pointAt(0.5);
    const want = [ci.c[0] + m[0], ci.c[1] + m[1], ci.c[2] + m[2]];
    found.push({ e, slide: Math.abs(t), off: Math.hypot(p.x - want[0], p.y - want[1], p.z - want[2]) });
  }
  if (!found.length) return null;
  found.sort((x, y) => x.off - y.off || x.slide - y.slide);
  const best = found[0];
  if (best.off > 1e-3) return null; // (a half rim: the half that is where the ref's half was)
  const rival = found.find((x) => x !== best && x.off <= 1e-3);
  if (rival && rival.slide < best.slide * 1.5) return null;
  if (best.slide > 1e-3) note?.(EDGE_GUESS);
  return best.e;
}
function circumcentre3(a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const nn = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
  if (nn < 1e-12) return null;
  const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const t1 = cr(cr(ab, ac), ab), t2 = cr(ac, cr(ab, ac)); // (n x ab) and (ac x n)
  const ab2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2], ac2 = ac[0] * ac[0] + ac[1] * ac[1] + ac[2] * ac[2];
  return [0, 1, 2].map((i) => a[i] + (t1[i] * ac2 + t2[i] * ab2) / (2 * nn));
}

/**
 * The edges of the body that `refs` mean: those that match exactly; for a ref that matches none (an earlier step changed the size of the model, so the edge is not where it was), the edge that
 * is nearest to where it was, if it is clearly the nearest (a step then still finds its edge after the sketch under it is resized: `in_173`). Returns the hash codes, or null if one cannot be found.
 */
/** The most (as a part of the body's diagonal) that the nearest edge may be off where the edge was, to be taken for it when no edge is exactly there and the other ways have found none. A named edge has the same reach: the search for the most a round can be meets the edge where the rounds before it have moved it (`in_3051`: a tighter reach for named edges, tried in `in_3037`, made a gear's "the most that works" say "at any size"). */
const EDGE_NEAR = 0.35;
function resolveEdges(t, refs, note, shifts) {
  // (`shifts`: how far each pull put in front of this round moves what it pulls: the stored edge, moved over by exactly that, is that edge as the pull took it)
  const guess = (e, r) => { if (!movedOver(e, r, shifts)) note?.(EDGE_GUESS); };
  const edges = edgesOf(t);
  let diag = null; // (the body's size, found only for the last way of looking: the exact box of a body with round or freeform faces takes long, and the edges are nearly always found by an earlier way, `dec_speed_audit_fixes`)
  const size = () => { if (diag === null) { const box = t.boundingBox.bounds; diag = Math.hypot(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]); } return diag; };
  const out = new Set();
  const by = new Map(); // edge -> the first reference that came to it, and whether it matched exactly
  const add = (e, r, exact) => {
    const was = by.get(e.hashCode);
    // (two different references on one edge: fewer edges are changed than the step names)
    // (two halves of a rim that is now one edge both lie on it: nothing is left out)
    if (was && !(was.exact && exact) && !(liesOn(e, was.r) && liesOn(e, r)) && [was.r.a, was.r.b, was.r.mid].flat().join() !== [r.a, r.b, r.mid].flat().join()) note?.(EDGE_GUESS);
    by.set(e.hashCode, { r, exact });
    out.add(e.hashCode);
  };
  let creases = null;
  for (const r of refs) {
    let exact = edges.filter((e) => edgeMatches(e, r));
    // An edge where the body has no crease (two pieces of one surface, a seam left in a wall) takes no round: with pulls put in front of this round, the edge the pull moved is the one meant.
    if (exact.length) {
      creases ??= creaseTest(t);
      let real = exact.filter(creases);
      if (!real.length) real = edges.filter((e) => movedOver(e, r, shifts) && creases(e));
      if (real.length) exact = real;
    }
    if (exact.length) { exact.forEach((e) => add(e, r, true)); continue; }
    const d = (p, q) => Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]);
    let off = false; // (the rim taken is not where the step had it)
    const moved = () => { off = true; };
    const byRank = r.rank ? edgeByRank(edges, r, moved) : null;
    if (byRank) { if (off) guess(byRank, r); add(byRank, r, false); continue; }
    const slid = r.rank ? null : edgeSlid(edges, r, moved);
    if (slid) { if (off) guess(slid, r); add(slid, r, false); continue; }
    const bySig = r.sig ? edgeBySignature(t, edges, r) : null;
    if (bySig) {
      if (!alongStored(edges, bySig, r)) {
        if (d(bySig.pointAt(0.5), r.mid) > EDGE_NEAR * size()) return null; // (another notch far off has faces that look the same way: not it)
        guess(bySig, r);
      }
      add(bySig, r, false);
      continue;
    }
    const scored = edges.map((e) => {
      const [a, b, m] = [e.startPoint, e.endPoint, e.pointAt(0.5)];
      const ends = Math.min(d(a, r.a) + d(b, r.b), d(a, r.b) + d(b, r.a));
      return { e, score: (ends + 2 * d(m, r.mid)) / 4 };
    }).sort((x, y) => x.score - y.score);
    const [best, next] = scored;
    if (!best || best.score > EDGE_NEAR * size() || (next && next.score < best.score * 1.5)) return null;
    if (!liesOn(best.e, r) && !alongStored(edges, best.e, r)) guess(best.e, r);
    add(best.e, r, false);
  }
  return out;
}

/** Says of an edge of the body whether its two faces make a crease there: false for the line between two pieces of one flat face or of one round wall. */
function creaseTest(t) {
  const beside = new Map();
  for (const f of facesOf(t)) if (f.geomType === "PLANE" || f.geomType === "CYLINDRE") for (const e of edgesOf(f)) beside.set(e.hashCode, [...(beside.get(e.hashCode) ?? []), f]);
  return (e) => {
    const fs = beside.get(e.hashCode);
    if (!fs || fs.length !== 2 || fs[0].hashCode === fs[1].hashCode || fs[0].geomType !== fs[1].geomType) return true;
    const at = e.pointAt(0.5);
    const [p, q] = fs.map((f) => { const n = f.normalAt(at), l = Math.hypot(n.x, n.y, n.z) || 1; return [n.x / l, n.y / l, n.z / l]; });
    if (!(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] > 1 - 1e-7)) return true;
    if (fs[0].geomType !== "CYLINDRE") return false;
    const [a, b] = fs.map((f) => f._geomAdaptor().Cylinder().Radius());
    return Math.abs(a - b) > 1e-6;
  };
}

/** Whether the edge is the stored one moved over by one of `shifts`, or several of them: the same way from end to end and from end to middle, either end first, and moved by that much. */
function movedOver(e, r, shifts) {
  if (!shifts?.length) return false;
  const sums = shifts.slice(0, 8).reduce((all, s) => [...all, ...all.map((v) => v.map((x, i) => x + s[i]))], [[0, 0, 0]]).slice(1);
  const [a, b, m] = [e.startPoint, e.endPoint, e.pointAt(0.5)].map((p) => [p.x, p.y, p.z]);
  const way = (p, q) => q.map((v, i) => v - p[i]);
  const same = (p, q) => p.every((v, i) => Math.abs(v - q[i]) <= 1e-3);
  const by = way(r.mid, m);
  return sums.some((s) => same(s, by)) && [[a, b], [b, a]].some(([p, q]) => same(way(p, q), way(r.a, r.b)) && same(way(p, m), way(r.a, r.mid)));
}

/** Whether the stored edge's ends and middle all lie on the edge: all of what the step had is part of it. */
const liesOn = (e, r) => [r.a, r.b, r.mid].every((p) => { try { return measureDistanceBetween(makeVertex(p), e) <= 1e-3; } catch { return false; } });

/** Whether `edge` is the one straight edge of the body that lies on the stored edge's own line and shares some of its length: the line made longer or shorter, which is that edge beyond doubt. */
function alongStored(edges, edge, r) {
  const u = [0, 1, 2].map((i) => r.b[i] - r.a[i]), len = Math.hypot(...u);
  if (len < 1e-6) return false;
  const on = (e) => {
    if (e.geomType !== "LINE") return false;
    const at = [e.startPoint, e.endPoint].map((p) => {
      const q = [p.x - r.a[0], p.y - r.a[1], p.z - r.a[2]], t = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / len;
      return { t, off: Math.hypot(...q.map((v, i) => v - (t * u[i]) / len)) };
    });
    return at.every((x) => x.off <= 1e-3) && Math.min(len, Math.max(at[0].t, at[1].t)) - Math.max(0, Math.min(at[0].t, at[1].t)) > 1e-3;
  };
  const found = edges.filter(on);
  return found.length === 1 && found[0].hashCode === edge.hashCode;
}

/**
 * The quarter rounds that end a round wall (`in_2055`): a torus face of the same axis that begins on the wall's end circle and runs to a flat face (its two boundary circles lie `r` apart across and `r` apart along the
 * axis, so it is a quarter round, not any other piece of a torus). For each end of the wall: how high it is (0: none) and its radius.
 */
function wallBlends(t, exact, axis) {
  const tol = 1e-3, out = { lo: { h: 0, r: 0 }, hi: { h: 0, r: 0 } };
  const ax = (p) => [p.x, p.y, p.z][axis];
  const rad = (p) => { const q = [p.x, p.y, p.z]; return Math.hypot(...[0, 1, 2].filter((i) => i !== axis).map((i) => q[i] - exact.center[i])); };
  for (const f of facesOf(t)) {
    if (f.geomType !== "TORUS") continue;
    const pts = edgesOf(f).flatMap((e) => [e.startPoint, e.endPoint]);
    if (!pts.length) continue;
    const zs = pts.map(ax), a = Math.min(...zs), b = Math.max(...zs), h = b - a;
    if (!(h > 1e-4)) continue;
    const side = pts.some((p) => Math.abs(ax(p) - exact.hi) <= tol && Math.abs(rad(p) - exact.radius) <= tol) && Math.abs(a - exact.hi) <= tol ? "hi" : pts.some((p) => Math.abs(ax(p) - exact.lo) <= tol && Math.abs(rad(p) - exact.radius) <= tol) && Math.abs(b - exact.lo) <= tol ? "lo" : null;
    if (!side) continue;
    const far = pts.filter((p) => Math.abs(ax(p) - (side === "hi" ? b : a)) <= tol).map(rad);
    if (!far.length || Math.abs(Math.abs(far[0] - exact.radius) - h) > tol) continue; // (not a quarter round)
    if (h > out[side].h) out[side] = { h, r: h };
  }
  return out;
}

/**
 * The numbers of a round wall carried on to the faces it ends on (`carriedWallRing`, `in_2942`), each with its reason.
 */
const WALL_CARRY = {
  /** the cosine below which (or within which of 1) a neighbour's direction counts as square to the wall's axis or along it: the same hair `findCylinder` allows a wall's own axis */
  aligned: 1e-6,
  /** how far a face of the same wall may be off the wall's radius or axis, in mm: `findCylinder`'s own tolerance for the wall it finds */
  same: 1e-3,
  /** below this sine of the turn across an edge the two faces meet smoothly, and there is no corner to say which side the material is on */
  smooth: 1e-6,
  /** where along an edge (as parts of its length) the corner between its two faces is read: three places, so an edge whose corner turns over along it (a cross hole of nearly the wall's own size) is seen to go both ways and is not judged by its middle alone */
  along: [0.25, 0.5, 0.75],
  /** where an edge is read for how far it reaches past a plane: close enough together that a whole circle's farthest point is within a fiftieth of its radius of one of them */
  round: Array.from({ length: 17 }, (_, i) => i / 16),
  /** two corners are the same point within this, in mm (the kernel's own points of one vertex agree to far less) */
  point: 1e-6,
  /** a direction shorter than this has no direction (a normal or a tangent the kernel gives as nothing): the same floor as `innerTwin`'s */
  noLength: 1e-12,
  /** the ring is made this many body diagonals longer than the wall at each end, so a face that slants away is met before the ring ends (as `faceExtend`'s slab reaches twice the body) */
  reach: 2,
  /** mm added to that reach, so a body of no size still has a ring longer than its wall (as `faceExtend`'s slab) */
  margin: 50,
  /** a neighbour's surface is carried on this many times the ring's length past the face it came from, so no part of the ring is beyond it for want of size */
  wide: 4,
  /** a piece of the ring that comes within this of the ring's own far end, in mm, was not ended by any face */
  open: 1e-3,
  /** a piece of the ring lies against a face when a point of the face's edge is nearer to the piece than this, in mm: twice the hair the ring overlaps the old wall by, so a point of the wall is in a piece of its ring or within that hair of its skin, whichever the kernel measures; pieces that are apart are apart by the body's own sizes */
  touch: 2e-3,
  /** a solid of less than this, in mm3, is nothing: the floor this file uses for a result that is no body */
  nothing: 1e-9,
  /** a cone's two ends differ in width by more than this, in mm, or it is no cone to carry on (its point cannot be placed) */
  coneWidth: 1e-7,
  /** the surface of a cone is carried towards its point to within this part of the face's own length: at the point itself it has no width, and the kernel makes no face there */
  coneStop: 1e-7,
  /** the kernel's tolerance for a face made of a surface between given bounds (its own default for a face made so) */
  faceTol: 1e-7,
  /** how far behind a face the point is taken that tells the kernel which side of the surface the material is on, in mm: the same hair as the ring's overlap with the old wall */
  probe: 1e-3,
};
const unit3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > WALL_CARRY.noLength ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3v = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const xyz = (p) => [p.x, p.y, p.z];

/** The cylinder a straight round face lies on, as plain numbers ({ dir, at, radius }); the kernel's own objects are given back to it at once (this is asked of every round face of the body on every pull of a wall). */
function cylinderOf(f) {
  const held = [];
  const h = (x) => { held.push(x); return x; };
  try {
    const cy = h(h(f._geomAdaptor()).Cylinder()), ax = h(cy.Axis()), d = h(ax.Direction()), l = h(ax.Location());
    return { dir: [d.X(), d.Y(), d.Z()], at: [l.X(), l.Y(), l.Z()], radius: cy.Radius() };
  } finally { for (const x of held.reverse()) x.delete(); }
}

/**
 * How two faces of a solid meet at the edge `eb` (the edge as the face `fb` has it, with its direction in that face): "convex" (the material is inside the corner: `fb` falls away behind `fa`), "concave" (`fb`
 * rises in front of `fa`), "smooth" (no corner), "both" (convex at one place along the edge and concave at another) or "unread" (the kernel gave no normal or tangent there). The direction into `fb` from the
 * edge is its outward normal crossed with the edge's direction in it; the corner is convex when that goes behind `fa`. It is read at `WALL_CARRY.along`.
 */
function cornerAt(fa, fb, eb) {
  const seen = new Set();
  try {
    const turned = eb.wrapped.Orientation() === getOC().TopAbs_Orientation.TopAbs_REVERSED;
    for (const at of WALL_CARRY.along) {
      const P = eb.pointAt(at);
      const T0 = unit3(xyz(eb.tangentAt(at))), na = unit3(xyz(fa.normalAt(P))), nb = unit3(xyz(fb.normalAt(P)));
      if (!T0 || !na || !nb) return "unread";
      const s = dot3(na, cross3v(nb, turned ? T0.map((v) => -v) : T0));
      seen.add(s < -WALL_CARRY.smooth ? "convex" : s > WALL_CARRY.smooth ? "concave" : "smooth");
    }
  } catch { return "unread"; }
  seen.delete("smooth"); // (smooth at one place and a corner at another: the corner says which side)
  return seen.size === 0 ? "smooth" : seen.size === 1 ? [...seen][0] : "both";
}

/**
 * All that is on the material's side of a face's whole surface, as a solid with no end (the kernel's half-space): a flat face, a straight round face (its cylinder) and a cone (a chamfer round a circle, a taper,
 * a countersink), each made `size` larger than the face is (a cylinder and a cone all the way round). Null for any other surface.
 * It is made of the face's own surface, not of one worked out to be the same: a ring kept to one side of it then has a face that is the body's very surface, which the kernel joins without a seam. (A cone and
 * a cylinder made again from their numbers, fused to the body they came from, gave a solid the kernel calls invalid: `in_2373`, and the cone of the owner's file, `in_2942`.)
 */
function sideSolid(f, size) {
  const kind = f.geomType === "PLANE" ? "flat" : /^CYLINDR/.test(f.geomType) ? "cylinder" : f.geomType === "CONE" ? "cone" : null;
  if (!kind) return null;
  const oc = getOC();
  const ub = f.UVBounds;
  let [u1, u2, v1, v2] = [ub.uMin, ub.uMax, ub.vMin - size, ub.vMax + size];
  if (kind === "flat") [u1, u2] = [u1 - size, u2 + size];
  else [u1, u2] = [0, 2 * Math.PI];
  const p = f.pointOnSurface(0.5, 0.5), n = unit3(xyz(f.normalAt(p)));
  if (!n) return null;
  if (kind === "cone") {
    // a cone ends at its point: the surface is carried on towards it only as far as it is still a hair wide. Where that is along the surface is read from how fast the surface closes in between the face's two ends.
    const ax = f.pointOnSurface(0, 0), bx = f.pointOnSurface(0, 1), ao = f.pointOnSurface(0.5, 0), bo = f.pointOnSurface(0.5, 1);
    const wide = (q, r) => Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z); // (across the cone between two points half a turn apart, or as near to that as the face goes: it is in proportion to the distance from the point)
    const [wa, wb] = [wide(ax, ao), wide(bx, bo)];
    if (!(Math.abs(wa - wb) > WALL_CARRY.coneWidth) || !(ub.vMax > ub.vMin)) return null;
    const apex = ub.vMin - (wa * (ub.vMax - ub.vMin)) / (wb - wa);
    const stop = WALL_CARRY.coneStop * Math.max(1, Math.abs(ub.vMax - ub.vMin));
    if (apex < ub.vMin) v1 = Math.max(v1, apex + stop); else v2 = Math.min(v2, apex - stop);
  }
  const [r, gc] = localGC();
  try {
    const face = r(r(new oc.BRepBuilderAPI_MakeFace(r(oc.BRep_Tool.Surface(f.wrapped)), u1, u2, v1, v2, WALL_CARRY.faceTol)).Face());
    const inside = r(new oc.gp_Pnt(p.x - n[0] * WALL_CARRY.probe, p.y - n[1] * WALL_CARRY.probe, p.z - n[2] * WALL_CARRY.probe)); // (a point just behind the face: in the material)
    return cast(r(new oc.BRepPrimAPI_MakeHalfSpace(face, inside)).Solid());
  } finally { gc(); }
}

/**
 * A round wall and the faces next to it, for carrying them on (`in_2942`): { wall, next }. The wall is every face of the same cylinder that joins on to `face` (a wall the kernel keeps as two halves, or one
 * above another); a neighbour is any other face that shares an edge with it. For each neighbour: `corner`, how it meets the wall ("convex": it lies behind the wall, as the face a hole is drilled into and
 * the top of a post; "concave": it stands in front of it, as the floor of a blind hole and the plate a post stands on; "smooth": no corner between them; "both": one way at one place and the other at
 * another; "unread": the kernel could not say), and `slant`: whether it is anything but a flat face square to the axis at one of the wall's two ends, or a flat or straight round face along the axis
 * (between those the plain ring from end to end is what the wall sweeps, and is made as it always was).
 * A face the kernel cannot read does not stop the others being read: it comes back as "unread", and counts as slanted, so the step says what was not done.
 */
function wallNeighbours(t, face, exact, axis) {
  const all = facesOf(t);
  const sameWall = (f) => {
    if (!/^CYLINDR/.test(f.geomType)) return false;
    const cy = cylinderOf(f);
    return Math.abs(Math.abs(cy.dir[axis]) - 1) <= WALL_CARRY.aligned && Math.abs(cy.radius - exact.radius) <= WALL_CARRY.same && [0, 1, 2].every((i) => i === axis || Math.abs(cy.at[i] - exact.center[i]) <= WALL_CARRY.same);
  };
  const wall = [face], inWall = new Set([face.hashCode]), owner = new Map();
  for (const e of edgesOf(face)) owner.set(e.hashCode, face);
  // (a wall found as faces one above another, `findCylinder`'s stack, can join end to end at points only, as the two halves a crossing hole of the wall's own size leaves: every face of the cylinder
  // that lies within the wall's two ends is of the wall, joined by an edge or not)
  const within = (f) => { const [lo, hi] = f.boundingBox.bounds; return lo[axis] >= exact.lo - WALL_CARRY.same && hi[axis] <= exact.hi + WALL_CARRY.same; };
  const rest = all.filter((f) => f.hashCode !== face.hashCode && sameWall(f)).map((f) => ({ f, es: edgesOf(f), inside: within(f) }));
  for (let grew = true; grew;) {
    grew = false;
    for (const { f, es, inside } of rest) {
      if (inWall.has(f.hashCode)) continue;
      if (!inside && !es.some((e) => owner.has(e.hashCode))) continue;
      inWall.add(f.hashCode); wall.push(f); grew = true;
      for (const e of es) if (!owner.has(e.hashCode)) owner.set(e.hashCode, f);
    }
  }
  const corners = wall.flatMap((w) => edgesOf(w).flatMap((e) => [xyz(e.startPoint), xyz(e.endPoint)]));
  const onWall = (p) => corners.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= WALL_CARRY.point);
  const next = [];
  for (const f of all) {
    if (inWall.has(f.hashCode)) continue;
    const es = edgesOf(f), shared = es.filter((e) => owner.has(e.hashCode));
    if (!shared.length) continue;
    const ways = new Set(shared.map((e) => cornerAt(owner.get(e.hashCode), f, e)));
    if (ways.size > 1) ways.delete("smooth");
    const corner = ways.has("unread") ? "unread" : ways.size === 1 ? [...ways][0] : "both";
    let slant = true, edges = [];
    const meets = shared.flatMap((e) => WALL_CARRY.along.map((k) => xyz(e.pointAt(k)))); // (points of the edges it shares with the wall: where it is, for telling which pieces of the ring lie against it)
    try {
      if (f.geomType === "PLANE") {
        const m = unit3(xyz(f.normalAt())), c = m ? Math.abs(m[axis]) : NaN, at = xyz(f.center)[axis];
        const atAnEnd = Math.abs(at - exact.lo) <= WALL_CARRY.same || Math.abs(at - exact.hi) <= WALL_CARRY.same; // (a flat face square to the axis part of the way up the wall is a step across it: the plain ring would stand out over the lower side)
        slant = !((c >= 1 - WALL_CARRY.aligned && atAnEnd) || c <= WALL_CARRY.aligned);
      }
      else if (/^CYLINDR/.test(f.geomType)) slant = !(Math.abs(cylinderOf(f).dir[axis]) >= 1 - WALL_CARRY.aligned);
      edges = es.filter((e) => !owner.has(e.hashCode) && (onWall(xyz(e.startPoint)) || onWall(xyz(e.endPoint))));
    } catch { next.push({ f, corner: "unread", slant: true, edges: [], meets }); continue; }
    next.push({ f, corner, slant, edges, meets });
  }
  // points of the wall itself: of its edges (its ends, its seam, the rims of what is let into it)
  const points = wall.flatMap((w) => edgesOf(w).flatMap((e) => WALL_CARRY.along.map((k) => xyz(e.pointAt(k)))));
  return { wall, points, next };
}

/** Why a neighbour that meets the wall in no plain corner cannot be carried on, in words for the step's note. */
const NO_CORNER = {
  smooth: "a face next to it runs on from the wall with no corner between them",
  both: "a face next to it lies behind the wall at one place and stands in front of it at another",
  unread: "how a face next to it meets the wall could not be read from the kernel",
};

/** Whether any of a solid lies past the plane of unit normal `n` through `p`. Flat, straight round and coned faces reach no farther than their edges do, so their edges' points say; any other surface is taken to. */
function reachesPast(shape, n, p) {
  return facesOf(shape).some((f) => !/^(PLANE|CYLINDR|CONE)/.test(f.geomType)
    || edgesOf(f).some((e) => WALL_CARRY.round.some((k) => { const q = xyz(e.pointAt(k)); return dot3([q[0] - p[0], q[1] - p[1], q[2] - p[2]], n) > WALL_CARRY.touch; })));
}

/**
 * The ring a round wall sweeps from one radius to another, ended by the faces the wall ends on carried on as surfaces (`in_2942`, `dec_surfaces_by_geometry` point 4: "bounded by the neighbours"): what is
 * fused to the body (a hole made smaller, a post grown) or cut from it (a hole made larger, a post shrunk). The plain ring between the wall's lowest and highest point is exact only between flat ends square
 * to the axis; on a slanted end it stood out past the face as a pipe, or left a lip under it.
 * What it is bounded by is the faces the wall touches now, each carried on without end as its own surface: not the body. So where the wall at its new place would meet a face it does not touch now (a hole
 * grown into a higher part of the body beside it, a post grown past the edge of the face it stands on) the ring stops at the carried-on surface and not at that face (`q_wall_pull_new_faces`).
 * The ring is made far longer than the wall, and kept to one side of each neighbour's surface: the material's side of a face the wall falls away from (a convex corner), the air's side of one that stands in
 * front of the wall (a concave corner). Neighbours that meet each other in a corner the other way about (a step across the end, the sides and the end of a slot let into the wall) are taken together: what
 * is taken off the ring is what is on the wrong side of all of them at once, and of that only the pieces that lie against one of those faces (a surface carried on without end also passes the far side of
 * the wall, where the faces are not: a slot carried across a bore would be let into the wall opposite it too).
 * Then only the pieces that lie against the wall itself are kept: a round or coned surface kept on its outside leaves a second piece further along the axis (a hole through one wall of a tube: the plug in the
 * wall opposite; a post on a round bar: the ring under the bar), which is none of the wall's.
 * A kept piece that still runs to the ring's own far end has no face to end it there (a wall ended by a crossing hole of its own size, which touches it at two points only): it is cut off square at the
 * wall's own end, as the plain ring was, and `open` says so.
 * `past` (a hole made larger by a step that says so, `in_3488`): the sloped face the hole comes out of does not end the cut. Where the body goes on beyond it (a taller part beside a hole on a slope), the new
 * circle is cut through that too, as a hole drawn at that size would be; only material joined to the wall is taken, and only past a face the hole comes out of into open air (nothing on the hole's own line
 * beyond it), so another part farther along the axis, across air, is left alone.
 * Returns { pieces, open }, or { why } when the wall cannot be carried on: a kind of surface with no side to make (a ball, a ring, a free-form face), a face that meets the wall in no plain corner.
 */
function carriedWallRing(t, points, next, exact, axis, inner, outer, past = false) {
  const b = bounds(t);
  const reach = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) * WALL_CARRY.reach + (outer - inner) + WALL_CARRY.margin;
  const from = exact.lo - reach, to = exact.hi + reach, size = WALL_CARRY.wide * (to - from);
  const sides = [];
  for (const nb of next) {
    if (NO_CORNER[nb.corner]) return { why: NO_CORNER[nb.corner] };
    const s = sideSolid(nb.f, size);
    if (!s) return { why: "a face it ends on is a kind of surface that cannot be carried on (a ball, a ring, a round or a free-form surface)" };
    // (a flat face along the axis: its facing and a point of it, for telling the two sides of a slot)
    const m = nb.f.geomType === "PLANE" ? unit3(xyz(nb.f.normalAt())) : null;
    const side = m && Math.abs(m[axis]) <= WALL_CARRY.aligned ? { n: m, p: xyz(nb.f.center) } : null;
    sides.push({ ...nb, solid: s, side, keep: nb.corner === "convex" }); // (kept on the material's side of a face behind the wall, on the air's side of one in front of it)
  }
  // neighbours taken together: two that meet, where they reach the wall, in a corner the other way about than each makes with the wall (two faces behind the wall with a concave corner between them, a step;
  // two in front of it with a convex one). And the two sides of a slot along the wall, or of a rib along it, which need not meet at all (a keyway through the whole of a bore): two flat faces along the
  // axis that face each other across the air (behind the wall) or stand back to back across the material (in front of it). Each alone would keep only its own side of the ring, and both nothing.
  const acrossSlot = (a, b) => a.side && b.side && dot3(a.side.n, b.side.n) <= -(1 - WALL_CARRY.aligned) && (dot3([0, 1, 2].map((k) => b.side.p[k] - a.side.p[k]), a.side.n) > 0) === a.keep;
  const group = sides.map((_, i) => i);
  const find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
  for (let i = 0; i < sides.length; i++) for (let j = i + 1; j < sides.length; j++) {
    if (sides[i].corner !== sides[j].corner) continue;
    if (acrossSlot(sides[i], sides[j])) { group[find(i)] = find(j); continue; }
    const mine = new Map(sides[i].edges.map((e) => [e.hashCode, e]));
    const ways = new Set(sides[j].edges.filter((e) => mine.has(e.hashCode)).map((e) => cornerAt(sides[i].f, sides[j].f, e)));
    ways.delete("smooth");
    if (ways.size > 1 || ways.has("both") || ways.has("unread")) return { why: "two faces it ends on meet each other in more than one way" };
    if (ways.size === 1 && [...ways][0] !== sides[i].corner) group[find(i)] = find(j);
  }
  const at = [...exact.center];
  at[axis] = from;
  const whole = () => revolved([[inner, 0], [outer, 0], [outer, to - from], [inner, to - from]], axis, at);
  // (the kernel's booleans change the shapes they are given: what is used again is copied)
  const kept = (shape, s) => (s.keep ? deepCopy(shape).intersect(s.solid) : deepCopy(shape).cut(s.solid));
  const lost = (shape, s) => (s.keep ? deepCopy(shape).cut(s.solid) : deepCopy(shape).intersect(s.solid));
  const empty = (shape) => !(measureVolume(shape) > WALL_CARRY.nothing);
  // the groups, those of flat faces only first: a flat face is the cheapest to keep the ring to one side of, and what it takes off the long ring the round and coned ones after it need not be met with
  // (measured on the owner's file, `in_2942`: the outer cylinder 70 ms on the whole ring, 28 ms after the flat faces)
  const groups = [...new Set(sides.map((_, i) => find(i)))], flat = (g) => sides.every((s, i) => find(i) !== g || s.f.geomType === "PLANE");
  const order = [...groups.filter(flat), ...groups.filter((g) => !flat(g))];
  const tool = new DistanceTool();
  try {
    // does a piece lie against the face these points are of? (a point and a solid: the kernel's distance between a face and a solid of round surfaces cost more than all the booleans here together)
    const against = (piece, pts) => pts.some((q) => tool.distanceBetween(makeVertex(q), piece) <= WALL_CARRY.touch);
    // (first by the piece's box along the axis: a piece that is not at the wall's height at all is not asked about)
    const level = (piece) => { const pb = bounds(piece); return pb.max[axis] >= exact.lo - WALL_CARRY.touch && pb.min[axis] <= exact.hi + WALL_CARRY.touch; };
    // the ring kept to its side of every group of faces in `list`, or null when nothing of it is left
    const trim = (list) => {
      let ring = whole();
      for (const g of list) {
        const members = sides.filter((_, i) => find(i) === g);
        if (members.length === 1) ring = kept(ring, members[0]);
        else {
          let off = ring;
          for (const s of members) { off = lost(off, s); if (empty(off)) break; }
          const near = empty(off) ? [] : solidsOf(off).filter((piece) => against(piece, members.flatMap((s) => s.meets)));
          for (const piece of near) ring = deepCopy(ring).cut(piece);
        }
        if (empty(ring)) return null;
      }
      return ring;
    };
    const ring = trim(order);
    if (!ring) return { why: "nothing of the wall's ring is left between the faces it ends on" };
    const ofWall = (shape) => solidsOf(shape).filter((piece) => !empty(piece) && level(piece) && against(piece, points));
    let pieces = ofWall(ring), open = false;
    if (!pieces.length) return { why: "nothing of the wall's ring is left between the faces it ends on" };
    const ends = (piece) => { const pb = bounds(piece); return { lo: pb.min[axis] <= from + WALL_CARRY.open, hi: pb.max[axis] >= to - WALL_CARRY.open }; };
    if (pieces.some((piece) => { const e = ends(piece); return e.lo || e.hi; })) {
      open = true;
      const cut = [];
      for (const piece of pieces) {
        const e = ends(piece);
        if (!e.lo && !e.hi) { cut.push(piece); continue; }
        // the part of the piece between the wall's own end and the others' far end: a round bar wider than the ring, from the wall's end (or the ring's, where a face does end the piece) to the other
        const z0 = e.lo ? exact.lo : from - WALL_CARRY.margin, z1 = e.hi ? exact.hi : to + WALL_CARRY.margin, c = [...exact.center];
        c[axis] = z0;
        const within = deepCopy(piece).intersect(revolved([[0, 0], [outer + WALL_CARRY.margin, 0], [outer + WALL_CARRY.margin, z1 - z0], [0, z1 - z0]], axis, c));
        if (!empty(within)) cut.push(...ofWall(within));
      }
      pieces = cut;
      if (!pieces.length) return { why: "nothing of the wall's ring is left between the faces it ends on" };
    }
    // a sloped mouth: a flat face behind the wall, neither square to the axis nor along it, taken on its own (one that makes a step or a slot with others stays a bound)
    const mouth = (g) => {
      const members = sides.filter((_, i) => find(i) === g);
      if (members.length !== 1 || !members[0].keep || members[0].f.geomType !== "PLANE") return false;
      const n = unit3(xyz(members[0].f.normalAt()));
      return !!n && Math.abs(n[axis]) > WALL_CARRY.aligned && Math.abs(n[axis]) < 1 - WALL_CARRY.aligned;
    };
    // does a shape go past any of the mouths' planes? (first of the body as it is, which costs no boolean and ends it for a hole in a body's outer face)
    const faceOf = (g) => sides.find((_, i) => find(i) === g);
    const reaches = (shape, list) => list.some((g) => { const { f } = faceOf(g); return reachesPast(shape, unit3(xyz(f.normalAt())), xyz(f.center)); });
    // (only a mouth that comes out into open air: the hole as it is, run on past that face's plane, meets nothing. With something on that line, a part above the hole that it stops short of or the floor under
    // a hollow's lid, the face goes on ending the cut: run on, it would be drilled, which a hole of that depth drawn larger would not do)
    const clearAhead = (g) => {
      const column = kept(revolved([[0, 0], [inner, 0], [inner, to - from], [0, to - from]], axis, at), { keep: false, solid: faceOf(g).solid });
      return empty(column) || empty(deepCopy(t).intersect(column));
    };
    const sloped = past ? order.filter(mouth) : [];
    const mouths = reaches(t, sloped) ? sloped.filter(clearAhead) : [];
    const beyond = (shape) => reaches(shape, mouths);
    if (mouths.length && beyond(t)) {
      const on = trim(order.filter((g) => !mouths.includes(g)));
      const found = on ? solidsOf(deepCopy(t).intersect(deepCopy(on))).filter((lump) => !empty(lump)) : [];
      const joined = found.filter((lump) => level(lump) && against(lump, points));
      // (only when there is material past the mouth joined to the wall: else the answer is the one above, to the last digit)
      // (the whole tool where all the body has inside it is joined to the wall; else only the joined material, so nothing across air is drilled)
      if (joined.some(beyond)) pieces = joined.length === found.length ? ofWall(on) : joined;
    }
    return { pieces, open };
  } finally { tool.delete(); }
}

/**
 * The inner twin of a round or chamfer on the outside of a hollow (`dec_hollow_remakes_rounds`): the hollow is made on the body without them, and each is made again on the edge it belongs to and, so that the wall keeps
 * its thickness the way a shell's does, on the edge that edge becomes inside. `op.inner` = { ref: the outer edges (on the body it is made on), t: the wall (inward when positive) }. The inner edge is where the two offset faces
 * meet, found from the normals beside the outer edge; its size is the outer one moved by the wall: a round's radius less (a convex edge) or more (a concave one) than the wall, a chamfer's leg by the wall times tan(half / 2) / cos(half),
 * half being half the angle between the two normals. Returns the edges of `t` ({ a, b, mid }), the size, and a note for what was left out.
 */
function innerTwin(op, ctx, t, v) {
  const from = t; // (the outer edges are still on the body it is made on: the outside is made after the inside)
  const said = {};
  const outer = resolveEdges(from, linesNamed(ctx, op.target, op.inner.ref, said), ctx.note);
  if (said.guess) ctx.note?.(EDGE_GUESS);
  if (!outer) throw Object.assign(new Error("the edge this hollow's inner round follows was not found"), { final: true });
  const th = op.inner.t;
  const byEdge = new Map();
  for (const f of facesOf(from)) for (const e of edgesOf(f)) byEdge.set(e.hashCode, [...(byEdge.get(e.hashCode) ?? []), { f, rev: e.wrapped.Orientation() === getOC().TopAbs_Orientation.TopAbs_REVERSED }]);
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (x) => { const l = Math.hypot(x[0], x[1], x[2]); return l > 1e-12 ? [x[0] / l, x[1] / l, x[2] / l] : null; };
  const tool = new DistanceTool();
  const refs = [], sizes = [];
  let left = 0;
  try {
    const candidates = edgesOf(t);
    for (const e of edgesOf(from)) {
      if (!outer.has(e.hashCode)) continue;
      const fs = byEdge.get(e.hashCode) ?? [];
      if (fs.length !== 2) { left++; continue; }
      const P = e.pointAt(0.5);
      const tg = e.tangentAt(0.5);
      const T = unit([tg.x, tg.y, tg.z]);
      const nn = fs.map((x) => { const q = x.f.normalAt(P); return unit([q.x, q.y, q.z]); });
      if (!T || nn.some((q) => !q)) { left++; continue; }
      const a1 = unit(cross3(nn[1], fs[1].rev ? [-T[0], -T[1], -T[2]] : T));
      const cos2 = Math.max(-1, Math.min(1, dotp(nn[0], nn[1])));
      if (!a1 || 1 + cos2 < 1e-3) { left++; continue; }
      const convex = dotp(nn[0], a1) < 0;
      const cosH = Math.sqrt((1 + cos2) / 2), sinH = Math.sqrt(Math.max(0, 1 - cosH * cosH));
      const tanQ = sinH > 1e-9 ? (1 - cosH) / sinH : 0; // (tan of a quarter of the angle between the normals)
      const sizeFor = (w) => op.mode === "chamfer" ? v + (convex ? -1 : 1) * w * tanQ / cosH : v + (convex ? -w : w);
      const b = [nn[0][0] + nn[1][0], nn[0][1] + nn[1][1], nn[0][2] + nn[1][2]];
      const where = (w) => { const k = w / (1 + cos2); return [P.x - k * b[0], P.y - k * b[1], P.z - k * b[2]]; };
      const nearest = (at, tol) => {
        const vertex = makeVertex(at);
        let hit = null;
        for (const x of candidates) {
          const d = tool.distanceBetween(vertex, x);
          if (d < tol && (!hit || d < hit.d)) hit = { x, d };
        }
        vertex.delete();
        return hit;
      };
      let wall = th;
      let best = nearest(where(th), 0.02 * Math.abs(th) + 1e-4);
      if (!best) {
        // The wall is not the even one the hollow made (a pull of a wall since has made it thicker or thinner, one side more than the other): the inner edge is the edge the two faces inside have in common, the
        // face inside each of the outer ones being the one that faces it (flat: the other way and below it; round: on the same axis, the other way round)
        const dirOf = (q) => { const l = Math.hypot(q.x, q.y, q.z) || 1; return [q.x / l, q.y / l, q.z / l]; };
        let bx = null; // (the body's exact box, found once for all the faces looked at and only when one is)
        const partners = (f, nF) => {
          const out = [];
          for (const g of facesOf(t)) {
            if (g.hashCode === f.f.hashCode) continue;
            if (f.f.geomType === "PLANE") {
              if (g.geomType !== "PLANE") continue;
              const c = g.center, nG = dirOf(g.normalAt());
              if (dotp(nG, nF) > -1 + 1e-6) continue;
              // (a face inside the body, not the far side of it: the opposite face of a solid block is no inside)
              bx ??= t.boundingBox.bounds;
              const far = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => ((k & 1 ? bx[1][0] : bx[0][0]) - c.x) * nG[0] + ((k & 2 ? bx[1][1] : bx[0][1]) - c.y) * nG[1] + ((k & 4 ? bx[1][2] : bx[0][2]) - c.z) * nG[2]));
              if (far <= 1e-6) continue;
              if ((c.x - P.x) * nF[0] + (c.y - P.y) * nF[1] + (c.z - P.z) * nF[2] >= -1e-6) continue;
              out.push(g);
            } else if (/^CYLINDR/.test(f.f.geomType)) {
              if (!/^CYLINDR/.test(g.geomType) || concaveWall(g) === concaveWall(f.f)) continue;
              const [c1, c2] = [f.f._geomAdaptor().Cylinder(), g._geomAdaptor().Cylinder()];
              const [d1, d2, l1, l2] = [c1.Axis().Direction(), c2.Axis().Direction(), c1.Location(), c2.Location()];
              if (Math.abs(Math.abs(d1.X() * d2.X() + d1.Y() * d2.Y() + d1.Z() * d2.Z()) - 1) > 1e-6) continue;
              const o = [l2.X() - l1.X(), l2.Y() - l1.Y(), l2.Z() - l1.Z()], al = o[0] * d1.X() + o[1] * d1.Y() + o[2] * d1.Z();
              if (Math.hypot(o[0] - al * d1.X(), o[1] - al * d1.Y(), o[2] - al * d1.Z()) > 1e-6) continue;
              if (convex ? c2.Radius() >= c1.Radius() : c2.Radius() <= c1.Radius()) continue;
              out.push(g);
            }
          }
          return out;
        };
        const [pa, pb] = [partners(fs[0], nn[0]), partners(fs[1], nn[1])];
        const ha = new Set(pa.map((g) => g.hashCode)), hb = new Set(pb.map((g) => g.hashCode));
        const vP = makeVertex([P.x, P.y, P.z]);
        let hit = null;
        for (const x of candidates) {
          const on = facesOf(t).filter((g) => edgesOf(g).some((q) => q.hashCode === x.hashCode)).map((g) => g.hashCode);
          if (!on.some((h) => ha.has(h)) || !on.some((h) => hb.has(h))) continue;
          const d = tool.distanceBetween(vP, x);
          if (!hit || d < hit.d) hit = { x, d };
        }
        vP.delete();
        if (hit) best = hit;
      }
      const size = sizeFor(wall);
      if (!(size >= 0.01)) { left++; continue; }
      if (!best) { left++; continue; }
      if (op.inner.auto && (!convex || outer.has(best.x.hashCode))) continue; // (a round made after the hollow: only an outside edge gets a twin, and not when its inside is picked as well)
      const m = best.x.pointAt(0.5);
      if (!refs.some((r) => Math.hypot(r.mid[0] - m.x, r.mid[1] - m.y, r.mid[2] - m.z) < 1e-6)) {
        refs.push({ a: [best.x.startPoint.x, best.x.startPoint.y, best.x.startPoint.z], b: [best.x.endPoint.x, best.x.endPoint.y, best.x.endPoint.z], mid: [m.x, m.y, m.z] });
        sizes.push(size);
      }
    }
  } finally { tool.delete(); }
  if (!refs.length) return { refs: [], size: v, note: op.inner.auto ? null : "the inside of the hollow has no matching edge, so it keeps its corner" };
  const keep = refs.filter((_, i) => Math.abs(sizes[i] - sizes[0]) < 1e-6);
  const note = !op.inner.auto && (left || keep.length < refs.length) ? "some inside edges of the hollow keep their corner (the wall leaves no room for a round, or the edges differ in size)" : null;
  return { refs: keep, size: sizes[0], note };
}

/**
 * Where the named faces of a body went when a step made it from polygons (`reshape`): for each flat piece the new body has, the name of the face it was cut from (the named flat face whose plane the old corners lie on and whose box
 * holds them), a point in the piece and its direction. Pieces of one face are told apart by `nameFaces`. A face with no name there, or a piece with no area, says nothing.
 */
function carriesOf(went, names) {
  const out = [];
  if (!names?.length) return out;
  const mean = (pts) => [0, 1, 2].map((k) => pts.reduce((a, q) => a + q[k], 0) / pts.length);
  const normal = (pts) => { const n = [0, 0, 0]; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); }); const l = Math.hypot(...n); return l > 1e-12 ? n.map((v) => v / l) : null; };
  for (const { was, now } of went) {
    const n0 = normal(was), n1 = normal(now);
    if (!n0 || !n1) continue;
    const c0 = mean(was);
    const m = names.find((x) => !x.kind && Math.abs(Math.abs(n0[0] * x.n[0] + n0[1] * x.n[1] + n0[2] * x.n[2]) - 1) < 1e-6 && Math.abs(n0[0] * (c0[0] - x.c[0]) + n0[1] * (c0[1] - x.c[1]) + n0[2] * (c0[2] - x.c[2])) < 1e-6 * 100 && [0, 1, 2].every((k) => c0[k] >= x.lo[k] - 1e-6 && c0[k] <= x.hi[k] + 1e-6));
    if (m) out.push({ name: m.name, at: mean(now), n: n1 });
  }
  return out;
}

/** Points of the figure a sketch op draws, in the model, where it was drawn (`op.frame`): a polygon's corners and the middles of its sides, a circle's centre and four points of its rim; none for another shape. */
function figurePoints(op, ctx) {
  const { origin, xDir: x, normal: z } = op.frame;
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const at = op.at ? resolve(op.at, ctx.params) : [0, 0];
  let flat = [];
  if (op.shape === "circle") {
    const r = resolve(op.radius, ctx.params);
    flat = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]];
  } else if (op.shape === "polygon") {
    const pts = resolve(op.points, ctx.params);
    flat = pts.flatMap((a, i) => { const b = pts[(i + 1) % pts.length]; return [a, op.mids?.[i] ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]; });
  }
  return flat.map(([u, v]) => origin.map((o, k) => o + x[k] * (u + at[0]) + y[k] * (v + at[1])));
}

/** The spline face of one cage (`math/cage.ts`): the corners the face has now carry the net, however it has moved. */
function cageFace(lump, face, data) {
  const oc = getOC();
  if (data.round) return splineFace(netOfFace(data));
  // (the library's `outerWire`, `innerWires` destroy the face they are asked of: each is asked of a copy)
  if (face.clone().innerWires().length) throw new Error("a face with a hole in it cannot be a smooth cage");
  const wire = face.clone().outerWire();
  const ends = [];
  for (const e of wire.edges) {
    if (e.geomType !== "LINE") throw new Error("a smooth cage needs a face with four straight sides");
    for (const p of [e.startPoint, e.endPoint]) if (!ends.some((q) => Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z) < 1e-6)) ends.push([p.x, p.y, p.z]);
  }
  const fn = face.normalAt(), l = Math.hypot(fn.x, fn.y, fn.z), n = [fn.x / l, fn.y / l, fn.z / l];
  const mid = [0, 1, 2].map((k) => ends.reduce((s, p) => s + p[k], 0) / ends.length);
  const e1 = ends[0].map((v, k) => v - mid[k]), e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  const angle = (p) => Math.atan2(p.reduce((s, v, k) => s + (v - mid[k]) * e2[k], 0), p.reduce((s, v, k) => s + (v - mid[k]) * e1[k], 0));
  // (a side cut in two by a neighbour is still one side: a point straight along it is no corner)
  const turned = ends.sort((a, b) => angle(a) - angle(b));
  const way = (a, b) => { const d = b.map((v, k) => v - a[k]), l = Math.hypot(...d) || 1; return d.map((v) => v / l); };
  const round = turned.filter((p, i) => { const a = way(turned[(i + turned.length - 1) % turned.length], p), b = way(p, turned[(i + 1) % turned.length]); return Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) > 0.02; });
  if (round.length !== 4) throw new Error("a smooth cage needs a face with four corners");
  mid.splice(0, 3, ...[0, 1, 2].map((k) => round.reduce((s, p) => s + p[k], 0) / 4));
  // (which corner is which: the turn of them that fits the corners the step keeps, the middles laid on each other)
  const was = [0, 1, 2].map((k) => data.c.reduce((s, p) => s + p[k], 0) / 4);
  const fit = (r) => data.c.reduce((s, p, i) => s + Math.hypot(...[0, 1, 2].map((k) => p[k] - was[k] - (round[(i + r) % 4][k] - mid[k]))) ** 2, 0);
  const turn = [0, 1, 2, 3].sort((a, b) => fit(a) - fit(b))[0];
  const c = [0, 1, 2, 3].map((i) => round[(i + turn) % 4]);
  const net = netOf({ ...data, c });
  // (the surface may not go out through the far side of the part)
  let depth = 0;
  const { vertices } = lump.mesh({ tolerance: 0.5, angularTolerance: 0.5 });
  for (let i = 0; i < vertices.length; i += 3) depth = Math.max(depth, -((vertices[i] - mid[0]) * n[0] + (vertices[i + 1] - mid[1]) * n[1] + (vertices[i + 2] - mid[2]) * n[2]));
  if (net.P.some((row) => row.some((p) => -((p[0] - mid[0]) * n[0] + (p[1] - mid[1]) * n[1] + (p[2] - mid[2]) * n[2]) > depth - 0.05))) throw new Error("the surface is pushed out through the far side of the part");
  return splineFace(net);
}

/** The face of a net: a cubic spline surface, weighted where the net is. */
function splineFace(net) {
  const oc = getOC();
  const nv = net.P.length, nu = net.P[0].length;
  const poles = new oc.NCollection_Array2_gp_Pnt(1, nu, 1, nv);
  net.P.forEach((row, j) => row.forEach((p, i) => poles.SetValue(i + 1, j + 1, new oc.gp_Pnt(p[0], p[1], p[2]))));
  const knots = (K) => {
    const values = [...new Set(K)], at = new oc.NCollection_Array1_double(1, values.length), many = new oc.NCollection_Array1_int(1, values.length);
    values.forEach((v, i) => { at.SetValue(i + 1, v); many.SetValue(i + 1, K.filter((k) => k === v).length); });
    return [at, many];
  };
  const [uk, um] = knots(net.U), [vk, vm] = knots(net.V);
  let surface;
  if (net.W) {
    const weights = new oc.NCollection_Array2_double(1, nu, 1, nv);
    net.W.forEach((row, j) => row.forEach((w, i) => weights.SetValue(i + 1, j + 1, w)));
    surface = new oc.Geom_BSplineSurface(poles, weights, uk, vk, um, vm, 3, 3, false, false);
  } else surface = new oc.Geom_BSplineSurface(poles, uk, vk, um, vm, 3, 3, false, false);
  return new oc.BRepBuilderAPI_MakeFace(surface, 0, 1, 0, 1, 1e-6).Face();
}

/** The bodies with the faces `found` of the one at `at` taken out and each cage's surface sewn in its place. */
function caged(parts, at, found) {
  const oc = getOC(), lump = parts[at], gone = new Set(found.map((f) => f.face.hashCode));
  const surfaces = found.map((f) => cageFace(lump, f.face, f.data));
  const sew = new oc.BRepBuilderAPI_Sewing(1e-5, true, true, true, false);
  for (const f of facesOf(lump)) if (!gone.has(f.hashCode)) sew.Add(f.wrapped);
  for (const f of surfaces) sew.Add(f);
  sew.Perform();
  const made = cast(new oc.ShapeFix_Solid().SolidFromShell(oc.TopoDS.Shell(sew.SewedShape())));
  if (!isValidSolid(made)) throw new Error("the kernel could not make a solid with this surface");
  return parts.length > 1 ? makeCompound(parts.map((p, i) => (i === at ? made : p))) : made;
}

const OPS = {
  sketch(op, ctx) {
    const p = (k) => resolve(op[k], ctx.params);
    let drawing, drawingAlt = null, drawingExact = null;
    if (op.shape === "rect") drawing = drawRectangle(p("w"), p("d"));
    else if (op.shape === "rounded_rect") drawing = drawRoundedRectangle(p("w"), p("d"), p("r"));
    else if (op.shape === "circle") drawing = drawCircle(p("radius"));
    else if (op.shape === "polygon") {
      const pts = resolve(op.points, ctx.params);
      const mids = op.mids; // a side that is an arc: its middle point, so it is drawn as a true arc (a curved wall), not as short straight sides
      const exacts = op.exacts; // a side that is an exact curve (`dec_sketch_exact_curve` stage 4): the ellipse arc or the Bezier pieces themselves, not the arcs that stand for it
      const side = (pen, i) => {
        const end = pts[(i + 1) % pts.length];
        const ex = exacts && exacts[i];
        if (ex && ex.kind === "ellipse") return pen.ellipseTo(end, ex.rx, ex.ry, ex.rot, ex.large, ex.ccw);
        if (ex && ex.kind === "beziers") {
          const s0 = pts[i];
          ex.pieces.forEach((pc, k) => {
            const abs = pc.map((q) => [s0[0] + q[0], s0[1] + q[1]]);
            const to = k === ex.pieces.length - 1 ? end : abs[abs.length - 1];
            if (abs.length === 1) pen = pen.lineTo(to);
            else pen = pen.bezierCurveTo(to, abs.slice(0, -1));
          });
          return pen;
        }
        return mids && mids[i] ? pen.threePointsArcTo(end, mids[i]) : pen.lineTo(end);
      };
      let pen = draw(pts[0]);
      for (let i = 0; i < pts.length - 1; i++) pen = side(pen, i);
      const last = pts.length - 1;
      drawing = (mids && mids[last]) || (exacts && exacts[last]) ? side(pen, last).close() : pen.close();
      // the same figure with a corner more on an arc that runs over the far point of a body's whole rim (`in_2531`): what an extrusion joins to the body when the join of the plain figure comes out broken
      if (op.alt) {
        const ap = resolve(op.alt.points, ctx.params), am = op.alt.mids;
        let pa = draw(ap[0]);
        for (let i = 0; i < ap.length; i++) { const end = ap[(i + 1) % ap.length]; if (i === ap.length - 1) pa = am[i] ? pa.threePointsArcTo(end, am[i]).close() : pa.close(); else pa = am[i] ? pa.threePointsArcTo(end, am[i]) : pa.lineTo(end); }
        drawingAlt = pa;
      }
      // the same figure with the middles of its arcs exactly on the body's rims: what it is made of when the plain one leaves a face of no area where it is joined
      if (op.midsOnRim) {
        const em = op.midsOnRim;
        try { // (it is only a second choice: a figure the pen refuses this way is still made the plain way)
          let pe = draw(pts[0]);
          for (let i = 0; i < pts.length; i++) { const end = pts[(i + 1) % pts.length]; if (i === pts.length - 1) pe = em[i] ? pe.threePointsArcTo(end, em[i]).close() : pe.close(); else pe = em[i] ? pe.threePointsArcTo(end, em[i]) : pe.lineTo(end); }
          drawingExact = pe;
        } catch { drawingExact = null; }
      }
    }
    else throw new Error(`unknown sketch shape ${op.shape}`);
    if (op.at) {
      const [x, y] = resolve(op.at, ctx.params);
      drawing = drawing.translate(x, y);
      if (drawingAlt) drawingAlt = drawingAlt.translate(x, y);
      if (drawingExact) drawingExact = drawingExact.translate(x, y);
    }
    const other = { ...(drawingAlt ? { drawingAlt, sidesAlt: op.alt.sides } : {}), ...(drawingExact ? { drawingExact } : {}) };
    // op.frame = { origin, xDir, normal }: an explicit plane (e.g. a face of the body); otherwise the named base plane
    if (op.frame) {
      // a sketch drawn on a face of the body goes where that face is now (`dec_normal_cad_sketches` stage 6, `in_1975`): the face is found by its lasting name on the body as it is before this step, and when it has
      // moved along its facing (the body under it made taller, a face pushed) the sketch's plane is moved by as much, and how much is said. A face that is gone, or that turned, leaves the sketch where it was drawn.
      let origin = op.frame.origin, shift = null, adrift = null, doubt = null; // (`adrift`: the body has names and none is this face's, or the face faces another way now, `in_1978`)
      let xDir = op.frame.xDir, normal = op.frame.normal;
      if (op.on?.body && op.on.name) {
        let names = null;
        try { names = ctx.peek(op.on.body, "solid").faceNames; } catch { names = null; }
        // (`op.on.via`, `dec_feature_feature_repeat`, `in_2704`: the sketch of a feature placed again by a repeat. Its face is the face of the feature it copies, so the face is looked for with that feature's own
        // plane (`via.origin`, `via.normal`), and what the face moved by is carried to this copy's place by the repeat's own turn or reflection (`via.turn`, row by row); what is said back is the feature's own move)
        const via = op.on.via ?? null;
        const n = via ? via.normal : op.frame.normal, from = via ? via.origin : origin;
        const renamed = turnedBack(names, op.on.name, n, from); // (a pocket floor saved under its old name)
        let found = refOfName(names, renamed ?? op.on.name), apart = false, unsure = false, inferred = false, stay = false;
        // (the face in pieces, `dec_split_face_both_pieces`: level with each other they are one plane and the sketch goes with it; else it has no one plane to go with, stays, and says so)
        if (op.on.cuts && names) {
          let got = piecesOf(names, op.on.name, op.on.cuts, ctx.order);
          // (the piece it was drawn on first, told by what bounds it, `on.side`: the name may have gone to another one; then the figure says among what that piece is now)
          if (op.on.side && !got.unsure && !renamed) {
            const told = pickedSide({ name: op.on.name, cuts: op.on.cuts, side: op.on.side, n }, ctx.peek(op.on.body, "solid"), got, ctx);
            if (told?.gone) { found = null; got = { ...got, faces: [], kin: [] }; }
            else if (told) {
              const m = told.pieces.includes(told.own) ? told.own : told.pieces[0];
              got = { ...got, faces: told.pieces };
              found = refOfName([m], m.name);
              if (told.unsure && !told.joined) doubt = MOVED_SKETCH;
            }
          }
          const pieces = got.faces.map((m) => refOfName([m], m.name));
          unsure = got.unsure;
          apart = pieces.some((q) => Math.abs(q.d - pieces[0].d) > 1e-6 || q.n.some((v, k) => Math.abs(v - pieces[0].n[k]) > 1e-6));
          found ??= pieces[0] ?? null;
          // (which piece the figure was drawn over, where the name cannot be trusted to say; a repeat's copy has its points in the copy's place, and goes by the name)
          // (a repeat's copy is told as the figure it copies: `points`, `n` and the outline are of the original's place)
          const points = op.on.points ?? (via ? null : figurePoints(op, ctx)); // (`points`: the whole plane's, so its figures and holes go together; a graph without them, the figure's own)
          // (each piece judged by its own shape where the sketch kept its face's outline, `faceoutline.mjs`; the outline never rules out a piece the figure is drawn over: it may be older than the figure)
          let sidesIn, within = null;
          if (op.on.outline) {
            const shape = ctx.peek(op.on.body, "solid").shape;
            sidesIn = (m) => pieceSides(shape, m, n);
            if (unsure) within = piecesWithin(op.on.outline, n, undefined, got.kin, sidesIn);
          }
          let pick = points ? pieceUnder(got, n, points, 1e-6, sidesIn) : null;
          // (the figure is over none, but every picked piece is at one height: that is the plane, said as not sure)
          if (pick?.stay && within && !within.partial && within.inside.length) {
            const [first, ...rest] = within.inside.map((m) => refOfName([m], m.name));
            if (rest.every((q) => Math.abs(q.d - first.d) <= 1e-6)) pick = { follow: within.inside[0] };
          }
          if (pick?.follow) { found = refOfName([pick.follow], pick.follow.name); apart = false; inferred = true; }
          else if (pick?.apart) apart = true;
          else stay = !!pick?.stay;
        }
        if (apart) adrift = "split";
        else if (stay) doubt = UNSURE_SKETCH;
        else if (found && found.n[0] * n[0] + found.n[1] * n[1] + found.n[2] * n[2] > 1 - 1e-6) {
          const by = found.d - (from[0] * n[0] + from[1] * n[1] + from[2] * n[2]);
          if (Math.abs(by) > 1e-7) {
            shift = n.map((v) => v * by);
            const m = via?.turn, here = m ? [m[0] * shift[0] + m[1] * shift[1] + m[2] * shift[2], m[3] * shift[0] + m[4] * shift[1] + m[5] * shift[2], m[6] * shift[0] + m[7] * shift[1] + m[8] * shift[2]] : shift;
            origin = origin.map((v, k) => v + here[k]);
          }
          // The plane is the face's own, exactly (`in_2991` row 3): the frame was written from numbers rounded for the screen, so on a body that was turned it leans a few ten-millionths off the face and
          // lies some millionths of a mm under it on one side and over it on the other. A cut begun there kept a skin over its mouth, or not, by where the figure was drawn. The facing is the face's as the
          // body has it, the origin is brought onto the face along it, and the x direction is kept square to it. (A copy placed by a repeat, `via`, has another facing than the face found: left as written.)
          if (!via) {
            const fn = found.n, off = found.d - (origin[0] * fn[0] + origin[1] * fn[1] + origin[2] * fn[2]), along = xDir[0] * fn[0] + xDir[1] * fn[1] + xDir[2] * fn[2];
            const xs = xDir.map((v, k) => v - along * fn[k]), xl = Math.hypot(...xs);
            if (xl > 0) { origin = origin.map((v, k) => v + off * fn[k]); xDir = xs.map((v) => v / xl); normal = fn; }
          }
          if (renamed) doubt = TURNED_BACK;
          if (unsure || (inferred && !doubt)) doubt = UNSURE_SKETCH;
        } else if (names) adrift = found ? "turned" : "gone";
      }
      return { kind: "sketch", drawing, ...other, plane: new Plane(origin, xDir, normal), origin: undefined, sides: op.sides, ...(shift ? { shift } : {}), ...(adrift ? { adrift } : {}), ...(doubt ? { doubt } : {}) };
    }
    return { kind: "sketch", drawing, ...other, plane: op.plane ?? "XY", origin: p("origin") ?? 0, sides: op.sides };
  },

  /**
   * A figure carried along a path of lines and arcs (`dec_sweep`, `in_444`): the profile (and the figures drawn inside it, cut out) stays as it is and is carried along the path's shape, wherever the path is (`in_459`); added to the body, cut from it, or a body of its own, as an extrusion is (`mode`).
   */
  sweep(op, ctx) {
    const { solid } = ownSolid(ctx, op, "sweep", [op.profile, ...(op.holes ?? [])], () => {
    const sketchOf = (id) => { const q = ctx.get(id, "sketch"); return q.drawing.sketchOnPlane(q.plane, q.origin); };
    const outer = sketchOf(op.profile);
    const endsOuter0 = edgeEnds(outer);
    const endsOuter = ctx.roleFigs ? endsOuter0 : null; // (the profile's edges, read before the sweep uses it up, for the names of its faces)
    const face = outer.face();
    const pn = face.normalAt();
    const N = [pn.x, pn.y, pn.z];
    const p0 = edgesOf(face)[0].startPoint;
    const off = (q) => (q[0] - p0.x) * N[0] + (q[1] - p0.y) * N[1] + (q[2] - p0.z) * N[2];
    let segs = op.path;
    if (!segs?.length) throw new Error("there is no path");
    // the path may be anywhere: it is carried to the shape's plane along the plane's normal (its end that is nearer the plane lands on it), and the shape keeps its own place beside it (`in_459`)
    if (Math.abs(off(segs[segs.length - 1].b)) < Math.abs(off(segs[0].a))) segs = segs.map((q) => ({ a: q.b, b: q.a, m: q.m })).reverse();
    const lift = off(segs[0].a);
    const down = (q) => (q ? [q[0] - N[0] * lift, q[1] - N[1] * lift, q[2] - N[2] * lift] : q);
    segs = segs.map((q) => ({ a: down(q.a), b: down(q.b), m: down(q.m) }));
    const t0 = [segs[0].b[0] - segs[0].a[0], segs[0].b[1] - segs[0].a[1], segs[0].b[2] - segs[0].a[2]];
    const tl = Math.hypot(...t0) || 1;
    if (Math.abs(t0[0] * N[0] + t0[1] * N[1] + t0[2] * N[2]) / tl < 0.05) throw new Error("the path runs along the shape's plane where it starts: the shape would be carried edge on (draw the path leaving the plane)");
    if (ctx.roleFigs) { try { const last = segs[segs.length - 1]; ctx.roleFigs.set("sweep", sweepRoles(endsOuter, endTangent(last), last.b, true, ctx.get(op.profile, "sketch").sides, segs.length === 1 && !last.m ? Math.hypot(last.b[0] - last.a[0], last.b[1] - last.a[1], last.b[2] - last.a[2]) : 0)); } catch { ctx.roleFigs.set("sweep", []); } } // (`dec_stable_reference_mechanism`: the start cap and the end cap)
    // a profile that is not square to the path creases the sides where the path's curvature changes (`in_655`): said, with how much
    if (ctx.sweepNote && endsOuter0) {
      try {
        const pts = endsOuter0.edges.flatMap((q) => [q.a, q.b, ...(q.mid ? [q.mid] : [])]);
        const c = creaseOf(segs, pts, segs[0].a);
        if (c && c.deg >= 2) {
          const tilt = (Math.acos(Math.min(1, Math.abs(N[0] * c.T0[0] + N[1] * c.T0[1] + N[2] * c.T0[2]))) * 180) / Math.PI;
          ctx.sweepNote.note = `the shape is ${Math.round(tilt)}° off square to the path, so the sides crease by about ${Math.round(c.deg)}° where the path's curvature changes (the joint of its arcs): draw the shape square to the path, or give the path a curvature that changes smoothly, for a smooth sweep`;
        }
      } catch { /* no note */ }
    }
    const spine = assembleWire(segs.map((s) => (s.m ? makeThreePointArc(s.a, s.m, s.b) : makeLine(s.a, s.b))));
    const make = (sk) => {
      const solid = genericSweep(sk.wire, spine, { frenet: true, transitionMode: "right" });
      if (!isValidSolid(solid)) throw new Error("the shape could not be carried along that path (a path that bends tighter than the shape is wide folds it over itself)");
      return solid;
    };
    let solid = make(outer);
    if (ctx.roleFigs && !(segs.length === 1 && !segs[0].m)) { try { ctx.roleFigs.set("swept", sweptRoles(solid, endsOuter, ctx.get(op.profile, "sketch").sides, segs.length)); } catch { ctx.roleFigs.set("swept", []); } } // (read before the holes are cut: the cut changes the ends)
    for (const h of op.holes ?? []) solid = solid.cut(make(sketchOf(h)));
    if (!isValidSolid(solid) || !(measureVolume(solid) > 1e-9)) throw new Error("nothing was left of the sweep when its holes were cut");
      return { solid };
    });
    const target = op.target ? ctx.get(op.target, "solid").shape : null;
    if (!target) return { kind: "solid", shape: solid };
    const feet = (cut) => (op.foot ? { foot: footing(ctx, target, [{ profile: op.profile, holes: op.holes }], () => solid.clone(), [1, -1], cut) } : {});
    if (op.mode === "cutOrAdd") {
      const r = cutOrAdd(target, solid);
      return { kind: "solid", shape: r.shape, ...feet(!!r.cut) };
    }
    if (op.mode === "new") return { kind: "solid", shape: makeCompound([...target.solids, ...(solid.solids ?? [solid])]) };
    if (op.mode !== "cut") { const foot = feet(false); return { ...stoodApart(op, target, { kind: "solid", shape: fuseInto(target, solid) }), ...foot }; }
    const foot = feet(true); // (before the cut, which the body and the tool are given to)
    const left = cutChecked(target, solid, 0);
    return { kind: "solid", shape: left, ...idleCut(target, left), ...foot };
  },

  /** Sketches joined side to side (`dec_loft_sketches`): smooth through all of them, or ruled (straight between each two); holes are lofted the same way and cut out. */
  loft(op, ctx) {
    const { solid } = ownSolid(ctx, op, "loft", op.sections.flatMap((q) => [q.profile, ...(q.holes ?? [])]), () => {
    const sketchOf = (h) => {
      const q = ctx.get(h, "sketch");
      return typeof q.plane === "string" ? q.drawing.sketchOnPlane(q.plane, q.origin ?? 0) : q.drawing.sketchOnPlane(q.plane, q.origin);
    };
    const through = (ids, key, as = op) => {
      const sk = ids.map(sketchOf);
      // a worm wheel (`op.matched`): only its two end faces are named by their roles; its thousand flank faces get the names of new faces (the gear is one feature, `dec_gear_feature`, and the roles of a thousand sides cost 1 s of a 100 tooth wheel: a box for each side, every face looked against every box)
      if (ctx.roleFigs) { try { ctx.roleFigs.set(key, op.matched ? loftRoles([0, ids.length - 1].map((k) => ({ ends: edgeEnds(sk[k]), sides: [] })), key === "main", false, true) : loftRoles(ids.map((id, k) => ({ ends: edgeEnds(sk[k]), sides: ctx.get(id, "sketch").sides })), key === "main", !!op.smooth)); } catch { ctx.roleFigs.set(key, []); } } // (the roles of its faces by the sketches' own edges, read before they are used up: `dec_stable_reference_mechanism`)
      // sections that are known to match edge for edge (a worm wheel's: one gap turned, `op.matched`) need not be checked for it: that check is the larger half of the loft's time (100 teeth: 7.3 s to 3.7 s, the same solid to every digit)
      const made = as.given?.includes(key) ? givenLoft(sk, !as.smooth, as.maxDegree) : as.matched && as.smooth ? matchedLoft(sk) : as.maxDegree && as.smooth ? limitedLoft(sk, as.maxDegree) : sk[0].loftWith(sk.slice(1), { ruled: !as.smooth });
      // a smooth loft through many sections can leave an edge whose 3D curve and whose curves on its two faces do not run at the same pace; the validity check refuses the whole solid for that (a wheel of 24 teeth was refused, one of 40 was not), though the
      // solid is whole and has the same volume to every digit. Making the edges run at the same pace again (`BRepLib.SameParameter`) is what the check asks for.
      if (op.smooth) getOC().BRepLib.SameParameter(made.wrapped, 1e-5, false);
      return made;
    };
    let solid = through(op.sections.map((s) => s.profile), "main");
    let whole = isValidSolid(solid);
    if (!whole && op.matched) { solid = through(op.sections.map((s) => s.profile), "main", { ...op, matched: false }); whole = isValidSolid(solid); } // (the sections were not as matched as said: the checked loft)
    if (!whole) throw new Error("the loft could not be made through those sketches (try turning an outline round with its start point, or reverse one)");
    const holes = op.sections[0].holes?.length ?? 0;
    for (let i = 0; i < holes; i++) solid = solid.cut(through(op.sections.map((s) => s.holes[i]), `hole${i}`));
    if (holes && (!isValidSolid(solid) || !(measureVolume(solid) > 1e-9))) throw new Error("nothing was left of the loft when its holes were cut"); // (a loft without holes was found valid just above, and its volume is measured when it is described: measuring it here too was 0.35 s of a 100 tooth wheel)
      return { solid };
    });
    const target = op.target ? ctx.get(op.target, "solid").shape : null;
    const trusted = op.trusted ? { noCross: true } : {}; // (a gear's loft is made from sections worked out from the gear's numbers, which do not cross: the self-crossing check, a mesh and a search of two seconds for a worm wheel, is left out, `in_869`)
    if (!target) return { kind: "solid", shape: solid, ...trusted };
    const feet = (cut) => (op.foot ? { foot: footing(ctx, target, op.sections, () => solid.clone(), [1, -1], cut) } : {});
    if (op.mode === "cutOrAdd") {
      const r = cutOrAdd(target, solid);
      return { kind: "solid", shape: r.shape, ...feet(!!r.cut) };
    }
    if (op.mode === "new") { if (!isValidSolid(solid)) throw new Error("kernel returned an invalid solid"); return { kind: "solid", shape: makeCompound([...target.solids, ...(solid.solids ?? [solid])]), checked: true, ...trusted }; } // (the bodies it stands beside were checked when they were made: only the new piece is)
    if (op.mode !== "cut") { const foot = feet(false); return { ...stoodApart(op, target, { kind: "solid", shape: fuseInto(target, solid) }), ...foot }; }
    const foot = feet(true);
    const left = cutChecked(target, solid, 0);
    return { kind: "solid", shape: left, ...idleCut(target, left), ...foot };
  },

  /** The solids of a STEP file, as bodies of their own beside the ones already there (`dec_import`): read here, on this thread, from the text kept in the step. A file with no solid in it (only surfaces or curves) is refused with that. */
  import(op, ctx) {
    const read = () => (op.format === "brep" ? readBrep(unpack(op.data)) : op.format === "iges" ? readIgesSolids(unpack(op.data), isValidSolid) : readStep(unpack(op.data)));
    // (the shapes converted earlier and kept beside the file's own text, `brep`: much quicker to read; the text is read when they cannot be)
    let solids = null;
    if (op.brep) { try { solids = readBrep(unpack(op.brep)); } catch { /* read from the text */ } }
    return importedSolids(op, ctx, placedSolids(solids ?? read(), op));
  },
  /** A solid of Shape (`dec_solids`), a body of its own beside the ones already there. */
  solid(op, ctx) {
    return importedSolids(op, ctx, [primitiveSolid(op)]);
  },
  /** The closed meshes of a step (`dec_import_mesh`): each is sewn into a solid whose faces are its triangles, the flat ones that lie in one plane joined, as a body of its own beside the ones already there. */
  importMesh(op, ctx) {
    if (op.restore) {
      const off = String(op.off ?? "").split(",").filter(Boolean).map(Number);
      let solids;
      try {
        solids = restoredSolids(String(op.data), off);
        if (!solids.every((sd) => drawable(sd))) throw new Error("a face of the restored part cannot be drawn"); // (the safety net: it stays a mesh, `dec_push_safety_net`)
      }
      catch (e) {
        const meshes = op.strict ? null : smoothedShells(String(op.data), off); // (`strict`: a mesh body, which is better left as it is than made a face for each triangle)
        if (!meshes) throw e;
        return { ...importedSolids(op, ctx, meshes.map((m) => solidOfMesh(m))), note: "this mesh could not be made into a solid part, so it stays a mesh, made smoother where it could be" };
      }
      return solids.keptFlat ? { ...importedSolids(op, ctx, solids), note: "some curved surfaces were left as flat facets so that the rest could be a solid part" } : importedSolids(op, ctx, solids);
    }
    return importedSolids(op, ctx, String(op.data).split("|").filter(Boolean).map((m) => solidOfMesh(decodeMesh(m))));
  },
  extrude(op, ctx) {
    const dist = resolve(op.distance, ctx.params);
    // a cut that starts on a face of the body (a figure drawn on the face and pushed in) has its tool begin a little behind that face, in the air: begun exactly on it, the kernel leaves the face as a skin over the pocket,
    // and the top of a hole stays shut (`in_426`)
    const BACK = 1e-3;
    const THROUGH_PAST = 1e6; // (further than any body goes)
    // (the boxes of the roles, `figureRoles`: a cut kept through goes as far as the body does; a slanted figure's faces are not over the figure, so its roles have none)
    const past = op.through ? THROUGH_PAST : BACK;
    const boxed = (roles) => (op.slant && (op.slant[0] || op.slant[1]) ? roles.map(({ span: _span, ...r }) => r) : roles);
    // (every depth the step extrudes a figure by, as itself or as a hole in another: a cut going both ways has its walls on both sides of the sketch)
    const waysOf = (profile) => [{ profile: op.profile, holes: op.holes }, ...(op.also ?? [])].filter((f) => f.profile === profile || (f.holes ?? []).includes(profile)).map((f) => (f.distance === undefined ? dist : resolve(f.distance, ctx.params)));
    const prism = (profile, holes, d = dist, back = 0, alt = false) => { // (`alt`: of the figure's other drawing, with a corner at a rim's far point, `in_2531`)
      const dir = d < 0 ? -1 : 1;
      // the sketch's plane moved `back` against the way it is extruded (a named plane takes an offset along its normal; a plane of its own is moved along its normal)
      const sketch = (h) => {
        const q = ctx.get(h, "sketch");
        const drawing = alt === "exact" && q.drawingExact ? q.drawingExact : alt && h === profile && q.drawingAlt ? q.drawingAlt : q.drawing;
        if (typeof q.plane === "string") return drawing.sketchOnPlane(q.plane, (q.origin ?? 0) - dir * back);
        const z = q.plane.zDir;
        return drawing.sketchOnPlane(back ? q.plane.translate(-dir * back * z.x, -dir * back * z.y, -dir * back * z.z) : q.plane, q.origin);
      };
      const sk0 = sketch(profile);
      const ends0 = ctx.roleFigs && (alt || !ctx.roleFigs.has(profile)) ? edgeEnds(sk0) : null; // (the sketch is used up by the extrusion: its edges are read first)
      // a slanted extrusion (`op.slant`, `in_783`): sideways by this much for each mm of depth, in the sketch's own x and y (a helical rack: its section slid along the rack)
      const lean = op.slant && (op.slant[0] || op.slant[1]) ? { extrusionDirection: [op.slant[0], op.slant[1], 1] } : undefined;
      const reach = lean ? Math.hypot(op.slant[0], op.slant[1], 1) : 1;
      let solid = lean ? sk0.extrude((d + dir * back) * reach, lean) : sk0.extrude(d + dir * back);
      if (ctx.roleFigs && (alt || !ctx.roleFigs.has(profile))) ctx.roleFigs.set(profile, boxed(safeRoles(ends0, d, alt === true ? ctx.get(profile, "sketch").sidesAlt : ctx.get(profile, "sketch").sides, profile === op.profile, past, waysOf(profile)))); // (the roles of its faces by the sketch's own edges, worked out from the prism made here: `dec_stable_reference_mechanism`)
      for (const h of holes ?? []) { const skh = sketch(h); const endsH = ctx.roleFigs && !ctx.roleFigs.has(h) ? edgeEnds(skh) : null; const sh = lean ? skh.extrude((d + dir * back) * reach, lean) : skh.extrude(d + dir * back); if (endsH) ctx.roleFigs.set(h, boxed(safeRoles(endsH, d, ctx.get(h, "sketch").sides, false, past, waysOf(h)))); solid = solid.cut(sh); } // figures drawn inside this one are holes in it
      return solid;
    };
    const toolOf = (back) => {
      // the body's own solid, kept under a key that is its sketches' and its depth, not the steps before it: a change to an earlier step (another gear) leaves this body the very same solid, so everything that is kept for a solid
      // (its validity, its mesh, the details of its faces) is found again, and it is not built again (`dec_per_body_checks`). The roles of its faces by its sketches' own edges are kept with it.
      const ids = [op.profile, ...(op.holes ?? []), ...(op.also ?? []).flatMap((f) => [f.profile, ...(f.holes ?? [])])];
      const ownKey = ids.every((i) => ctx.keyOf?.(i)) ? fingerprint(JSON.stringify(["prism", back, dist, !!op.through, op.slant ?? null, ctx.params, op.profile, op.holes ?? [], op.also ?? [], ids.map((i) => ctx.keyOf(i))])) : null;
      const kept = ownKey ? prisms.get(ownKey) : null;
      if (kept && (!ctx.roleFigs || kept.roles)) {
        prisms.delete(ownKey); prisms.set(ownKey, kept);
        if (ctx.roleFigs) for (const [k, v] of kept.roles) if (!ctx.roleFigs.has(k)) ctx.roleFigs.set(k, v);
        kernelStats.prismsReused++;
        ctx.keptTool = true;
        return deepCopy(ctx.asUsed ? kept.used : kept.solid); // (the kernel's booleans change the shapes they are given: a kept solid is handed out as a copy of its own)
      }
      kernelStats.prismsBuilt++;
      const had = new Set(ctx.roleFigs ? ctx.roleFigs.keys() : []);
      let sld = prism(op.profile, op.holes, dist, back);
      for (const f of op.also ?? []) sld = sld.fuse(prism(f.profile, f.holes, f.distance === undefined ? dist : resolve(f.distance, ctx.params), back)); // siblings extruded together (each may have a depth of its own, `in_351`)
      // a holed figure whose face cannot be meshed would be drawn and exported with that face missing: the step is refused (`easeTouching` puts right what rounding does to a touching hole)
      if (ids.length > 1 + (op.also?.length ?? 0) && !allFacesMesh(sld)) throw new Error("kernel returned an invalid solid");
      if (ownKey) {
        // kept as it was built, by a copy made before any boolean has had it (`used`, the one this step's booleans are given, is what they have changed: a cut that reused that lost a body)
        prisms.set(ownKey, { solid: deepCopy(sld), used: sld, roles: ctx.roleFigs ? [...ctx.roleFigs.entries()].filter(([k]) => !had.has(k)) : null });
        keepWithin(prisms, ownKey, sld);
      }
      return sld;
    };
    let solid = toolOf(0);
    // A piece joined to the body: when the join comes out broken and the figure has its other drawing (an arc of it runs over the far point of a whole rim of the body, where the kernel cuts a closed edge in two,
    // `in_2531`), the piece is made of that drawing and joined; the first answer stands if that is no better. The walls' names are then the other drawing's.
    const orWithCorner = (join) => {
      const first = join(solid);
      // a face of no area was left under the piece (its arcs a millionth off the body's round wall): made again with the arcs exactly on the rim, and taken only if that is sound and has none
      let exact = false;
      try { exact = !!ctx.get(op.profile, "sketch").drawingExact && !(op.also ?? []).length && !op.slant; } catch { exact = false; }
      if (exact && hasNoAreaFace(first.shape)) {
        const before = ctx.roleFigs ? ctx.roleFigs.get(op.profile) : null;
        try {
          const better = join(prism(op.profile, op.holes, dist, 0, "exact"));
          if (isValidSolid(better.shape) && !hasNoAreaFace(better.shape)) return better;
        } catch { /* the first answer stands */ }
        if (ctx.roleFigs && before) ctx.roleFigs.set(op.profile, before);
      }
      let can = false;
      try { can = !!ctx.get(op.profile, "sketch").drawingAlt && !(op.also ?? []).length && !op.slant; } catch { can = false; }
      if (!can) return first;
      let ok = false;
      try { ok = isValidSolid(first.shape); } catch { ok = false; }
      if (ok) return first;
      const roles = ctx.roleFigs ? ctx.roleFigs.get(op.profile) : null;
      try {
        const second = join(prism(op.profile, op.holes, dist, 0, true));
        if (isValidSolid(second.shape)) { kernelStats.fuseRetried = (kernelStats.fuseRetried ?? 0) + 1; return second; }
      } catch { /* the first answer stands */ }
      if (ctx.roleFigs && roles) ctx.roleFigs.set(op.profile, roles);
      return first;
    };
    const targetValue = op.target ? (op.mode === "new" ? ctx.peek(op.target, "solid") : ctx.get(op.target, "solid")) : null; // (a piece of its own stands beside the body: no copy of it is needed)
    const target = targetValue ? targetValue.shape : null;
    if (!target) return { kind: "solid", shape: solid };
    // (only when the plane is on the boundary of the body: with material just behind it, as a hole begun inside the body under a skin, the tool begins where it was drawn)
    const cuts = op.mode === "cut" || op.mode === "cutOrAdd"; // (a piece added or of its own needs no start behind the plane, and the test costs a boolean on the whole body)
    const behind = !cuts || (() => { try { const slab = prism(op.profile, op.holes, dist < 0 ? BACK : -BACK, 0); const met = partMet(target, slab); return !!met && !apartFrom(met, slab) && measureVolume(met.clone().intersect(slab.clone())) > 0.5 * measureVolume(slab); } catch { return false; } })(); // (mostly body in a slab behind the plane)
    const back = behind ? 0 : BACK;
    // A cut that stays through (`dec_feature_through_cut`, `in_2703`, `in_2704`): the step says, for each way its cut goes, that it is kept through (1) or is to be judged (2). The figures of each way, with
    // their own depths, are what `throughCut` makes its longer tools of; null for a step that says nothing (every cut made before this, and every blind one). Only a step that says it cuts carries it.
    const keptThrough = (tool) => {
      if (!op.through || op.slant) return null;
      const fig = (f) => ({ profile: f.profile, holes: f.holes, d: f.distance === undefined ? dist : resolve(f.distance, ctx.params) });
      const sides = { fwd: [{ profile: op.profile, holes: op.holes, d: dist }, ...(op.also ?? []).filter((f) => !f.back).map(fig)], back: (op.also ?? []).filter((f) => f.back).map(fig) };
      const planeOf = (f) => { try { const q = ctx.get(f.profile, "sketch").plane; const [o, z] = [q.origin, q.zDir]; return typeof q === "string" || !o || !z ? null : { o: [o.x, o.y, o.z], n: [z.x, z.y, z.z] }; } catch { return null; } };
      return throughCut(target, tool, op.through, sides, (f, d, plain) => prism(f.profile, f.holes, d, plain ? 0 : back), planeOf, op.fuzzy ?? 0, back > 0, op.walls ?? null);
    };
    const saidThrough = (t) => (t ? { through: t.through, ...(t.walls ? { walls: t.walls } : {}), ...(t.reach ? { reach: t.reach } : {}), ...(t.note ? { note: t.note } : {}), ...(t.doubt ? { doubt: t.doubt } : {}) } : {});
    const feet = (cut) => (op.foot ? { foot: footing(ctx, target, [{ profile: op.profile, holes: op.holes }, ...(op.also ?? []).filter((f) => !f.back)], (f) => {
      const d = f.distance === undefined ? dist : resolve(f.distance, ctx.params);
      let out = prism(f.profile, f.holes, d);
      for (const b of op.also ?? []) if (b.back && b.profile === f.profile) out = out.fuse(prism(b.profile, b.holes, resolve(b.distance, ctx.params)));
      return out;
    }, cut ? [1, -1] : [dist < 0 ? -1 : 1], cut) } : {});
    if (op.mode === "cutOrAdd") {
      // a figure pulled backwards: a pocket when it meets the body (drawn on a face and pushed in); drawn out in the open it is a new piece, not a cut that does nothing
      if (runsInto(target, solid)) { // (it runs into a body: the cut is tried on the bodies it meets, and the others are left as they are)
        const tool = toolOf(back);
        const r = cutOrAdd(target, tool);
        if (r.cut) return { kind: "solid", shape: r.shape, used: "cut", cutInto: cutInto(targetValue, tool), ...feet(true) };
      }
      return { ...orWithCorner((piece) => joined(target, piece)), ...feet(false) };
    }
    // "new" (`in_295`): a piece that stood apart when it was made stays a body of its own, however the others grow later: no join, one compound
    if (op.mode === "new") { if (!isValidSolid(solid)) throw new Error("kernel returned an invalid solid"); return { kind: "solid", shape: makeCompound([...target.solids, ...(solid.solids ?? [solid])]), checked: true }; } // (the bodies it stands beside were checked when they were made: only the new piece is)
    if (op.mode === "cut") {
      const foot = feet(true); // (before the cut, which the body and the tool are given to)
      const tool = toolOf(back); const t = keptThrough(tool);
      const crossed = op.over?.length ? pullsMet(target, targetValue.faceNames, t?.tool ?? tool, op.over, ctx.order) : null; // (read before the cut: the tool is given to the kernel by it)
      const left = t?.shape ?? cutChecked(target, tool, op.fuzzy ?? 0);
      let hair = 0;
      if (back) { try { hair = Math.abs(measureVolume(tool) - measureVolume(toolOf(0))); } catch { hair = 0; } }
      const idle = idleCut(target, left, hair), say = saidThrough(t);
      const doubt = allDoubts([say.doubt, idle.doubt]);
      return { kind: "solid", shape: left, cutInto: cutInto(targetValue, t?.tool ?? tool), noCross: true /* (a prism cut out of a body that was looked at: the boolean cannot make the body pass through itself, and meshing the whole body at each of many cuts was a third of their time, `in_3065`) */, ...say, ...(doubt ? { doubt } : {}), ...(crossed ? { crossed } : {}), ...foot };
    }
    const foot = feet(false);
    return { ...stoodApart(op, target, orWithCorner((piece) => ({ kind: "solid", shape: fuseInto(target, piece) }))), ...foot };
  },

  /**
   * Revolve a figure about an axis in its own plane, through `angle` degrees (any size, either way) while it advances `advance` mm along the axis over the whole angle (`dec_spiral_extrude`, `in_427`):
   * a ring or a bowl with no advance (at most one turn: more would lie on itself), a screw thread or a spring with one. Added to the body, cut from it, or a body of its own, as an extrusion is (`mode`).
   */
  revolve(op, ctx) {
    roughRevolve = false;
    const v = OPS.revolveOnce(op, ctx);
    return roughRevolve && v.kind === "solid" ? { ...v, checked: false } : v; // (a rough answer, not fused: kept as unchecked, so the whole one is made when the pointer is let go, `in_2198`)
  },
  revolveOnce(op, ctx) {
    const { solid, twisted } = ownSolid(ctx, op, "revolve", [op.profile, ...(op.holes ?? [])], () => {    const angle = resolve(op.angle, ctx.params);
    const advance = resolve(op.advance ?? 0, ctx.params);
    if (!Number.isFinite(angle) || Math.abs(angle) < 1e-6) throw new Error("the turn must be more than nothing");
    const D = (() => { const l = Math.hypot(...op.axis.d); return op.axis.d.map((x) => x / l); })();
    const A = axisOnWall(op.axis.p, D, op.target && op.mode !== "new" ? ctx.peek(op.target, "solid")?.shape : null); // (a line that was meant to be the axis of a round wall is made so: `in_2250`)
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    // the figure and the figures drawn inside it (holes), each a sketch in the same plane
    const sketchOf = (id) => {
      const q = ctx.get(id, "sketch");
      const sk = q.drawing.sketchOnPlane(q.plane, q.origin);
      if (ctx.roleFigs && !ctx.roleFigs.has(id)) { try { ctx.roleFigs.set(id, revolveRoles(edgeEnds(sk), A, D, angle, advance, q.sides, id === op.profile)); } catch { ctx.roleFigs.set(id, []); } } // (the roles of its faces by the profile's own edges, read before the figure is made: `dec_stable_reference_mechanism`)
      return sk;
    };
    const outerSketch = sketchOf(op.profile);
    const face = outerSketch.face();
    const pn = face.normalAt();
    const N = [pn.x, pn.y, pn.z];
    const pts = [];
    for (const e of edgesOf(face)) for (const t of [0, 0.5, 1]) { const q = e.pointAt(t); pts.push([q.x, q.y, q.z]); }
    // what is made of one figure (the outer one, then each hole): the same turn for all, so the holes are cut from the figure
    let make, twistAll = null, twisted = false;
    if (Math.abs(Math.abs(dot(N, D)) - 1) < 1e-6) {
      // the axis is the plane's normal: the figure is carried along it by `advance` while it turns about it, a twisted extrusion (a bar turned into an auger, a lobed section into a screw); the axis may stand off the figure (a coil)
      if (Math.abs(advance) < 1e-9) throw new Error("a twist needs a distance to be carried along the axis");
      const dd = outerSketch.defaultDirection; // (the way the sketch is carried: a circle's is not always its face's normal, so a ring's wall would be carried the wrong way, `in_697`)
      const sgn = dot([dd.x, dd.y, dd.z], D) > 0 ? 1 : -1;
      const v0 = pts[0];
      const o = sub(A, N.map((x) => x * dot(sub(A, v0), N))); // (the axis where it meets the figure's plane)
      const h = advance * sgn; // (the distance along the plane's normal)
      const twist = angle * sgn * (h > 0 ? 1 : -1); // (counter-clockwise about the axis whichever way it points and the figure is carried)
      make = (sk) => sk.extrude(h, { twistAngle: twist, origin: o });
      // the figure and the figures inside it are one sweep (a hole is part of the profile, not a second sweep and a cut: `dec_speed_rules`); every layer is the figure turned at its own height, so the body cannot cross itself
      twistAll = (outer, holes) => twistedSolid(outer, holes, h, twist, o);
      twisted = true;
    } else {
      // the axis must lie in the plane of the figure, and the figure must be on one side of it
      if (Math.abs(dot(N, D)) > 1e-4) throw new Error("the axis must lie in the plane of the figure");
      const along = pts.map((q) => dot(sub(q, A), D));
      const rel = pts.map((q, i) => { const w = sub(q, A); return [w[0] - along[i] * D[0], w[1] - along[i] * D[1], w[2] - along[i] * D[2]]; });
      const far = rel.reduce((m, w) => (Math.hypot(...w) > Math.hypot(...m) ? w : m), [0, 0, 0]);
      const r0 = Math.hypot(...far);
      if (r0 < 1e-6) throw new Error("the figure lies on the axis");
      const U = far.map((x) => x / r0);
      const side = rel.map((w) => dot(w, U));
      // an axis across the figure (`in_2195`): each side is turned on its own and the two are joined, so a disc turned about its diameter is two wedges of a ball (a half turn or more: the whole ball); with an advance the turns would cross each other all along it, so that stays refused
      const across = side.some((x) => x < -1e-4);
      if (across && Math.abs(advance) >= 1e-9) throw new Error("the axis crosses the figure: draw the figure on one side of it, or turn it with no advance");
      if (Math.abs(advance) < 1e-9 && across) {
        const ang = Math.min(360, Math.abs(angle)), dirv = angle > 0 ? D : D.map((x) => -x);
        const W = (() => { const w = [N[1] * D[2] - N[2] * D[1], N[2] * D[0] - N[0] * D[2], N[0] * D[1] - N[1] * D[0]]; const l = Math.hypot(...w); return w.map((x) => x / l); })();
        const M = 4 * Math.max(...pts.map((q) => Math.hypot(...sub(q, A)))) + 1;
        make = (sk) => {
          const fig = sk.face();
          const halves = [1, -1].flatMap((sg) => {
            const rect = drawRectangle(2 * M, M).sketchOnPlane(new Plane(A.map((v, i) => v + sg * W[i] * M / 2), D, N)).face(); // (a big rectangle over one side of the axis, in the figure's plane)
            return facesOf(commonOfFaces(fig, rect));
          });
          if (halves.length < 2) return revolution(fig, A, dirv, ang);
          const parts = halves.map((f) => revolution(f, A, dirv, ang));
          if (ang < 180 - 1e-6) return makeCompound(parts); // (two pieces that meet along the axis: bodies of their own)
          const joined = parts.reduce((x, y) => x.fuse(y, { fuzzy: 1e-3, simplify: false }));
          if (!isValidSolid(joined)) throw new Error("the two sides of the figure could not be joined into one body");
          return joined;
        };
      } else if (Math.abs(advance) < 1e-9) {
        // (past one turn with no advance the figure goes over the same solid again: merged with itself it is the one turn, so it is made as that, `in_2192`)
        make = (sk) => {
          const f = sk.face(), dir = angle > 0 ? D : D.map((x) => -x), turn = Math.min(360, Math.abs(angle));
          try { return revolution(f, A, dir, turn); } catch (e) {
            // (a side of the figure exactly on the axis can be refused by the kernel with no reason; the axis moved off the figure by a tenth of a thousandth of a mm is the same turn, `in_2216`)
            let last = e;
            for (const off of [1e-4, 1e-3]) { try { return revolution(f, A.map((v, i) => v - U[i] * off), dir, turn); } catch (e2) { last = e2; } }
            throw last;
          }
        };
      } else {
        const turns = Math.abs(angle) / 360;
        const pitch = Math.abs(advance) / turns;
        const lo = Math.min(...along), hi = Math.max(...along);
        const overlap = hi - lo > pitch + 1e-4; // (the turns lie on each other, as a tight spring's do: made in short pieces that are fused, `in_1344`)
        const [mid, r] = [(lo + hi) / 2, Math.max(...side)];
        // the helix runs through the middle of the figure, at its far side, about the axis; the figure is carried along it as one rigid screw motion (the kernel's frame of a helix does exactly that)
        const dir = advance > 0 ? D : D.map((x) => -x);
        const helixCcw = (angle > 0) === (advance > 0); // (a right hand helix turns counter-clockwise about its own direction)
        const centre = [A[0] + D[0] * mid, A[1] + D[1] * mid, A[2] + D[2] * mid];
        // a spiral whose turns overlap cannot be one sweep (it would cross itself): it is made in pieces of at most 120 degrees, each the first turned about the axis and moved along it by its share, and fused into one body (`in_1344`)
        const pieces = overlap ? Math.ceil(Math.abs(angle) / 180 - 1e-9) : 1;
        make = (sk) => {
          const part = turns / pieces; // (each piece but the last runs a little past its share, so two pieces share some volume and not a face: the kernel joins those far more surely)
          const more = Math.min(part, 3 / 360);
          const sweepOf = (len) => stage("spiral: one piece swept", () => { const w = genericSweep(sk.wire, helix(pitch, pitch * len, r, centre, dir, U, !helixCcw), { frenet: true }); if (!isValidSolid(w)) throw new Error("the spiral could not be made at this size"); return w; });
          const placed = (w, k) => stage("spiral: a piece turned into place", () => w.clone().rotate((helixCcw ? 1 : -1) * 360 * part * k, centre, dir).translate(dir.map((x) => x * pitch * part * k)));
          if (pieces === 1) return sweepOf(turns);
          const long = sweepOf(part + more), last = sweepOf(part);
          const layer = [];
          for (let k = 0; k < pieces; k++) layer.push(k === pieces - 1 ? placed(last, k) : placed(long, k));
          if (quickNow) { roughRevolve = true; return makeCompound(layer); } // (while a size is dragged the turns that overlap are left as pieces, drawn as they are: the fuse is most of the time, and it is made when the pointer is let go, `in_2198`)
          let all;
          try { all = stage("spiral: the pieces fused", () => fuseMany(layer, { fuzzy: 1e-3, simplify: false })); } catch (e) { throw new Error("the overlapping turns of the spiral could not be joined into one body at this size"); } // (the kernel's own words for a fuse that came out empty are "This shape has not type, it is null": not for the person to read, `in_2842`)
          if (!isValidSolid(all) || !(measureVolume(all) > 1e-9)) throw new Error("the overlapping turns of the spiral could not be joined into one body at this size");
          return all;
        };
      }
    }
    let solid;
    if (twistAll) solid = twistAll(outerSketch, (op.holes ?? []).map(sketchOf));
    else solid = make(outerSketch);
    // (the figure itself came out empty or inside out: said by what was asked, not as if holes had cut it away, `in_649`)
    if (!isValidSolid(solid) || !(measureVolume(solid) > 1e-9)) {
      if (twisted) throw new Error(op.holes?.length ? "nothing was left of the figure when its holes were cut" : "the twist could not be made at this size");
      const r2 = (v) => Math.round(v * 100) / 100;
      throw new Error(Math.abs(advance) > 1e-9
        ? `the kernel could not make a spiral of ${r2(angle)}° with an advance of ${r2(advance)} mm: it fails for some pairs of turn and advance, and a small change to either (a little more advance, or a little more or less turn) usually makes it`
        : `the kernel could not turn the figure ${r2(angle)}° about that line (a line that touches or cuts across the figure can do this: move the line off it, or change the angle)`);
    }
    if (!twistAll) {
      for (const h of op.holes ?? []) solid = solid.cut(make(sketchOf(h)));
      if (!isValidSolid(solid) || !(measureVolume(solid) > 1e-9)) throw new Error("nothing was left of the figure when its holes were cut");
    }
      return { solid, twisted: twisted || (!twistAll && Math.abs(advance) < 1e-9), ...(roughRevolve ? { rough: true } : {}) }; // (a figure turned once about a line it does not cross cannot cross itself: the self-crossing check is left out, as for a twist, `in_2137`)
    });
    const targetValue = op.target ? (op.mode === "new" ? ctx.peek(op.target, "solid") : ctx.get(op.target, "solid")) : null; // (a piece of its own stands beside the body: no copy of it is needed)
    const target = targetValue ? targetValue.shape : null;
    if (!target) return { kind: "solid", shape: solid, checked: true, ...(twisted ? { noCross: true } : {}) }; // (checked just above; a twist cannot cross itself)
    // (a revolve's figure that meets no material where it was drawn may still be turned into it: no `x` of one figure alone is said)
    const feet = (cut) => (op.foot && op.mode !== "new" ? { foot: footing(ctx, target, [{ profile: op.profile, holes: op.holes }], () => solid.clone(), [1, -1], cut) } : {});
    if (op.mode === "cutOrAdd") {
      const r = cutOrAdd(target, solid);
      return r.cut ? { kind: "solid", shape: r.shape, used: "cut", cutInto: cutInto(targetValue, solid), ...feet(true) } : { kind: "solid", shape: r.shape, used: r.used, ...feet(false) };
    }
    if (op.mode === "new") { if (!isValidSolid(solid)) throw new Error("kernel returned an invalid solid"); return { kind: "solid", shape: makeCompound([...target.solids, ...(solid.solids ?? [solid])]), checked: true }; } // (the bodies it stands beside were checked when they were made: only the new piece is)
    if (op.mode === "cut") { const left = cutChecked(target, solid, 0); return measureVolume(left) > 1e-6 ? { kind: "solid", shape: left, cutInto: cutInto(targetValue, solid), ...idleCut(target, left), ...feet(true) } : cutAwayWhole(target, solid); } // (all of the body cut away, `in_2073`)
    return { ...stoodApart(op, target, { kind: "solid", shape: fuseInto(target, solid) }), ...feet(false) };
  },

  /**
   * Push or pull a flat face of the target. ref = { axis, sign, offset, point } finds the face (flat, facing sign*axis, at that offset,
   * its box containing the point). Pulling out adds the prism the face sweeps; pushing in cuts it.
   */
  /**
   * A connector on the seam of two bodies (`dec_connect_tool`): the face `ref` of the body `body` and the face `ref2` of the body `other` lie on each other. `kind`:
   * `lip`, a ring `width` wide from the edge of the first face's opening outward, `height` high into the second, and the same cut from the second, wider and deeper by `gap`;
   * `tongue`, the same in the middle of the wall, the groove wider on both sides; `pegs`, `count` round pegs of diameter `width` and their sockets; `pins`, sockets in both and the pins as bodies.
   */
  lip(op, ctx) {
    const t = ctx.get(op.target, "solid");
    // (one face alone, to be paired later: only its own body is shaped)
    const alone = !op.ref2;
    const many = (t.markers?.length ?? 0) > 1;
    const found = many ? lumpsByName(t.shape, t.markers, alone ? [op.body] : [op.body, op.other]) : alone && lumpsOf(t.shape).length === 1 ? { picked: [t.shape], rest: [] } : null;
    if (!found) throw new Error("a connector joins two bodies, and one of them is not there any more");
    // (the shared face of two pieces has one name, and it may give the other piece's side of it: the same plane facing the other way is turned to the side the step was made on)
    const side = (named, made) => (made?.n && named?.n && named.n.reduce((s, x, i) => s + x * made.n[i], 0) < -0.999999 && Math.abs(named.d + made.d) < 1e-3 ? { ...named, n: named.n.map((x) => -x), d: -named.d } : named);
    const ra = side(namedRef(op, ctx), op.ref), rb = alone ? null : side(namedRef({ ...op, ref: op.ref2 }, ctx), op.ref2);
    // (each face is looked for on its own body: two pieces of a cut share the face they meet on, and the whole model shows it from one side only)
    const face = findFace(found.picked[0], ra, ctx.note), met = alone ? face : findFace(found.picked[1], rb, ctx.note);
    const a = { ...refPlane(ra) }, b = alone ? { n: a.n.map((x) => -x), d: -a.d } : { ...refPlane(rb) };
    // (where each face is now: it may have moved since the step was made, and what is built on it goes with it)
    for (const [plane, f] of alone ? [[a, face]] : [[a, face], [b, met]]) { const c = f.center; plane.d = plane.n[0] * c.x + plane.n[1] * c.y + plane.n[2] * c.z; }
    if (alone) b.d = -a.d;
    const len = Math.hypot(...a.n);
    const n = a.n.map((x) => x / len);
    let apart = op.fit !== undefined || !!op.put;
    const boards = ["finger", "dovetail", "mitre", "halflap", "scarf", "fingerscarf"].includes(op.kind);
    const touching = n.reduce((s, x, i) => s + x * b.n[i] / Math.hypot(...b.n), 0) <= -0.999999 && Math.abs(a.d / len + b.d / Math.hypot(...b.n)) <= 1e-3;
    if (!apart && !alone && !touching) {
      // (one of two faces that lay on each other has been moved: each keeps its part of the joint where it now stands)
      if (boards) throw new Error("the two faces no longer lie on each other");
      apart = true;
    }
    const [width, height, gap] = [op.width, op.height, op.gap].map((v) => resolve(v, ctx.params));
    const count = Math.round(resolve(op.count ?? 2, ctx.params));
    if (boards) {
      // (board joints: the faces lie on each other; the smaller one is the board end that the joint is framed on)
      if (alone || apart) throw new Error("this joint needs the two boards touching, with a straight-sided board end");
      if (!(gap >= 0) || !(count >= 1 && count <= 100)) throw new Error("a connector needs a width and a height above zero, a gap of zero or more and a count from 1 to 100");
      const swap = measureArea(met) < measureArea(face) * 0.999;
      const [one, other] = found.picked;
      const made = boardJoint(op.kind, frameOf(swap ? met : face, swap ? n.map((x) => -x) : n), swap ? other : one, swap ? one : other, { width, height, gap, count }, { lumps: lumpsOf });
      if (![made.a, made.b].every((s) => lumpsOf(s).length === 1 && isValidSolid(lumpsOf(s)[0]))) throw new Error("these sizes do not fit the faces: try smaller ones or fewer");
      return { kind: "solid", shape: makeCompound([...found.rest, ...lumpsOf(made.a), ...lumpsOf(made.b), ...made.loose.flatMap((s) => lumpsOf(s))]), first: op.body };
    }
    if (!(width > 0) || !(height > 0) || !(gap >= 0) || !(count >= 1 && count <= 100)) throw new Error("a connector needs a width and a height above zero, a gap of zero or more and a count from 1 to 100");
    const area = (w) => measureArea(makeFace(w.clone()));
    const holes = (f) => f.clone().innerWires(), outer = (f) => f.clone().outerWire();
    // (the library's `outerWire`, `innerWires` destroy the face they are asked of: each is asked of a copy)
    const rim = holes(face).map((w) => ({ w, area: area(w) })).sort((x, y) => y.area - x.area)[0];
    if (!rim && (op.kind === "lip" || op.kind === "tongue")) throw new Error("a lip or a tongue goes round a rim: this face has no opening in it");
    const outward = (by, round = rim) => {
      if (by <= 1e-6) return round.w.clone();
      let fault = null;
      for (const kind of ["intersection", "arc"]) {
        for (const sign of [1, -1]) {
          try {
            const w = round.w.clone().offset2D(sign * by, kind);
            if (area(w) > round.area) return w;
          } catch (e) { fault = e; }
        }
      }
      throw new Error(`the kernel could not follow the rim${fault?.message ? ` (${fault.message})` : ""}`);
    };
    const wall = () => measureDistanceBetween(rim.w, outer(face));
    // Faces that stand apart stay so (`fit`): what the second is cut with is built as if the two were together, then carried over to where the second is
    const largest = (f) => holes(f).map((w) => ({ w, area: area(w) })).sort((x, y) => y.area - x.area)[0];
    const middles = () => {
      const both = !!rim && !!largest(met);
      const of = (f) => { const c = makeFace((both ? largest(f).w.clone() : outer(f))).center; return [c.x, c.y, c.z]; };
      return [of(face), of(met)];
    };
    let [ca, cb] = apart && !op.put ? middles() : [[0, 0, 0], [0, 0, 0]];
    let turns = apart && !op.put ? turnsOf(n, b.n, resolve(op.fit ?? 0, ctx.params)) : [];
    // (a part made to mate with this face: a plate of its outline, standing off it, built anew from the face whenever the model is)
    let plate = null, mate = met;
    if (alone && op.make !== undefined) {
      const thick = resolve(op.make, ctx.params);
      if (!(thick > 0)) throw new Error("the mating part needs a thickness above zero");
      const off = Math.max(10, height + 5), by = n.map((x) => x * off);
      mate = face.clone().translate(by);
      plate = basicFaceExtrusion(mate.clone(), new Vector(n.map((x) => x * thick)));
      b.n = n.map((x) => -x); b.d = -(a.d / len + off);
      apart = true;
      [ca, cb] = [[0, 0, 0], by];
      turns = [];
    }
    if (op.put) {
      // (different shapes: the smaller face's middle is put where the step says on the larger one, `facefit.mjs`)
      const spec = placeOfText(op.put), unit = (v) => v.map((x) => x / Math.hypot(...v));
      const sides = [{ face, n: unit(a.n), d: a.d / len }, { face: met, n: unit(b.n), d: b.d / Math.hypot(...b.n) }];
      const small = sides[op.layOther ? 1 : 0], big = sides[op.layOther ? 0 : 1];
      const pieces = (f) => outer(f).edges.map((e) => Array.from({ length: 9 }, (_, i) => { const p = e.pointAt(i / 8); return [p.x, p.y, p.z]; }));
      const [lo, hi] = small.face.boundingBox.bounds, middle = lo.map((x, i) => (x + hi[i]) / 2);
      const across = turnsOf(small.n, big.n, spec.deg);
      const profile = pieces(small.face).flat().map((p) => flatten(big.n, across.reduce((q, t) => spin(q, t.axis, t.deg), p.map((x, i) => x - middle[i]))));
      const put = placeOn(pieces(big.face).flatMap((run) => run.slice(1).map((q, i) => [flatten(big.n, run[i]), flatten(big.n, q)])), profile, spec);
      const axes = [0, 1, 2].map((i) => flatten(big.n, [0, 1, 2].map((j) => (i === j ? 1 : 0))));
      const there = [0, 1, 2].map((i) => axes[i][0] * put.at[0] + axes[i][1] * put.at[1] + big.n[i] * big.d);
      [ca, cb] = op.layOther ? [there, middle] : [middle, there];
      turns = op.layOther ? [...across].reverse().map((t) => ({ axis: t.axis, deg: -t.deg })) : across;
    }
    const over = (solid) => (apart ? turns.reduce((s, t) => s.rotate(t.deg, ca, t.axis), solid).translate(cb.map((v, i) => v - ca[i])) : solid);
    /** the way back: what stands by the second face, brought to where the first is */
    const under = (solid) => (apart ? [...turns].reverse().reduce((s, t) => s.rotate(-t.deg, ca, t.axis), solid.translate(ca.map((v, i) => v - cb[i]))) : solid);
    /** a point of the second face, where it is when the two are together */
    const back = (p) => (apart ? [...turns].reverse().reduce((q, t) => spin(q, t.axis, -t.deg), p.map((v, i) => v - cb[i])).map((v, i) => v + ca[i]) : p);
    // (alone: what would be cut from the other body is cut from a stand-in far off, which is then left out)
    let first = found.picked[0], second = plate ?? (alone ? makeCylinder(1, 1, [1e6, 1e6, 1e6], [0, 0, 1]) : found.picked[1]);
    const pins = [];
    // (the places the person laid, `connectlayout.ts`: from the middle of a face in its own two numbers; each with a way it is turned)
    const laid = (() => {
      if (!op.at) return null;
      const base = op.layOther ? met : face, norm = op.layOther ? b.n.map((x) => x / Math.hypot(...b.n)) : n, d = op.layOther ? b.d / Math.hypot(...b.n) : a.d / len;
      const axes = [0, 1, 2].map((i) => flatten(norm, [0, 1, 2].map((j) => (i === j ? 1 : 0))));
      const lift = (q, h) => [0, 1, 2].map((i) => axes[i][0] * q[0] + axes[i][1] * q[1] + norm[i] * h);
      const [lo, hi] = base.boundingBox.bounds;
      const c = flatten(norm, lo.map((x, i) => (x + hi[i]) / 2));
      const here = op.layOther ? back : (p) => p;
      let spots = String(op.at).split(";").map((t) => t.split(",").map(Number));
      if (op.sized) {
        const was = String(op.sized).split(",").map(Number);
        const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => flatten(norm, [0, 1, 2].map((i) => ((k >> i) & 1 ? hi : lo)[i])));
        const now = [0, 1].map((i) => Math.max(...corners.map((q) => Math.abs(q[i] - c[i]))));
        stretched(spots.map((s) => [s[0], s[1]]), was, now).forEach(([u, v], i) => { spots[i] = [u, v, spots[i][2], spots[i][3]]; });
      }
      return spots.map(([du, dv, dx, dy]) => {
        const p = lift([c[0] + du, c[1] + dv], d), q = lift([c[0] + du + dx, c[1] + dv + dy], d);
        const at = here(p), dir = here(q).map((x, i) => x - at[i]);
        return { at, dir: dir.map((x) => x / Math.hypot(...dir)) };
      });
    })();
    if (op.kind === "lip" || op.kind === "tongue") {
      const prism = (wire, h) => basicFaceExtrusion(makeFace(wire), new Vector(n.map((x) => x * h)));
      const ring = (from, to, h) => prism(outward(to), h).cut(prism(outward(from), h));
      const inset = op.kind === "tongue" ? Math.max(0, (wall() - width) / 2) : 0;
      first = first.fuse(ring(inset, inset + width, height));
      second = second.cut(over(ring(inset - gap, inset + width + gap, height + gap)));
      const snap = resolve(op.snap ?? 0, ctx.params);
      if (snap > 0) { // (a bead round the outer side of the raised ring, with 45° flanks, and its hollow in the groove's wall: `snap` is how far the bead catches behind that wall)
        const at = inset + width, out = gap + snap, lap = out / 4, half = out + lap, z = height - half - lap;
        if (z - half < -1e-6 || width <= 2 * lap || wall() - (at + out + gap) < 0.1 - 1e-6) throw new Error("the wall is too thin, or the lip too low, for this snap: lower the snap catch or the width");
        const level = (by, up) => outward(by).translate(n.map((x) => x * up));
        const bead = (grow) => loft([level(at - lap + grow, z - half), level(at + out + grow, z), level(at - lap + grow, z + half)], { ruled: true }).cut(prism(outward(at - 2 * lap), height));
        first = first.fuse(bead(0));
        second = second.cut(over(bead(gap)));
      }
    } else if (op.kind === "rail") {
      if (!laid) {
        const made = rail(frameOf(face, n), width, height, gap);
        first = first.fuse(made.add);
        second = second.cut(over(made.cut));
      } else {
        // (each rail runs through to the edges: it is clipped to the face it is laid on, and its groove to the other body)
        const raise = (f, way) => basicFaceExtrusion(f.clone(), new Vector(way.map((x) => x * height)));
        const clip = !op.layOther ? raise(face, n) : apart ? under(raise(mate, b.n.map((x) => -x / Math.hypot(...b.n)))) : raise(met, n);
        const reach = 2 * Math.hypot(...[0, 1, 2].map((i) => face.boundingBox.bounds[1][i] - face.boundingBox.bounds[0][i]));
        for (const r of laid) {
          const v = [n[1] * r.dir[2] - n[2] * r.dir[1], n[2] * r.dir[0] - n[0] * r.dir[2], n[0] * r.dir[1] - n[1] * r.dir[0]];
          const frame = { n, u: r.dir, v, u0: -reach, u1: reach, v0: -reach, v1: reach, at: (x, y, z) => r.at.map((c, i) => c + r.dir[i] * x + v[i] * y + n[i] * z) };
          const made = rail(frame, width, height, gap);
          first = first.fuse(made.add.intersect(clip));
          second = second.cut(over(made.cut));
        }
      }
    } else if (op.kind === "hook") {
      const catches = resolve(op.snap ?? 0, ctx.params);
      if (!(catches > 0)) throw new Error("a snap hook needs a snap catch above zero");
      // (on a rim: round the middle of the wall, the hook turned outwards; on a solid face: in a row along its longer side, turned across it)
      let thick, spots;
      if (laid) {
        thick = rim ? wall() * 0.4 : Math.min(width / 2, height / 4);
        const half = rim ? wall() / 2 : thick / 2;
        spots = laid.map((q) => ({ at: q.at.map((x, i) => x - q.dir[i] * half), out: q.dir, along: [n[1] * q.dir[2] - n[2] * q.dir[1], n[2] * q.dir[0] - n[0] * q.dir[2], n[0] * q.dir[1] - n[1] * q.dir[0]] }));
      } else if (rim) {
        thick = wall() * 0.4;
        if (wall() - thick - catches - gap < 0.1 - 1e-6) throw new Error("the wall is too thin, or the lip too low, for this snap: lower the snap catch or the width");
        const middle = outward(wall() / 2), c = makeFace(rim.w.clone()).center;
        spots = Array.from({ length: count }, (_, i) => {
          const s = (i + 0.5) / count, p = middle.pointAt(s), t = middle.tangentAt(s);
          const along = [t.x, t.y, t.z].map((x) => x / Math.hypot(t.x, t.y, t.z));
          let out = [along[1] * n[2] - along[2] * n[1], along[2] * n[0] - along[0] * n[2], along[0] * n[1] - along[1] * n[0]];
          if (out[0] * (p.x - c.x) + out[1] * (p.y - c.y) + out[2] * (p.z - c.z) < 0) out = out.map((x) => -x);
          return { at: [p.x, p.y, p.z].map((x, k) => x - out[k] * wall() / 2), along, out };
        });
      } else {
        const f = frameOf(face, n);
        thick = Math.min((f.v1 - f.v0) * 0.15, height / 4);
        spots = Array.from({ length: count }, (_, i) => ({ at: f.at(f.u0 + ((i + 0.5) / count) * (f.u1 - f.u0), (f.v0 + f.v1) / 2 - thick / 2, 0), along: f.u, out: f.v }));
      }
      for (const q of spots) {
        const made = hook(q.at, q.along, q.out, n, { wide: width, thick, long: height, catches, gap });
        first = first.fuse(made.arm);
        second = second.cut(over(made.pocket));
      }
    } else {
      let places;
      // (placed by the smaller of the two faces, so that they stand on both whichever side is raised)
      const small = measureArea(met) < measureArea(face) ? met : face;
      const hole = holes(small).map((w) => ({ w, area: area(w) })).sort((x, y) => y.area - x.area)[0];
      const here = small === met ? back : (p) => p;
      if (laid) places = laid.map((q) => q.at);
      else if (hole) {
        const half = measureDistanceBetween(hole.w, outer(small)) / 2;
        const middle = outward(half, hole);
        places = Array.from({ length: count }, (_, i) => { const p = middle.pointAt((i + 0.5) / count); return here([p.x, p.y, p.z]); });
      } else { // (a solid face: in a row along its longer side, through its middle)
        const [lo, hi] = small.boundingBox.bounds, at = small.center;
        const long = [0, 1, 2].map((i) => (hi[i] - lo[i]) * Math.sqrt(Math.max(0, 1 - n[i] * n[i])));
        const axis = long.indexOf(Math.max(...long));
        const raw = [0, 1, 2].map((i) => (i === axis ? 1 : 0) - n[axis] * n[i]);
        const way = raw.map((x) => x / Math.hypot(...raw));
        places = Array.from({ length: count }, (_, i) => { const s = ((i + 0.5) / count - 0.5) * (hi[axis] - lo[axis]); return here([at.x + way[0] * s, at.y + way[1] * s, at.z + way[2] * s]); });
      }
      // (a hexagon, `r` half its width across the flats: a peak toward the model's up, as it lies along the face, and one away, so two walls stand upright and it prints lying down; on a level face the peak is toward Y. `turn` turns it from there)
      const hex = op.shape === "hex";
      const up = (() => {
        if (!hex) return null;
        const along = (w) => w.map((x, i) => x - n[i] * n.reduce((s, y, k) => s + y * w[k], 0));
        const z = along([0, 0, 1]), w = Math.hypot(...z) > 1e-6 ? z : along([0, 1, 0]);
        return spin(w.map((x) => x / Math.hypot(...w)), n, resolve(op.turn ?? 0, ctx.params));
      })();
      const side = up && [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]];
      /** how far the corners reach, for a half width across the flats of 1 */
      const reach = hex ? 2 / Math.sqrt(3) : 1;
      const rod = (p, r, from, to) => {
        const foot = p.map((v, i) => v + n[i] * from);
        if (!hex) return makeCylinder(r, to - from, foot, n);
        const corners = [0, 1, 2, 3, 4, 5].map((k) => foot.map((v, i) => v + r * reach * (up[i] * Math.cos((k * Math.PI) / 3) + side[i] * Math.sin((k * Math.PI) / 3))));
        return basicFaceExtrusion(makePolygon(corners), new Vector(n.map((x) => x * (to - from))));
      };
      // (no socket breaks out of its part or into another one: each is tried against the solids as they are now, with a wall of material round it, moved in toward the middle of the face until it has one, else left out)
      const spare = rim ? (wall() - (width + 2 * gap) * reach) / 4 : 0.8;
      if (spare > 0) {
        const skin = Math.min(0.8, Math.max(0.2, spare));
        const inside = (solid, probe) => measureVolume(solid.intersect(probe)) >= measureVolume(probe) * 0.999;
        const fits = (p) => {
          if (op.kind === "pegs") return inside(first, rod(p, width / 2, -skin, 0)) && (alone && !plate ? true : inside(second, over(rod(p, width / 2 + gap + skin, 0, height + gap + skin))));
          return inside(first, rod(p, width / 2 + gap + skin, -height - gap - skin, 0)) && (alone && !plate ? true : inside(second, over(rod(p, width / 2 + gap + skin, 0, height + gap + skin))));
        };
        const c = face.center, middle = [c.x, c.y, c.z];
        const kept = [];
        let moved = 0;
        for (const p of places) {
          // (a rim's parts are in the middle of its wall already: one that does not fit there is left out)
          let found = null;
          for (let k = 0; k <= (rim ? 0 : 12) && !found; k++) {
            const q = p.map((v, i) => v + ((middle[i] - v) * k) / 12);
            if ((k === 0 || kept.every((o) => Math.hypot(...o.map((v, i) => v - q[i])) >= (width + 2 * gap) * reach + skin)) && fits(q)) found = q;
            if (found && k > 0) moved++;
          }
          if (found) kept.push(found);
        }
        if (!kept.length) throw new Error("no room here for a socket clear of the edges: make the parts smaller or shorter");
        if (moved || kept.length < places.length) ctx.note?.("some parts were moved in or left out, to stay clear of the edges");
        places = kept;
      }
      for (const p of places) {
        if (op.kind === "pegs") {
          first = first.fuse(rod(p, width / 2, 0, height));
          second = second.cut(over(rod(p, width / 2 + gap, 0, height + gap)));
        } else {
          first = first.cut(rod(p, width / 2 + gap, -height - gap, 0));
          second = second.cut(over(rod(p, width / 2 + gap, 0, height + gap)));
          pins.push(rod(p, width / 2, -height, height));
        }
      }
    }
    if (![first, second].every((s) => lumpsOf(s).length === 1 && isValidSolid(s))) throw new Error("these sizes do not fit the faces: try smaller ones or fewer");
    return { kind: "solid", shape: makeCompound([...found.rest, ...lumpsOf(first), ...(alone && !plate ? [] : lumpsOf(second)), ...pins]), first: op.body };
  },
  cage(op, ctx) {
    // (`dec_smooth_cage`: a flat four-cornered face taken out and a spline surface with the same rim sewn in its place)
    const t = ctx.get(op.target, "solid").shape;
    // (one face, or several joined: a flat one found by its reference, a piece of a round one by where it lies)
    const each = op.cage.faces ?? [{ ...op.cage, ref: op.ref }];
    const parts = lumpsOf(t);
    const rounds = each.some((d) => d.round) ? parts.flatMap((l) => facesOf(l)).flatMap((face) => (facePatches(face) ?? []).map((patch, k, all) => ({ face, patch, of: all.length }))) : [];
    const used = new Set();
    const found = each.map((data) => {
      if (!data.round) return { data, face: findFace(t, namedRef({ ...op, ref: data.ref }, ctx), ctx.note) };
      const was = data.round.s, size = Math.hypot(...was[8].map((v, k) => v - was[0][k]));
      const off = (p) => Math.max(...[0, 2, 4, 6, 8].map((i) => Math.hypot(...p.s[i].map((v, k) => v - was[i][k]))));
      const best = rounds.filter((r) => r.patch.kind === data.round.kind && !used.has(r)).map((r) => ({ r, off: off(r.patch) })).sort((a, b) => a.off - b.off)[0];
      if (!best || best.off > 0.3 * size) throw new Error("the face the cage was made on is gone");
      used.add(best.r);
      // (the net follows the face as it is now)
      return { data: { ...data, round: best.r.patch }, face: best.r.face, of: best.r.of };
    });
    const hashes = found.map((f) => f.face.hashCode);
    const at = parts.findIndex((l) => facesOf(l).some((f) => f.hashCode === hashes[0]));
    if (at < 0) throw new Error("the face the cage was made on is gone");
    const inLump = new Set(facesOf(parts[at]).map((f) => f.hashCode));
    // (every face taken out is filled: each piece of a round one, once)
    const whole = found.every((f) => hashes.filter((h) => h === f.face.hashCode).length === (f.of ?? 1));
    if (!whole || !hashes.every((h) => inLump.has(h))) throw new Error("the face the cage was made on is gone");
    return { kind: "solid", shape: caged(parts, at, found) };
  },

  faceExtrude(op, ctx) {
    const t = stage("copying the body it works on", () => ctx.get(op.target, "solid").shape);
    let dist = resolve(op.distance, ctx.params);
    const best = stage("finding the face", () => findFace(t, namedRef(op, ctx), ctx.note));
    const fn = stage("the face's normal", () => best.normalAt()); // the face's own normal, exactly: a rounded one slants the prism and leaves slivers (an invalid solid)
    const fl = Math.hypot(fn.x, fn.y, fn.z);
    const n = [fn.x / fl, fn.y / fl, fn.z / fl];
    if (!Number.isFinite(dist)) throw new Error("bad distance");
    if (Math.abs(dist) < 1e-6) return { kind: "solid", shape: t }; // nothing to push
    const pulled = { n, c: [best.center.x, best.center.y, best.center.z], dist }; // (the face keeps its name where it goes, `in_2041`: told to the naming)
    let through = false;
    // (`dec_feature_through_cut`: a push that went through the body stays through when the body changes. `op.through` 1: it is kept through, however deep the body is now; 2: said back whether it goes through)
    const stored = dist;
    let said;
    if (dist < 0) {
      // pushing in as far as the far side of the body or past it (`in_2071`): the face goes all the way through, cutting out what it sweeps. The prism is made to stand a little beyond the body, so the cut is clean and
      // leaves no paper-thin skin (a push that ends at the far side to within a hair would). A push that takes the whole body away is still refused, below.
      const b = bounds(t);
      const c = best.center;
      let deepest = 0;
      for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) {
        deepest = Math.max(deepest, -((x - c.x) * n[0] + (y - c.y) * n[1] + (z - c.z) * n[2]));
      }
      if (-dist >= deepest - 1e-6 || op.through === 1) { through = true; dist = -(Math.max(-dist, deepest) + Math.max(1, 0.05 * deepest)); }
      if (op.through) said = through ? 1 : 0;
    }
    // what the push came out of (`in_2801`, as a cut's, `throughWay`): kept in the step with the mark, so that a push made through both walls of a hollow body keeps both when the body grows
    const was = op.through === 1 && op.walls?.fwd?.n >= 1 ? op.walls.fwd : null;
    let walls = was, unsure = null;
    const out = (v) => (said === undefined ? v : { ...v, through: said, ...(said && walls ? { walls: { fwd: walls } } : {}), ...(unsure ? { doubt: THROUGH_UNSURE[unsure] } : {}) });
    // a push kept through that is deeper now than it was made: of what the longer prism would take, only the portions of the body the push at its own depth reaches are taken, so a portion further along that it
    // never cut is left (the same rule as a cut's, `throughWay`). The shorter prism is made of a copy of the face, first.
    // A portion further along that the push's own depth pokes into (it lies after one the push passes wholly) is cut to that depth and no further: the shorter prism is put back beside the longer one.
    let beyond = [], dimple = null;
    if (op.through === 1 && -stored < -dist - 1e-6) {
      try {
        const short = basicFaceExtrusion(best.clone(), new Vector(n.map((v) => v * stored))); const longer = basicFaceExtrusion(best.clone(), new Vector(n.map((v) => v * dist)));
        const w = throughWay(t, short, longer, n.map((v) => -v), was);
        beyond = [...w.beyond, ...w.partial];
        if (w.partial.length) dimple = short;
        else unsure = w.unsure;
      } catch { beyond = []; dimple = null; unsure = null; }
    } else if (op.through === 2 && through) {
      try { const longer = basicFaceExtrusion(best.clone(), new Vector(n.map((v) => v * dist))); walls = throughWay(t, longer, longer, n.map((v) => -v)).walls; } catch { walls = null; }
    }
    const whole = stage("the prism of the face", () => basicFaceExtrusion(best, new Vector(n.map((v) => v * dist))));
    let prism = whole;
    if (beyond.length) { try { const cut = whole.clone().cut((beyond.length === 1 ? beyond[0] : makeCompound(beyond)).clone()); prism = dimple ? cut.fuse(dimple) : cut; } catch { prism = whole; } }
    // among several bodies the boolean is made on the body the face is on alone, when the prism comes nowhere near the others (a boolean on all of them takes as long as the biggest, `in_446`: a loft of a thousand faces)
    const lumps = stage("listing the bodies", () => lumpsOf(t));
    if (lumps.length > 1) {
      const mine = lumps.findIndex((l) => facesOf(l).some((f) => f.hashCode === best.hashCode));
      if (mine >= 0) {
        const pb = boxOf(prism);
        const near = lumps.some((l, i) => i !== mine && (() => { const lb = boxOf(l); return [0, 1, 2].every((k) => pb.min[k] <= lb.max[k] + 1e-3 && pb.max[k] >= lb.min[k] - 1e-3); })());
        if (!near) { const made = dist >= 0 ? lumps[mine].fuse(prism) : meshedCut(lumps[mine], prism); return out({ kind: "solid", shape: makeCompound([...lumps.filter((_, i) => i !== mine), ...made.solids]), pulled }); }
      }
    }
    if (through) { const left = meshedCut(t, prism); if (!(volume(left) > 1e-6)) return out(cutAwayWhole(t, prism)); return out({ kind: "solid", shape: left, pulled }); } // (a push through all of it takes the whole body away: a body cut away, `in_2073`)
    return out({ kind: "solid", shape: dist >= 0 ? t.fuse(prism, { optimisation: "commonFace" }) : meshedCut(t, prism), pulled }); // (the prism stands on the face and nowhere else: the kernel is told the two only share that face, which spares it looking for every other crossing, `in_449`) // (the prism stands on the face and nowhere else: the kernel is told the two only share that face, which spares it looking for every other crossing, `in_449`)
  },

  /**
   * Move a flat face along its normal by `distance` and carry the faces next to it along as surfaces, until they meet (`in_405`, "extend"): the material added (pulled out) or taken (pushed in) is the slab between the
   * old and the new plane, kept to the side of each neighbouring face that the body is on (for a neighbour that lies across the face, the other side). A chamfered top pulled up grows as a pyramid; past the apex nothing
   * is left of the slab, so nothing is added and nothing fails. Needs flat or cylinder neighbours (the one push / pull of a face that no step made, `dec_one_pull_push`); a push that leaves nothing of the body cuts it away whole.
   */
  faceExtend(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    const dist = resolve(op.distance, ctx.params);
    if (!Number.isFinite(dist)) throw new Error("bad distance");
    if (Math.abs(dist) < 1e-6) return { kind: "solid", shape: t };
    const best = findFace(t, namedRef(op, ctx), ctx.note);
    const fn = best.normalAt();
    const fl = Math.hypot(fn.x, fn.y, fn.z);
    const n = [fn.x / fl, fn.y / fl, fn.z / fl];
    const c = best.center;
    const bestHash = best.hashCode; // (the face is given back to the kernel by what follows: its number is kept)
    const pulled = { n, c: [c.x, c.y, c.z], dist }; // (read now: the face is given back to the kernel by what follows)
    const own = op.alone ? under(best, n) : null; // (read now, as `pulled`)
    const kept = (made) => { if (own && (movedToo(t, made, bestHash, n, pulled.c, dist) || stayed(made, own, n, pulled.c))) throw new Error(MOVES_BOTH); return made; }; // (every way out of this op gives its body through this)
    const mine = new Set(edgesOf(best).map((e) => e.hashCode));
    const next = facesOf(t).filter((f) => f.hashCode !== best.hashCode && edgesOf(f).some((e) => mine.has(e.hashCode)));
    if (!next.length) throw new Error("this face has no neighbours to extend");
    // a neighbour lying in this very plane (a flat face left in two pieces) bounds nothing: taken as a bound it left the new material unbounded, a sheet far wider than the part, or nothing at all
    const coplanar = next.some((f) => { if (f.geomType !== "PLANE") return false; const m = f.normalAt(), at = f.center; return Math.abs(m.x * n[0] + m.y * n[1] + m.z * n[2]) / Math.hypot(m.x, m.y, m.z) > 1 - 1e-9 && Math.abs((at.x - c.x) * n[0] + (at.y - c.y) * n[1] + (at.z - c.z) * n[2]) < 1e-6; });
    const earlyPrism = coplanar || next.some((f) => /^CYLINDR/.test(f.geomType)) ? basicFaceExtrusion(best, new Vector(n.map((v) => v * dist))) : null; // (made first: what follows hands the face back to the kernel)
    // straight walls: flat ones, and the round walls of holes and posts in the face whose axes run along the push. Where the flat ones are square to the face too (they hold the normal), the face's own prism is what
    // they bound, whatever the shape of its outline or of the holes in it (`skin`: the first thousandth of a millimetre of the push over the whole face, which the bounds below must give, no less and no more).
    // (A face with a neighbour in its own plane has been handed to the kernel above and is moved by its prism below. These solids are made from copies of the face: made from the face itself they share its surface
    // with the body, which every push then writes on, so that each push of a run took longer and more of the kernel's memory than the one before.)
    const lean = (f) => { const m = f.normalAt(); return Math.abs(m.x * n[0] + m.y * n[1] + m.z * n[2]) / Math.hypot(m.x, m.y, m.z); };
    const upright = (f) => { const D = f._geomAdaptor().Cylinder().Axis().Direction(); return Math.abs(D.X() * n[0] + D.Y() * n[1] + D.Z() * n[2]) > 1 - 1e-6; };
    const inHoles = new Set(best.clone().innerWires().flatMap((w) => edgesOf(w).map((e) => e.hashCode)));
    const straight = !coplanar && next.every((f) => f.geomType === "PLANE" || (/^CYLINDR/.test(f.geomType) && upright(f) && edgesOf(f).some((e) => inHoles.has(e.hashCode))));
    const square = straight && next.every((f) => f.geomType !== "PLANE" || lean(f) < 1e-9);
    const thin = Math.sign(dist) * Math.min(Math.abs(dist), 1e-3);
    const skin = straight && !square ? basicFaceExtrusion(deepCopy(best), new Vector(n.map((v) => v * thin))) : null;
    const prism = square ? basicFaceExtrusion(deepCopy(best), new Vector(n.map((v) => v * dist))) : null;
    const b = bounds(t);
    const big = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) * 2 + Math.abs(dist) + 50;
    const slab = (p, m, from, to) => {
      // the solid between the planes at `from` and `to` along m from the point p, wide enough to reach past the whole body
      const pick = Math.abs(m[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const xd = [m[1] * pick[2] - m[2] * pick[1], m[2] * pick[0] - m[0] * pick[2], m[0] * pick[1] - m[1] * pick[0]];
      const xl = Math.hypot(...xd);
      const origin = [p[0] + m[0] * from, p[1] + m[1] * from, p[2] + m[2] * from];
      return drawRectangle(2 * big, 2 * big).sketchOnPlane(new Plane(origin, xd.map((v) => v / xl), m)).extrude(to - from);
    };
    const [lo, hi] = dist > 0 ? [0, dist] : [dist, 0];
    let region = slab([c.x, c.y, c.z], n, lo, hi);
    const inner = best.innerWires().map((w) => new Set(edgesOf(w).map((e) => e.hashCode)));
    const wireOf = (f) => { const es = edgesOf(f).filter((e) => mine.has(e.hashCode)); const i = inner.findIndex((s) => es.some((e) => s.has(e.hashCode))); return i; }; // (-1: the outline of the face)
    /** the solid that bounds the slab for a neighbour: `inner` is the side of the neighbour the new material is on for a neighbour round the outside of the face, the side it is not on for one round a hole in it */
    const sideOf = (f, hole) => {
      const fc = f.center;
      if (/^CYLINDR/.test(f.geomType)) {
        // a round wall (a post, a hole, a round corner): the inside of its cylinder, kept for the outline of the face and taken away for a hole in it
        const cy = f._geomAdaptor().Cylinder();
        const [L, D] = [cy.Location(), cy.Axis().Direction()];
        const start = [L.X() - D.X() * big, L.Y() - D.Y() * big, L.Z() - D.Z() * big];
        // The new material is bounded by this very surface, so it must be made on the same frame, seam included: a wall that a push-in left (cut by a revolved ring, its seam on the far side) fused with a cylinder
        // made with the library's own seam gave a solid the kernel calls invalid, whatever the depth (`in_2373`)
        const tool = makeCylinder(cy.Radius(), 2 * big, start, [D.X(), D.Y(), D.Z()]);
        const [xn, xr] = [cy.Position().XDirection(), facesOf(tool).find((g) => /^CYLINDR/.test(g.geomType))._geomAdaptor().Cylinder().Position().XDirection()];
        const turn = (Math.atan2((xr.Y() * xn.Z() - xr.Z() * xn.Y()) * D.X() + (xr.Z() * xn.X() - xr.X() * xn.Z()) * D.Y() + (xr.X() * xn.Y() - xr.Y() * xn.X()) * D.Z(), xn.X() * xr.X() + xn.Y() * xr.Y() + xn.Z() * xr.Z()) * 180) / Math.PI;
        return Math.abs(turn) > 1e-6 ? tool.rotate(turn, [L.X(), L.Y(), L.Z()], [D.X(), D.Y(), D.Z()]) : tool;
      }
      if (f.geomType !== "PLANE") throw new Error("this face cannot be moved by itself: a face next to it is slanted round or curved (a chamfer or a taper round a circle, a ball, a ring or a free-form surface), and only flat faces and straight round walls next to it can be carried on to meet it");
      const m0 = f.normalAt();
      const ml = Math.hypot(m0.x, m0.y, m0.z);
      const m = [m0.x / ml, m0.y / ml, m0.z / ml];
      // a neighbour that goes down from this face (the body is below the edge) has the material behind it, one that rises above it (a wall round a pocket, a post) has the air
      const below = (fc.x - c.x) * n[0] + (fc.y - c.y) * n[1] + (fc.z - c.z) * n[2] <= 1e-9;
      const material = hole ? !below : below; // (round a hole the new material is on the side the wall faces away from: the hole is the side it faces)
      return material ? slab([fc.x, fc.y, fc.z], m, -big, 0) : slab([fc.x, fc.y, fc.z], m, 0, big);
    };
    // Round walls tangent to the face on the body's side (a stadium's flat side, a rounded block's): carried on as cylinders they never meet the moved plane, so pulled out nothing would be added. They move with the side
    // instead (`dec_one_pull_push`, `in_2363`): the body is stretched along the normal at the level of the walls' axes, where each wall's tangent is parallel to the normal, so what they sweep is straight and smooth, the
    // walls keep their size, and what lies beyond that level (the walls' far halves and what is on them) moves whole. A push is the same stretch the other way.
    const tangentWalls = next.filter((f) => wireOf(f) < 0 && /^CYLINDR/.test(f.geomType)).map((f) => {
      const cy = f._geomAdaptor().Cylinder();
      const [L, D, R] = [cy.Location(), cy.Axis().Direction(), cy.Radius()];
      const along = (L.X() - c.x) * n[0] + (L.Y() - c.y) * n[1] + (L.Z() - c.z) * n[2]; // where its axis is, from the face along the normal
      return { along, R, o: [L.X(), L.Y(), L.Z()], axis: [D.X(), D.Y(), D.Z()], tangent: Math.abs(D.X() * n[0] + D.Y() * n[1] + D.Z() * n[2]) < 1e-6 && Math.abs(along + R) < 1e-5 * Math.max(1, R) };
    }).filter((a) => a.tangent);
    const unlevel = tangentWalls.length > 1 && Math.max(...tangentWalls.map((a) => a.along)) - Math.min(...tangentWalls.map((a) => a.along)) > 1e-5 * Math.max(1, ...tangentWalls.map((a) => a.R));
    if (op.region && (unlevel || tangentWalls.length)) throw new Error("this face has no single region: the round walls beside it move with it"); // (the preview asks for the region alone, `dec_tool_region`)
    if (op.region && coplanar) throw new Error("this face has no single region: it is moved by itself"); // i18n:ok not shown, the preview does without
    // A round that fills the corner between this face and a wall on the air side (the fillet of a pocket's floor: concave, its axis along the face and as far from it as its radius, on the side the face looks): the walls
    // cannot be carried on to the moved plane (each cylinder taken as the bound of the slab left only the lens by its corner, and the cut of it took the body apart: a pocket floor with rounded edges pulled by 1.5 lost 1000 mm3,
    // `in_2521`). The face is moved as one no step made is: its own prism added or taken, the rounds stay where they were
    const cornerRounds = next.some((f) => {
      if (!/^CYLINDR/.test(f.geomType) || wireOf(f) >= 0 || !concaveWall(f)) return false;
      const cy = f._geomAdaptor().Cylinder();
      const [L, D, R] = [cy.Location(), cy.Axis().Direction(), cy.Radius()];
      const along = (L.X() - c.x) * n[0] + (L.Y() - c.y) * n[1] + (L.Z() - c.z) * n[2];
      return Math.abs(D.X() * n[0] + D.Y() * n[1] + D.Z() * n[2]) < 1e-6 && Math.abs(along - R) < 1e-5 * Math.max(1, R);
    });
    if (unlevel || cornerRounds || coplanar) {
      // walls beside the face whose axes are not level with each other cannot move with it (`in_2363`): the face's prism is added or taken, as a face no step made always was (`in_2417`)
      // (`parted`: the round walls that ran smoothly into the face now end at a step beside it, so an edge of the face no longer runs on into theirs: a round made after this on such an edge stops at the step.
      // `compile` keeps the rounds in front of this pull then, `partedRounds`)
      return { kind: "solid", shape: kept(dist >= 0 ? t.fuse(earlyPrism, { optimisation: "commonFace" }) : meshedCut(t, earlyPrism)), pulled, ...(unlevel ? { parted: true } : {}) };
    }
    if (tangentWalls.length) {
      const levels = tangentWalls.map((a) => a.along);
      const level = levels[0];
      const P = [c.x + n[0] * level, c.y + n[1] * level, c.z + n[2] * level];
      const lumps = lumpsOf(t);
      const mineAt = lumps.length > 1 ? lumps.findIndex((l) => facesOf(l).some((f) => f.hashCode === bestHash)) : -1; // (`best` itself was given up with its inner wires above: asking it again said "This object has been deleted")
      const base = mineAt >= 0 ? lumps[mineAt] : t;
      let d = dist;
      if (d < 0) { // (a push cannot take more than lies below the walls' level: it stops with a sliver of body left, so nothing fails)
        const bb = bounds(base);
        let low = 0;
        for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) low = Math.min(low, (x - P[0]) * n[0] + (y - P[1]) * n[1] + (z - P[2]) * n[2]);
        d = Math.max(d, low * 0.999);
      }
      const lower = base.intersect(slab(P, n, -big, d < 0 ? d : 0));
      const upper = base.intersect(slab(P, n, 0, big)).translate([n[0] * d, n[1] * d, n[2] * d]);
      let made = lower;
      if (d > 0) { // (the gap the upper part leaves is filled by the body's section at that level, drawn out along the normal)
        for (const f of facesOf(lower)) {
          const fnorm = f.normalAt();
          if (f.geomType === "PLANE" && Math.abs((f.center.x - P[0]) * n[0] + (f.center.y - P[1]) * n[1] + (f.center.z - P[2]) * n[2]) < 1e-6 && Math.abs(fnorm.x * n[0] + fnorm.y * n[1] + fnorm.z * n[2]) > 1 - 1e-6) made = made.fuse(basicFaceExtrusion(f, new Vector(n.map((v) => v * d))));
        }
      }
      made = made.fuse(upper);
      if (!(measureVolume(made) > 1e-6)) throw new Error("the face could not be moved with the round walls beside it");
      pulled.dist = d;
      pulled.walls = tangentWalls.map((a) => ({ cyl: true, o: a.o, o1: a.o.map((v, i) => v + n[i] * d), n: a.axis, r0: a.R, r1: a.R })); // (each went with the face, and keeps its name where it went)
      return { kind: "solid", shape: kept(mineAt >= 0 ? makeCompound([...lumps.filter((_, i) => i !== mineAt), ...made.solids]) : made), pulled };
    }
    const groups = new Map();
    let sweepOnly = false;
    const underFloor = []; // (what is under the floor of a blind hole or pocket in the face whose floor the push goes past, below)
    const scoops = [];
    for (const f of next) { const w = wireOf(f); groups.set(w, [...(groups.get(w) ?? []), f]); }
    for (const [w, fs] of groups) {
      if (w < 0) {
        for (const f of fs) {
          // a round wall on the outline of the face with the air inside it (a notch or a channel along the edge, `in_2413`): the inside of its cylinder is air, not new material. Carried on, it need not meet the
          // moved plane at all (a scoop along the edge), so the face's own outline, swept along the normal, bounds the new material there
          // (a wall whose axis runs along the push surrounds the face, as the wall of a hollow does its ceiling: it bounds the slab like any round wall, else a push up through the ceiling takes the whole slab, wall and all, and the top comes off)
          // (a wall that surrounds the face, as the wall of a hollow does its ceiling: only then. A bite beside the face, whose axis also runs along the push, has the face outside its cylinder and is a notch: bounded like it, else the slab was made over the bite and stood apart from the body, `in_2512`)
          const alongAxis = concaveWall(f) && (() => { const cy = f._geomAdaptor().Cylinder(); const [D, L] = [cy.Axis().Direction(), cy.Location()]; if (Math.abs(D.X() * n[0] + D.Y() * n[1] + D.Z() * n[2]) <= 1 - 1e-6) return false; const w = [c.x - L.X(), c.y - L.Y(), c.z - L.Z()]; const a = w[0] * D.X() + w[1] * D.Y() + w[2] * D.Z(); return Math.hypot(w[0] - a * D.X(), w[1] - a * D.Y(), w[2] - a * D.Z()) < cy.Radius() - 1e-6; })();
          if (concaveWall(f) && !alongAxis) { sweepOnly = true; continue; } // (it cuts the new material, below)
          region = region.intersect(sideOf(f, false));
          if (!(measureVolume(region) > 1e-6)) break;
        }
      } else {
        // a hole in the face (or a post standing on it): what is inside it is taken out of the new material
        let hole = null;
        for (const f of fs) { const s = sideOf(f, true); hole = hole ? hole.intersect(s) : s; }
        // (`in_4151`) a push past the floor of a blind hole or pocket in the face (`in_3059`: nothing of the cut is left): what is inside its walls is air only as far down as the walls go, and body below its floor,
        // which the push takes with the rest. Taken out of the region all the way down, what stood under the floor was left standing on the moved face as a peg (a hole 8 deep, the top pushed in 15: 4351.86 for 4000)
        if (hole && dist < 0 && fs.every((f) => (/^CYLINDR/.test(f.geomType) ? concaveWall(f) : (f.center.x - c.x) * n[0] + (f.center.y - c.y) * n[1] + (f.center.z - c.z) * n[2] <= 1e-9))) {
          const low = Math.min(...fs.flatMap((f) => edgesOf(f).flatMap((e) => [e.startPoint, e.endPoint])).map((q) => (q.x - c.x) * n[0] + (q.y - c.y) * n[1] + (q.z - c.z) * n[2]));
          // (only a hole with nothing of the body in it: a post standing on its floor, cut under with the rest, was left in the air, apart from the body. Such a hole is spared whole, as it was. Any failure: as it was)
          if (low > dist + 1e-6) { try { const top = hole.intersect(slab([c.x, c.y, c.z], n, low, big)); if (!(measureVolume(t.intersect(top)) > 1e-6)) { underFloor.push(hole.intersect(slab([c.x, c.y, c.z], n, dist, low))); hole = top; } } catch { /* the hole is spared whole */ } }
        }
        if (hole) region = region.cut(hole);
      }
      if (!(measureVolume(region) > 1e-6)) break;
    }
    if (prism) {
      // (the same amount about the same middle: told with no boolean, the kernel's memory being given back only between runs)
      const [want, got] = [measureShapeVolumeProperties(prism), measureShapeVolumeProperties(region)];
      const all = want.volume;
      // (past a floor the region is the face's own prism and what is under the floor, `in_4151`: the prism is told in it by taking that away, amount and middle)
      let [vol, sum] = [got.volume, got.centerOfMass.map((v) => v * got.volume)];
      for (const u of underFloor) { const m = measureShapeVolumeProperties(u); vol -= m.volume; sum = sum.map((v, i) => v - m.centerOfMass[i] * m.volume); }
      if (Math.abs(vol - all) > all * 1e-6 || Math.hypot(...sum.map((v, i) => v / vol - want.centerOfMass[i])) > 1e-5) region = prism;
    } else if (skin) {
      const all = measureVolume(skin);
      const layer = region.intersect(slab([c.x, c.y, c.z], n, Math.min(0, thin), Math.max(0, thin)));
      if (Math.abs(measureVolume(layer) - all) > all * 0.02 || measureVolume(region.intersect(skin)) < all * 0.98) throw new Error("this face cannot be moved by itself: the faces beside it do not bound the whole of it");
    }
    if (sweepOnly) {
      // The body is what its surfaces enclose (`dec_surfaces_by_geometry`): the new material is bounded by every surface of the body that bounds all of it (the top of a block whose scoop is on its edge, though the
      // moved face does not touch it), and the scoop (a round wall with air inside) cuts it, so a face pulled back out reverses the push and the scoop carries on through it, not as new material
      const bb = bounds(t);
      for (const g of facesOf(t)) {
        if (g.hashCode === bestHash || g.geomType !== "PLANE") continue;
        const gm0 = g.normalAt(), gl = Math.hypot(gm0.x, gm0.y, gm0.z), gm = [gm0.x / gl, gm0.y / gl, gm0.z / gl];
        if (Math.abs(gm[0] * n[0] + gm[1] * n[1] + gm[2] * n[2]) > 1 - 1e-9) continue; // (a face parallel to the moved one bounds nothing across its way)
        const gc = g.center;
        const holds = [0, 1, 2, 3, 4, 5, 6, 7].every((k) => ((k & 1 ? bb.max[0] : bb.min[0]) - gc.x) * gm[0] + ((k & 2 ? bb.max[1] : bb.min[1]) - gc.y) * gm[1] + ((k & 4 ? bb.max[2] : bb.min[2]) - gc.z) * gm[2] <= 1e-6);
        if (holds) region = region.intersect(slab([gc.x, gc.y, gc.z], gm, -big, 0));
      }
      for (const g of facesOf(t)) if (concaveWall(g)) scoops.push(sideOf(g, false)); // (cut after the material is joined on, not out of it first: the new cylinder face would lie on the old one, and the join was refused as invalid once the pull rose past the top of the scoop)
    }
    if (op.region) { let r = region; for (const tool of scoops) r = r.cut(tool); return { kind: "solid", shape: r }; } // (the region alone, before it is joined to the body or taken from it: what the preview of a pull is clipped from, `dec_tool_region`; the scoops are cut out of it as they are cut out of the joined body below: without them it is a slab that nothing bounds, `in_2522`)
    const left = measureVolume(region);
    if (!(left > 1e-6)) {
      if (dist > 0) throw new Error("the face could not be moved: the faces beside it leave nothing to add");
      return cutAwayWhole(t, region); // (the body cut away, `in_2073`: only where the region does cover it; a region that came out empty cuts nothing, and the part vanished)
    }
    let made = dist > 0 ? t.fuse(region) : t.cut(region);
    if (dist > 0) for (const tool of scoops) made = made.cut(tool);
    if (dist > 0) {
      // (an outward pull only adds: a join that comes back with less than the body had has failed, and was once taken for the whole body cut away, so the part vanished with no word said)
      const had = measureVolume(t), lost = (x) => !(measureVolume(x) > had * (1 - 1e-6));
      if (lost(made)) { try { made = t.fuse(region, { fuzzy: 1e-4 }); for (const tool of scoops) made = made.cut(tool); } catch { /* refused below */ } }
      if (lost(made)) throw new Error("kernel returned an invalid solid");
    } else if (!(measureVolume(made) > 1e-6)) return cutAwayWhole(t, region); // (the body cut away, `in_2073`)
    if (straight && Math.abs(measureVolume(made) - measureVolume(t)) < 1e-6) throw new Error("the face could not be moved: the push would change nothing");
    return { kind: "solid", shape: kept(made), pulled };
  },

  /**
   * Tilt a flat face about an axis through its middle: material is added where the face lifts and removed where it dips.
   * ref finds the face (see faceExtrude); axis is a world axis (0..2) lying in the face; angle is in degrees.
   */
  faceTilt(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    const named = namedRef(op, ctx); // (the face as the body has it now: after a turn made earlier its way out is not the stored one)
    const best = findFace(t, named, ctx.note);
    const angle = resolve(op.angle, ctx.params);
    if (!Number.isFinite(angle)) throw new Error("bad angle");
    const { n } = refPlane(named);
    const b = bounds(t);
    const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
    const L = size * 3 + 100; // long enough to reach past any part of the body
    const cm = best.center;
    const c = [cm.x, cm.y, cm.z]; // the face's middle: the tilt turns about a line through it
    // the world axis `op.axis`, squeezed into the face's plane, is the line the face turns about
    const e = [0, 0, 0];
    e[op.axis] = 1;
    const along = e[0] * n[0] + e[1] * n[1] + e[2] * n[2];
    const k = e.map((v, i) => v - along * n[i]);
    const kl = Math.hypot(...k);
    if (kl < 0.2) throw new Error("a face can only tilt about an axis lying in it");
    for (let i = 0; i < 3; i++) k[i] /= kl;
    // the new normal: n turned by `angle` about k
    const rad = (angle * Math.PI) / 180;
    const cross = [k[1] * n[2] - k[2] * n[1], k[2] * n[0] - k[0] * n[2], k[0] * n[1] - k[1] * n[0]];
    const dot = k[0] * n[0] + k[1] * n[1] + k[2] * n[2];
    const n2 = n.map((v, i) => v * Math.cos(rad) + cross[i] * Math.sin(rad) + k[i] * dot * (1 - Math.cos(rad)));
    // a big box with one face on the new plane, extending along (+1) or against (-1) the new normal
    const halfSpace = (dir) => {
      const M = L * 2;
      let box = dir > 0 ? makeBox([-M, -M, 0], [M, M, M]) : makeBox([-M, -M, -M], [M, M, 0]); // one face on z = 0, extending along +z (dir 1) or -z
      const ax = [-n2[1], n2[0], 0]; // z x n2
      const al = Math.hypot(...ax);
      const ang = (Math.acos(Math.max(-1, Math.min(1, n2[2]))) * 180) / Math.PI;
      if (al > 1e-9) box = box.rotate(ang, [0, 0, 0], ax); // turn +z onto the new normal
      else if (n2[2] < 0) box = box.rotate(180, [0, 0, 0], [1, 0, 0]);
      return box.translate(c);
    };
    const out = basicFaceExtrusion(best, new Vector(n.map((v) => v * L)));
    const inn = basicFaceExtrusion(best, new Vector(n.map((v) => -v * L)));
    let shape = t;
    const below = halfSpace(-1); // the side of the new plane facing into the body
    const above = halfSpace(1); // the side facing out
    if (Math.abs(angle) > 1e-9) {
      const add = out.intersect(below);
      const remove = inn.intersect(above);
      shape = shape.fuse(add).cut(remove);
    }
    return { kind: "solid", shape };
  },

  /**
   * A copy of a body cut in two by a flat plane, the pieces set beside it (`dec_split_step`, step 1 of the part splitter); the body itself and the others stay. The plane is `depth` into the body from the flat face `ref`.
   * The pieces stand `gap` apart, past the body along X or Y, whichever the cut looks along least.
   */
  split(op, ctx) {
    if (op.grid) return splitGrid(op, ctx);
    const target = ctx.get(op.target, "solid");
    const one = op.body && (target.markers?.length ?? 0) > 1 ? lumpOf(target.shape, target.markers, op.body) : null;
    if (op.body && (target.markers?.length ?? 0) > 1 && !one) throw new Error("that body is not there any more");
    bodyGone(op, target.markers ?? []);
    const t = one ? one.lump : target.shape;
    const { n, d } = refPlane(namedRef(op, ctx)); // (the face's way out and how far along it the face stands)
    const depth = resolve(op.depth, ctx.params), gap = resolve(op.gap, ctx.params);
    const b = bounds(t);
    const size = [0, 1, 2].map((i) => b.max[i] - b.min[i]);
    const mid = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
    const past = d - depth - (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2]);
    const at = mid.map((v, i) => v + n[i] * past); // (the point of the cut nearest the middle of the body)
    const M = 2 * Math.hypot(...size) + Math.abs(past) + 10;
    const side = (dir) => { // a big box with one face on the cut, on the face's side of it (1) or the other (-1)
      let box = dir > 0 ? makeBox([-M, -M, 0], [M, M, M]) : makeBox([-M, -M, -M], [M, M, 0]);
      const ax = [-n[1], n[0], 0]; // z x n
      if (Math.hypot(...ax) > 1e-9) box = box.rotate((Math.acos(Math.max(-1, Math.min(1, n[2]))) * 180) / Math.PI, [0, 0, 0], ax);
      else if (n[2] < 0) box = box.rotate(180, [0, 0, 0], [1, 0, 0]);
      return box.translate(at);
    };
    const halves = [1, -1].map((dir) => t.clone().intersect(side(dir)));
    if (halves.some((h) => !solidsOf(h).length || !(measureVolume(h) > 1e-6))) throw new Error("the cut does not cross the body");
    const along = Math.abs(n[0]) <= Math.abs(n[1]) ? 0 : 1;
    const moves = [1, -1].map((dir) => [0, 1, 2].map((i) => (i === along ? size[i] + gap : 0) + (dir * gap * n[i]) / 2));
    const pieces = halves.flatMap((h, k) => lumpsOf(h).map((lump) => lump.translate(moves[k])));
    const copies = moves.map((v, k) => ({ k: k + 1, section: { n, at }, way: k ? -1 : 1, point: (p) => [p[0] + v[0], p[1] + v[1], p[2] + v[2]], dir: (q) => q }));
    return { kind: "solid", shape: makeCompound([...lumpsOf(target.shape), ...pieces]), copies };
  },

  /** Keep only the part of the target inside an axis-aligned box (min, max). Used to measure a shape piece by piece. */
  cropBox(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    return { kind: "solid", shape: t.intersect(makeBox(op.min, op.max)) };
  },

  /**
   * The bodies of chains that were made apart, standing beside each other (`dec_gear_islands`): the target's and each of `others`'. What a gear is made of is its own numbers, so its steps are a chain of their own and do not depend on the gears before it
   * (deleting or changing one gear did not make the next ones again); here they meet. A chain that failed is left out (its own step says why). Nothing is worked out: the solids are put in one compound.
   */
  join(op, ctx) {
    const solids = [];
    for (const id of [op.target, ...(op.others ?? [])]) {
      let v;
      try { v = ctx.peek(id, "solid"); } catch { continue; }
      solids.push(...(v.shape.solids ?? [v.shape]));
    }
    if (!solids.length) throw new Error("none of the chains that were to be joined has a body");
    return { kind: "solid", shape: solids.length === 1 ? solids[0] : makeCompound(solids), checked: true, noCross: true };
  },

  /** Delete the whole body: later steps start a new one. */
  clear() {
    return { kind: "empty" };
  },

  /** Round (fillet) or bevel (chamfer) one or several lines of the target at once. ref = { a, b, mid } finds a line (or an array of them: all are done together); value is the size in mm. */
  edgeMod(op, ctx) {
    // (the inside of a round where a part was left solid: there is none, and looking for it takes seconds, `dec_hollow_thin_parts_solid`)
    const solidParts = op.inner && op.target ? ctx.peek(op.target, "solid").leftSolid : null;
    if (solidParts && [].concat(op.inner.ref).every((r) => solidParts.some((id) => r?.name?.includes(`${id}:`)))) throw new Error("the inside of the hollow has no matching edge, so it keeps its corner");
    if (quickNow) draftMade.calls++;
    let plain = null; // (a rough answer: the kernel's own round as it was made, and the body it was made on, not yet looked at for crossing itself)
    const onPieces = twoSidedPieces(op, ctx);
    if (onPieces) return onPieces;
    const said = { unsure: false }; // (a face of a picked line was divided by a cut put earlier in the history: which pieces the step means cannot be told)
    // The round is tried on a copy of the body (`in_2566`, `in_2568`): an attempt that fails can leave the body it was tried on damaged (model_99: a wall of it could no longer be made into triangles, drawn as holes, though the
    // kernel's own check still passed it), and that body is the one the model goes on with when the round is left out, and the one kept for the steps before.
    // (the copy is made when something is to be tried on it: a hidden inner round with no edges to round leaves the body as it was, and a copy of it would only be checked all over again, `dec_speed_audit_fixes`)
    const target = ctx.get(op.target, "solid").shape;
    let t = op.inner ? target : ownCopy(target);
    let v = resolve(op.value, ctx.params);
    if (!(v >= 0.01)) throw Object.assign(new Error("the size must be at least 0.01 mm: a round or chamfer of less is not made (a size that small cannot be told from none, and the kernel does not finish it)"), { final: true });
    let refs, twinNote = null;
    if (op.inner) { // (the inside of a hollow made after this round: the edges and the size come from the outer one, `innerTwin`)
      const twin = innerTwin(op, ctx, t, v);
      if (!twin.refs.length) {
        if (quickNow) draftMade.left = { check: () => true, checked: true }; // (nothing is built or left unchecked)
        return { kind: "solid", shape: target, note: twin.note, checked: !quickNow, noCross: true }; // (the body as the step before left it, which has been checked)
      }
      refs = twin.refs; v = twin.size; twinNote = twin.note;
      t = ownCopy(target);
    } else refs = linesNamed(ctx, op.target, op.ref, said);
    if (said.guess) ctx.note?.(EDGE_GUESS);
    const found = refs.length ? resolveEdges(t, refs, ctx.note, op.shifts) : null;
    // a fillet or chamfer that changes along its edges (`in_406`, `in_410`): sizes at places along each edge (0 its start, 1 its other end); smaller sizes keep the proportions
    const rel = op.stations && op.stations.length >= 2 ? op.stations.map(([x, s]) => [x, s / v]) : null;
    const stationsFor = (sz) => (rel ? rel.map(([x, r]) => [x, sz * r]) : undefined);
    const base = op.together && op.together.base ? ctx.get(op.together.base, "solid").shape : null;
    /** The body with this step's edges (`list`, refs) rounded or bevelled by `size`: on their own, else together with the steps just before it (`in_176`), else it throws. */
    let note = null;
    const make = (size, list, neighbours = true) => {
      const set = stage("finding the edges", () => resolveEdges(t, list, undefined, op.shifts));
      const pick = (ef) => ef.when(({ element }) => set.has(element.hashCode));
      try {
        if (!set) throw new Error("line not found (the model changed since this step was made)");
        if (rel && edgesOf(t).some((x) => set.has(x.hashCode) && x.geomType === "CIRCLE" && Math.hypot(x.startPoint.x - x.endPoint.x, x.startPoint.y - x.endPoint.y, x.startPoint.z - x.endPoint.z) > 1e-6)) throw Object.assign(new Error("a rim made of two halves cannot change its size round it yet: it can when it is one closed edge"), { final: true });
        if (rel && op.mode === "chamfer") throw new Error("the library has no chamfer that changes along the edge"); // (it is made as a region, below)
        if (op.dist2) { // a chamfer with a distance along each face (`dec_chamfer_two_distances`): `size` along the named face, `dist2` along the other
          // the first face is a side of the edge (`dec_rounds_belong_to_edges`): of the faces that have every selected edge on them, the one that faces the way the step recorded (the outward direction it had where the step was made). It does not look for a face by where it was, so a pull of that face or of a wall moves nothing of what this finds
          const want = op.face ? refPlane(op.face).n : null;
          const first = set ? edgesOf(t).find((x) => set.has(x.hashCode)) : null;
          const at = first ? first.pointAt(0.5) : null; // (a round face has a normal that changes along it: at the edge's middle)
          const unit = (f) => { const q = at ? f.normalAt(at) : f.normalAt(), l = Math.hypot(q.x, q.y, q.z) || 1; return [q.x / l, q.y / l, q.z / l]; };
          const beside = want && set ? facesOf(t).filter((f) => [...set].every((h) => f.edges.some((x) => x.hashCode === h))) : [];
          if (want && set && !beside.length) throw Object.assign(new Error("the edges selected do not lie on one face: select edges of one face"), { final: true });
          const ranked = beside.map((f) => ({ f, dot: unit(f).reduce((acc, v, i) => acc + v * want[i], 0) })).sort((x, y) => y.dot - x.dot);
          // the face's lasting name, when the step has it and the body still has that face beside the edge: it says which face is first when the directions no longer do (`in_3071`, item 16: an earlier turn edited, the two distances swapped)
          const named = op.face.name && beside.length > 1 ? (() => { try { const body = ctx.peek(op.target, "solid"), ref = refOfName(body.faceNames, chamferFace(op, body, ctx)); const got = ref ? findFace(t, ref) : null; return got ? ranked.find((r) => r.f.hashCode === got.hashCode) : null; } catch { return null; } })() : null;
          if (named) { ranked.splice(ranked.indexOf(named), 1); ranked.unshift(named); }
          if (!ranked.length || (!named && ranked[0].dot < 0.2)) throw Object.assign(new Error("the face the first distance is measured along is not beside this edge any more (the model changed since this step was made)"), { final: true });
          const face = ranked[0].f;
          const second = resolve(op.dist2, ctx.params);
          // (with no name found and two faces beside, the direction recorded says which is first only while one of them still faces that way; two that face it alike cannot be told. Equal distances are the same either way)
          if (!named && ranked.length > 1 && ranked[0].dot < 1 - 1e-6 && Math.abs(second - size) > 1e-9) {
            if (ranked[0].dot - ranked[1].dot <= 1e-3) throw Object.assign(new Error("the face the first distance is measured along is not beside this edge any more (the model changed since this step was made)"), { final: true });
            ctx.note?.(CHAMFER_GUESS);
          }
          const two = t.chamfer({ distances: [size, second], selectedFace: (ff) => ff.when(({ element }) => element.hashCode === face.hashCode) }, pick);
          if (!isValidSolid(two) || Math.abs(measureVolume(two) - measureVolume(t)) < 1e-9 * measureVolume(t)) throw new Error("the kernel made nothing of it");
          if (!roundIsSane(t, two, Math.max(size, second), set)) throw new Error("kernel returned an invalid solid");
          return two;
        }
        if (!rel && stage("is a rim rounded past its end", () => rimCapped(t, set, size, op.mode))) throw new Error("the region makes this round (a rim rounded by more than the face or the wall it runs on)");
        const made = stage("the kernel's round", () => op.mode === "chamfer" ? t.chamfer(size, pick) : rel && rel.length > 2 ? lawFillet(t, set, stationsFor(size)) : t.fillet(rel ? [size, size * rel[1][1]] : size, pick));
        if (!stage("checking the round", () => isValidSolid(made))) throw new Error("kernel returned an invalid solid"); // (a size the faces cannot take can come out as a broken solid, not an exception)
        const reach = Math.max(size, rel ? size * Math.max(...rel.map(([, r]) => r)) : 0);
        if (!stage("checking the round's size", () => roundIsSane(t, made, reach, set))) throw new Error("kernel returned an invalid solid"); // (more taken or added than a round of this size can: the hollow of a thin body gone)
        if (stage("checking the round's volume", () => Math.abs(measureVolume(made) - measureVolume(t)) < 1e-9 * measureVolume(t))) throw new Error("the kernel made nothing of it"); // (a size it cannot take can come out as the body unchanged)
        // (the hollow of a thin body sticking out through the round; left out of a rough answer, which is kept as unchecked and looked at when the pointer is let go, `dec_speed_rules`, `checkedDraft`)
        if (quickNow) plain = [made, t];
        else if (!notCrossing(made, t)()) throw new Error("kernel returned an invalid solid");
        return made;
      } catch (e) {
        // two distances have no region to fall back on (`dec_chamfer_two_distances`): refused, with the reason
        if (op.dist2) throw e.final ? e : Object.assign(new Error(`a chamfer of ${size} mm along that face and ${resolve(op.dist2, ctx.params)} mm along the other could not be made here (the kernel: ${e.message ?? "it gave no reason; a chamfer needs a corner, and an edge where two faces meet smoothly, a flat wall running into a round one without a bend, has none"}); try smaller distances, or an edge that lies on that face`), { final: true });
        // straight edges between flat faces: the corner is made as a region that is cut or added, which has no size that fails (`in_405`, `dec_edits_saturate`)
        const region = neighbours && set ? regionRound(t, set, size, op.mode, stationsFor(size)) : null;
        if (region === "empty") throw Object.assign(new Error(op.mode === "chamfer" ? "a chamfer of that size would take all of the body" : "a fillet of that size would take all of the body"), { final: true });
        const mixed = !region && neighbours && set ? mixedRound(t, set, list, size, op.mode, stationsFor(size)) : null;
        if (mixed) { note = op.mode === "chamfer" ? "the chamfer could not be made all at once at this size, so the straight edges and rims were built a simpler way and the other edges one after the other: check the shape" : "the fillet could not be made all at once at this size, so the straight edges and rims were built a simpler way and the other edges one after the other: check the shape"; return mixed; }
        if (rel && op.mode === "chamfer" && !region) {
          const approx = neighbours && set ? approximateRound(t, set, size, op.mode, stationsFor(size)) : null;
          if (approx) { note = "the chamfer that changes size along its edge was built a simpler way: it is close, not exact"; return approx; }
          throw Object.assign(new Error("a chamfer whose size changes along the edge could not be made on these edges"), { final: true });
        }
        if (region) { note = rel && op.mode === "chamfer" ? "the chamfer that changes size along its edge was built a simpler way: check its shape" : op.mode === "chamfer" ? "the chamfer was made as a flat cut across the corner, as the kernel's own chamfer could not be made at this size (it ends on or passes the end of a face beside it, or other rounding meets it): the bevel is the size asked for, and where a face beside it ends first it is cut across that face" /* (a chamfer has its own words: it was called a "smooth round" made "as a region", which made a correct bevel look wrong, `in_2689`, `precise-chamfer-false-warning`) */ : `the fillet could not be made as a smooth round at this size, so the corner was cut away as far as the faces beside it allow: check the shape, or use a smaller size`; return region; }
        // on its own it cannot be made (next to fillets already made, a corner where three meet): the kernel can blend a corner when the edges that meet there are rounded in the same operation, so
        // this one is tried together with the ones just before it (each with its own size), from the body before them
        if (!base || op.together.mods.length < 2) {
          // else (`in_379`): together with the fewest of the edges that meet it at its ends, which the kernel needs rounded with it; only for a step made that way (`corner` on the step: the step said so when it was made, so a later change cannot start it rounding another edge) where they meet at a corner it cannot blend alone
          const more = neighbours && op.corner && set ? withNeighbours(t, set, size, op.mode) : null;
          if (more) { note = more.note; return more.shape; }
          const lim = { limited: false };
          const approx = neighbours && op.corner && set ? approximateRound(t, set, size, op.mode, stationsFor(size), lim) : null; // (the last thing tried, in the retry made with corner: the neighbours come first)
          if (approx) { note = `${op.mode === "chamfer" ? "the chamfer could not be made the usual way, so it was built a simpler way: it is approximate, and may take off less than a true chamfer where the faces curve" : "the fillet could not be made the usual way, so it was built a simpler way: it is approximate, and may take off less than a true round where the faces curve"}${lim.limited ? "; where a flat face is narrower than the size, it is only as wide as that face" : ""}`; return approx; }
          throw e;
        }
        const sizes = new Map();
        op.together.mods.forEach((m, i) => {
          const last = i === op.together.mods.length - 1; // (this step's own edges and size: the ones being tried)
          const hit = resolveEdges(base, last ? list : linesNamed(ctx, op.together.base, m.ref));
          if (!hit) throw e;
          for (const h of hit) sizes.set(h, last ? size : resolve(m.value, ctx.params));
        });
        const by = (el) => sizes.get(el.hashCode) ?? null;
        const made = op.mode === "chamfer" ? base.chamfer(by) : base.fillet(by);
        if (!isValidSolid(made)) throw e;
        return made;
      }
    };
    try {
      const shape = make(v, refs);
      if (!note && !twinNote && !op.inner) { // (said, not silent: the face beside the edge is narrower than the round and is used up)
        const w = narrowFace(t, found, rel ? v * Math.max(...rel.map(([, r]) => r)) : v);
        if (w !== null) note = op.mode === "chamfer" ? `the chamfer of ${Math.round(v * 100) / 100} mm is wider than the face beside the edge (${Math.round(w * 100) / 100} mm), so that face is used up and the chamfer goes on into the next one: use a size below ${Math.round(w * 100) / 100} mm to keep it` : `the fillet of ${Math.round(v * 100) / 100} mm is wider than the face beside the edge (${Math.round(w * 100) / 100} mm), so that face is used up and the round goes on into the next one: use a size below ${Math.round(w * 100) / 100} mm to keep it`;
      }
      // A size that changes along an edge a later step has broken into pieces would start over on each piece (each edge takes it from its own first end): the round is made before those steps instead, on the
      // whole edge, so that every place keeps its size (`ranInto`, `heldRounds` in `compile.ts`). More straight edges found than were picked is what says an edge is in pieces.
      const broken = rel && found && found.size > [].concat(op.ref).length && edgesOf(t).every((x) => !found.has(x.hashCode) || x.geomType === "LINE");
      const ranInto = !op.inner && found && Array.isArray(op.past) && op.past.length ? (broken ? op.past : roundRanInto(t, shape, edgesOf(t).filter((x) => found.has(x.hashCode)), ctx.peek(op.target, "solid").faceNames, op.past)) : null;
      if (plain && plain[0] === shape) draftMade.left = { check: notCrossing(shape, plain[1]) }; // (a round made another way, as a region and the like, is built again)
      // (nothing changed, all of it or one of its edges: said, never a round that is quietly not there)
      let idle = false;
      if (!op.inner && found) { const real = creaseTest(t); idle = edgesOf(t).some((x) => found.has(x.hashCode) && !real(x)) || (facesOf(shape).length <= facesOf(t).length && Math.abs(measureVolume(shape) - measureVolume(t)) <= tiny(measureVolume(t))); } // (a round that is made has a face of its own, so one that adds and takes as much is not taken for none)
      const unsure = allDoubts([said.unsure ? UNSURE_PIECES : null, said.moved ? PIECE_UNSURE : null, idle ? ROUND_IDLE : null]);
      return { kind: "solid", shape, ...(note || twinNote ? { note: note ?? twinNote } : {}), ...(unsure ? { doubt: unsure } : {}), ...(ranInto ? { ranInto } : {}) };
    } catch (e) {
      // on failing for good: which of the edges cannot take the size on their own, and the most they can take, so the step can say (and the page can flash the ones that are the problem, `in_266`)
      if (!e.final && !op.inner && found && found.size) e.detail = diagnose((size, list) => make(size, list, false), refs, found.size, v);
      throw e;
    }
  },

  /** Change the radius of a full round face: material is added or removed in a ring (outside it for a post, inside it for a hole). */
  cylRadius(op, ctx) {
    if (quickNow) draftMade.calls++;
    op = { ...op, ref: namedCyl(op, ctx) };
    const value = inAxisFrame(ctx.get(op.target, "solid").shape, op.ref, (t, ref) => OPS.cylRadiusOn(t, { ...op, ref }, ctx));
    // (what `cylRadiusOn` leaves out of a rough answer is the kernel's check of the body, nothing else. A wall about a tilted axis is turned, and tried more than one way: built again. A wall given the size
    // it has, the one answer with no `pulled`, is not marked as checked by either)
    if (quickNow && !op.ref.dir) draftMade.left = { check: stillValid(value.shape), checked: !!value.pulled };
    return value;
  },
  cylRadiusOn(t, op, ctx) {
    const { convex, exact, face } = findCylinder(t, op.ref, ctx.note);
    const R = exact.radius;
    // `delta`: how far the face moves along its own outward normal (a post grows, a hole shrinks): positive adds material either way
    const R2 = op.delta !== undefined ? (convex ? R + resolve(op.delta, ctx.params) : R - resolve(op.delta, ctx.params)) : resolve(op.radius, ctx.params);
    if (!(R2 > 1e-6)) throw new Error("the radius must be positive");
    if (Math.abs(R2 - R) < 1e-9) return { kind: "solid", shape: t };
    // The wall's rounded ends (`in_2055`, `in_2057`): a quarter round of the same axis that runs on from the wall to a flat face (the inner corner a hollow leaves under its ceiling, the top of a post). The wall
    // moves with its rounds: what is added or taken is the ring between the profile of the old wall, rounds and all, and the same profile at the new radius (the two arcs never cross, so the ring is one
    // simple shape), not the straight part alone, which left the old round as a slot or a lip beside the moved wall. When the round does not fit at the new radius, the ring runs on to the flat face and the
    // corner is left square, and the step says so.
    const blends = wallBlends(t, exact, op.ref.axis);
    const lo2 = exact.lo - blends.lo.h, hi2 = exact.hi + blends.hi.h;
    const add = convex ? R2 > R : R2 < R;
    const axisDir = [0, 1, 2].map((k) => (k === op.ref.axis ? 1 : 0));
    const rounded = blends.lo.h > 0 || blends.hi.h > 0;
    const fits = rounded && R2 > Math.max(blends.lo.r, blends.hi.r) + 1e-6;
    const at = [...exact.center];
    // (read before any boolean, and a copy kept: the answer is checked against them, and made again from it when it is wrong, `ringDone`)
    const was = { v: measureVolume(t), n: solidsOf(t).length }, spare = deepCopy(t);
    let ring, longer = null, note;
    const clip = op.apart && add ? besideWall(t, face, exact, op.ref.axis, R2) : null;
    // The faces next to the wall (`in_2942`): read for every wall, so that a wall whose ends were not carried on never goes without a word (a search that fails says so too).
    let found = null, carried = null;
    try { found = wallNeighbours(t, face, exact, op.ref.axis); } catch { carried = { why: "the faces next to the wall could not be read from the kernel" }; }
    const slanted = (found?.next ?? []).filter((n) => n.slant && !(rounded && n.f.geomType === "TORUS")); // (a rounded end's own round is not an end to carry on: the wall moves with it)
    const between = "the wall was moved between its own two ends only: where an end is slanted it can stand out past the face, or leave a step under it";
    const roundedSaid = slanted.length || carried ? `because an end of this wall is rounded the other faces it ends on were not carried on to its new place, so ${between}` : null;
    if (fits) {
      note = roundedSaid ?? undefined;
      at[op.ref.axis] = 0; // (the profile is in the axis' own numbers)
      const s = Math.SQRT1_2;
      const there = (rad) => { // the wall at `rad` from the lower flat face to the upper, as points and arcs ([r, z] or { to, via })
        const out = [];
        if (blends.lo.h) { const rb = blends.lo.r, c0 = rad - rb; out.push([c0, lo2], { to: [rad, exact.lo], via: [c0 + rb * s, exact.lo - rb * s] }); } else out.push([rad, lo2]);
        if (blends.hi.h) { const rb = blends.hi.r, c0 = rad - rb; out.push([rad, exact.hi], { to: [c0, hi2], via: [c0 + rb * s, exact.hi + rb * s] }); } else out.push([rad, hi2]);
        return out;
      };
      const back = (rad) => { // the same wall from the upper flat face to the lower
        const out = [];
        if (blends.hi.h) { const rb = blends.hi.r, c0 = rad - rb; out.push([c0, hi2], { to: [rad, exact.hi], via: [c0 + rb * s, exact.hi + rb * s] }); } else out.push([rad, hi2]);
        if (blends.lo.h) { const rb = blends.lo.r, c0 = rad - rb; out.push([rad, exact.lo], { to: [c0, lo2], via: [c0 + rb * s, exact.lo - rb * s] }); } else out.push([rad, lo2]);
        return out;
      };
      // the old wall's profile reaches a hair past it, into the air where the ring cuts and into the material where it fuses, so the ring's face is never on the wall's own (a boolean of two cylinder faces that coincide
      // within a rounding left a turned body unchanged, with no word: `in_2905`)
      const eps = 1e-3, old = R2 < R ? R + eps : R - eps;
      ring = () => revolvedArcs([...there(old), ...back(R2)], op.ref.axis, at);
    } else {
      const h = hi2 - lo2;
      at[op.ref.axis] = lo2;
      // the ring runs from the old wall to the new one, and reaches a hair past the old wall on the side where the old wall is, so no paper-thin sheet of the old wall is left behind
      const eps = 1e-3;
      const [inner, outer] = R2 > R ? [R - eps, R2] : [R2, R + eps];
      // A plain disc whose wall is stored in two or more pieces, made smaller, or the bore of a plain tube made larger: the ring is made to run past the wall's two ends (only air is there, so what is cut is the same).
      // With the ends flush with the body's own, a hair from such a wall, this boolean took seconds (2 s here, 5 s on the owner's phone). No other body is touched: on others the longer ring listed faces, edges or mesh
      // points in another order, or left a side face's axis point elsewhere (after review; a block with a hole included). The profile starts at the top, so that the new wall has its axis point where it had it: later
      // steps find the wall by that point. The inner side starts there; the outer side (the new wall of a bore) has a point at the bottom, where its axis point is.
      const disc = () => {
        if (add || (!convex && lumpsOf(t).length !== 1)) return false;
        const k = op.ref.axis, across = [0, 1, 2].filter((i) => i !== k);
        const coaxial = (f) => {
          const cy = f._geomAdaptor().Cylinder(), L = cy.Location(), D = cy.Axis().Direction(), at = [L.X(), L.Y(), L.Z()];
          return Math.abs([D.X(), D.Y(), D.Z()][k]) > 1 - 1e-9 && across.every((i) => Math.abs(at[i] - exact.center[i]) < 1e-6);
        };
        // (the outer wall of a tube: a round face about the same axis, wider than the new bore)
        const outside = (f) => f._geomAdaptor().Cylinder().Radius() > R2 + 0.01;
        let walls = 0;
        for (const f of facesOf(t)) {
          const [a, b] = f.boundingBox.bounds;
          if (f.geomType === "PLANE" && b[k] - a[k] < 1e-6 && (Math.abs(a[k] - lo2) < 1e-6 || Math.abs(a[k] - hi2) < 1e-6)) continue;
          // (a piece of the wall: a cylinder that runs from end to end and reaches no farther across than the wall)
          if (f.geomType !== "CYLINDRE" || Math.abs(a[k] - lo2) > 1e-6 || Math.abs(b[k] - hi2) > 1e-6) return false;
          if (!convex && !coaxial(f)) return false;
          if (across.every((i) => a[i] >= exact.center[i] - R - 1e-6 && b[i] <= exact.center[i] + R + 1e-6)) walls++;
          else if (convex || !outside(f)) return false;
        }
        return walls >= (convex ? 2 : 1);
      };
      const past = () => (R2 < R ? [[inner, h], [inner, -1], [outer, -1], [outer, h + 1], [inner, h + 1]] : [[inner, h], [inner, -1], [outer, -1], [outer, 0], [outer, h + 1], [inner, h + 1]]);
      const plain = () => revolved(disc() ? past() : [[inner, 0], [outer, 0], [outer, h], [inner, h]], op.ref.axis, at);
      // (the ring run past both ends, one of the ways a cut is made again where nothing of the body is past them, `ringAgain`)
      const alone = () => { const [a, b] = t.boundingBox.bounds; return a[op.ref.axis] >= lo2 - 1e-6 && b[op.ref.axis] <= hi2 + 1e-6; };
      if (!add && !rounded && alone()) longer = () => revolved(past(), op.ref.axis, at);
      // An end that is not flat and square to the axis (`in_2942`): the faces the wall ends on are carried on as surfaces to the wall's new place, so a hole made smaller is the same hole (no pipe standing out
      // past a slanted face) and one made larger leaves no lip under it. Between square ends (and beside faces that run along the axis) the plain ring is already that, and is made as it always was. A wall
      // with a rounded end keeps the plain ring too (the round is not carried on).
      if (!rounded && slanted.length) { try { carried = carriedWallRing(t, found.points, found.next, exact, op.ref.axis, inner, outer, !add && !convex && !!op.past); } catch { carried = { why: "the kernel could not make the faces it ends on meet the wall at its new place", unjoined: true }; } }
      if (carried?.pieces) {
        // (the body is copied: if what comes of it is no solid, the plain ring is made of the body as it was, and the step says so)
        let made = null;
        try { made = deepCopy(t); for (const piece of carried.pieces) made = add ? made.fuse(clip ? clip(piece) : piece) : made.cut(piece); } catch { made = null; }
        // A rough answer while the wall is dragged leaves the kernel's check of the whole body out, as every step's does (`dec_speed_rules`: it is kept as unchecked and made again whole when the pointer is
        // let go); a whole answer is checked here, once, and says so (`checked`), so that the compiler does not check the same body a second time.
        if (made && measureVolume(made) > WALL_CARRY.nothing && ringDone(made, was, { add, exact, axis: op.ref.axis, R2, ofFace: face }) && (quickNow || isValidSolid(made))) {
          const said = carried.open ? "one end of this wall has no face that ends it all the way round, so at that end the wall stops where it did, cut off square" : null;
          return { kind: "solid", shape: made, ...(quickNow ? {} : { checked: true }), ...(said ? { note: said } : {}), pulled: { cyl: true, o: [...exact.center], n: axisDir, r0: R, r1: R2 } };
        }
        // A sound body with part of the old wall still on it: the faces it ends on are not where a ring all the way round would be right either (it would put material back where the wall was cut away), so the step fails.
        if (made && measureVolume(made) > WALL_CARRY.nothing && (quickNow || isValidSolid(made))) throw new Error(RING_FAILED);
        carried = { why: "the kernel could not join the wall at its new place to the faces it ends on", unjoined: true }; // (`unjoined`: the one failure a wall's axis a hair askew makes, `inAxisFrame` tries the wall's own)
      }
      ring = plain;
      if (rounded) note = "the rounded corner at the end of the wall does not fit at its new place: the corner is square" + (roundedSaid ? `; and ${roundedSaid}` : "");
      else if (carried) note = `the faces this wall ends on could not be carried on to its new place (${carried.why}), so ${between}`;
    }
    if (clip) { const round = ring; ring = () => clip(round()); }
    const first = ring(), how = { add, exact, axis: op.ref.axis, R2, ringVolume: Math.abs(measureVolume(first)) };
    let shape = add ? t.fuse(first) : t.cut(first);
    // (a rough answer leaves the kernel's own check out, `dec_speed_rules`; a whole one is checked here, so that a broken answer too is made again, and says so, so that it is not checked twice)
    // (not where the faces the wall ends on could not be carried on: there the ring all the way round is only a stand-in, and made again another way it could pass with material where the wall was cut away)
    if (!ringDone(shape, was, how) || (!quickNow && !isValidSolid(shape))) {
      if (carried) throw new Error(RING_FAILED);
      shape = ringAgain(spare, was, how, ring, longer);
    }
    return { kind: "solid", shape, ...(quickNow ? {} : { checked: true }), ...(note ? { note } : {}), ...(carried?.unjoined && !rounded ? { uncarried: true } : {}), pulled: { cyl: true, o: [...exact.center], n: axisDir, r0: R, r1: R2 } }; // (the wall keeps its name at its new radius, `in_2041`)
  },

  /**
   * Move a whole round wall sideways (`dec_surfaces_by_geometry`, `in_2395`): the wall's surface is repositioned, so the body is what the surfaces now enclose. A post: the post is taken away
   * and put where the wall now is; a hole: the old hole is filled and cut again at the new place. `delta` is the move; the part along the axis changes nothing and is dropped.
   */
  cylMove(op, ctx) {
    op = { ...op, ref: namedCyl(op, ctx) };
    const t = ctx.get(op.target, "solid").shape;
    if (squareToAxes(t, op.ref)) return OPS.cylMoveSquare(t, op, ctx);
    // the move is given in the model's own axes; for a wall about a tilted axis the shape is turned, so the move is turned with it
    return inAxisFrame(t, op.ref, (t2, ref, turn) => OPS.cylMoveOn(t2, { ...op, ref, delta: turn ? turn(op.delta.map((v) => Number(resolve(v, ctx.params)))) : op.delta }, ctx));
  },
  cylMoveOn(t, op, ctx) {
    const { convex, exact } = findCylinder(t, op.ref, ctx.note);
    const ax = op.ref.axis;
    const d = op.delta.map((v) => Number(resolve(v, ctx.params)));
    d[ax] = 0;
    // only a whole wall (all the way round) is moved by its own surface: a piece of one (an arc of a post, a wall cut in two) would take what is not its own with it
    const area = exact.area;
    if (Number.isFinite(area) && area > 0 && Math.abs(area - 2 * Math.PI * exact.radius * (exact.hi - exact.lo)) > 0.02 * area) throw new Error("only a whole round wall can be moved by itself: this one is a piece of a wall");
    if (Math.hypot(...d) < 1e-9) return { kind: "solid", shape: t };
    const R = exact.radius, h = exact.hi - exact.lo;
    const tool = (c) => { const at = [...c]; at[ax] = exact.lo; return revolved([[0, 0], [R, 0], [R, h], [0, h]], ax, at); };
    const old = tool(exact.center);
    const move = (v) => v.translate(d);
    // what is inside the wall goes with it: a post takes its material (a pocket or a hollow in it too), a hole takes its empty space
    const shape = convex ? t.cut(old).fuse(move(t.intersect(old))) : t.fuse(old).cut(move(old.cut(t)));
    // the wall keeps its name where it goes (`o1`: the line of its axis now, `facenames.mjs`)
    return { kind: "solid", shape, pulled: { cyl: true, o: [...exact.center], o1: exact.center.map((v, i) => v + d[i]), n: [0, 1, 2].map((k) => (k === ax ? 1 : 0)), r0: R, r1: R } };
  },

  /** The move on a part that is square to the axes (`squareToAxes`): checked, and made in more than one way. */
  cylMoveSquare(t, op, ctx) {
    const { convex, exact, face } = findCylinder(t, op.ref, ctx.note);
    const ax = op.ref.axis;
    const d = op.delta.map((v) => Number(resolve(v, ctx.params)));
    d[ax] = 0;
    // only a whole wall (all the way round) is moved by its own surface: a piece of one (an arc of a post, a wall cut in two) would take what is not its own with it
    const area = exact.area;
    if (Number.isFinite(area) && area > 0 && Math.abs(area - 2 * Math.PI * exact.radius * (exact.hi - exact.lo)) > 0.02 * area) throw new Error("only a whole round wall can be moved by itself: this one is a piece of a wall");
    if (Math.hypot(...d) < 1e-9) return { kind: "solid", shape: t };
    const R = exact.radius, h = exact.hi - exact.lo;
    if (otherKind(op.ref, convex)) throw new Error(MOVE_FAILED);
    const dir = [0, 1, 2].map((k) => (k === ax ? 1 : 0));
    // (the wall keeps its name where it goes: `o1`, the line of its axis now, `facenames.mjs`)
    const moved1 = (shape) => ({ kind: "solid", shape, ...(quickNow ? {} : { checked: true }), pulled: { cyl: true, o: [...exact.center], o1: exact.center.map((v, i) => v + d[i]), n: dir, r0: R, r1: R } });
    const tool = (c) => { const at = [...c]; at[ax] = exact.lo; return revolved([[0, 0], [R, 0], [R, h], [0, h]], ax, at); };
    const move = (v) => v.translate(d);
    // A rough answer while the wall is dragged is the plain booleans, with none of the checks (`dec_speed_rules`: they cost many times the move). It is kept as unchecked, as is what is made from it, and
    // the whole answer asked for when the pointer is let go is made again with every check, and fails where it must.
    if (quickNow) { const old = tool(exact.center); return { ...moved1(convex ? t.cut(old).fuse(move(t.intersect(old))) : t.fuse(old).cut(move(old.cut(t)))), unproven: true }; }
    let beside = null;
    const neighbours = () => (beside ??= wallNeighbours(t, face, exact, ax)); // (read once: before any boolean changes the shape)
    if (!moveFits(neighbours, exact, ax, convex, d) || !moveClear(t, neighbours, exact, ax, convex, d)) throw new Error(MOVE_FAILED);
    const o = exact.center, bb = t.boundingBox.bounds, reach = Math.hypot(...[0, 1, 2].map((i) => bb[1][i] - bb[0][i])) + Math.hypot(...d);
    const change = Math.min(Math.PI * R * R * h, 2 * R * h * Math.hypot(...d));
    // (read before any boolean, and a copy kept: the answer is checked against them, and made again from it when it is wrong)
    const was = massOf(t, o), bodies = solidsOf(t).length, spare = deepCopy(t), part = Math.PI * R * R * h;
    if (otherSolids(t, face).some((s) => overlaps(s, tool(o)))) throw new Error(MOVE_FAILED);
    // which points round the old place and the new are body afterwards, from the body as it was (`probes`)
    const inWall = (q) => q[ax] > exact.lo && q[ax] < exact.hi && Math.hypot(...[0, 1, 2].map((i) => (i === ax ? 0 : q[i] - o[i]))) < R;
    const points = [o, o.map((v, i) => v + d[i])].flatMap((c) => probes(c, ax, exact.lo, exact.hi, (_z, part) => part * R, [0.29, 0.913, 1.087]));
    // (a point the body is asked about costs milliseconds on a body of many faces, so it is asked only where the answer depends on it: not for a place that was inside the wall, and for the place a point
    // came from only where it came from inside the wall and the first answer has not already said)
    const truth = (asked, within) => {
      const back = asked.map((q) => q.map((v, i) => v - d[i])), now = asked.map(inWall), came = back.map(inWall);
      const askedWhere = (points, needed) => {
        const at = points.map((_q, k) => k).filter(needed), got = at.length ? within(spare, at.map((k) => points[k])) : [], out = [];
        at.forEach((k, n) => { out[k] = got[n]; });
        return out;
      };
      const here = askedWhere(asked, (k) => !now[k]);
      // a post: body where it was body and not the old post's, or where the post's own material comes to. A hole: body where it was body or is filled, and not where the hole's empty space comes to.
      if (convex) { const there = askedWhere(back, (k) => came[k] && !here[k]); return asked.map((_q, k) => !!here[k] || (came[k] && !!there[k])); }
      const filled = asked.map((_q, k) => now[k] || !!here[k]), there = askedWhere(back, (k) => came[k] && filled[k]);
      return asked.map((_q, k) => filled[k] && (!came[k] || !!there[k]));
    };
    let said = null; // (the same for every way of making it)
    /** The wall moved on `body` with the cylinder turned as `turn` says (`swapped`: the two fused the other way round); null when what comes of it does not add up. */
    const made = (body, turn, swapped) => {
      const old = turn(tool(o));
      // what is inside the wall goes with it: a post takes its material (a pocket or a hollow in it too), a hole takes its empty space
      let stays, goes;
      if (convex) { stays = body.cut(old); goes = body.intersect(old); }
      else { stays = body.fuse(old); goes = old.cut(body); }
      const kept = deepCopy(stays), inside = massOf(goes, o), loose = convex && solidsOf(stays).length > bodies;
      // (the two booleans say the same of the body as it was; filling a hole makes no new body)
      if (!(inside[0] > 1e-9) || !addsUp(convex ? plus(massOf(stays, o), inside) : minus(massOf(stays, o), inside), was, reach, part, change)) return null;
      if (!convex && solidsOf(stays).length > bodies) return null;
      const held = convex ? 0 : part - inside[0]; // (the material inside a hole: a pin, an island)
      const moved = move(goes), taken = deepCopy(moved);
      const shape = !convex ? stays.cut(moved) : swapped ? moved.fuse(stays) : stays.fuse(moved);
      // where they meet is counted once
      const met = massOf(kept.intersect(taken), o);
      const there = [inside[0], ...[0, 1, 2].map((i) => inside[i + 1] + inside[0] * d[i])];
      const want = convex ? minus(plus(minus(was, inside), there), met) : minus(plus(was, inside), met);
      if (!within(met[0], inside[0], part) || !addsUp(massOf(shape, o), want, reach, part, change)) return null;
      // the material inside a hole goes with it, all of it: at the new place as much must be inside as was (a pin moved over another hole or a recess was cut away, and said nothing)
      const slack = Math.min(WALL_DONE.volume * (held + part), WALL_DONE.change * change) + WALL_DONE.least;
      if (held > slack && !(Math.abs(measureVolume(deepCopy(shape).intersect(tool(o.map((v, i) => v + d[i])))) - held) <= slack)) return null;
      if (bodies === 1 && faulty(shape, spare, d)) return null;
      // taking a post away cut something off, and the post at its new place does not hold it: what stood on it would hang in the air
      if (loose && solidsOf(shape).length > bodies) return null;
      if (!sidesRight(shape, points, truth, (said ??= truth(points, pointsWithin)))) return null;
      // none of the old wall is left
      if (Math.hypot(...d) > RING_CHECK.off * 2) {
        const left = oldWallFaces(shape, { exact, axis: ax, R2: exact.radius + 1 });
        if (left.length && pointsInside(face).some((q) => left.some((f) => measureDistanceBetween(q, f) <= RING_CHECK.on))) return null;
      }
      return shape;
    };
    const ways = [(c) => c, (c) => c.rotate(180, o, dir), (c) => c.rotate(90, o, dir), (c) => c.rotate(37, o, dir), ...(convex ? [(c) => c] : [])];
    let shape = null;
    for (let i = 0; i < ways.length && !shape; i++) {
      try {
        const out = made(i ? deepCopy(spare) : t, ways[i], i > 3);
        if (out && isValidSolid(out)) shape = out;
      } catch { /* (the next way) */ }
    }
    if (!shape) throw new Error(MOVE_FAILED);
    return moved1(shape);
  },

  /** Taper (draft) a full round face by an angle, keeping the low end where it is. */
  cylDraft(op, ctx) {
    op = { ...op, ref: namedCyl(op, ctx) };
    const t = ctx.get(op.target, "solid").shape;
    if (!op.ref.dir && squareToAxes(t, op.ref)) return OPS.cylDraftSquare(t, op, ctx);
    return inAxisFrame(t, op.ref, (t2, ref) => OPS.cylDraftOn(t2, { ...op, ref }, ctx));
  },
  cylDraftOn(t, op, ctx) {
    const { convex } = findCylinder(t, op.ref, ctx.note);
    const R = op.ref.radius;
    const angle = resolve(op.angle, ctx.params);
    if (!Number.isFinite(angle)) throw new Error("bad angle");
    const h = op.ref.hi - op.ref.lo;
    const R2 = R + h * Math.tan((angle * Math.PI) / 180);
    if (!(R2 > 1e-6)) throw new Error("that angle closes the shape to a point before the other end");
    if (Math.abs(R2 - R) < 1e-9) return { kind: "solid", shape: t };
    const at = [...op.ref.center];
    at[op.ref.axis] = op.ref.lo;
    const wedge = revolved([[R, 0], [R, h], [R2, h]], op.ref.axis, at);
    const add = convex ? R2 > R : R2 < R;
    return { kind: "solid", shape: add ? t.fuse(wedge) : t.cut(wedge) };
  },

  /** The taper on a part that is square to the axes (`squareToAxes`): checked, and made in more than one way. */
  cylDraftSquare(t, op, ctx) {
    const { convex, exact, face } = findCylinder(t, op.ref, ctx.note);
    const R = op.ref.radius;
    const angle = resolve(op.angle, ctx.params);
    if (!Number.isFinite(angle)) throw new Error("bad angle");
    const h = op.ref.hi - op.ref.lo;
    const tan = Math.tan((angle * Math.PI) / 180);
    const R2 = R + h * tan;
    if (!(R2 > 1e-6)) throw new Error("that angle closes the shape to a point before the other end");
    if (Math.abs(R2 - R) < 1e-9) return { kind: "solid", shape: t };
    const add = convex ? R2 > R : R2 < R;
    const ax = op.ref.axis, R2x = exact.radius + (exact.hi - exact.lo) * tan;
    if (!(R2x > 1e-6) || otherKind(op.ref, convex)) throw new Error(RING_FAILED);
    /** The wedge from the wall of radius `r`, `tall` high, at `at` (its low end), to the radius `r2` at its high end. */
    const wedgeOf = (r, tall, r2, centre, lo) => { const at = [...centre]; at[ax] = lo; return revolved([[r, 0], [r, tall], [r2, tall]], ax, at); };
    const mine = () => wedgeOf(R, h, R2, op.ref.center, op.ref.lo);
    const own = () => wedgeOf(exact.radius, exact.hi - exact.lo, R2x, exact.center, exact.lo);
    // the step's own numbers, as it was always made, when they are the wall's; the wall's own otherwise, and then other ways of the same wedge (its seam elsewhere, the body fused to it)
    const same = Math.abs(R - exact.radius) <= WALL_DONE.near && Math.abs(op.ref.lo - exact.lo) <= WALL_DONE.near && Math.abs(op.ref.hi - exact.hi) <= WALL_DONE.near;
    const dir = [0, 1, 2].map((k) => (k === ax ? 1 : 0));
    const join = (body, w) => (add ? body.fuse(w) : body.cut(w));
    if (quickNow) return { kind: "solid", shape: join(t, same ? mine() : own()), unproven: true }; // (a rough answer while dragged: the plain wedge, with none of the checks, kept as unchecked: as in `cylMoveSquare`)
    if (!taperFits(t, face, exact, ax, add)) throw new Error(RING_FAILED);
    const ways = [
      ...(same ? [{ wedge: mine, put: join }] : []),
      { wedge: own, put: join },
      ...[180, 90, 37].map((a) => ({ wedge: () => own().rotate(a, exact.center, dir), put: join })),
      ...(add ? [{ wedge: own, put: (body, w) => w.fuse(body) }] : []),
    ];
    const o = exact.center, bb = t.boundingBox.bounds, reach = Math.hypot(...[0, 1, 2].map((i) => bb[1][i] - bb[0][i])) + Math.abs(R2x - exact.radius);
    const was = massOf(t, o), before = { v: was[0], n: solidsOf(t).length }, spare = deepCopy(t);
    if (!add && cutsAnother(t, face, own())) throw new Error(RING_FAILED);
    // which points in the wedge and round it are body afterwards, from the body as it was (`probes`)
    const wide = (z) => exact.radius + (z - exact.lo) * tan;
    const points = probes(o, ax, exact.lo, exact.hi, (z, part) => exact.radius + part * (wide(z) - exact.radius), [-0.71, 0.487, 1.31]);
    const inWedge = (q) => { const r = Math.hypot(...[0, 1, 2].map((i) => (i === ax ? 0 : q[i] - o[i]))); return (r - exact.radius) * (r - wide(q[ax])) < 0; };
    const truth = (asked, within) => within(spare, asked).map((v, k) => (add ? v || inWedge(asked[k]) : v && !inWedge(asked[k])));
    let said = null;
    const r1 = exact.radius, size = Math.abs(Math.PI * (exact.hi - exact.lo) * ((r1 * r1 + r1 * R2x + R2x * R2x) / 3 - r1 * r1));
    for (let i = 0; i < ways.length; i++) {
      try {
        const { wedge, put } = ways[i];
        const w = wedge(), mass = massOf(w, o), met = massOf(deepCopy(spare).intersect(deepCopy(w)), o);
        const shape = put(i ? deepCopy(spare) : t, w);
        // (the wedge's volume is known by its numbers)
        if (!within(met[0], size, mass[0]) || Math.abs(mass[0] - size) > WALL_DONE.part * size) continue;
        if (!addsUp(massOf(shape, o), add ? minus(plus(was, mass), met) : minus(was, met), reach, mass[0], size)) continue;
        if (!ringDone(shape, before, { add, exact, axis: ax, R2: R2x, ringVolume: mass[0], ofFace: face })) continue;
        if (!sidesRight(shape, points, truth, (said ??= truth(points, pointsWithin)))) continue;
        // all that is added or taken lies against the wall: the wedge goes all the way round, and can reach another part of the body from a wall that does not (an arc at the end of a bar cut the far end off)
        const changed = add ? deepCopy(w).cut(deepCopy(spare)) : deepCopy(spare).intersect(deepCopy(w));
        const walls = oldWallFaces(spare, { exact, axis: ax, R2: exact.radius + 1 });
        if (solidsOf(changed).some((s) => measureVolume(s) > WALL_DONE.volume * size && walls.every((f) => measureDistanceBetween(s, f) > 1e-6))) continue;
        if (isValidSolid(shape)) return { kind: "solid", shape, checked: true };
      } catch { /* (the next way) */ }
    }
    throw new Error(RING_FAILED);
  },

  /**
   * Repeat the whole target and join the copies to it. mode "linear": `nx` `ny` `nz` copies along X, Y and Z, `dx` `dy` `dz` apart (a line, a grid or a block of them);
   * mode "circular": `count` copies turned about the axis `axis` through `pivot`, spread over `angle` degrees (a full turn is shared out evenly, less is from the first to the last).
   */
  pattern(op, ctx) {
    const fuseTree = (parts) => { let level = parts; while (level.length > 1) { const next = []; for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? level[i].fuse(level[i + 1]) : level[i]); level = next; } return level[0]; };
    // one body of several (`op.body`): only it is repeated, the copies are bodies of their own, and the others stay (`in_271`)
    const target = ctx.get(op.target, "solid");
    const one = op.body && (target.markers?.length ?? 0) > 1 ? lumpOf(target.shape, target.markers, op.body) : null;
    if (op.body && (target.markers?.length ?? 0) > 1 && !one) throw new Error("that body is not there any more");
    bodyGone(op, target.markers ?? []);
    const part = one ? null : withoutLater(target, op); // (a repeat of the whole model leaves the bodies made later than itself as they are, `in_3017`)
    const t = one ? one.lump : part ? part.lump : target.shape;
    const again = (shape) => (one ? makeCompound([...one.rest, ...lumpsOf(shape)]) : part ? makeCompound([...part.rest, ...lumpsOf(shape)]) : shape);
    let out = t.clone(); // (a boolean uses up what it is given, so the body is copied for every copy that is joined)
    if (op.mode === "linear") {
      const n = [op.nx, op.ny, op.nz].map((v) => Math.max(1, Math.round(resolve(v, ctx.params))));
      const d = [op.dx, op.dy, op.dz].map((v) => resolve(v, ctx.params));
      if (n[0] * n[1] * n[2] > 200) throw new Error("that is more than 200 copies");
      // joined in pairs, then pairs of pairs (a row, then a grid of rows): each join is between pieces of the same size, so the work grows with the number of copies and not with its square
      const dirOf = (axis) => (op.frame ? op.frame[axis] : [0, 1, 2].map((k) => (k === axis ? 1 : 0))); // (the axes of the mover, if it was turned, `in_440`)
      // where each copy stands, for the names of its faces (`nameFaces`): its number, and i, j, k steps along the three directions. The number says its place in the grid (`op.byPlace`; no count passes 200), so another count
      // does not give a name to another copy. A repeat saved before numbers them by the counts (i + n0 j + n0 n1 k) and keeps that, as the references of its file hold those numbers
      const linearCopies = () => {
        const out = [];
        for (let kk = 0; kk < n[2]; kk++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
          if (i + j + kk === 0) continue;
          const v = [0, 1, 2].map((c) => dirOf(0)[c] * i * d[0] + dirOf(1)[c] * j * d[1] + dirOf(2)[c] * kk * d[2]);
          out.push({ k: op.byPlace ? i + 1000 * j + 1000000 * kk : i + n[0] * (j + n[1] * kk), point: (p) => [p[0] + v[0], p[1] + v[1], p[2] + v[2]], dir: (q) => q, ...(op.byPlace ? { byPlace: true } : {}) });
        }
        return out;
      };
      const along = (axis, count, base) => {
        const parts = [];
        for (let i = 0; i < count; i++) { const v = dirOf(axis).map((c) => c * i * d[axis]); parts.push(i === 0 ? base : base.clone().translate(v)); }
        return fuseTree(parts);
      };
      // copies that stand apart (every direction they are repeated in, they are further apart than the body is wide) do not touch, so there is nothing to join: they are one compound at once
      const size = (() => { const b = bounds(t); return [0, 1, 2].map((i) => b.max[i] - b.min[i]); })();
      if (!op.frame && [0, 1, 2].every((i) => n[i] === 1 || Math.abs(d[i]) > size[i] + 1e-6)) {
        const copies = [];
        for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) copies.push(i + j + k === 0 ? t.clone() : t.clone().translate([i * d[0], j * d[1], k * d[2]]));
        return { kind: "solid", shape: again(copies.length === 1 ? copies[0] : makeCompound(copies)), copies: linearCopies() };
      }
      let row = along(0, n[0], t.clone());
      let plane = along(1, n[1], row);
      return { kind: "solid", shape: again(along(2, n[2], plane)), copies: linearCopies() };
    }
    if (op.mode === "mirror") {
      // the body and its reflection in a plane (`in_433`): joined where they touch, else two bodies
      const l = Math.hypot(...op.normal);
      if (!(l > 1e-12)) throw new Error("the mirror plane has no direction");
      const copy = t.clone().mirror(op.normal.map((x) => x / l), op.point);
      const both = out.fuse(copy);
      if (!isValidSolid(both)) throw new Error("the mirror copy could not be joined to the body");
      const nn = op.normal.map((x) => x / l);
      const mirrored = (p, point) => { const k = 2 * ((p[0] - point[0]) * nn[0] + (p[1] - point[1]) * nn[1] + (p[2] - point[2]) * nn[2]); return [p[0] - k * nn[0], p[1] - k * nn[1], p[2] - k * nn[2]]; };
      return { kind: "solid", shape: again(both), copies: [{ k: 1, point: (p) => mirrored(p, op.point), dir: (q) => mirrored(q, [0, 0, 0]) }] };
    }
    if (op.mode === "circular") {
      const count = Math.max(1, Math.round(resolve(op.count, ctx.params)));
      const angle = resolve(op.angle, ctx.params);
      if (count > 200) throw new Error("that is more than 200 copies");
      const axis = op.frame ? op.frame[Math.round(resolve(op.axis, ctx.params))] : [0, 0, 0];
      if (!op.frame) axis[Math.round(resolve(op.axis, ctx.params))] = 1;
      const step = Math.abs(angle) >= 360 ? angle / count : count > 1 ? angle / (count - 1) : 0;
      const copies = [out];
      for (let i = 1; i < count; i++) copies.push(t.clone().rotate(step * i, op.pivot, axis));
      const turns = [];
      for (let i = 1; i < count; i++) turns.push({ k: i, point: (p) => turnedAbout(p, op.pivot, axis, step * i), dir: (q) => turnedAbout(q, [0, 0, 0], axis, step * i) });
      return { kind: "solid", shape: again(fuseTree(copies)), copies: turns };
    }
    if (op.mode === "placed") {
      // the copies of a body repeated along a path (`dec_path_repeat`): each place is given (a turn about a point first, if there is one, then a move); the body is at the first place itself
      if (op.places.length + 1 > 200) throw new Error("that is more than 200 copies");
      const copies = [out];
      for (const q of op.places) { let c = t.clone(); if (q.turn) c = c.rotate(q.turn.angle, q.turn.pivot, q.turn.dir); copies.push(c.translate(q.move)); }
      const placed = op.places.map((q, i) => ({ k: i + 1, point: (p) => { const r = q.turn ? turnedAbout(p, q.turn.pivot, q.turn.dir, q.turn.angle) : p; return [r[0] + q.move[0], r[1] + q.move[1], r[2] + q.move[2]]; }, dir: (v) => (q.turn ? turnedAbout(v, [0, 0, 0], q.turn.dir, q.turn.angle) : v) }));
      return { kind: "solid", shape: again(fuseTree(copies)), copies: placed };
    }
    throw new Error(`unknown repeat ${op.mode}`);
  },

  /** Move, rotate or scale the whole target. mode "move" (mm along axis), "rotate" (degrees about the axis through `pivot`, default the box centre), "scale" (factor about the box centre). */
  transform(op, ctx) {
    const target = ctx.get(op.target, "solid");
    const markers = target.markers ?? [];
    // one body of several: only that solid is moved, turned or scaled (`op.body`: the body's name); a step with no body does the whole shape, as before (`in_270`)
    const one = op.body && markers.length > 1 ? lumpOf(target.shape, markers, op.body) : null;
    if (op.body && markers.length > 1 && !one) throw new Error(BODY_NOT_THERE);
    bodyGone(op, markers);
    const part = one ? null : withoutLater(target, op); // (a step of the whole model leaves the bodies made later than itself as they are, `in_3017`)
    const t = one ? one.lump : part ? part.lump : target.shape;
    const v = resolve(op.value, ctx.params);
    if (!Number.isFinite(v)) throw new Error("bad number");
    // the middle of the body's box is only asked for when there is no pivot to turn or scale about: finding a box takes as long as the move itself (`in_251`: it was most of the time of a history of moves)
    const middle = () => { const b = bounds(t); return [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2); };
    const axis = [0, 0, 0];
    axis[op.axis] = 1;
    const again = (moved) => (one ? makeCompound([...one.rest, moved]) : part ? makeCompound([...part.rest, ...lumpsOf(moved)]) : moved);
    const only = one ? op.body : part ? part.ids : null;
    const was = one ? quickBox(t) : part ? part.boxes : undefined; // (where the body stood: the names of its faces move with it and no other body's do, `in_999`)
    // (a move by a vector, from dragging the body free, `in_291`: `op.vec`; else along one axis)
    if (op.mode === "move") { const by = op.vec ?? axis.map((a) => a * v); return { kind: "solid", shape: again(t.translate(by)), tf: { mode: "move", axis: op.axis, v, vec: op.vec, only, box: was } }; }
    // a pivot kept relative (`dec_sketch_body_link`, `in_2862`): the middle of the body's box as it stood before the step (or before the first of the turns made together: `op.pivotFrom.op`) and the offset kept from it, so
    // a body moved by its sketch is turned or scaled about the same place of itself, not about the place where it used to be
    const relative = () => {
      const from = op.pivotFrom;
      if (!from) return null;
      const w = from.op === op.target ? target : ctx.get(from.op, "solid");
      const mk = w.markers ?? [];
      const lump = op.body && mk.length > 1 ? lumpOf(w.shape, mk, op.body) : null;
      if (op.body && mk.length > 1 && !lump) throw new Error("that body is not there any more");
      bodyGone(op, mk);
      const b = bounds(lump ? lump.lump : (withoutLater(w, op)?.lump ?? w.shape)); // (the middle of the bodies the step works on: one made later than the step is not among them)
      return [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2 + Number(from.offset[i] ?? 0));
    };
    if (op.mode === "rotate") {
      const pivot = relative() ?? op.pivot ?? middle();
      const about = op.dir ?? axis; // (`op.dir`: a turn about any axis, `in_417`)
      const before = facesOf(t).map((f) => f.hashCode);
      const moved = t.rotate(v, pivot, about);
      const after = facesOf(moved).map((f) => f.hashCode);
      // (which face became which: a turn lists the faces in the order they were, for the names of the faces, `nameFaces`)
      const faces = before.length === after.length ? before.map((h, i) => [h, after[i]]) : undefined;
      return { kind: "solid", shape: again(moved), tf: { mode: "rotate", axis: op.axis, dir: op.dir, v, pivot, only, box: was, faces } };
    }
    if (op.mode === "scale") {
      if (!(v > 1e-6)) throw new Error("scale must be positive");
      // (a body made a hundred metres long or more is a slip of the keys, and the kernel does not come back from meshing it: `in_255`)
      if (v > 100) { const b = bounds(t); if (Math.max(...[0, 1, 2].map((i) => b.max[i] - b.min[i])) * v > 1e5) throw new Error("that scale would make the body more than 100 metres long"); }
      const pivot = relative() ?? op.pivot ?? middle();
      return { kind: "solid", shape: again(t.scale(v, pivot)), tf: { mode: "scale", axis: 0, v, pivot, only, box: was } };
    }
    throw new Error(`unknown transform ${op.mode}`);
  },

  /**
   * Shape one body by moving some of its corners (`dec_direct_shape_editing`): `moves` is [{ from, to }]. A face that stays flat stays whole, one that would not is split into flat pieces;
   * a move that leaves the body open, empty or crossing itself is refused with the reason.
   */
  reshape(op, ctx) {
    const target = ctx.get(op.target, "solid");
    const markers = target.markers ?? [];
    const one = op.body && markers.length > 1 ? lumpOf(target.shape, markers, op.body) : null;
    if (op.body && markers.length > 1 && !one) throw new Error("that body is not there any more");
    bodyGone(op, markers);
    const t = one ? one.lump : target.shape.solids.length === 1 ? target.shape.solids[0] : target.shape;
    const went = [];
    const made = reshape(t, op.moves, went);
    const b = bounds(made);
    return { kind: "solid", carries: carriesOf(went, target.faceNames), shape: one ? makeCompound([...one.rest, made]) : made, tf: { mode: "reshape", only: one ? op.body : null, at: [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2) }, checked: true };
  },

  /**
   * Add or subtract bodies (`in_270`): `bodies` are the names of the bodies, the first is the one that stays. Add joins them all into the first (they must touch or overlap, or they could not be one solid);
   * Subtract takes the others away from the first, and they are used up. The other bodies of the model are left as they are.
   */
  combine(op, ctx) {
    const t = ctx.get(op.target, "solid");
    const found = lumpsByName(t.shape, t.markers ?? [], op.bodies);
    if (!found || found.picked.length < 2) throw new Error("select two or more bodies (one of them is not there any more)");
    // "regions" (`in_294`): the parts the bodies make (only A, only B, where they overlap...: a number whose bits say which bodies a part is in) that are kept; they are joined into one body where they touch, or kept as they are
    if (op.mode === "regions") {
      const picked = found.picked;
      const parts = [];
      for (const mask of op.regions) {
        let region = null;
        try {
          for (let i = 0; i < picked.length; i++) if ((mask >> i) & 1) region = region ? region.intersect(picked[i].clone()) : picked[i].clone();
          for (let i = 0; i < picked.length; i++) if (region && !((mask >> i) & 1)) region = region.cut(picked[i].clone());
        } catch { region = null; } // (a part that is not there: nothing)
        if (region) for (const l of lumpsOf(region)) parts.push(l);
      }
      if (!parts.length) throw new Error("nothing would be left of the parts chosen");
      let result = parts;
      if (op.join && parts.length > 1) { let f = parts[0]; for (const p of parts.slice(1)) f = f.fuse(p); result = lumpsOf(f); }
      if (op.skip && op.skip.length) { const gone = new Set(op.skip); result = result.filter((_, i) => !gone.has(i)); if (!result.length && !found.rest.length) throw new Error("nothing would be left of the parts chosen"); } // (a part of the result that was deleted since: its number in the result, `in_1320`)
      return { kind: "solid", shape: makeCompound([...found.rest, ...result]), first: op.bodies[0] };
    }
    // "marks" (`dec_boolean_cut`): each body adds or cuts (`op.minus`, the names that cut), `fuse` joins what is solid, `discard` throws away what the cutting bodies leave, `split` cuts every body where it
    // crosses another. Without `split` only one case comes here: several bodies that add, joined, less those that cut.
    if (op.mode === "marks") {
      const picked = found.picked, neg = op.bodies.map((id) => op.minus.includes(id));
      const adders = picked.filter((_, i) => !neg[i]);
      const gone = new Set(op.drop ?? []);
      const joined = (list) => { if (list.length < 2) return list; let f = list[0]; for (const p of list.slice(1)) f = f.fuse(p); return lumpsOf(f); };
      let result, chosen = [];
      if (op.split) {
        if (picked.length > 8) throw new Error("cut at intersections takes eight bodies at most");
        const solid = [], hole = [], all = (1 << picked.length) - 1;
        for (let mask = 1; mask <= all; mask++) {
          // (solid: in no cutting body; where every body cuts, what all of them share)
          const isHole = adders.length ? neg.some((n, i) => n && (mask >> i) & 1) : mask !== all;
          if (isHole && op.discard) continue;
          let region = null;
          try {
            for (let i = 0; i < picked.length; i++) if ((mask >> i) & 1) region = region ? region.intersect(picked[i].clone()) : picked[i].clone();
            for (let i = 0; i < picked.length; i++) if (region && !((mask >> i) & 1)) region = region.cut(picked[i].clone());
          } catch { region = null; } // (a part that is not there: nothing)
          if (region) (isHole ? hole : solid).push(...lumpsOf(region));
        }
        result = [...(op.fuse ? joined(solid) : solid), ...hole];
      } else {
        const cutters = picked.filter((_, i) => neg[i]);
        chosen = op.discard ? [] : op.bodies.flatMap((id, i) => (neg[i] && !gone.has(id) ? [{ id, shape: picked[i].clone() }] : []));
        const done = adders.map((b) => { let r = b.clone(); for (const c of cutters) r = r.cut(c.clone()); return r; });
        result = (op.fuse ? joined(done) : done).flatMap((d) => (op.fuse ? [d] : lumpsOf(d)));
      }
      const pins = chosen.map((x) => ({ id: x.id, key: solidKey(x.shape) }));
      if (op.skip && op.skip.length) { const out = new Set(op.skip); result = result.filter((_, i) => !out.has(i)); }
      if (!result.length) throw new Error("nothing would be left of the body");
      const first = op.bodies.find((_, i) => !neg[i]) ?? op.bodies[0];
      return { kind: "solid", shape: makeCompound([...found.rest, ...result, ...chosen.map((x) => x.shape)]), first, ...(pins.length ? { pins } : {}) };
    }
    // a subtraction can cut several bodies at once (`in_1337`): the first `targets` bodies are each cut by all the others, which are the tools
    const nt = op.mode === "subtract" ? Math.max(1, Math.min(op.targets ?? 1, found.picked.length - 1)) : 1;
    const [first, ...others] = op.mode === "subtract" ? found.picked.slice(nt - 1) : found.picked;
    const targets = op.mode === "subtract" ? found.picked.slice(0, nt - 1) : [];
    const tools = op.mode === "subtract" ? found.picked.slice(nt) : others;
    const toolNames = op.mode === "subtract" ? op.bodies.slice(nt) : op.bodies.slice(1);
    const drop = new Set(op.drop ?? []); // (tools that were kept but have been deleted since: the cut they made stays, they do not, `in_436`)
    const kept = op.keep && op.mode !== "add" ? tools.filter((_, i) => !drop.has(toolNames[i])).map((o) => o.clone()) : []; // (a boolean uses up what it is given: the tools that stay are copied first)
    // the bodies the user chose to keep, one by one (`in_2705`, `dec_boolean_cut`: `op.kept`, their names): of a subtraction its cutters, of an intersection any of its bodies, the first too. Each is copied before
    // the boolean uses it up, stands beside the result, and keeps its own name: the copy is told to `trackBodies` (`pins`), since the result may hold that body's marker as well (a pin through the middle of a block).
    const names = op.kept?.length && !op.keep ? op.kept : [];
    const asked = op.mode === "subtract" ? tools.map((o, i) => ({ o, id: toolNames[i] })) : op.mode === "intersect" ? found.picked.map((o, i) => ({ o, id: op.bodies[i] })) : [];
    const chosen = asked.filter((x) => names.includes(x.id) && !drop.has(x.id)).map((x) => ({ id: x.id, shape: x.o.clone() }));
    const pins = chosen.map((x) => ({ id: x.id, key: solidKey(x.shape) }));
    // what an intersection leaves takes the name of the first body that is used up; with every body kept it is a new body, named by the step. The names of the other bodies it used up go with them, and so does the
    // name of a body that was kept and deleted since (`drop`): what is left is not renamed by a deletion.
    const stays = op.mode === "intersect" && names.length ? op.bodies.find((id) => !names.includes(id)) ?? null : op.bodies[0];
    const used = op.mode === "intersect" && names.length ? op.bodies.filter((id) => id !== stays && !chosen.some((x) => x.id === id)) : [];
    const told = { ...(stays ? { first: stays } : {}), ...(pins.length ? { pins } : {}), ...(used.length ? { used } : {}) };
    let made = first;
    if (op.mode === "subtract") {
      const cutters = tools.map((o) => o.clone());
      const cutAll = (b, fuzzy) => { let r = b; for (const o of cutters) r = r.cut(o.clone(), fuzzy ? { fuzzy } : {}); return r; };
      let done = [...targets.map((b) => cutAll(b.clone(), 0)), cutAll(first.clone(), 0)];
      if (!done.every((d) => allFacesMesh(d))) { // (a face of what is left cannot be meshed: made again with the surfaces taken as one, `in_1371`)
        try { const again = [...targets.map((b) => cutAll(b.clone(), 1e-4)), cutAll(first.clone(), 1e-4)]; if (again.every((d) => isValidSolid(d) && allFacesMesh(d))) done = again; } catch { /* the first stands */ }
      }
      const lumps = done.flatMap((d) => lumpsOf(d));
      if (!lumps.length) throw new Error("nothing would be left of the body");
      [...targets, first].forEach((b, i) => cameFrom(done[i], b)); // (several bodies cut at once stand in the order they were chosen in, not the order they had: each is told by the body it was made of, `in_2801`)
      return { kind: "solid", shape: makeCompound([...found.rest, ...lumps, ...kept, ...chosen.map((x) => x.shape)]), ...told };
    }
    for (const o of others) made = op.mode === "intersect" ? made.intersect(o) : made.fuse(o, op.glue && op.mode === "add" ? { optimisation: "commonFace" } : {});
    const parts = lumpsOf(made);
    if (!parts.length) throw new Error(op.mode === "intersect" ? "those bodies have nothing in common" : "nothing would be left of the body");
    if (op.mode === "add" && parts.length > 1) throw new Error("those bodies do not touch or overlap, so they cannot become one body");
    return { kind: "solid", shape: makeCompound([...found.rest, ...parts, ...kept, ...chosen.map((x) => x.shape)]), ...told };
  },

  /**
   * Bodies that meet along flat faces joined into one without a boolean (`in_869`): every flat face across `axis` at one of `heights` (measured from `origin` along it) is left out of each body, and the faces that are left of all of them
   * are sewn into one solid, named as the first body is (the pieces of a worm wheel and its lands: their end faces are the same outline, drawn from the same sketch, and the fuse of them took eleven seconds).
   */
  sewBodies(op, ctx) {
    const t = ctx.get(op.target, "solid");
    const found = lumpsByName(t.shape, t.markers ?? [], op.bodies);
    if (!found || found.picked.length < 2) throw new Error("select two or more bodies (one of them is not there any more)");
    const l = Math.hypot(...op.axis) || 1, n = op.axis.map((x) => x / l);
    const faces = [];
    for (const lump of found.picked) for (const f of facesOf(lump)) {
      if (f.geomType === "PLANE") {
        const [c, nm] = [f.center, f.normalAt()];
        const h = (c.x - op.origin[0]) * n[0] + (c.y - op.origin[1]) * n[1] + (c.z - op.origin[2]) * n[2];
        const across = Math.abs(nm.x * n[0] + nm.y * n[1] + nm.z * n[2]);
        if (across > 1 - 1e-6 && op.heights.some((x) => Math.abs(h - x) < 1e-5)) continue;
      }
      faces.push(f);
    }
    const solid = makeSolid(faces);
    if (!isValidSolid(solid) || !(volume(solid) > 1e-9)) throw new Error("those pieces could not be joined into one body");
    return { kind: "solid", shape: makeCompound([...found.rest, solid]), first: op.bodies[0], checked: true, noCross: true };
  },

  /**
   * A gear body with the whole perimeter of both faces chamfered (`in_866`, `prototypes/perimeter-chamfer`): the outline inset by `edge` at the bottom face (height 0, along `axis` from `origin`), the full outline `edge` up, the full outline `edge` below
   * the top face (`width`) and the inset outline at the top face, joined by ruled lofts (between lines a plane, between arcs about the same axis a cone); a bore is a circle of radius bore/2 + edge at each face and bore/2 between, a ring's wall
   * (`wall` > 0, the hole being the outline) a circle of radius wall - edge at each face and wall between. The shells of the two lofts, the hole's turned inside out, and the two flat ends are sewn into one solid: no boolean on the gear.
   * `full` and `inset`: the outlines as `x y bulge` of each side joined by `;`, in the gear's own x and y (tooth 0 along `first`); a piece of its own beside the other bodies.
   */
  chamferBody(op, ctx) {
    const c = op.edge, W = op.width;
    const n = (() => { const l = Math.hypot(...op.axis) || 1; return op.axis.map((x) => x / l); })();
    const u = (() => { const l = Math.hypot(...op.first) || 1; return op.first.map((x) => x / l); })();
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const v = cr(n, u);
    const at = (x, y, h) => [0, 1, 2].map((i) => op.origin[i] + u[i] * x + v[i] * y + n[i] * h);
    const parse = (text) => text.split(";").filter(Boolean).map((s) => s.split(" ").map(Number));
    const wireOf = (pts, h) => assembleWire(pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length], k = a[2];
      if (!k) return makeLine(at(a[0], a[1], h), at(b[0], b[1], h));
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      return makeThreePointArc(at(a[0], a[1], h), at((a[0] + b[0]) / 2 - dy * k, (a[1] + b[1]) / 2 + dx * k, h), at(b[0], b[1], h));
    }));
    const circle = (r, h) => assembleWire([makeCircle(r, at(0, 0, h), n)]);
    const [full, inset] = [parse(op.full), parse(op.inset)];
    // `one`: 1 chamfers only the top face and -1 only the bottom one (a worm wheel's land: its other face is where it joins the throated part, `in_935`); 0 both
    const one = op.one ?? 0;
    const [botC, topC] = [one <= 0, one >= 0];
    const marks = [...(botC ? [[0, true], [c, false]] : [[0, false]]), ...(topC ? [[W - c, false], [W, true]] : [[W, false]])]; // (the height of each section and whether it is the inset one)
    const heights = marks.map((m) => m[0]);
    const sections = marks.map((m) => (m[1] ? inset : full));
    const last = heights.length - 1;
    const ring = op.wall > 0;
    const outer = ring ? loft(marks.map((m, i) => circle(m[1] ? op.wall - c : op.wall, heights[i])), { ruled: true }, true) : loft(sections.map((s, i) => wireOf(s, heights[i])), { ruled: true }, true);
    const holes = ring ? sections.map((s, i) => wireOf(s, heights[i])) : op.bore > 0 ? marks.map((m, i) => circle(op.bore / 2 + (m[1] ? c : 0), heights[i])) : null;
    const capOuter = (k) => (ring ? circle(marks[k][1] ? op.wall - c : op.wall, heights[k]) : wireOf(sections[k], heights[k]));
    const faces = [outer];
    if (holes) {
      const inner = loft(holes, { ruled: true }, true);
      faces.push(cast(inner.wrapped.Reversed()));
      for (const k of [0, last]) faces.push(addHolesInFace(makeFace(capOuter(k)), [ring ? wireOf(sections[k], heights[k]) : holes[k]]));
    } else for (const k of [0, last]) faces.push(makeFace(capOuter(k)));
    const solid = makeSolid(faces);
    if (!isValidSolid(solid) || !(volume(solid) > 1e-9)) throw new Error("the edge chamfer could not be made at this size: a smaller chamfer");
    const targetValue = op.target ? ctx.peek(op.target, "solid") : null;
    const target = targetValue ? targetValue.shape : null;
    if (!target) return { kind: "solid", shape: solid, checked: true, noCross: true };
    return { kind: "solid", shape: makeCompound([...target.solids, solid]), checked: true };
  },

  /**
   * The tips of a gear's teeth broken at its two faces (`in_859`): at each tooth and each face one flat wedge is cut off, a plane at 45 degrees from `depth` inside the tip circle at the face to the tip circle `depth` in. The wedges are
   * made in one go and cut in one boolean; a flat cut meets a flank (a cylinder) in a curve the kernel knows exactly, where the turned cone it replaces had to be found by marching, which took 10 times as long. `first` is the direction of
   * tooth 0, `axis` the gear's axis from its first face (at `centre`) towards its second, `twist` how far the teeth at the second face are turned from those at the first (a helical gear), `side` +1 for an outside gear and -1 for a ring.
   */
  toothChamfer(op, ctx) {
    const t = ctx.get(op.target, "solid");
    const found = (t.markers?.length ?? 0) > 1 ? lumpsByName(t.shape, t.markers, [op.body]) : null;
    const body = found ? found.picked[0] : t.shape;
    const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const n = norm(op.axis), u0 = norm(op.first);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const turn = (v, a) => { const c = Math.cos(a), s = Math.sin(a), w = cross(n, v), d = n[0] * v[0] + n[1] * v[1] + n[2] * v[2]; return [0, 1, 2].map((i) => v[i] * c + w[i] * s + n[i] * d * (1 - c)); };
    const [z, tip, c, W, s] = [op.teeth, op.tip, op.depth, op.width, op.side];
    const wt = (Math.PI * tip) / z; // (half a pitch at the tip circle: the wedges of neighbours meet and no more)
    const pieces = [];
    for (let k = 0; k < z; k++) {
      for (const top of [false, true]) {
        const x = turn(u0, (2 * Math.PI * k) / z + (top ? op.twist : 0)); // (the tooth's direction at this face)
        const tang = cross(x, n);
        const o = [0, 1, 2].map((i) => op.centre[i] - wt * tang[i]);
        const r = (v) => tip + s * v; // (v from the tip, away from the material)
        const h = (v) => (top ? W - v : v);
        const wedge = draw([r(-c - 1), h(-1)]).lineTo([r(1), h(c + 1)]).lineTo([r(1), h(-1)]).close();
        pieces.push(wedge.sketchOnPlane(new Plane(o, x, tang)).extrude(2 * wt));
      }
    }
    const made = body.cut(makeCompound(pieces));
    return { kind: "solid", shape: found ? makeCompound([...found.rest, ...lumpsOf(made)]) : made, first: op.body };
  },

  /**
   * The edges of the two end faces of a gear's body chamfered by the kernel (`in_924`): the faces across `axis`, the first at `centre` and the second `width` along it. With `tipDir` and `tip`, only the edges that lie along the tips of the
   * teeth (all their points `tip` from `centre` in that direction: a rack's). The kernel's chamfer takes a time that grows faster than the number of faces (`prototypes/perimeter-chamfer`): it is for a few teeth (a rack), or the wheel's end faces.
   */
  chamferEnds(op, ctx) {
    const t = ctx.get(op.target, "solid");
    const found = (t.markers?.length ?? 0) > 1 ? lumpsByName(t.shape, t.markers, [op.body]) : null;
    const body = found ? found.picked[0] : t.shape;
    const l = Math.hypot(...op.axis) || 1;
    const n = op.axis.map((x) => x / l);
    const along = (p, d) => (p.x - op.centre[0]) * d[0] + (p.y - op.centre[1]) * d[1] + (p.z - op.centre[2]) * d[2];
    const td = op.tipDir ? (() => { const m = Math.hypot(...op.tipDir) || 1; return op.tipDir.map((x) => x / m); })() : null;
    const wanted = (e) => {
      const pts = [e.startPoint, e.endPoint];
      if (!(pts.every((p) => Math.abs(along(p, n)) < 1e-3) || pts.every((p) => Math.abs(along(p, n) - op.width) < 1e-3))) return false;
      return !td || pts.every((p) => Math.abs(along(p, td) - op.tip) < 1e-3);
    };
    const made = body.chamfer(op.size, (ef) => ef.when(({ element }) => wanted(element)));
    if (!isValidSolid(made) || !(measureVolume(made) > 1e-9) || measureVolume(made) >= measureVolume(body)) throw new Error("the kernel could not chamfer the edges of the faces");
    return { kind: "solid", shape: found ? makeCompound([...found.rest, ...lumpsOf(made)]) : made, first: op.body };
  },

  /** Cylindrical hole cut from the top of the target, at (x, y). depth omitted = through. */
  hole(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    const [x, y] = resolve(op.at, ctx.params);
    const dia = resolve(op.diameter, ctx.params);
    const b = bounds(t);
    const depth = op.depth !== undefined ? resolve(op.depth, ctx.params) : b.max[2] - b.min[2] + 2;
    const cyl = makeCylinder(dia / 2, depth, [x, y, b.max[2] - depth + (op.depth === undefined ? 1 : 0)], [0, 0, 1]);
    return { kind: "solid", shape: t.cut(cyl) };
  },

  fillet(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    const r = resolve(op.radius, ctx.params);
    const edges = selectEdges(t, op.edges);
    if (!edges.length) throw new Error("edge query matched nothing");
    if (op.edges.index !== undefined) throw new Error("index queries are only for the fragility demo (selectEdges)");
    return { kind: "solid", shape: t.fillet(r, (e) => edgeFinder(e, t, op.edges)), edgeCount: edges.length };
  },

  chamfer(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    const r = resolve(op.distance, ctx.params);
    const edges = selectEdges(t, op.edges);
    if (!edges.length) throw new Error("edge query matched nothing");
    return { kind: "solid", shape: t.chamfer(r, (e) => edgeFinder(e, t, op.edges)), edgeCount: edges.length };
  },

  shell(op, ctx) {
    const t = ctx.get(op.target, "solid").shape;
    const th = resolve(op.thickness, ctx.params);
    if (!(Math.abs(th) >= 0.01)) throw Object.assign(new Error("the wall must be at least 0.01 mm thick (a thinner one is not made: the kernel gave the body back unchanged)"), { final: true });
    // the faces left open (`in_391`, `in_393`): named by where they were (`op.refs`, as a push / pull names a face); or the faces named are the walls and every other is open (`op.keep`); or none is open (`op.closed`)
    let open;
    const named = (list) => list.map((r) => { if (!r.name) return r; const names = ctx.peek(op.target, "solid").faceNames; const found = refOfName(names, r.name); if (found) return found; if (!names) return r; throw new Error(`face not found (${r.name} is not a face of the body any more)`); }); // (a face left open or kept that has a lasting name is found by it, and a name the body has lost is an error, not the nearest face, `in_3071`, item 7)
    const facesFor = (list) => [...named(list.filter((r) => !r.curved)).map((r) => findFace(t, r, ctx.note)), ...list.filter((r) => r.curved).flatMap((r) => curvedFacesOf(t, r, ctx.peek(op.target, "solid").faceNames, ctx.note))];
    // where the wall cannot be made on the body as it is, parts added to it that are too thin for the wall are left solid (`thinPartsSolid`)
    const orThinSolid = (make) => {
      try { return { kind: "solid", shape: make() }; }
      catch (e) { const done = th > 0 ? thinPartsSolid(t, op, ctx, th) : null; if (done) return { kind: "solid", ...done, note: THIN_LEFT_SOLID }; throw e; }
    };
    if (op.keep) { const keepH = new Set(facesFor(op.keep).map((f) => f.hashCode)); open = facesOf(t).filter((f) => !keepH.has(f.hashCode)); }
    else if (op.closed) open = [];
    else open = [...new Map(facesFor(op.refs ?? []).map((f) => [f.hashCode, f])).values()];
    // an outward wall with faces left open: the kernel's thick solid cannot make it (it comes back as the body turned inside out, or throws); it is made as the closed outward wall less everything beyond each open face's plane, so the wall ends flush with the open face (`in_2326`)
    if (!op.closed && th < 0 && open.length) {
      let wall = closedWall(t, th);
      for (const f of open) {
        if (f.geomType !== "PLANE") throw new Error("an outward wall can leave only flat faces open");
        wall = wall.cut(halfSpaceBeyond(f, wall));
      }
      if (!isValidSolid(wall) || !(measureVolume(wall) > 1e-9)) throw new Error("the wall could not be made at this thickness");
      return { kind: "solid", shape: wall };
    }
    // the corners stay sharp whichever way the wall goes: the join is made by meeting the offset faces, not by rounding them
    return orThinSolid(() => (op.closed ? closedWall(t, th) : thickSolidChecked(t, open, th)));
  },
};

const THIN_LEFT_SOLID = "an added part could not take this wall and was left solid";
/**
 * A wall that cannot be made because a part added to the body (a mug's handle) is thinner than twice the wall (`dec_hollow_thin_parts_solid`): the body as it was before that part is hollowed, and only its
 * cavity is taken out of the body as it is now, so the added part and the rounds where it joins stay as they were. `op.bases` are the bodies before each addition, nearest first, so that as little as
 * possible is left solid. Null when none of them gives a wall. With the shape, `leftSolid` names the steps whose parts stayed solid (`op.added`, beside `op.bases`).
 */
function thinPartsSolid(t, op, ctx, th) {
  const whole = measureVolume(t);
  for (const [i, id] of (op.bases ?? []).entries()) {
    try {
      const base = ctx.get(id, "solid").shape;
      let wall;
      if (op.closed) wall = closedWall(base, th);
      else {
        const names = ctx.peek(id, "solid").faceNames;
        const open = (op.refs ?? []).flatMap((r) => {
          if (r.curved) return curvedFacesOf(base, r, names, ctx.note);
          const found = r.name ? refOfName(names, r.name) : r;
          if (!found) throw new Error("the open face is on the added part"); // i18n:ok caught here, never shown
          return [findFace(base, found, ctx.note)];
        });
        wall = thickSolidChecked(base, [...new Map(open.map((f) => [f.hashCode, f])).values()], th);
      }
      const cavity = base.clone().cut(wall);
      const made = t.clone().cut(cavity);
      // (the whole cavity came out of the body: a base that stands out of it where the cavity is was cut since, and its wall would not be made round the cut. Told by the volumes, which asks for no boolean)
      const left = measureVolume(made), hollow = measureVolume(cavity);
      if (isValidSolid(made) && left > 1e-9 && hollow > 1e-9 && Math.abs(whole - left - hollow) <= 1e-3 * hollow) return { shape: made, leftSolid: (op.added ?? []).slice(0, i + 1) };
    } catch { /* the body from before the addition before */ }
  }
  return null;
}

/** The wall of a body with no face open: the offset solid alone is the kernel's shell with nothing removed, so the wall is what lies between that and the body (an outward offset of some bodies comes back turned inside out, a negative volume: turned right again before it is used). */
/** Whether `o` (turned right way round) is a valid solid that stands wholly outside `t`'s box on every side: what an outward offset must be. */
function enclosesBody(o, t) {
  try {
    if (!isValidSolid(o)) return false;
    const ob = bounds(o), tb = bounds(t);
    return Math.abs(measureVolume(o)) > measureVolume(t) && [0, 1, 2].every((i) => ob.min[i] <= tb.min[i] + 1e-3 && ob.max[i] >= tb.max[i] - 1e-3);
  } catch { return false; }
}
const rightWayRound = (o) => (measureVolume(o) < 0 ? cast(o.wrapped.Reversed()) : o);
/**
 * An outward offset made in steps of at most 1 mm, each from the one before: the kernel's offset of a body with a step in it (a crescent-shaped floor between a flat and a round wall, the owner's `model_65`)
 * comes back as a part of the body's offset, or throws, from some size on, and is made at a smaller one; the offset faces of one step are the faces the next starts from. Null when a step fails.
 */
function outwardInSteps(t, th) {
  const n = Math.ceil(Math.abs(th) / 1.0 - 1e-9);
  if (n < 2 || n > 12) return null;
  let cur = t;
  for (let i = 0; i < n; i++) {
    let next = null;
    try { next = rightWayRound(thickSolidChecked(cur, [], th / n)); } catch { return null; }
    if (!enclosesBody(next, cur)) return null;
    cur = next;
  }
  return cur;
}
function closedWall(t, th) {
  let offset = null;
  try { offset = thickSolidChecked(t, [], th); } catch (e) { if (th > 0) throw e; }
  // (an outward offset that does not stand round the whole body is a part of it: made again in smaller steps)
  if (th < 0 && !(offset && enclosesBody(rightWayRound(offset), t))) { const steps = outwardInSteps(t, th); if (steps) offset = steps; else if (!offset) throw new Error("the wall could not be made at this thickness"); }
  const grown = measureVolume(offset) < 0 ? cast(offset.wrapped.Reversed()) : offset;
  const [outer, inner] = th > 0 ? [t, grown] : [grown, t];
  const expected = measureVolume(outer) - measureVolume(inner);
  let made = null;
  try { made = outer.cut(inner); if (!isValidSolid(made) || Math.abs(measureVolume(made) - expected) > 0.01 * Math.abs(expected)) made = null; } catch { made = null; }
  // the boolean can fail, or give the wrong body, where the two surfaces are close kin (a rolled edge whose rolling circle is nearly the radius of the cylinder, a torus that crosses its own axis, `in_425`): the wall is then
  // made as a solid of two shells, the outer one and the inner reversed, which asks for no boolean at all
  return made ?? hollowByShells(outer, inner);
}
/** A big box with one face on the plane of the flat face `f`, reaching away from the body along the face's outward normal: what lies beyond the face. `near` is a shape it must cover (its box sets the size). */
function halfSpaceBeyond(f, near) {
  const nb = bounds(near);
  const M = 2 * Math.max(...[0, 1, 2].map((i) => nb.max[i] - nb.min[i])) + 10;
  const fn = f.normalAt(), l = Math.hypot(fn.x, fn.y, fn.z), n = [fn.x / l, fn.y / l, fn.z / l];
  const c = f.center;
  let box = makeBox([-M, -M, 0], [M, M, M]); // one face on z = 0, reaching along +z
  const ax = [-n[1], n[0], 0], al = Math.hypot(...ax);
  const ang = (Math.acos(Math.max(-1, Math.min(1, n[2]))) * 180) / Math.PI;
  if (al > 1e-9) box = box.rotate(ang, [0, 0, 0], ax);
  else if (n[2] < 0) box = box.rotate(180, [0, 0, 0], [1, 0, 0]);
  return box.translate([c.x, c.y, c.z]);
}

/** The bodies (their names) that a tool cuts into: the ones it takes material from (`in_436`: deleting a body takes out the cuts made only in it). */
function cutInto(value, tool) {
  const markers = value.markers ?? [];
  const lumps = lumpsOf(value.shape);
  if (lumps.length < 2) return markers.slice(0, 1).map((m) => m.id);
  const hit = [];
  for (const m of markers) {
    const l = lumps[m.lump];
    if (!l) continue;
    try { if (measureVolume(l.clone().intersect(tool.clone())) > 1e-7) hit.push(m.id); } catch { /* not this one */ }
  }
  return hit;
}

/**
 * The bodies of `target` whose box meets the box of `solid`, and the others, which it does not touch (`dec_per_body_checks`): a boolean with a piece works on the bodies it meets and leaves the rest as they are, the very same solids, so what
 * is kept for them is found again and a piece put beside five bodies is not fused with all five. Null when it meets all of them (the whole shape is the part) or the shape has no body.
 */
const NEAR = 1e-4;
function touching(target, solid) {
  const lumps = target.solids;
  if (!lumps.length) return null;
  const nb = boxOf(solid);
  const [hit, rest] = [[], []];
  for (const l of lumps) { const b = boxOf(l); ([0, 1, 2].some((i) => nb.min[i] > b.max[i] + NEAR || nb.max[i] < b.min[i] - NEAR) ? rest : hit).push(l); }
  if (rest.length) kernelStats.partialBooleans++;
  return rest.length ? { hit, rest } : null;
}
/** The part of `target` a boolean with `solid` works on: the bodies it meets (one, or a compound of them), the whole shape when it meets all, or null when it meets none. */
function partMet(target, solid) {
  const t = touching(target, solid);
  if (!t) return target;
  return t.hit.length ? (t.hit.length === 1 ? t.hit[0] : makeCompound(t.hit)) : null;
}
/** Whether the box of `solid` runs into the box of any body of `target` (not just touches it): only then is a cut tried for a figure pulled backwards (`in_295`). */
function runsInto(target, solid) {
  const nb = boxOf(solid);
  return target.solids.some((l) => { const b = boxOf(l); return [0, 1, 2].every((i) => nb.min[i] < b.max[i] - 1e-6 && nb.max[i] > b.min[i] + 1e-6); });
}
/** What a boolean on the part gave, put back with the bodies it did not touch. */
const putBack = (rest, done) => makeCompound([...rest, ...(done.solids ?? [done])]);
/**
 * What a boolean gave for these bodies and this piece, kept by the identity of each (`dec_per_body_checks`): a step that comes after a change to an earlier body finds the bodies it works on as they were (the same solids) and is
 * not worked out again; a worm's thread added to its core is the same boolean however many worms were changed before it.
 */
const booleans = new Map();
function keptBoolean(kind, lumps, tool, make) {
  const key = `${kind}|${lumps.map(solidKey).join(",")}|${solidKey(tool)}`;
  const inputs = [...lumps, tool];
  // (the identity number in the key is the shape's address, which a shape made after another was freed can have again: the kept answer is used only when the shapes are the very ones it was made of, and those are held here so that their addresses stay theirs)
  const hit = booleans.get(key);
  if (hit && hit.of.length === inputs.length && hit.of.every((s, i) => s.wrapped.IsSame(inputs[i].wrapped))) { booleans.delete(key); booleans.set(key, hit); kernelStats.booleansKept++; return hit.made; }
  const of = inputs.map((s) => s.clone());
  const made = make();
  booleans.set(key, { made, of });
  keepWithin(booleans, key, made);
  return made;
}
/**
 * Whether two shapes are certainly apart: their surfaces meet nowhere (no point or curve of one is on the other), and neither lies in the box of the other so that one could be inside the other. Exact where it says yes; any doubt (touching,
 * a failed section, a box inside a box) says no and the real boolean is made. A figure drawn beside a body in the open, or over it with clearance (an arm round a pin), is apart: the boolean would give the two as they stand, and costs
 * as much as the whole body has faces (`in_1064`).
 */
const apartKept = new Map();
let apartOk = false; // (set while a marked preview of an extrusion is made: the made shape then has the pieces beside each other, whose edges are not those the boolean leaves, so a step made for good is not given it)
function apartFrom(a, b) {
  if (!apartOk) return false;
  const key = `${(a.solids ?? [a]).map(solidKey).join(",")}|${(b.solids ?? [b]).map(solidKey).join(",")}`; // (asked by the trial cut, the join and the start-behind test for the same pair: once)
  if (apartKept.has(key)) return apartKept.get(key);
  const answer = apartMade(a, b);
  apartKept.set(key, answer);
  if (apartKept.size > 400) apartKept.delete(apartKept.keys().next().value);
  return answer;
}
function apartMade(a, b) {
  try {
    const [ba, bb] = [boxOf(a), boxOf(b)];
    const inside = (p, q) => [0, 1, 2].every((i) => p.min[i] >= q.min[i] - NEAR && p.max[i] <= q.max[i] + NEAR);
    if (inside(ba, bb) || inside(bb, ba)) return false;
    const oc = getOC();
    const section = new oc.BRepAlgoAPI_Section();
    const args = new oc.NCollection_List_TopoDS_Shape();
    const tools = new oc.NCollection_List_TopoDS_Shape();
    try {
      args.Append(a.wrapped);
      tools.Append(b.wrapped);
      section.SetArguments(args);
      section.SetTools(tools);
      section.Build();
      if (!section.IsDone() || section.HasErrors()) return false;
      const ex = new oc.TopExp_Explorer(section.Shape(), oc.TopAbs_ShapeEnum.TopAbs_VERTEX, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
      try { return !ex.More(); } finally { ex.delete(); }
    } finally { args.delete(); tools.delete(); section.delete(); }
  } catch { return false; }
}
/** A point of the axis a revolve turns about, brought onto the axis of a round wall of the body it cuts when it is parallel to that and a hair from it (a ten thousandth of a mm: the orb was snapped to the middle of a face of the mesh, which is a few ten millionths off); else as it is. Turned about a line that near and not on the axis, the groove's outer surface lies a hair beside the wall and leaves a skin of it (`in_2250`). */
function axisOnWall(A, D, shape) {
  if (!shape) return A;
  try {
    let best = null;
    for (const f of facesOf(shape)) {
      if (f.geomType !== "CYLINDRE") continue;
      const ax = f._geomAdaptor().Cylinder().Axis();
      const L = ax.Location(), d = ax.Direction();
      const dir = [d.X(), d.Y(), d.Z()], loc = [L.X(), L.Y(), L.Z()];
      if (Math.abs(dir[0] * D[0] + dir[1] * D[1] + dir[2] * D[2]) < 1 - 1e-9) continue;
      const w = [A[0] - loc[0], A[1] - loc[1], A[2] - loc[2]];
      const along = w[0] * dir[0] + w[1] * dir[1] + w[2] * dir[2];
      const off = Math.hypot(w[0] - along * dir[0], w[1] - along * dir[1], w[2] - along * dir[2]);
      if (off < 1e-4 && (!best || off < best.off)) best = { off, at: [A[0] - (w[0] - along * dir[0]), A[1] - (w[1] - along * dir[1]), A[2] - (w[2] - along * dir[2])] };
    }
    return best && best.off > 0 ? best.at : A;
  } catch { return A; }
}
/**
 * A fuse that comes out as a valid solid. The kernel's fuse merges faces that lie on one surface afterwards; where a piece stands on a body with its wall on the body's own cylinder (a half of a ring cut by a line, its arcs over
 * half a turn), that merge can leave a broken solid. Then the join is made again without the merge, and with a small tolerance, and the first that is valid stands; if none is, the first answer stands and is refused as before.
 */
function fuseSound(a, b) {
  const first = a.fuse(b);
  let ok = false;
  try { ok = isValidSolid(first); } catch { ok = false; }
  if (ok) return first;
  for (const opt of [{ simplify: false }, { simplify: false, fuzzy: 1e-4 }, { fuzzy: 1e-4 }]) {
    try { const next = a.clone().fuse(b.clone(), opt); if (isValidSolid(next)) { kernelStats.fuseRetried = (kernelStats.fuseRetried ?? 0) + 1; return next; } } catch { /* the next way */ }
  }
  return first;
}
/** `target` with `solid` fused to it, on the bodies the piece meets only (a piece that meets none is a body of its own). */
function fuseInto(target, solid) {
  const t = touching(target, solid);
  if (!t) { if (apartFrom(target, solid)) { kernelStats.apartSkipped++; return makeCompound([...target.solids, ...(solid.solids ?? [solid])]); } return keptBoolean("fuse", target.solids, solid, () => fuseSound(target, solid)); }
  if (t.hit.length && apartFrom(partMet(target, solid), solid)) { kernelStats.apartSkipped++; return makeCompound([...target.solids, ...(solid.solids ?? [solid])]); } // (apart from the bodies it is near: they stand as they are)
  return putBack(t.rest, t.hit.length ? keptBoolean("fuse", t.hit, solid, () => fuseSound(partMet(target, solid), solid)) : solid);
}
/** A cut that leaves nothing is a body cut away (`in_2073`) only when the tool really covers the body: the kernel also returns nothing for a boolean it failed, and the body then vanished with no word said (`in_2246`). Else the cut is refused, saying so. */
function cutAwayWhole(before, tool) {
  const had = measureVolume(before);
  let covered = 0;
  try { covered = measureVolume(before.clone().intersect(tool.clone())); } catch { covered = 0; }
  if (covered >= had * 0.999 - 1e-6 && measureVolume(tool) >= had * 0.999 - 1e-6) return { kind: "empty", cutAway: true }; // (a tool smaller than the body cannot cover it, whatever their common is said to be)
  throw new Error("the kernel could not make that cut: it left nothing, but the shape cutting does not cover the whole body (a smaller or different cut, or a hair of change to its size, usually works)");
}
/** `target` with `tool` cut out of it, on the bodies the tool meets only (one that meets none cuts nothing). */
/** Does every face of the solid come out of the mesher (a coarse mesh: only the count is looked at)? A boolean can leave a face of a body that is valid and has its volume, but that cannot be meshed, so it is not drawn (`in_1368`). */
function allFacesMesh(shape, before) {
  try {
    const faces = facesOf(shape);
    if (faces.length > 400) return true; // (a gear: not looked at, the cost is the mesh)
    // (the faces the boolean left as they were are the very faces of the body before it, with the same identity, and came out of the mesher when that was made: only the faces it made are tried, each by itself, so a cut among many is not the cost of meshing the whole body, `in_3065`)
    const known = before ? new Set(facesOf(before).map((f) => f.hashCode)) : null;
    const b = shape.boundingBox.bounds;
    const diag = Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]);
    const opts = { tolerance: Math.max(0.05, diag * 0.01), angularTolerance: 0.5 };
    let ok;
    if (known && faces.length > ALL_MESHED_BELOW) ok = faces.filter((f) => !known.has(f.hashCode)).every((f) => f.mesh(opts).triangles.length > 0);
    else { const got = new Set(shape.mesh(opts).faceGroups.map((g) => g.faceId)); ok = faces.every((f) => got.has(f.hashCode)); }
    try { getOC().BRepTools.Clean(shape.wrapped, true); } catch { /* nothing to free */ }
    return ok;
  } catch { return true; }
}
/** Whether every face of a body can be drawn. A body of very many faces has only the ones that are new since `before` tried (all of them, when there is no `before`). */
function drawable(shape, before) {
  try {
    if (!before || facesOf(shape).length <= 400) return allFacesMesh(shape, before);
    const known = new Set(facesOf(before).map((f) => f.hashCode));
    const ok = facesOf(shape).filter((f) => !known.has(f.hashCode)).every((f) => f.mesh({ tolerance: 0.5, angularTolerance: 0.5 }).triangles.length > 0);
    try { getOC().BRepTools.Clean(shape.wrapped, true); } catch { /* nothing to free */ }
    return ok;
  } catch { return true; }
}
/** The operations the safety net looks at: the ones that move a face of a body that is there, and the rounds and bevels. */
const NETTED = new Set(["faceExtend", "faceExtrude", "faceTilt", "cylRadius", "cylMove", "edgeMod", "fillet", "chamfer"]);
/** A body of fewer faces than this is meshed whole to see every face comes out (cheap); a body of more has only the faces a boolean made tried (`allFacesMesh`). */
const ALL_MESHED_BELOW = 40;
/** A plain cut of a shape by a tool, checked as `cutChecked` is: made again with the fuzzy boolean when a face of the result cannot be meshed (`in_1371`). */
function meshedCut(shape, tool) {
  const first = shape.cut(tool.clone());
  if (allFacesMesh(first)) return first;
  try { const again = shape.cut(tool.clone(), { fuzzy: 1e-4 }); return isValidSolid(again) && allFacesMesh(again) ? again : first; } catch { return first; }
}
/** A cut of an extruded figure: made as it is, and if a face of the result cannot be meshed, made again with the surfaces that lie on one another taken as one to within a ten thousandth of a mm. */
function cutChecked(target, tool, fuzzy) {
  const first = cutFrom(target, tool.clone(), fuzzy);
  if (!fuzzy && runsInto(target, tool)) { // a boolean that gave the body back as it was (or took a sliver of a millionth of the tool) though the tool's box runs into it: some placements of a tool make the boolean fail without saying so (a countersunk hole in a round wall cut nothing), so it is made again, the surfaces taken as one to within a hair, then the tool moved by two thousandths of a mm
    let before, toolV, took;
    try { before = measureVolume(target); toolV = Math.abs(measureVolume(tool)); took = before - measureVolume(first); } catch { took = Infinity; }
    if (took < toolV * 1e-3) {
      const tries = [() => cutFrom(target, tool.clone(), 1e-4), ...[[2e-3, 0, 0], [0, 2e-3, 0], [0, 0, 2e-3], [-2e-3, -2e-3, -2e-3]].map((by) => () => cutFrom(target, tool.clone().translate(by), 0))];
      for (const t of tries) { let retry = null; try { retry = t(); } catch { /* (the next way) */ } if (retry && isValidSolid(retry) && allFacesMesh(retry) && before - measureVolume(retry) > took + toolV * 1e-3) return retry; }
    }
  }
  // A cut that took nothing from a body the tool is inside of is as wrong as one that cannot be meshed: a tool whose faces lie a few millionths of a mm off the body's (the corners of a figure on a rim, rounded this time and exact the time before, so what is made depends on what was made before) can make the boolean answer with the body untouched, valid and meshing, and nothing says so (`in_2829`, `cutmeshes`). It is made again with the surfaces that lie on one another taken as one, and that answer is kept when it took something.
  if (fuzzy) return first;
  if (allFacesMesh(first, target) && !tookNothing(target, tool, first)) return first;
  const again = cutFrom(target, tool.clone(), 1e-4);
  if (!isValidSolid(again) || !allFacesMesh(again, target)) return first;
  return allFacesMesh(first, target) && tookNothing(target, tool, again) ? first : again;
}
/** A body's volume, measured once: the checks after a cut ask for the same two, and the body after one cut is the body before the next (a shape is never changed, only made anew). */
const volumes = new WeakMap();
function volumeOf(shape) {
  let v = volumes.get(shape);
  if (v === undefined) volumes.set(shape, v = measureVolume(shape));
  return v;
}
/** The cut left the body as it was though its tool overlaps it: the volume is the body's, and the tool is not out of its box. */
function tookNothing(target, tool, left) {
  try {
    const before = volumeOf(target);
    if (!(volumeOf(left) >= before - 1e-9 * Math.max(1, before))) return false;
    const [a, b] = [bounds(target), bounds(tool)];
    for (let i = 0; i < 3; i++) if (b.min[i] > a.max[i] - 1e-6 || b.max[i] < a.min[i] + 1e-6) return false;
    return true;
  } catch { return false; }
}
function cutFrom(target, tool, fuzzy = 0) {
  // `fuzzy`: the tool has a surface that lies on the body's (the piece of a face cut out along the rim of the body, `in_1368`): the surfaces are taken as one to within this, or the boolean leaves faces it cannot mesh
  const opts = fuzzy ? { fuzzy } : {};
  const kind = fuzzy ? `cut${fuzzy}` : "cut";
  const t = touching(target, tool);
  // several bodies met: each is cut by a boolean of its own, never all of them as one compound. Bodies that lie against one another (two plates, one on the other) share a face, and a compound of them is not an
  // argument the kernel's boolean takes soundly: with a narrower hole on the same axis in the plate below, the cut of the plate above left its plug standing as a third body (`in_2740`). A body is the same
  // whatever stands beside it, so each cut is also kept by its own body alone (`dec_per_body_checks`).
  // (what is left of each is said to be that body's, `cameFrom`: the bodies not met are put first, so the place in the list does not say, `in_2801`)
  const each = (lumps) => makeCompound(lumps.flatMap((l) => { const left = keptBoolean(kind, [l], tool, () => l.cut(tool.clone(), opts)); cameFrom(left, l); return left.solids ?? [left]; }));
  if (!t) return target.solids.length > 1 ? each(target.solids) : keptBoolean(kind, target.solids, tool, () => target.cut(tool, opts));
  return t.hit.length ? putBack(t.rest, t.hit.length === 1 ? keptBoolean(kind, t.hit, tool, () => t.hit[0].cut(tool, opts)) : each(t.hit)) : target;
}
/**
 * How far a shape goes along the unit vector `u`: [lo, hi] of the points of the shape measured along it. Along an axis of the world it is the shape's box; along any other way a copy is turned so that way
 * is the world's z and its box read (the box of the shape as it stands would say too much either end).
 */
function extentAlong(shape, u) {
  const k = [0, 1, 2].find((i) => Math.abs(Math.abs(u[i]) - 1) < 1e-9);
  if (k !== undefined) { const b = bounds(shape); return u[k] > 0 ? [b.min[k], b.max[k]] : [-b.max[k], -b.min[k]]; }
  try {
    const axis = [u[1], -u[0], 0], al = Math.hypot(axis[0], axis[1]); // (u × z)
    const turned = shape.clone().rotate((Math.atan2(al, u[2]) * 180) / Math.PI, [0, 0, 0], axis.map((v) => v / al));
    const b = bounds(turned);
    return [b.min[2], b.max[2]];
  } catch {
    const b = bounds(shape);
    let lo = Infinity, hi = -Infinity;
    for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) { const t = x * u[0] + y * u[1] + z * u[2]; lo = Math.min(lo, t); hi = Math.max(hi, t); }
    return [lo, hi];
  }
}
/** The way a prism goes, as a unit vector, read from the same figure made at two depths (`a` the shorter): the middles of their boxes differ along it and by nothing else. Null when they do not differ. */
function wayBetween(a, b) {
  const [x, y] = [bounds(a), bounds(b)];
  let u = [0, 1, 2].map((i) => (y.min[i] + y.max[i]) / 2 - (x.min[i] + x.max[i]) / 2);
  const len = Math.hypot(...u);
  if (!(len > 1e-9)) return null;
  u = u.map((v) => (Math.abs(v / len) < 1e-7 ? 0 : v / len)); // (the hair a box is given is not a lean)
  const l2 = Math.hypot(...u);
  return u.map((v) => v / l2);
}
/**
 * One way of a cut, judged against the body (`dec_feature_through_cut`, `in_2703`): `short` is the cut's tool that way at its own depth, `long` the same figures made long enough to pass the whole body; both
 * begin exactly on the cut's plane (a tool begun a hair behind it, as the cutting tool of a figure drawn on a face is, would count that hair of the body as material the cut reaches the wrong way).
 * What the long tool would take from the body falls into separate portions. The ones the short tool does not enter lie further along and are not its to cut (`beyond`). Of the ones it enters, those it passes
 * wholly are the cut's own, and so is one it ends inside with nothing it passes wholly before it along the way `u` the cut goes (the wall it was made through, thicker now than the cut is deep): `reached`.
 * One it ends inside that lies after a portion it passes wholly is a far portion its depth pokes into (`partial`): the owner's "another portion of the body it didn't cut in that forever direction", which
 * is cut to the cut's own depth and no further. With no `u` every portion it ends inside while it passes another wholly is taken as such.
 * The cut is `through` that way when making it longer takes nothing more from any portion it enters: it has come out of the far side of all it cuts. `inLong` is the volume of the `reached` portions,
 * `inPartial` what the short tool takes of the `partial` ones.
 * What it came out of (`in_2801`): the portions stand one after another along `u` (`layersAlong`: the two walls of a tube are two). `walls` is what this way comes out of as it is judged now: `n`, how many
 * of them the short tool enters, and `far`, nothing of the body lies after them. The count is one number for the way, so it is said only where it is true of every figure of the way: the portions are
 * counted figure by figure (`columns()`: each figure's long prism; `columnsOf`), and `walls` is null when the figures differ in it, when one of them enters nothing, or when a portion the short tool does not
 * enter stands before one it does (figures of different depths: the shallower one's far wall).
 * A way that was judged before and is kept is given what it came out of then (`kept`). Where it left the far side of the body (`kept.far`: all of the body along it was its own), that says which portions
 * are its own, in place of the depth: under each figure the first `kept.n` of them along the way, however thick each is now and wherever the depth ends (a hole made through both walls of a tube keeps both
 * when the tube grows and the depth ends in the hollow), and any portion the depth passes wholly, as a cut that is not kept would take it; under a figure whose depth reaches nothing, nothing. Where it ended
 * in a gap before another portion (`kept.far` false) the count does not say which portions they were (one of them taken away, and the next along would be counted in its place), so the portions are sorted
 * by the depth, as for a mark from before this.
 * `unsure` says when what the body is now cannot be told from what was judged: "further", the cut left the far side of the body then and there is a portion after its own now, which is left; "closed", it
 * ended in a gap before another portion then and its depth ends inside the body with nothing after, so it goes through all that is there; "fewer", it went through `kept.n` portions before that gap then and
 * its depth passes fewer now, so one of the first `kept.n` is left or cut to the depth only. With no `kept` (a mark from before this) or no `u`, the portions are sorted by the depth as above.
 */
function throughWay(target, short, long, u = null, kept = null, columns = null) {
  const none = { through: false, reached: [], partial: [], beyond: [], inLong: 0, inPartial: 0, walls: null, unsure: null };
  let lumps;
  try {
    const part = partMet(target, long);
    if (!part) return none;
    lumps = solidsOf(part.clone().intersect(long.clone())).filter((l) => measureVolume(l) > 1e-9);
  } catch { return none; }
  const sb = bounds(short);
  const entered = [], beyond = [];
  let inShort = 0, inAll = 0;
  for (const l of lumps) {
    const lb = bounds(l);
    let v = 0;
    if ([0, 1, 2].every((i) => sb.min[i] < lb.max[i] && sb.max[i] > lb.min[i])) { try { v = measureVolume(l.clone().intersect(short.clone())); } catch { v = 0; } }
    if (v > THROUGH_MET) { const vol = measureVolume(l); entered.push({ l, v, vol, whole: vol - v <= 1e-6 * Math.max(1, vol) }); inShort += v; inAll += vol; } else beyond.push(l);
  }
  const through = entered.length > 0 && inAll - inShort <= 1e-6 * Math.max(1, inAll);
  // the portions one after another along the way, counted under each figure on its own (`col`: which figure's column a portion is in; `layer`: which portion of that column it is, from 0)
  const all = [...entered.map((e) => e.l), ...beyond], E = entered.length;
  let layer = null, col = null, met = null;
  if (u && E && (through || kept?.n >= 1)) {
    try {
      ({ col, met } = columnsOf(all, columns ? columns() : null));
      layer = new Array(all.length).fill(0);
      for (const g of new Set(col)) { const own = all.map((_, i) => i).filter((i) => col[i] === g); layersAlong(own.map((i) => all[i]), u).forEach((k, j) => { layer[own[j]] = k; }); }
    } catch { layer = col = met = null; }
  }
  const has = new Set(col ? col.slice(0, E) : []); // (the columns whose figure enters something)
  const walls = layer && through ? (() => {
    const by = new Map(); // column -> how many portions its figure enters (`n`), and how many there are (`most`)
    col.forEach((g, i) => { const x = by.get(g) ?? { n: 0, most: 0 }; if (i < E) x.n = Math.max(x.n, layer[i] + 1); x.most = Math.max(x.most, layer[i] + 1); by.set(g, x); });
    if (!col.every((g, i) => i < E || layer[i] >= by.get(g).n)) return null; // (a portion that is not entered stands before one that is)
    if (met && !(met.every((m) => m.some((i) => i < E)) && all.every((_, i) => met.some((m) => m.includes(i))))) return null; // (a figure that enters nothing, or a portion no figure's column holds)
    const [a, ...rest] = [...by.values()];
    return a.n >= 1 && rest.every((x) => x.n === a.n && (x.most === x.n) === (a.most === a.n)) ? { n: a.n, far: a.most === a.n } : null;
  })() : null;
  if (layer && kept?.n >= 1 && kept.far) {
    const out = { through, reached: [], partial: [], beyond: [], inLong: 0, inPartial: 0, walls, unsure: null };
    entered.forEach((e, i) => {
      if (layer[i] < kept.n || e.whole) { out.reached.push(e.l); out.inLong += e.vol; } else { out.partial.push(e.l); out.inPartial += e.v; }
    });
    // (under a figure whose depth reaches nothing of the body nothing is cut, as a kept cut that reaches nothing cuts nothing)
    beyond.forEach((l, i) => { if (has.has(col[E + i]) && layer[E + i] < kept.n) { out.reached.push(l); out.inLong += measureVolume(l); } else out.beyond.push(l); });
    if (out.beyond.length) out.unsure = "further";
    return out;
  }
  const passed = entered.filter((e) => e.whole);
  const ends = u ? passed.map((e) => extentAlong(e.l, u)[1]) : [];
  const reached = [], partial = [];
  let inLong = 0, inPartial = 0;
  for (const e of entered) {
    const poked = !e.whole && passed.length > 0 && (!u || (() => { const lo = extentAlong(e.l, u)[0]; return ends.some((hi) => hi <= lo + 1e-6); })());
    if (poked) { partial.push(e.l); inPartial += e.v; } else { reached.push(e.l); inLong += e.vol; }
  }
  let unsure = null;
  if (layer && kept?.n >= 1) { // (it ended in a gap before another portion when it was judged: made by its depth, and what the count says beside that is said)
    const first = (l) => { const i = all.indexOf(l); return has.has(col[i]) && layer[i] < kept.n; };
    if ([...beyond, ...partial].some(first)) unsure = "fewer";
    else if (!beyond.length && !partial.length && entered.some((e) => !e.whole)) unsure = "closed";
  }
  return { through, reached, partial, beyond, inLong, inPartial, walls, unsure };
}
/** How much of a portion of the body a tool must hold for the tool to enter it (mm3; `throughWay`, `columnsOf`). */
const THROUGH_MET = 1e-7;
/**
 * Which figure's column each of the shapes (portions of the body a cut's long tool would take) stands in: `prisms` are the long prisms of the figures, one each. `col` is a number per shape, the same for
 * shapes under one figure (and under figures that share a shape: they are one column); `met`, for each prism, the shapes it enters. With one figure or none said, all are one column and `met` is null.
 */
function columnsOf(shapes, prisms) {
  if (!prisms || prisms.length < 2) return { col: shapes.map(() => 0), met: null };
  const up = shapes.map((_, i) => i);
  const top = (i) => { while (up[i] !== i) i = up[i]; return i; };
  const sb = shapes.map((s) => bounds(s));
  const met = prisms.map((p) => {
    const pb = bounds(p);
    const own = [];
    shapes.forEach((s, i) => { if ([0, 1, 2].every((k) => pb.min[k] < sb[i].max[k] && pb.max[k] > sb[i].min[k]) && measureVolume(s.clone().intersect(p.clone())) > THROUGH_MET) own.push(i); });
    own.forEach((i) => { up[top(i)] = top(own[0]); });
    return own;
  });
  return { col: shapes.map((_, i) => top(i)), met };
}
/**
 * Which portion along the way `u` each of the shapes is, counted from 0: shapes that stand beside one another along it (what they span along `u` overlaps) are one portion, and a portion begins where all
 * before it have ended. The far wall of a tube is 1, the near one 0.
 */
function layersAlong(shapes, u) {
  const span = shapes.map((s) => extentAlong(s, u));
  const order = span.map((_, i) => i).sort((a, b) => span[a][0] - span[b][0]);
  const out = new Array(shapes.length).fill(0);
  let k = -1, hi = -Infinity;
  for (const i of order) {
    if (span[i][0] >= hi - 1e-6) k++;
    hi = Math.max(hi, span[i][1]);
    out[i] = k;
  }
  return out;
}
/** What is said of a kept cut whose body cannot be told from the one it was judged on (`throughWay`, `unsure`). */
const THROUGH_UNSURE = {
  further: "this cut went through all of the body when it was made; there is another part of the body further along it now, which it does not cut (make the cut deeper, or make a second cut, to go through that part too)",
  closed: "this cut was made through part of the body and ended in a gap before the next part; there is no gap there now, so it goes through all of the body along it (type its depth again to end it inside the body)",
  fewer: "this cut went through more than one part of the body, one after another, when it was made, and ended in a gap before the next; its depth goes through fewer of them now, and the others are not cut through (make the cut deeper, or make a second cut, to go through them too)",
};
/**
 * The tool of one way of a cut that is kept through, and how far from its plane it goes (`reach`, null when the figures' planes do not say). With nothing of the body further along, it is the long tool as it is.
 * With a portion further along that is not the cut's own (the far wall of a tube, of a channel: `w.beyond`, and `w.partial`), it stops in the gap before that portion when there is one along the way the cut
 * goes (a plain prism, the same kind of tool as any cut's); where there is no such gap, it is the long tool with those portions taken out of it. `long()` makes the long tool, `make` a figure's prism; both
 * as the cut's own tool begins. A portion the cut's depth pokes into is the caller's to cut to that depth.
 */
function throughTool(w, figs, long, make, planeOf) {
  const far = [...w.beyond, ...w.partial];
  let reach = null, near = Infinity;
  // the way the cut goes: every figure of this way on one plane, extruded the same way from it
  const way = (() => {
    const pls = figs.map(planeOf);
    if (pls.some((q) => !q)) return null;
    const [o, n] = [pls[0].o, pls[0].n], sg = Math.sign(figs[0].d);
    const same = pls.every((q) => Math.abs(q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] - 1) < 1e-9 && Math.abs((q.o[0] - o[0]) * n[0] + (q.o[1] - o[1]) * n[1] + (q.o[2] - o[2]) * n[2]) < 1e-7);
    return same && sg && figs.every((f) => Math.sign(f.d) === sg) ? { o, u: n.map((v) => v * sg) } : null;
  })();
  if (way) {
    const off = way.o[0] * way.u[0] + way.o[1] * way.u[1] + way.o[2] * way.u[2];
    const along = (l) => extentAlong(l, way.u).map((t) => t - off);
    reach = Math.max(...w.reached.map((l) => along(l)[1]));
    near = Math.min(Infinity, ...far.map((l) => along(l)[0]));
    if (!(reach > 0)) reach = null; // (the planes' numbers do not fit what was cut: nothing is said of how far it goes)
  }
  if (!far.length) return { tool: long(), reach };
  if (way && reach !== null) {
    const deep = Math.max(reach, ...figs.map((f) => Math.abs(f.d)));
    const gap = near - deep;
    if (gap > 1e-4) {
      const to = deep + Math.min(1, gap / 2);
      let tool = null;
      for (const f of figs) { const p = make(f, Math.sign(f.d) * to); tool = tool ? tool.fuse(p) : p; }
      return { tool, reach };
    }
  }
  const rest = far.length === 1 ? far[0] : makeCompound(far);
  return { tool: long().cut(rest.clone()), reach };
}
/**
 * A cut that stays through (`dec_feature_through_cut`, `in_2703`, `in_2704`): "once a breakthrough happens then that cut through geometry would be considered infinite at that point ... so long as it doesn't
 * interact with another portion of the body it didn't cut in that forever direction". `want` says for each way the cut goes (`fwd`: the way its depth points, `back`: the other way of a cut that goes both ways)
 * 1, it is kept through, or 2, judge it; `sides` are the figures of each way with their depths, `make(figure, depth, plain)` their prism (`plain`: begun exactly on the figure's plane, for judging; else as
 * the cut's own tool begins, which is a hair behind the plane when `behindPlane`), `tool` the cut's tool at its own depths.
 * A way that is kept, or that is judged to come out of the far side, is made long enough to pass the body as it is now, and of what that would take only the portions that are the cut's own are taken
 * (`throughWay`, `throughTool`); a portion further along that the cut's depth pokes into is cut to that depth, as it would be by a cut that is not kept, and the step is given a `note` of it.
 * A kept way that reaches nothing of the body now cuts nothing and stays kept. Each way is judged on its own.
 * Returns `through`: the ways that are through (bit 1 `fwd`, bit 2 `back`), `shape` and `tool` when a way was made longer (null: the cut is made as it always was, by the caller), `reach`: how far each such way
 * goes from the plane, and a `note` when the longer cut could not be made and the cut stands at its own depth. `doubt`: which parts of the body the step means is not sure (`THROUGH_UNSURE`).
 * `kept` is, for a way that is kept, what it came out of when it was judged (`throughWay`); `walls` says it back, with what a way judged now comes out of, for the step to keep (`in_2801`).
 */
function throughCut(target, tool, want, sides, make, planeOf, fuzzy, behindPlane = true, kept = null) {
  let bits = (want.fwd === 1 ? 1 : 0) | (want.back === 1 ? 2 : 0);
  let longer = false, poked = false, unsure = null;
  const walls = {};
  const said = () => (walls.fwd || walls.back ? { walls: { ...walls } } : {});
  try {
    const [tb, sb] = [bounds(target), bounds(tool)];
    const span = Math.hypot(...[0, 1, 2].map((i) => Math.max(tb.max[i], sb.max[i]) - Math.min(tb.min[i], sb.min[i]))) + 1; // (further than anything of the body is from anything of the tool)
    const solidOf = (figs, depth, plain) => { let s = null; for (const f of figs) { const p = make(f, depth(f), plain); s = s ? s.fuse(p) : p; } return s; };
    const ways = [];
    const reach = [null, null];
    [["fwd", 1], ["back", 2]].forEach(([key, bit], k) => {
      const figs = sides[key] ?? [];
      if (!figs.length) return;
      const flag = want[key] ?? 0;
      const own = (f) => f.d, far = (f) => f.d + Math.sign(f.d) * span;
      const cutShort = () => solidOf(figs, own, false);
      if (!flag) { ways.push({ tool: cutShort() }); return; }
      // judged with tools that begin on the plane: the hair behind it is body, for a way that points out of the body the cut was drawn on, and is not a thing that way cuts
      const short = solidOf(figs, own, true);
      const long = solidOf(figs, far, true);
      let u = null;
      try { const sg = Math.sign(figs[0].d); u = figs.length === 1 ? wayBetween(short, long) : wayBetween(make(figs[0], sg, true), make(figs[0], 2 * sg, true)); } catch { u = null; }
      const was = flag === 1 && kept?.[key]?.n >= 1 ? kept[key] : null;
      const w = throughWay(target, short, long, u, was, figs.length > 1 ? () => figs.map((f) => make(f, far(f), true)) : null);
      if (flag === 2 && w.through) { bits |= bit; if (w.walls) walls[key] = w.walls; }
      if (was) walls[key] = was;
      if (!(bits & bit) || !w.reached.length) { ways.push({ tool: cutShort() }); return; }
      if (w.unsure) unsure = unsure ?? w.unsure;
      longer = true;
      const made = throughTool(w, figs, () => (behindPlane ? solidOf(figs, far, false) : long.clone()), (f, d) => make(f, d, false), planeOf);
      reach[k] = made.reach;
      if (w.partial.length) { // (a far portion the depth pokes into: cut to the depth, by the cut's own tool beside the longer one)
        poked = true;
        made.tool = made.tool.fuse(cutShort());
        if (reach[k] !== null) reach[k] = Math.max(reach[k], ...figs.map((f) => Math.abs(f.d)));
      }
      ways.push({ tool: made.tool, took: w.inLong + w.inPartial });
    });
    if (!longer) return { through: bits, ...said(), shape: null, tool: null };
    const whole = ways.length === 1 ? ways[0].tool : ways[0].tool.fuse(ways[1].tool);
    const shape = cutChecked(target, whole, fuzzy);
    if (!isValidSolid(shape)) throw new Error("the longer cut is not a valid solid");
    // what was taken is what the portions it reaches held: no less than the larger of the ways, and (when every way was made longer) no more than them all
    const vTarget = measureVolume(target), took = vTarget - measureVolume(shape), each = ways.map((x) => x.took ?? 0);
    const tol = 1e-4 * Math.max(1, ...each) + 1e-5 * Math.abs(vTarget); // (a small cut out of a large body is a difference of two large volumes, each measured only to about 1e-6 of itself on curved faces, so the measuring noise is counted from the body's volume)
    if (took < Math.max(...each) - tol || (ways.every((x) => x.took !== undefined) && took > each.reduce((a, b) => a + b, 0) + tol)) throw new Error("the longer cut took something else than the portions it reaches");
    return { through: bits, ...said(), shape, tool: whole, reach, ...(poked ? { note: "this cut is kept through the part of the body it was made through; further along it ends inside another part of the body, which it cuts only to its own depth (make the cut deeper, or make a second cut, to go through that part too)" } : {}), ...(unsure ? { doubt: THROUGH_UNSURE[unsure] } : {}) };
  } catch {
    return { through: bits, ...said(), shape: null, tool: null, ...(longer ? { note: "this cut is kept through the body, but the longer cut could not be made here, so it is made at its own depth: check that it still goes through" } : {}) };
  }
}
/** A figure pulled out in the open or into the body: cut when it takes material from the bodies it meets, else added (a body of its own when it meets none). `cut` says which. */
function cutOrAdd(target, tool) {
  const t = touching(target, tool);
  const lumps = t ? t.hit : target.solids;
  if (lumps.length && !apartFrom(t ? partMet(target, tool) : target, tool)) { // (a tool apart from the bodies cuts nothing: no trial)
    // several bodies met: the cut is tried on each by a boolean of its own, never on all of them as one compound (as `cutFrom`, `in_2740`). Bodies that lie in one another (a block pulled into a cylinder) are not an
    // argument the kernel's boolean takes soundly as a compound: the trial found no cut, the figure was then joined to that compound, and both bodies were gone with a rod left in their place (`in_2802`).
    // It is a cut when it takes material from any of them; each body cut is said to be that body's (`cameFrom`), and one the tool takes nothing from stands as it is.
    const trial = lumps.length > 1 ? keptBoolean("cutOrAddEach", lumps, tool, () => {
      let cut = false;
      const done = makeCompound(lumps.flatMap((l) => {
        const before = measureVolume(l);
        try {
          const left = l.clone().cut(tool.clone());
          if (Math.abs(measureVolume(left) - before) > 1e-6 * Math.max(1, before)) { cut = true; cameFrom(left, l); return left.solids ?? [left]; }
        } catch { /* this body stands as it is */ }
        return [l];
      }));
      return cut ? { cut: true, done } : { cut: false };
    }) : keptBoolean("cutOrAdd", lumps, tool, () => {
      const part = t ? (t.hit.length === 1 ? t.hit[0] : makeCompound(t.hit)) : target;
      const before = measureVolume(part);
      try {
        const done = part.clone().cut(tool.clone());
        if (Math.abs(measureVolume(done) - before) > 1e-6 * Math.max(1, before)) return { cut: true, done };
      } catch { /* a join instead */ }
      return { cut: false };
    });
    if (trial.cut) return { cut: true, shape: t ? putBack(t.rest, trial.done) : trial.done };
  }
  return { cut: false, ...joined(target, tool) };
}
/** The body and a piece added to it, and what that was: a piece that stands apart is a body of its own (`new`), one that touches it joins it (`add`); said, so that a step that did not say can be made to (`in_436`). */
function joined(target, solid) {
  const before = target.solids?.length ?? 1;
  const shape = fuseInto(target, solid);
  const used = (shape.solids?.length ?? 1) > before ? "new" : "add";
  return { kind: "solid", shape, used };
}

/** A solid whose boundary is the outer solid's shell and, as a void inside it, the inner solid's shell turned inside out. */
function hollowByShells(outer, inner) {
  const oc = getOC();
  const shellOf = (sh) => { const ex = new oc.TopExp_Explorer(sh.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); try { return oc.TopoDS.Shell(ex.Current()); } finally { ex.delete(); } };
  const maker = new oc.BRepBuilderAPI_MakeSolid(shellOf(outer), oc.TopoDS.Shell(shellOf(inner).Oriented(oc.TopAbs_Orientation.TopAbs_REVERSED)));
  const out = cast(maker.Shape());
  maker.delete();
  if (!isValidSolid(out)) throw new Error("the wall could not be made at this thickness");
  return out;
}

/** The part of the face `a` that lies in the face `b` (both in one plane): a compound of faces (the library's intersect is for solids only). */
function commonOfFaces(a, b, keep = false) {
  const oc = getOC();
  const builder = new oc.BRepAlgoAPI_Common();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  try {
    args.Append(a.wrapped); tools.Append(b.wrapped);
    builder.SetArguments(args); builder.SetTools(tools);
    if (keep) builder.SetNonDestructive(true); // (only looking: the shapes given keep the tolerances they have)
    builder.Build();
    return cast(builder.Shape());
  } finally { args.delete(); tools.delete(); builder.delete(); }
}
/** A helix about the axis through `centre` along `dir`, starting at `radius` from it in the direction `xDir`: `pitch` mm a turn, `height` mm long (the library's own helix always starts in a direction it picks). */
function helix(pitch, height, radius, centre, dir, xDir, left) {
  const oc = getOC();
  const turns = height / pitch;
  const line = new oc.Geom2d_Line(new oc.gp_Pnt2d(0, 0), new oc.gp_Dir2d(left ? -2 * Math.PI : 2 * Math.PI, pitch));
  const from = line.Value(0);
  const to = line.Value(turns * Math.sqrt((2 * Math.PI) ** 2 + pitch ** 2));
  const seg = new oc.GC_MakeSegment2d(from, to);
  const surface = new oc.Geom_CylindricalSurface(makeAx3(centre, dir, xDir), radius);
  const edge = new oc.BRepBuilderAPI_MakeEdge(seg.Value(), surface).Edge();
  const wire = new oc.BRepBuilderAPI_MakeWire(edge).Wire();
  oc.BRepLib.BuildCurves3d(wire);
  return new Wire(wire);
}

/** The solid thickened by `th` (inward when positive) with the faces `open` removed; the faces' offsets meet at sharp corners (`in_394`). */
function thickSolid(t, open, th, join = "Intersection", inter = false) {
  const oc = getOC();
  const list = new oc.NCollection_List_TopoDS_Shape();
  for (const f of open) list.Append(f.wrapped);
  const builder = new oc.BRepOffsetAPI_MakeThickSolid();
  try {
    builder.MakeThickSolidByJoin(t.wrapped, list, -th, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, inter, false, oc.GeomAbs_JoinType[`GeomAbs_${join}`], false);
    const made = cast(builder.Shape());
    recordLineage(builder, t); // (which face of the body each face of the wall came from, for the names: `q_kernel_history_names`)
    return made;
  } finally {
    builder.delete();
    list.delete();
  }
}
/**
 * The wall's offset solid: by the way whose corners are sharp, and where the kernel cannot make that (a body with rounds and pockets comes back as a sliver of no volume, or "this shape has no type") by the other ways it has
 * (rounded corners, the intersection of the offset faces checked): the first that is a solid of the right size is the one. An inward offset stands inside the body's box and is not narrower than the box less a wall each side.
 */
const WALL_THIN = "the wall could not be made at this thickness: the body is thinner than twice the wall somewhere, or the kernel cannot offset its shape";
const failedWalls = new Set();
/** A long text as a short one (two 32-bit hashes and its length). */
export function textHash(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${text.length}`;
}
/** Where a body's edges and those of its open faces are: what tells one body from another with the same volume and areas (a hole moved, a mirrored part). */
function bodyPrint(t, open) {
  const places = (es) => es.map((e) => { const q = e.startPoint, m = e.pointAt(0.5); const text = [q.x, q.y, q.z, m.x, m.y, m.z].map((x) => Math.round(x * 1e3)).join(","); q.delete?.(); m.delete?.(); return text; }).sort().join(";");
  return textHash([places(edgesOf(t)), ...open.map((f) => places(edgesOf(f))).sort(), ...facesOf(t).map((f) => Math.round(faceArea(f) * 100)).sort((x, y) => x - y)].join("|"));
}
function thickSolidChecked(t, open, th) {
  const tb = bounds(t);
  const fits = (o) => {
    if (!isValidSolid(o) || !(Math.abs(measureVolume(o)) > 1e-9)) return false;
    if (th <= 0) return true;
    if (Math.abs(measureVolume(o)) >= measureVolume(t) * (1 - 1e-6)) return false; // (an inward wall that took nothing away: the body back whole, `in_2321`)
    const ob = bounds(o);
    return [0, 1, 2].every((i) => ob.min[i] >= tb.min[i] - 1e-3 && ob.max[i] <= tb.max[i] + 1e-3 && ob.max[i] - ob.min[i] >= tb.max[i] - tb.min[i] - 2 * th - 1e-3 - (open.length ? th : 0));
  };
  // the way that made the wall last time for this body is tried first (`orderWays`); each way is still checked by `fits`, so a way that stops working falls through to the rest
  const shapeKey = `shell|${open.length}|${th > 0}|${Math.round(measureVolume(t) * 100)}`; // (this body: a failed first way costs seconds on a body with rounds and pockets, so the way that worked for it goes first in every answer, `dec_hollow_ways_first`)
  const ways = [["Intersection", false], ["Arc", true], ["Intersection", true], ["Arc", false]];
  // an inward wall that failed for this body, thickness and open faces fails the same way again: said at once (the five tries cost about 17 s on the owner's `model_65` with its rounds made last, and every recompile asked again, `in_2938`)
  const failKey = `${shapeKey}|${th}|${open.map((f) => Math.round(faceArea(f) * 100)).sort().join(",")}`;
  if (th > 0 && failedWalls.has(failKey)) throw new Error(WALL_THIN);
  // A way kept from an earlier session is for this very hollow (the body's edges and face areas, the thickness, the open faces) and is tried first only when this session has learned none
  const keptKey = `${failKey}|${bodyPrint(t, open)}`;
  const order = orderWays(shapeKey, ways, keptKey);
  let plain = order === ways; // (tried in the usual order, and every way before failed for good: the one that works is what a fresh start finds, and only that is kept across reloads)
  let first; // (what the first way made, though it did not fit)
  for (const way of order) {
    const [join, inter] = way;
    try { const o = thickSolid(t, open, th, join, inter); if (way === ways[0]) first = o; if (fits(o)) { learnWay(shapeKey, way); if (plain && way !== ways[0]) keepWay(keptKey, way); return o; } } catch (e) { if (!lasting(e)) plain = false; /* the next way */ }
  }
  let last = null;
  // (an inward wall: the first way's answer, not made again, which costs a second or more; a kernel exception on it is said below, in words)
  if (th > 0) last = first ?? null;
  else last = thickSolid(t, open, th);
  // an inward wall that none of the ways could make as a valid solid that took something away: the body is thinner than twice the wall somewhere (the offset faces cross) or the kernel cannot offset its shape. Said, not passed on as the body unchanged or as "an invalid solid" (`dec_hollow`, `in_2321`)
  if (th > 0 && (!last || !isValidSolid(last) || Math.abs(measureVolume(last)) >= measureVolume(t) * (1 - 1e-6))) {
    failedWalls.add(failKey); if (failedWalls.size > 200) failedWalls.delete(failedWalls.values().next().value);
    throw new Error(WALL_THIN);
  }
  return last;
}
/** Whether the answer being made is a rough one for a picture while a size is dragged (set by `compile`). */
let quickNow = false;
let roughRevolve = false;
/** The way that last worked, by the kind of work (`orderWays`, `learnWay`): kept in every answer and tried first in the next. */
const wonWays = new Map();
/** The ways kept across reloads (`platform/way-store.ts`), each for one exact piece of work, so that a reload finds the same shape as a fresh start, only sooner. */
const keptWays = new Map();
let newWays = [];
export function seedWays(entries) { for (const [key, way] of entries) if (keptWays.size < 200) keptWays.set(key, way); }
/** The ways found since this was last asked: what the thread writes down. */
export function takeNewWays() { const found = newWays; newWays = []; return found; }
function keepWay(key, way) {
  const text = JSON.stringify(way);
  if (keptWays.get(key) === text) return;
  keptWays.set(key, text); newWays.push([key, text]);
  if (keptWays.size > 200) keptWays.delete(keptWays.keys().next().value);
}
/** `ways` in the order to try them: the way that last worked for this body (else the one kept for this exact work) goes first and the rest follow in their own order (none is left out). `ways` itself when nothing is known. */
function orderWays(key, ways, exact) {
  const won = wonWays.get(key) ?? keptWays.get(exact);
  if (won === undefined) return ways;
  const first = ways.find((w) => JSON.stringify(w) === won);
  return first ? [first, ...ways.filter((w) => w !== first)] : ways;
}
function learnWay(key, way) {
  wonWays.delete(key); wonWays.set(key, JSON.stringify(way));
  if (wonWays.size > 200) wonWays.delete(wonWays.keys().next().value);
}

/** The value at x of the curve through the points [x, y] that goes through them all and does not overshoot between them (a monotone cubic: Fritsch and Carlson); beyond the first and last it goes on in a straight line. */
function pchip(points, x) {
  const n = points.length;
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  if (x <= xs[0]) return ys[0] + ((ys[1] - ys[0]) / (xs[1] - xs[0])) * (x - xs[0]);
  if (x >= xs[n - 1]) return ys[n - 1] + ((ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2])) * (x - xs[n - 1]);
  const h = xs.slice(1).map((v, i) => v - xs[i]);
  const d = h.map((hh, i) => (ys[i + 1] - ys[i]) / hh);
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  let i = 0;
  while (i < n - 2 && x > xs[i + 1]) i++;
  const s = (x - xs[i]) / h[i];
  return (2 * s ** 3 - 3 * s ** 2 + 1) * ys[i] + (s ** 3 - 2 * s ** 2 + s) * h[i] * m[i] + (-2 * s ** 3 + 3 * s ** 2) * ys[i + 1] + (s ** 3 - s ** 2) * h[i] * m[i + 1];
}

/**
 * A fillet whose size goes through several sizes along the edge (`in_410`): the library's own fillet has a start and an end radius, the kernel has a radius law, made here from points (the place along the edge,
 * from 0 at its start to 1 at its other end, and the size there) for every edge in `set`.
 */
function lawFillet(t, set, points) {
  const oc = getOC();
  const maker = new oc.BRepFilletAPI_MakeFillet(t.wrapped, oc.ChFi3d_FilletShape.ChFi3d_Rational);
  const arrays = [];
  try {
    for (const e of edgesOf(t).filter((x) => set.has(x.hashCode))) {
      const arr = new oc.NCollection_Array1_gp_Pnt2d(1, points.length);
      arrays.push(arr);
      points.forEach((p, i) => { const q = new oc.gp_Pnt2d(p[0], p[1]); arr.SetValue(i + 1, q); q.delete(); });
      maker.Add(arr, e.wrapped);
    }
    if (!arrays.length) throw new Error("no edge");
    return cast(maker.Shape());
  } finally {
    for (const a of arrays) a.delete();
    maker.delete();
  }
}

/**
 * A fillet or chamfer of straight edges between two flat faces made as a **region** (`in_405`, `dec_edits_saturate` B): the corner is the area between the two face lines and the rounding (the rolling circle, or the
 * bevel), made as a prism along the edge and cut from the body where the edge is convex, or added where it is concave. There is no size at which it fails: where the rounding would no longer touch the faces next to the
 * edge tangentially (they are narrower than the size) it simply crosses them. Every region is made from the body as it was, then all are applied. Null if an edge is not straight between two flat faces.
 */
/**
 * A selection that mixes edges a region can make (straight between flat faces, rims) with edges it cannot (`in_409`): the regions are made from the body as it is and the kernel rounds the others on the result, or
 * the other way about, whichever works. Null if the selection is not mixed, or neither order works.
 */
function mixedRound(t, set, list, size, mode, stations) {
  const byEdge = new Map();
  for (const f of facesOf(t)) for (const e of edgesOf(f)) byEdge.set(e.hashCode, [...(byEdge.get(e.hashCode) ?? []), f]);
  const regionable = (e) => { const fs = byEdge.get(e.hashCode) ?? []; return (e.geomType === "LINE" && fs.length === 2 && fs.every((f) => f.geomType === "PLANE")) || !!rimFaces(e, fs); };
  const [R, K] = [[], []];
  for (const e of edgesOf(t).filter((x) => set.has(x.hashCode))) (regionable(e) ? R : K).push(e.hashCode);
  if (!R.length || !K.length) return null;
  const refOf = new Map();
  for (const r of list) { const h = resolveEdges(t, [r]); if (h && h.size === 1) refOf.set([...h][0], r); }
  const [Rrefs, Krefs] = [R.map((h) => refOf.get(h)), K.map((h) => refOf.get(h))];
  if (Rrefs.some((r) => !r) || Krefs.some((r) => !r)) return null;
  const kernelRound = (body, refs) => {
    const s2 = resolveEdges(body, refs);
    if (!s2 || s2.size !== refs.length) return null;
    try {
      const pick = (ef) => ef.when(({ element }) => s2.has(element.hashCode));
      if (stations && mode === "chamfer") return null; // (the kernel has no chamfer that changes along its edge)
      const made = mode === "chamfer" ? body.chamfer(size, pick) : stations && stations.length > 2 ? lawFillet(body, s2, stations) : body.fillet(stations ? [stations[0][1], stations[1][1]] : size, pick);
      return isValidSolid(made) && Math.abs(measureVolume(made) - measureVolume(body)) > 1e-9 * measureVolume(body) ? made : null;
    } catch { return null; }
  };
  const regions = (body, refs) => { const s2 = resolveEdges(body, refs); if (!s2 || s2.size !== refs.length) return null; const r = regionRound(body, s2, size, mode, stations); return r && r !== "empty" ? r : null; };
  const first = regions(t, Rrefs);
  const a = first ? kernelRound(first, Krefs) : null;
  if (a) return a;
  const second = kernelRound(t, Krefs);
  return second ? regions(second, Rrefs) : null;
}

/** Every edge of `set` made by `curvedRegion` from the body as it was, all cut or added; null if any cannot be. */
/** mm within which the sections of a round made as a region (`curvedRegion`) are the same size. */
const SECTIONS_ALIKE = 1e-9;
/** MB of the kernel's memory that making a round as a region (`approximateRound`) may use up: a tool of an edge of the gear took 65 MB and not a byte of it came back, so its 30 edges took the 4096 MB the kernel has, in four minutes, and then the thread's own restart (in the page) or an opaque kernel error (the node tests) ended it. */
const APPROXIMATE_GROWTH_MB = 1500;
/**
 * Where two rounded edges meet at a corner (the corner patch of the region round, `in_3157`): each tool ends on the plane across its own edge, so the two overlap on one side of the corner and leave a gap on the other,
 * and the boolean at the touching end faces is fragile: the tooth corners of the gear came out as spikes and shards. Both tools are instead cut by the plane that halves the angle between the two edges there (a mitre), so they
 * meet along it exactly. Returns [start, end], each `{ V, n }` (n pointing out of the piece, the tool keeps the side behind it) or null: the end is free or the edge is closed (the flat cut across the edge stands), more
 * than one other rounded edge meets there, or the two run on tangent to each other (the plane across the edge is the mitre already).
 */
function mitreEnds(t, e, set) {
  const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-6;
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
  if (near(e.startPoint, e.endPoint)) return null;
  const leaving = (edge, atStart) => { const [p, q] = atStart ? [edge.startPoint, edge.pointAt(0.02)] : [edge.endPoint, edge.pointAt(0.98)]; return unit([q.x - p.x, q.y - p.y, q.z - p.z]); };
  const all = edgesOf(t).filter((x) => x.hashCode !== e.hashCode && set.has(x.hashCode));
  const ends = [true, false].map((atStart) => {
    const V = atStart ? e.startPoint : e.endPoint;
    const others = all.filter((x) => near(x.startPoint, V) || near(x.endPoint, V));
    if (others.length !== 1) return null;
    const x = others[0];
    if (near(x.startPoint, x.endPoint)) return null;
    const into = leaving(e, atStart);
    const tB = leaving(x, near(x.startPoint, V));
    if (!into || !tB) return null;
    const out = into.map((c) => -c);
    const n = unit([out[0] + tB[0], out[1] + tB[1], out[2] + tB[2]]);
    if (!n) return null;
    const c = n[0] * out[0] + n[1] * out[1] + n[2] * out[2];
    if (c > Math.cos((MITRE_TANGENT_DEGREES * Math.PI) / 180) || c < MITRE_LEAST_COSINE) return null;
    return { V, n, out, cos: c };
  });
  return ends.some((x) => x) ? ends : null;
}
/** Under this angle (degrees) between two rounded edges that meet, they are tangent: the plane across the edge is the mitre already. */
const MITRE_TANGENT_DEGREES = 0.5;
/** A mitre plane this nearly along the edge (cosine of the angle to the edge's direction) is not used: the tool would have to be extended a very long way (the corner is a hairpin). */
const MITRE_LEAST_COSINE = 0.2;
/** How far past its end a tool is extended before the mitre cuts it, in times the tool's reach and the tangent of the mitre's slope (some room over the exact need). */
const MITRE_ROOM = 1.5;

function approximateRound(t, set, size, mode, stations, info = {}) {
  const heapAtStart = heapMegabytes();
  const byEdge = new Map();
  for (const f of facesOf(t)) for (const e of edgesOf(f)) byEdge.set(e.hashCode, [...(byEdge.get(e.hashCode) ?? []), { f, rev: e.wrapped.Orientation() === getOC().TopAbs_Orientation.TopAbs_REVERSED }]); // (the edge as the face's own outline has it: forward or reversed)
  // a round limited to the width of a flat face ends where the flat ends, at the edge of the next face, and the kernel's boolean takes that badly: a tool that ends exactly there came back invalid (model_92: 1 and 1-1e-4 invalid, 1-1e-5 valid),
  // one that stops a hair short leaves a strip of the face, a ring about 2e-5 wide. A tool that goes a little past (0.2 per cent of the width, about 3 micrometres) took the whole flat in the tries made and left only a speck of it (a lens
  // 4 mm long and under a micrometre thick, `in_2520`), and it was valid on the first try; the others are for when it is not, each costing a boolean (a second or two)
  for (const scale of [1.002, 1.004, 1.009, 1, 1 - 1e-5, 1 - 1e-4]) {
    // the tools are made and used one at a time, so that each can be let go once it has been cut or added: all thirty of the gear's edges held together came to 2 GB of the kernel's 4 GB (65 MB for a tool); the answers are the same, as no tool depends on the body the ones before it made
    let limited = false, any = false, made = t, broken = false;
    for (const e of edgesOf(t).filter((x) => set.has(x.hashCode))) {
      let r = null;
      const here = byEdge.get(e.hashCode) ?? [];
      try { r = curvedRegion(t, e, here.map((x) => x.f), here.map((x) => x.rev), size, mode, stations, scale, mitreEnds(t, e, set)); } catch { r = null; }
      if (!r) return null;
      if (heapMegabytes() > heapAtStart + APPROXIMATE_GROWTH_MB) return null; // (the tools use the kernel's memory for good: past this the round is not made, before it takes all of what the model's other steps and the thread's restart need)
      any = true;
      if (r.limited) limited = true;
      if (!broken) {
        try { made = r.convex ? made.cut(r.tool) : made.fuse(r.tool); } catch { broken = true; made = t; /* (the next scale: the tools that are left are still made, to know whether any cannot be and whether any was limited, as before) */ }
      }
    }
    if (!any) return null;
    if (!broken) {
      try {
        if (isValidSolid(made) && measureVolume(made) > 1e-6 && Math.abs(measureVolume(made) - measureVolume(t)) > 1e-9 * measureVolume(t) && volumesAgree(made)) { // (the last: a body that passes the other two with a face that meshes badly is not shown)
          if (limited) info.limited = true; return made; }
      } catch { /* (the next scale) */ }
    }
    if (!limited) return null; // (nothing was limited: another scale would give the same tools)
  }
  return null;
}

/**
 * The region of a **rim** (`in_406`, `dec_edits_saturate` B): the circle where a flat face meets a round wall about an axis at right angles to it, revolved. The corner area between the two faces and the rounding
 * (the rolling circle, or the bevel) is drawn in the half plane through the axis (radius across, height along) and turned once round. A rim saturates at the largest size the faces beside it allow (the wall's height; the
 * flat face's width, which for the end of a post is its radius: past that the round is a dome and no more), since a region crossing the axis or going past the foot of a post would cut into what is not the corner.
 * Returns null for anything that is not such a rim.
 */
/**
 * A fillet or chamfer of **any edge between two faces**, made as a region approximately (`in_411`): sections across the edge at places along it, each drawn as the corner profile (the two faces taken as the planes
 * tangent to them there, the rolling circle or the bevel between them) in the plane across the edge, and between each two sections a ruled piece; the pieces are joined and cut from the body (a convex edge) or added to it
 * (a concave one). It is exact where the faces are planes along the edge and near it where they curve slowly across the size; it is the last thing tried, for an edge the kernel cannot round, a rim a region cannot make
 * and an edge between faces that are not flat and not a round wall (a cone, a sphere, a torus, a free surface). A closed edge is made in two halves. Null if it cannot be made.
 */
function curvedRegion(t, e, fs, revs, size, mode, stations, scale = 1, ends = null) {
  if (fs.length !== 2) return null;
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
  const closed = Math.hypot(e.startPoint.x - e.endPoint.x, e.startPoint.y - e.endPoint.y, e.startPoint.z - e.endPoint.z) < 1e-6;
  const N = 24;
  // the frame across the edge at a place along it: the directions along the two faces away from the edge, from the faces' own normals there
  const frameAt = (u) => {
    const P = e.pointAt(u);
    const T = unit([e.tangentAt(u).x, e.tangentAt(u).y, e.tangentAt(u).z]);
    if (!T) return null;
    const norm = fs.map((f) => { const n = f.normalAt(P); return unit([n.x, n.y, n.z]); });
    if (norm.some((n) => !n)) return null;
    // into each face from the edge: to the left of the way the face's own outline runs along the edge, seen from outside (so no guess is made from where the face's middle is)
    const a = fs.map((f, i) => unit(cross3(norm[i], revs[i] ? [-T[0], -T[1], -T[2]] : T)));
    if (a.some((d) => !d)) return null;
    const cosA = Math.max(-1, Math.min(1, dotp(a[0], a[1])));
    const alpha = Math.acos(cosA);
    if (alpha < 1e-3 || alpha > Math.PI - 1e-3) return null;
    const ey = unit([a[1][0] - a[0][0] * cosA, a[1][1] - a[0][1] * cosA, a[1][2] - a[0][2] * cosA]);
    return { P, a, alpha, cosA, ex: a[0], ey, normal: cross3(a[0], ey), convex: dotp(norm[0], a[1]) < 0 };
  };
  const info = { limited: false };
  // how far a flat face runs from the edge at P in the direction d (in the face, away from the edge) to the next edge of its outline: Infinity for a face that is not flat or when the outline is not met. The outline is walked in steps (a change of
  // side of the line through P along d), the place where it changes found by halving on the edge itself, so a round outline gives its width, not the width to a chord
  const outlinePoints = new Map();
  const flatWidth = (f, P, d) => {
    if (f.geomType !== "PLANE") return Infinity;
    const nf = f.normalAt(P);
    const m = unit(cross3([nf.x, nf.y, nf.z], d));
    if (!m) return Infinity;
    const gq = (q) => [dotp(m, [q.x - P.x, q.y - P.y, q.z - P.z]), dotp(d, [q.x - P.x, q.y - P.y, q.z - P.z])];
    const g = (x, u) => gq(x.pointAt(u));
    let best = Infinity;
    for (const x of edgesOf(f)) {
      const hc = x.hashCode;
      if (hc === e.hashCode) continue;
      const n = 96;
      // (the places along the edge do not depend on where it is asked from: each of the 97 is found once for the edge, not at every one of the 25 sections, where each took kernel memory for good: 100 MB for an edge of the gear)
      let at = outlinePoints.get(hc);
      if (!at) { at = []; for (let k = 0; k <= n; k++) { const q = x.pointAt(k / n); at.push({ x: q.x, y: q.y, z: q.z }); } outlinePoints.set(hc, at); }
      // (the 97 are looked at as plain numbers, in the order and with the arithmetic `gq` has: 9 million of them for one round of the gear, each with arrays made, took 20 of its 50 seconds)
      const [m0, m1, m2, Px, Py, Pz] = [m[0], m[1], m[2], P.x, P.y, P.z];
      let prev = m0 * (at[0].x - Px) + m1 * (at[0].y - Py) + m2 * (at[0].z - Pz);
      for (let k = 1; k <= n; k++) {
        const cur = m0 * (at[k].x - Px) + m1 * (at[k].y - Py) + m2 * (at[k].z - Pz);
        if (prev * cur <= 0 && (Math.abs(prev) > 1e-9 || Math.abs(cur) > 1e-9)) {
          let [lo, hi, glo] = [(k - 1) / n, k / n, prev];
          for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; const gm = g(x, mid)[0]; if (glo * gm <= 0) hi = mid; else { lo = mid; glo = gm; } }
          const s = g(x, (lo + hi) / 2)[1];
          if (s > 1e-6 && s < best) best = s;
        }
        prev = cur;
      }
    }
    return best;
  };
  const dims = []; // (the reach and the radius of each section made, in the order made: whether the sections are all alike)
  const section = (fr, sz, record = true) => {
    let reach = mode === "chamfer" ? sz : sz / Math.tan(fr.alpha / 2);
    let radius = sz;
    // a flat face is only so wide where the round runs on it (`in_2513`): the round is limited to that width, so its tool does not go on past the flat into what is beside it (the rim of a round made before it) and leave a sliver of the face behind
    const width = Math.min(...fs.map((f, i) => flatWidth(f, fr.P, fr.a[i])));
    if (reach > width + 1e-9) { reach = width * scale; radius = mode === "chamfer" ? sz : reach * Math.tan(fr.alpha / 2); info.limited = true; }
    if (!fr.convex) {
      // added material past the end of the faces would stand out as a wing: no further than the faces go from the edge here (taken from the corners of each face)
      const far = fs.map((f, i) => { let m = 0; for (const p of faceVertices(f)) m = Math.max(m, dotp(fr.a[i], [p.x - fr.P.x, p.y - fr.P.y, p.z - fr.P.z])); return m; });
      const limit = Math.min(...far.map((x) => (x > 1e-9 ? x : Infinity)));
      if (reach > limit) { reach = limit; radius = mode === "chamfer" ? sz : limit * Math.tan(fr.alpha / 2); }
    }
    if (!(reach > 1e-6)) return null;
    if (record) dims.push([reach, radius]);
    const [t1, t2] = [[reach, 0], [reach * fr.cosA, reach * Math.sin(fr.alpha)]];
    const eps = 1e-4;
    const [o1, o2] = [[0, -1], [-Math.sin(fr.alpha), fr.cosA]];
    const k = eps / (1 + o1[0] * o2[0] + o1[1] * o2[1]);
    let outline = draw([k * (o1[0] + o2[0]), k * (o1[1] + o2[1])]).lineTo([t1[0] + eps * o1[0], t1[1] + eps * o1[1]]).lineTo(t1);
    if (mode === "chamfer") outline = outline.lineTo(t2);
    else { const m = radius / Math.sin(fr.alpha / 2) - radius; outline = outline.threePointsArcTo(t2, [m * Math.cos(fr.alpha / 2), m * Math.sin(fr.alpha / 2)]); }
    return outline.lineTo([t2[0] + eps * o2[0], t2[1] + eps * o2[1]]).close().sketchOnPlane(new Plane([fr.P.x, fr.P.y, fr.P.z], fr.ex, fr.normal));
  };
  const sizeAt = (u) => (stations ? Math.max(1e-3, pchip(stations, u)) : size);
  const halves = closed ? [[0, 0.5], [0.5, 1]] : [[0, 1]];
  let ring = null;
  let convex = null;
  for (const [lo, hi] of halves) {
    const us = Array.from({ length: N / halves.length + 1 }, (_, k) => lo + ((hi - lo) * k) / (N / halves.length));
    const frames = us.map(frameAt);
    if (frames.some((f) => !f)) return null;
    if (convex === null) convex = frames[0].convex;
    if (frames.some((f) => f.convex !== convex)) return null; // (an edge that is convex in one place and concave in another is not made this way)
    // one smooth loft through all the sections of the half (a ruled piece between each two, joined, was slow and left the bends short)
    const sections = frames.map((fr, i) => section(fr, sizeAt(us[i])));
    if (sections.some((s) => !s)) return null;
    // a straight edge between two flat faces, with sections that are all the same size, is a prism: the smooth loft through its 25 sections is the same shape as the one between the first and the last, and costs a surface of a high degree (65 MB of the kernel's memory and 8 s in a boolean, on each edge of the gear)
    const alike = dims.length === sections.length && dims.every((d) => Math.abs(d[0] - dims[0][0]) < SECTIONS_ALIKE && Math.abs(d[1] - dims[0][1]) < SECTIONS_ALIKE);
    const prism = e.geomType === "LINE" && !stations && alike && fs.every((f) => f.geomType === "PLANE");
    const piece = prism ? sections[0].loftWith(sections[sections.length - 1], { ruled: true }) : sections[0].loftWith(sections.slice(1), { ruled: false });
    ring = ring ? ring.fuse(piece) : piece;
  }
  if (ring && ends && !closed) {
    // the corner patch (`mitreEnds`): at an end shared with another rounded edge the tool goes on a little past its end, straight on, and is cut by the plane that halves the corner
    const reachMax = Math.max(...dims.map((d) => d[0]));
    const frameEnds = [frameAt(0), frameAt(1)];
    const grown = [];
    ends.forEach((end, i) => {
      if (!end || !frameEnds[i]) return;
      const sec = section(frameEnds[i], sizeAt(i), false);
      if (!sec) return;
      const slope = Math.sqrt(Math.max(0, 1 - end.cos * end.cos)) / end.cos;
      const dir = frameEnds[i].normal;
      const sign = dotp(dir, end.out) >= 0 ? 1 : -1;
      grown.push({ end, piece: sec.extrude(MITRE_ROOM * reachMax * (slope + 0.2), { extrusionDirection: dir.map((x) => x * sign) }) });
    });
    if (grown.length) {
      for (const g of grown) ring = ring.fuse(g.piece);
      const bb = bounds(ring);
      const big = 2 * Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) + 10;
      for (const g of grown) ring = ring.intersect(slabSolid([g.end.V.x, g.end.V.y, g.end.V.z], g.end.n, -big, 1e-3, big));
    }
  }
  return ring ? { tool: ring, convex, limited: info.limited } : null;
}

function rimFaces(e, fs) {
  if (e.geomType !== "CIRCLE" || fs.length !== 2) return null;
  const plane = fs.find((f) => f.geomType === "PLANE");
  const wall = fs.find((f) => /^CYLINDR/.test(f.geomType)); // (the library names it CYLINDRE)
  if (!plane || !wall) return null;
  let ci;
  try { ci = e._geomAdaptor().Circle(); } catch { return null; }
  const [L, D] = [ci.Location(), ci.Axis().Direction()];
  const C = [L.X(), L.Y(), L.Z()];
  const ax = [D.X(), D.Y(), D.Z()];
  const R = ci.Radius();
  const pn = plane.normalAt();
  const n = [pn.x, pn.y, pn.z];
  const nl = Math.hypot(...n);
  if (Math.abs(n[0] * ax[0] + n[1] * ax[1] + n[2] * ax[2]) / nl < 1 - 1e-6) return null; // (the flat face is not across the axis: a cone, or a slanted cut)
  return { plane, wall, C, ax, R, n };
}
/**
 * Where a round of a piece of a rim ends (`in_655`): at each end of the arc, the plane the tool is cut by. Where the next piece of the chain is rounded too (a rim that the kernel splits where two arcs of a sweep meet,
 * or two tangent arcs) both tools are cut by the plane that halves the angle between the pieces there (a mitre), so they meet and nothing is left standing between them; where the end is free it is cut by the plane of
 * the one flat face that closes the edge there (the end of a sweep, a cap), as the round of a straight edge is, not by the plane across the arc, which is another plane where the face is not square to the edge.
 * Returns [start, end], each `{ V, n }` (n pointing out of the piece, the tool keeps the side it is behind) or null for the flat cut across the arc.
 */
function rimEnds(t, e, set, faces, byEdge) {
  const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-6;
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
  const leaving = (edge, atStart) => { // the way the edge runs away from one of its ends, along the edge
    const [p, q] = atStart ? [edge.startPoint, edge.pointAt(0.02)] : [edge.endPoint, edge.pointAt(0.98)];
    return unit([q.x - p.x, q.y - p.y, q.z - p.z]);
  };
  const fsHere = new Set((byEdge.get(e.hashCode) ?? []).map((f) => f.hashCode));
  return [true, false].map((atStart) => {
    const V = atStart ? e.startPoint : e.endPoint;
    const others = edgesOf(t).filter((x) => x.hashCode !== e.hashCode && set.has(x.hashCode) && (near(x.startPoint, V) || near(x.endPoint, V)));
    if (others.length === 1) {
      const x = others[0];
      if (!rimFaces(x, byEdge.get(x.hashCode) ?? [])) return null; // (the next piece is not a rim: a straight side of the outline is cut by its own planes, and this end keeps the flat cut across the arc)
      const into = leaving(e, atStart); // (along the arc, away from this end: the way out of the piece is the other way)
      const tB = leaving(x, near(x.startPoint, V));
      if (!into || !tB) return null;
      const out = into.map((c) => -c);
      const n = unit([out[0] + tB[0], out[1] + tB[1], out[2] + tB[2]]);
      if (n && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > Math.cos(0.5 * Math.PI / 180)) return null; // (tangent pieces: the mitre is the plane across the arc already, the flat cut stands)
      return n ? { V, n } : null;
    }
    if (others.length) return null;
    const third = faces.filter((f) => !fsHere.has(f.hashCode) && faceVertices(f).some((p) => near(p, V)));
    if (third.length !== 1 || third[0].geomType !== "PLANE") return null;
    const nn = third[0].normalAt();
    const n = unit([nn.x, nn.y, nn.z]);
    const into = leaving(e, atStart);
    if (n && into && -(n[0] * into[0] + n[1] * into[1] + n[2] * into[2]) > Math.cos(0.5 * Math.PI / 180)) return null; // (a face square to the arc: it is the plane across it already)
    return { V, n };
  });
}
function rimTool(e, fs, size, mode, stations, whole = false, ends = null) {
  const rf = rimFaces(e, fs);
  if (!rf) return null;
  const { plane, wall, C, ax, R, n } = rf;
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const A = e.startPoint;
  const radial = [(A.x - C[0]) / R, (A.y - C[1]) / R, (A.z - C[2]) / R];
  const wn = wall.normalAt(A);
  const signW = dotp([wn.x, wn.y, wn.z], radial) >= 0 ? 1 : -1; // the wall faces out of the axis (a post) or towards it (a hole)
  const wc = wall.center;
  const along = dotp([wc.x - C[0], wc.y - C[1], wc.z - C[2]], ax);
  if (Math.abs(along) < 1e-9) return null;
  const sW = along > 0 ? 1 : -1; // the wall runs from the rim along +axis or -axis
  const convex = dotp([wc.x - C[0], wc.y - C[1], wc.z - C[2]], n) < 0; // the wall is on the body's side of the flat face: the rim is a corner of the body (the end of a post or a hole); else it is the foot of one
  const sRho = convex ? -signW : signW; // the flat face runs from the rim away from the axis (+1) or towards it (-1)
  // how far each face reaches from the rim
  let wallH = 0;
  for (const p of faceVertices(wall)) wallH = Math.max(wallH, Math.abs(dotp([p.x - C[0], p.y - C[1], p.z - C[2]], ax)));
  if (wallH < 1e-9) wallH = Infinity; // (a wall with no other edge in view: a closed round: no limit)
  let planeW = stations ? R * 0.99 : R; // (a size that changes round the rim stops a hair short of the axis: pieces that all meet on the axis cannot be cut)
  if (sRho > 0) { planeW = 0; for (const p of faceVertices(plane)) { const v = [p.x - C[0], p.y - C[1], p.z - C[2]]; const h = dotp(v, ax); planeW = Math.max(planeW, Math.hypot(v[0] - ax[0] * h, v[1] - ax[1] * h, v[2] - ax[2] * h) - R); } if (planeW < 1e-9) planeW = Infinity; }
  const outlineFor = (sz) => {
    // a concave round (an inside corner that is filled) at a tip of radius R smaller than the size, the flat face running toward the axis (the tip of a pocket): the kernel's surface is the profile of the round turned
    // through the axis, which is the profile clipped at the axis (the union of the turned profile and of its mirror image across the axis lies in the circle): the region is made so, and joins the kernel's round
    // where it takes over (`in_511`). A convex tip keeps the app's own rule, a dome at the tip's radius.
    if (!convex && sRho < 0 && !stations && sz > R + 1e-9 && Math.min(sz, wallH) > R + 1e-9) {
      const r = Math.min(sz, wallH);
      const h = Math.sqrt(Math.max(0, r * r - (r - R) * (r - R)));
      const d0 = r - h; // (the depth below the flat face at which the arc crosses the axis)
      let outline = draw([R, 0]).lineTo([0, 0]).lineTo([0, sW * d0]);
      if (mode === "chamfer") outline = outline.lineTo([R, sW * r]);
      else {
        const a0 = Math.atan2(-sW * h, r - R); // (the angle of the start of the arc about the centre of the rolling circle, at (R - r, sW r); the arc ends at angle 0, on the wall)
        const am = a0 / 2;
        outline = outline.threePointsArcTo([R, sW * r], [R - r + r * Math.cos(am), sW * r + r * Math.sin(am)]);
      }
      return outline.close();
    }
    const reach = Math.min(sz, planeW, wallH);
    if (!(reach > 1e-6)) return null;
    const T1 = [R + sRho * reach, 0];
    const T2 = [R, sW * reach];
    let outline = draw([R, 0]).lineTo(T1);
    if (mode === "chamfer") outline = outline.lineTo(T2);
    else { const m = reach * (Math.SQRT2 - 1); outline = outline.threePointsArcTo(T2, [R + (sRho * m) / Math.SQRT2, (sW * m) / Math.SQRT2]); }
    return outline.close();
  };
  const outline = outlineFor(size);
  if (!outline) return null;
  const capped = Math.min(size, planeW, wallH) < size - 1e-9; // (the round is larger than the face or the wall it runs on: it saturates, as a dome at the end of a post)
  const tip = sRho < 0 && planeW < size - 1e-9; // (the flat face runs toward the axis and is shorter than the size: the end of a post, the tip of a pocket; a concave foot or a hole's rim, where the face runs away from the axis, has no such limit)
  // the profile is drawn in the half plane through the axis that holds the start of the rim (radius across, height along the axis) and turned about the axis through the span of the rim: all the way round for a whole
  // rim, the span of the arc for a piece of one (the round then ends in a flat cut across it, as a round ends at a vertex)
  const M = e.pointAt(0.5);
  const B = e.endPoint;
  const rad = (p) => { const v = [p.x - C[0], p.y - C[1], p.z - C[2]]; const h = dotp(v, ax); const r = [v[0] - ax[0] * h, v[1] - ax[1] * h, v[2] - ax[2] * h]; const l = Math.hypot(...r); return r.map((x) => x / l); };
  const closed = whole || Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z) < 1e-6; // (`whole`: the piece is one of the pieces of a circle that is closed by them all: the round goes all the way round)
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const [rA, rM] = [rad(A), rad(M)];
  const ccw = dotp(cross3(rA, rM), ax) >= 0; // the arc runs from its start round the axis in the positive sense
  const span = closed ? 360 : (2 * Math.acos(Math.max(-1, Math.min(1, dotp(rA, rM)))) * 180) / Math.PI;
  const rS = ccw ? rA : rad(B); // where the sweep starts: the start of the arc, or its other end when it runs the other way
  if (stations && !closed) throw Object.assign(new Error("a rim made of two halves cannot change its size round it yet: it can when it is one closed edge"), { final: true });
  if (stations && closed) {
    // a size that changes round the rim (`in_410`): sections at angles round it, each with the size there (the sizes at the places along the rim, 0 its start and 1 round again to it, joined in a smooth curve),
    // and between each two a ruled piece, so that no piece has to turn all the way round; the pieces are cut one after the other
    const N = 24;
    const turn = (r, phi) => r.map((x, i) => x * Math.cos(phi) + cross3(ax, r)[i] * Math.sin(phi));
    const section = (k) => {
      const phi = ((ccw ? 1 : -1) * 2 * Math.PI * k) / N;
      const o = outlineFor(Math.max(1e-3, pchip(stations, (k % N) / N)));
      const r = turn(rS, phi);
      return o ? o.sketchOnPlane(new Plane(C, r, cross3(r, ax))) : null;
    };
    // (a sketch is used up by the loft it is in, so each piece has sections of its own)
    const pieces = [];
    for (let k = 0; k < N; k++) { const [a, b] = [section(k), section(k + 1)]; if (!a || !b) return null; pieces.push(a.loftWith(b, { ruled: true })); }
    let ring = pieces[0];
    for (const piece of pieces.slice(1)) ring = ring.fuse(piece); // (joined into one ring before it is cut: pieces cut one after the other leave slivers where they meet)
    return { tool: ring, convex, R, length: e.length, partial: false, key: String(e.hashCode), capped, tip };
  }
  // the ends: where the arc ends against a plane (the next piece's mitre, the cap) the tool is turned a little further at that end and cut by the plane (`rimEnds`); else it ends in the flat cut across the arc
  const clipStart = ends && !closed ? (ccw ? ends[0] : ends[1]) : null;
  const clipEnd = ends && !closed ? (ccw ? ends[1] : ends[0]) : null;
  const room = Math.max(0, (360 - span) / 2 - 5);
  const extra = Math.min(60, room);
  const [e0, e1] = [clipStart && extra > 1 ? extra : 0, clipEnd && extra > 1 ? extra : 0];
  const turnBy = (r, deg) => { const phi = (deg * Math.PI) / 180; const k = cross3(ax, r); return r.map((x, i) => x * Math.cos(phi) + k[i] * Math.sin(phi)); };
  const rS2 = e0 ? turnBy(rS, -e0) : rS;
  const sketch = outline.sketchOnPlane(new Plane(C, rS2, cross3(rS2, ax)));
  let solid = sketch.revolve(ax, { origin: C, angle: span + e0 + e1 });
  const reachAll = (() => { const bb = bounds(solid); return 2 * Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) + 10; })();
  for (const [clip, did] of [[clipStart, e0], [clipEnd, e1]]) if (clip && did) solid = solid.intersect(slabSolid([clip.V.x, clip.V.y, clip.V.z], clip.n, -reachAll, 1e-3, reachAll));
  return { tool: solid, convex, R, length: e.length, partial: !closed, key: String(e.hashCode), capped, tip };
}
/** The solid between the planes at `from` and `to` along the unit vector m from the point p, square and `big` wide about it. */
/** The face pushed out along `v` (a vector of the length it goes): the solid of everything straight above it, to the height of the vector. */
function faceShadow(face, v) {
  const oc = getOC();
  const vec = new oc.gp_Vec(v[0], v[1], v[2]);
  const mk = new oc.BRepPrimAPI_MakePrism(face.wrapped, vec, false, true);
  try { return cast(mk.Shape()); } finally { mk.delete(); vec.delete(); }
}
function slabSolid(p, m, from, to, big) {
  const pick = Math.abs(m[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const xd = [m[1] * pick[2] - m[2] * pick[1], m[2] * pick[0] - m[0] * pick[2], m[0] * pick[1] - m[1] * pick[0]];
  const xl = Math.hypot(...xd);
  const origin = [p[0] + m[0] * from, p[1] + m[1] * from, p[2] + m[2] * from];
  return drawRectangle(2 * big, 2 * big).sketchOnPlane(new Plane(origin, xd.map((v) => v / xl), m)).extrude(to - from);
}
/**
 * The corners where exactly three rounded straight edges meet, the same size for all, on three flat faces (`in_410`, `in_411`: not only at right angles): the corner point, the three unit directions into the edges, the three
 * inward normals of the faces, the centre of the ball of the size that touches all three faces, and the size. The cap that is taken off is the corner of the body between the faces, behind the planes through that centre across each
 * edge, without the ball.
 */
function sphereCorners(edges, mode) {
  const key = (p) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
  const at = new Map();
  for (const e of edges) {
    if (e.size === null || !e.convex) continue;
    const ends = [[e.A, [e.u[0], e.u[1], e.u[2]]], [e.B, [-e.u[0], -e.u[1], -e.u[2]]]];
    for (const [p, d] of ends) at.set(key(p), [...(at.get(key(p)) ?? []), { p, d, e }]);
  }
  const dotp = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const out = [];
  for (const here of at.values()) {
    if (here.length !== 3) continue;
    const r = here[0].e.size;
    if (!here.every((x) => x.e.size === r)) continue;
    // the three faces: the outward normals of the edges' faces, each once
    const normals = [];
    for (const x of here) for (const n of x.e.norm) if (!normals.some((m) => dotp(m, n) > 1 - 1e-6)) normals.push(n);
    if (process.env.DBG && normals.length !== 3) console.log('NORMALS', normals.length);
    if (normals.length !== 3) continue;
    const m = normals.map((n) => [-n[0], -n[1], -n[2]]); // into the body
    if (mode === "chamfer" && [[0, 1], [0, 2], [1, 2]].some(([i, j]) => Math.abs(dotp(m[i], m[j])) > 1e-6)) continue; // (the kernel's corner of three chamfers is a flat triangle only where the faces are at right angles)
    // the point w with m_i . w = 1 for the three: the ball of size r touches the three faces when its centre is V + r w
    const det = dotp(m[0], cross3(m[1], m[2]));
    if (Math.abs(det) < 1e-6) continue;
    const [c12, c20, c01] = [cross3(m[1], m[2]), cross3(m[2], m[0]), cross3(m[0], m[1])];
    const w = [0, 1, 2].map((i) => (c12[i] + c20[i] + c01[i]) / det);
    if (process.env.DBG) console.log('CORNER', r, w.map((v) => v.toFixed(3)).join(','), here.map((x) => (dotp(w, x.d) * r).toFixed(3) + '/' + x.e.len.toFixed(2)).join(' '), normals.length);
    if (!here.every((x) => dotp(w, x.d) * r > 0 && dotp(w, x.d) * r <= x.e.len / 2 + 1e-9)) continue; // (the cap has to lie within the edges, and the rounds of the three not meet)
    out.push({ V: [here[0].p.x, here[0].p.y, here[0].p.z], d: here.map((x) => x.d), m, w, r });
  }
  return out;
}
export { regionRound, approximateRound };
const faceVertices = (f) => edgesOf(f).flatMap((e) => [e.startPoint, e.endPoint]);
/**
 * Is a rim of the selection (the named edges and the smooth chain they are on, a corner of the body or an inside corner that is filled) rounded by more than the face or the wall it runs on allows (`rimTool`'s reach is capped: the end of a post of a radius smaller
 * than the size)? The kernel's round of that size is some other surface than the dome the region makes there, and the two do not agree: the kernel's takes off more, so a bigger round took off less where the
 * region took over (`in_510`: a round tip of a teardrop-shaped post, a bigger round than the tip's radius). From that size the region's round is used, so there is one way of making it.
 */
function rimCapped(t, set, size, mode) {
  const { edges, byEdge } = topoOf(t);
  if (!edges.some((x) => x.geomType === "CIRCLE")) return false; // (a body with no round edge: nothing to look at; the smooth chain below may take one up)
  const chain = smoothChain(t, set, byEdge) ?? set;
  for (const e of edges.filter((x) => chain.has(x.hashCode))) {
    const fs = byEdge.get(e.hashCode) ?? [];
    if (!rimFaces(e, fs)) continue;
    // (a convex rim capped by its face or its wall; a concave one is not: the kernel's round of an inside corner is made as before, and where the region has to make it, `rimTool` makes the tip as the kernel's does)
    try { const rim = rimTool(e, fs, size, mode, undefined); if (rim && rim.convex && rim.capped) return true; } catch { /* (not a rim the region can make: the kernel's round is tried) */ }
  }
  return false;
}
/** The faces, the edges and the faces of each edge of a body, found once for the body (`rimCapped` and `regionRound` both want them: for a gear of two hundred and fifty faces, a second each). */
const topoMemo = new WeakMap();
/**
 * The flat faces beside the picked straight edges that are narrower (across the edge) than the round's size: the round takes the whole face and goes on into the next (a 3 mm fillet on the edge of a 2 mm wall
 * leaves no side face, and the kernel calls that a valid solid). Only faces made of straight sides are measured, so a bulge never makes one look narrower than it is. Returns the narrowest width, or null.
 */
function narrowFace(t, set, size) {
  if (!set || !(size > 0)) return null;
  const { byEdge } = topoOf(t);
  let least = null;
  for (const e of edgesOf(t).filter((x) => set.has(x.hashCode) && x.geomType === "LINE")) {
    const A = e.startPoint, B = e.endPoint, len = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
    if (!(len > 1e-6)) continue;
    const u = [(B.x - A.x) / len, (B.y - A.y) / len, (B.z - A.z) / len];
    for (const f of byEdge.get(e.hashCode) ?? []) {
      if (f.geomType !== "PLANE") continue;
      const sides = edgesOf(f);
      if (sides.some((x) => x.geomType !== "LINE")) continue;
      const n = f.normalAt(), nn = Math.hypot(n.x, n.y, n.z) || 1;
      const d = [(n.y * u[2] - n.z * u[1]) / nn, (n.z * u[0] - n.x * u[2]) / nn, (n.x * u[1] - n.y * u[0]) / nn];
      let w = 0;
      for (const s of sides) for (const q of [s.startPoint, s.endPoint]) w = Math.max(w, Math.abs((q.x - A.x) * d[0] + (q.y - A.y) * d[1] + (q.z - A.z) * d[2]));
      if (w > 1e-6 && w < size - 1e-6 && (least === null || w < least)) least = w;
    }
  }
  return least;
}

function topoOf(t) {
  let m = topoMemo.get(t);
  if (!m) {
    const faces = facesOf(t);
    const edges = edgesOf(t);
    const byEdge = new Map();
    for (const f of faces) for (const e of edgesOf(f)) byEdge.set(e.hashCode, [...(byEdge.get(e.hashCode) ?? []), f]);
    m = { faces, edges, byEdge, chains: new Map() };
    topoMemo.set(t, m);
  }
  return m;
}

/**
 * The edges the kernel's round would carry on to from the edges `set` (hash codes): an edge that meets one of them at a corner and goes on in the same direction there (a straight side into the arc that
 * turns it, an arc into the next), is on the same flat face (the one whose boundary the chain is) and has beside it a face that goes on smoothly from the one beside the edge it follows (the same normal at the
 * corner). Returns the set with them, or null when none are found or one of them is an edge the region cannot make (a spline, an edge between faces that are not flat and round about an axis across the flat one).
 * The edges are found by their corners (one pass to put each end of each edge in a table, then a look at the edges at each corner), not by comparing every edge with every other: asking the kernel for the
 * tangent of every end of every pair of edges took a second for the sixty edges of a gear.
 */
function smoothChain(t, set, byEdge) {
  const memo = topoOf(t).chains;
  const memoKey = [...set].sort().join(",");
  if (memo.has(memoKey)) return memo.get(memoKey);
  const out = smoothChain0(t, set, byEdge);
  memo.set(memoKey, out);
  return out;
}
function smoothChain0(t, set, byEdge) {
  const all = topoOf(t).edges;
  const key = (p) => `${Math.round(p.x * 1e5)},${Math.round(p.y * 1e5)},${Math.round(p.z * 1e5)}`;
  const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const supported = (e) => {
    const fs = byEdge.get(e.hashCode) ?? [];
    if (rimFaces(e, fs)) return true;
    return e.geomType === "LINE" && fs.length === 2 && fs.every((f) => f.geomType === "PLANE");
  };
  // the corners: each end of each edge (with two faces beside it) in a table by its place; the tangent of an end is asked for only when another edge is at that corner
  const atCorner = new Map();
  for (const e of all) {
    if ((byEdge.get(e.hashCode) ?? []).length !== 2) continue;
    for (const which of [0, 1]) {
      const at = which === 0 ? e.startPoint : e.endPoint;
      const k = key(at);
      const list = atCorner.get(k);
      if (list) list.push({ e, which, at }); else atCorner.set(k, [{ e, which, at }]);
    }
  }
  const outward = (end) => { if (end.out) return end.out; const v = end.e.tangentAt(end.which); end.out = unit(end.which === 0 ? v : { x: -v.x, y: -v.y, z: -v.z }); return end.out; };
  const chain = new Set(set);
  const added = [];
  const queue = all.filter((x) => chain.has(x.hashCode));
  while (queue.length) {
    const e = queue.pop();
    const fe = byEdge.get(e.hashCode) ?? [];
    if (fe.length !== 2) continue;
    for (const which of [0, 1]) {
      const here = atCorner.get(key(which === 0 ? e.startPoint : e.endPoint)) ?? [];
      const mine = here.find((h) => h.e.hashCode === e.hashCode && h.which === which);
      for (const there of here) {
        const x = there.e;
        if (!mine || chain.has(x.hashCode) || x.hashCode === e.hashCode) continue;
        const [a, b] = [outward(mine), outward(there)];
        if (dot(a, b) > -1 + 1e-6) continue; // (not the same direction on through the corner)
        const fx = byEdge.get(x.hashCode) ?? [];
        const shared = fe.find((f) => fx.some((g) => g.hashCode === f.hashCode)); // (the flat face both are on the boundary of)
        if (!shared) continue;
        const [oe, ox] = [fe.find((f) => f.hashCode !== shared.hashCode), fx.find((g) => g.hashCode !== shared.hashCode)];
        if (!oe || !ox) continue;
        const [ne, nx] = [oe.normalAt(mine.at), ox.normalAt(mine.at)];
        if (dot(unit(ne), unit(nx)) < 1 - 1e-4) continue; // (the face beside it does not go on smoothly)
        chain.add(x.hashCode);
        added.push(x);
        queue.push(x);
      }
    }
  }
  if (!added.length) return null;
  if (!added.every(supported)) return null; // (an edge the region cannot make: the round of the edges named is made as before)
  return chain;
}

function regionRound(t, set0, size, mode, stations) {
  const { faces, byEdge } = topoOf(t);
  const rimsOf = new Map(); // (what rimFaces says of an edge does not change in this call, and the wholeRim search below asks it of every edge again for every edge picked)
  const rimOf = (e, fs) => { let r = rimsOf.get(e.hashCode); if (r === undefined) { r = rimFaces(e, fs); rimsOf.set(e.hashCode, r); } return r; };
  // the kernel's round follows an edge on round the edges that carry it on smoothly (`in_508`: the chamfer of the one straight side of a stadium-shaped slot is the chamfer of the whole outline, two sides and two
  // arcs, for the kernel; the region of the one side took off a third, and a bigger chamfer took off less): the region does the same, when every edge it takes up is one it can make
  const set = stations ? set0 : smoothChain(t, set0, byEdge) ?? set0;
  const dir = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crossp = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const tools = [];
  const straight = [];
  const rims = new Map();
  // the kernel's round follows an edge round the rim: one half of a circle the kernel splits a rim into is rounded with the other half (`in_507`: a post's rim of which the step names one half went from the whole
  // rim to half of it where the region took over, and a bigger round took off less). Where the pieces between the same two faces on the same circle close it, the round goes all the way round, in one turn;
  // an arc that really ends (on a wall that cuts the round) is not one of them and ends in a flat cut.
  const wholeRim = new Map(); // hash code of the piece that makes the round -> true; the other pieces of its circle are in `skipped`
  const skipped = new Set();
  if (!stations) {
    const picked = edgesOf(t).filter((x) => set.has(x.hashCode));
    for (const e of picked) {
      if (skipped.has(e.hashCode)) continue;
      const fs = byEdge.get(e.hashCode) ?? [];
      const rf = rimOf(e, fs);
      if (!rf) continue;
      const same = (x) => {
        if (x.geomType !== "CIRCLE") return false;
        const rx = rimOf(x, byEdge.get(x.hashCode) ?? []); // (the other half is between the same flat face and the other half of the round wall, which the kernel may keep as two faces)
        if (!rx || rx.plane.hashCode !== rf.plane.hashCode) return false;
        try {
          const c = x._geomAdaptor().Circle();
          const [L, D] = [c.Location(), c.Axis().Direction()];
          return Math.hypot(L.X() - rf.C[0], L.Y() - rf.C[1], L.Z() - rf.C[2]) < 1e-6 * Math.max(1, rf.R) && Math.abs(c.Radius() - rf.R) < 1e-6 * Math.max(1, rf.R) && Math.abs(Math.abs(D.X() * rf.ax[0] + D.Y() * rf.ax[1] + D.Z() * rf.ax[2]) - 1) < 1e-6;
        } catch { return false; }
      };
      const pieces = edgesOf(t).filter((x) => x.hashCode !== e.hashCode && same(x));
      if (!pieces.length) continue;
      const around = e.length + pieces.reduce((a, x) => a + x.length, 0);
      if (Math.abs(around - 2 * Math.PI * rf.R) > 1e-4 * rf.R) continue; // (they do not close the circle: an arc that ends)
      wholeRim.set(e.hashCode, true);
      for (const x of pieces) skipped.add(x.hashCode);
    }
  }
  for (const e of edgesOf(t).filter((x) => set.has(x.hashCode) && !skipped.has(x.hashCode))) {
    const fs = byEdge.get(e.hashCode) ?? [];
    if (rimOf(e, fs)) {
      // a rim: a circle where a flat face meets a round wall about the same axis (the end of a post or a hole, the foot of a post): made by revolving the corner region about the axis (`rimTool`)
      const rim = rimTool(e, fs, size, mode, stations, wholeRim.has(e.hashCode), !stations && !wholeRim.has(e.hashCode) ? rimEnds(t, e, set, faces, byEdge) : null);
      if (!rim) return null;
      const key = rim.key;
      rims.set(key, rim);
      continue;
    }
    if (e.geomType !== "LINE" || fs.length !== 2 || fs.some((f) => f.geomType !== "PLANE")) return null;
    const [A, B] = [e.startPoint, e.endPoint];
    const len = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
    if (!(len > 1e-6)) return null;
    const u = [(B.x - A.x) / len, (B.y - A.y) / len, (B.z - A.z) / len];
    const norm = fs.map((f) => { const n = f.normalAt(); return dir([n.x, n.y, n.z]); });
    // along each face, away from the edge and across it
    const a = fs.map((f, i) => {
      const d = dir(crossp(norm[i], u));
      const c = f.center;
      return dotp(d, [c.x - A.x, c.y - A.y, c.z - A.z]) >= 0 ? d : [-d[0], -d[1], -d[2]];
    });
    const cosA = Math.max(-1, Math.min(1, dotp(a[0], a[1])));
    const alpha = Math.acos(cosA);
    if (alpha < 1e-3 || alpha > Math.PI - 1e-3) return null; // (two faces in one plane: no edge to round)
    const convex = dotp(norm[0], a[1]) < 0;
    const ex = a[0];
    const ey = dir([a[1][0] - ex[0] * cosA, a[1][1] - ex[1] * cosA, a[1][2] - ex[2] * cosA]);
    const normal = crossp(ex, ey);
    // a region that is cut ends where the kernel's round does: at the faces that close the edge at its two ends (the third face at each end corner), not in a flat cut across the edge a millimetre past it. The prism
    // is made long and cut off by the planes of those two faces, so a round bigger than the faces beside the edge are wide carries on, as a plane, across the corner (`in_504`: a prism that stopped a millimetre
    // past the ends of the edge was a strip that stopped short of the corner, and a bigger round took off less). Where an end has no one flat face (or the size changes along the edge) the old flat cut is kept.
    // One that is added stops at the ends, or it would stand out.
    const endPlanes = convex && !stations ? [A, B].map((V) => {
      const near = faces.filter((f) => faceVertices(f).some((p) => Math.hypot(p.x - V.x, p.y - V.y, p.z - V.z) < 1e-6) && !fs.some((g) => g.hashCode === f.hashCode));
      if (near.length !== 1 || near[0].geomType !== "PLANE") return null;
      const nn = near[0].normalAt();
      return { V, n: dir([nn.x, nn.y, nn.z]) };
    }) : [];
    const clipped = endPlanes.length === 2 && endPlanes.every(Boolean);
    const reachAll = (() => { const bb = bounds(t); return 2 * Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) + 10; })();
    const margin = convex ? (clipped ? reachAll : 1) : 0;
    const along = (B.x - A.x) * normal[0] + (B.y - A.y) * normal[1] + (B.z - A.z) * normal[2];
    const lowest = Math.min(0, along) - margin;
    const at = (s) => [A.x + normal[0] * s, A.y + normal[1] * s, A.z + normal[2] * s]; // a point of the line of the edge, `s` along the normal of the profile
    // concave: material added past the end of the faces would stand out from the body as a wing, so it is filled as far as the faces go and no further
    let limit = Infinity;
    const clipFill = !convex && !stations && size > 0;
    if (!convex) {
      const extent = fs.map((f, i) => { let far = 0; for (const p of faceVertices(f)) far = Math.max(far, dotp(a[i], [p.x - A.x, p.y - A.y, p.z - A.z])); return far; });
      limit = Math.min(extent[0], extent[1]);
    }
    /** the profile of the region for a size: the edge point, the two points where the rounding begins, and the arc of the rolling circle (a fillet) or the straight bevel (a chamfer) */
    const profile = (sz, where) => {
      // (`in_4151`) past the size whose arc or bevel stands clear of the whole body (its nearest point is further from the edge than the body reaches) a bigger size takes the same region, the wedge between the two
      // faces: it is made at that size, so a tool a thousand kilometres wide is not handed to the boolean (a fillet of 1e9 took a 0.005 mm skin off the body and was kept as a step)
      const clear = mode === "chamfer" ? reachAll / Math.cos(alpha / 2) : reachAll / (1 / Math.sin(alpha / 2) - 1);
      if (convex && sz > clear) sz = clear;
      let reach = mode === "chamfer" ? sz : sz / Math.tan(alpha / 2); // how far along each face the rounding begins
      let radius = sz;
      if (reach > limit && !clipFill) { reach = limit; radius = mode === "chamfer" ? sz : limit * Math.tan(alpha / 2); }
      const t1 = [reach, 0];
      const t2 = [reach * Math.cos(alpha), reach * Math.sin(alpha)];
      // the two lines of the region that lie along the faces are moved a hair out of the body (parallel to the faces), so that the region and the body do not share faces that are not quite the same plane (the
      // boolean then does nothing, or leaves slivers); the arc or the bevel itself is exact
      const eps = 1e-4;
      const [o1, o2] = [[0, -1], [-Math.sin(alpha), Math.cos(alpha)]];
      const k = eps / (1 + o1[0] * o2[0] + o1[1] * o2[1]);
      const q0 = [k * (o1[0] + o2[0]), k * (o1[1] + o2[1])];
      let outline = draw(q0).lineTo([t1[0] + eps * o1[0], t1[1] + eps * o1[1]]).lineTo(t1);
      if (mode === "chamfer") outline = outline.lineTo(t2);
      else {
        const m = radius / Math.sin(alpha / 2) - radius; // the nearest point of the rolling circle to the edge
        outline = outline.threePointsArcTo(t2, [m * Math.cos(alpha / 2), m * Math.sin(alpha / 2)]);
      }
      outline = outline.lineTo([t2[0] + eps * o2[0], t2[1] + eps * o2[1]]);
      return outline.close().sketchOnPlane(new Plane(at(where), ex, normal));
    };
    let tool;
    const extra = [];
    if (stations) {
      // a size that changes along the edge: the sizes at the places along it, joined in a smooth curve that does not overshoot (`pchip`); the region is made between profiles at places along the edge (two for a straight
      // change, which is the cone the rolling ball makes, ten for a curve) and the profile goes on in the same way past the ends where the edge is cut past them
      const sizeAt = (s) => Math.max(1e-3, pchip(stations, s / along));
      const [s0, s1] = [lowest, Math.max(0, along) + margin];
      const straightChange = stations.length === 2;
      const cuts = straightChange ? [s0, s1] : [s0, ...Array.from({ length: 9 }, (_, i) => ((i + 1) / 10) * along), s1].sort((p, q) => (along >= 0 ? p - q : q - p));
      // between each two profiles a ruled piece (a cone): a smooth loft through all of them can fold over itself where the sizes change a lot, and the pieces are cut one after the other
      const pieces = cuts.slice(1).map((s, i) => profile(sizeAt(cuts[i]), cuts[i]).loftWith(profile(sizeAt(s), s), { ruled: true }));
      tool = pieces[0];
      for (const piece of pieces.slice(1)) extra.push(piece);
    } else {
      tool = profile(size, lowest).extrude(len + 2 * margin);
      // concave: what is filled stays above the faces that are there, so where a face is narrower than the fill is wide (the floor of a flat cut on a round body, narrowing to nothing at the ends) the fill follows the
      // face's outline up and does not stand out past it, and a chamfer or fillet can go all the way across the face (`in_1340`: a chamfer of a flat cut stopped a sliver short of the face's widest part)
      if (clipFill) {
        try { for (let i = 0; i < 2; i++) { const h = size * 1.01 + 1e-3; tool = tool.intersect(faceShadow(fs[i], [norm[i][0] * h, norm[i][1] * h, norm[i][2] * h])); } } catch (err) { if (process.env.DBG2) console.log("clip failed", err.message); }
      }
      if (clipped) for (const { V, n } of endPlanes) tool = tool.intersect(slabSolid([V.x, V.y, V.z], n, -reachAll, 1e-3, reachAll)); // (the side of the end face the body is on, and a hair beyond the face)
    }
    tools.push({ tool, convex });
    for (const piece of extra) tools.push({ tool: piece, convex });
    straight.push({ A, B, u, len, convex, norm, size: !stations ? size : null });
  }
  for (const rim of rims.values()) {
    tools.push({ tool: rim.tool, convex: rim.convex });
    for (const piece of rim.pieces ?? []) tools.push({ tool: piece, convex: rim.convex });
  }
  if (!tools.length) return null;
  let made = t;
  const diag = (() => { const bb = bounds(t); return Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]); })();
  let madeVolume = measureVolume(made); // (the volume of what the next tool is cut from or fused to: the volume of the last result, not measured again)
  for (const { tool, convex } of tools) {
    const before = madeVolume;
    const toolVolume = measureVolume(tool);
    let next = convex ? made.cut(tool) : made.fuse(tool);
    let nextVolume = measureVolume(next);
    // a boolean can do nothing and say nothing (`in_514`: at 10.75 mm one cut of a round of 10 mm took off nothing, at 10.5 and 11 the same cut took off 413 and 454 mm3, so a bigger round left more of the body):
    // the result is a valid body, so no check sees it. A cut or a fill of a tool that has volume and changed nothing is made again with the tool moved a hair, along each axis in turn.
    if (toolVolume > 1e-6 && Math.abs(nextVolume - before) < 1e-9 * Math.max(1, before)) {
      for (const shift of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]]) {
        let moved;
        try { moved = tool.clone().translate(shift.map((x) => x * 1e-4 * Math.max(1, diag))); next = convex ? made.clone().cut(moved) : made.clone().fuse(moved); } catch { continue; }
        if (Math.abs(measureVolume(next) - before) >= 1e-9 * Math.max(1, before) && isValidSolid(next)) { nextVolume = measureVolume(next); break; }
        next = convex ? made.cut(tool) : made.fuse(tool); // (still nothing: the tool is perhaps not on the body; the first result stands)
        nextVolume = measureVolume(next);
      }
    }
    made = next;
    madeVolume = nextVolume;
  }
  // where three rounded edges meet at a corner of three faces at right angles (the corner of a block) and the size is small enough for the rounds not to meet, the corner is a piece of a sphere, as the kernel makes it
  // (the three regions leave the corner as the three rounds cross; the cube of the size at the corner without the ball is taken off)
  for (const corner of sphereCorners(straight, mode)) {
    try {
      const { V, d, m, w, r } = corner;
      const c = [V[0] + r * w[0], V[1] + r * w[1], V[2] + r * w[2]];
      const big = 4 * r * Math.max(1, Math.hypot(...w)) + 1;
      const wedge = m.map((mi) => slabSolid(V, mi, 0, big, big));
      const behind = d.map((di) => slabSolid(c, di, -big, 0, big));
      const cap = [...wedge, ...behind].reduce((a, b) => a.intersect(b));
      let next;
      if (mode === "chamfer") {
        // three chamfers at a corner of three faces at right angles meet in a flat triangle through the three points where they end on the other chamfers' faces: the corner of the body behind that plane is taken off
        const s = [m[0][0] + m[1][0] + m[2][0], m[0][1] + m[1][1] + m[2][1], m[0][2] + m[1][2] + m[2][2]];
        const sl = Math.hypot(...s);
        const flat = slabSolid(V, s.map((x) => x / sl), 0, (2 * r) / sl, big);
        next = made.cut(wedge.reduce((a, b) => a.intersect(b)).intersect(flat));
      } else next = made.cut(cap.cut(makeSphere(r).translate(c)));
      if (isValidSolid(next) && measureVolume(next) > 1e-6) made = next;
    } catch { /* the corner stays as the three rounds leave it */ }
  }
  if (!isValidSolid(made)) return null;
  return measureVolume(made) > 1e-6 ? made : "empty"; // (the size takes all of the body)
}

/**
 * A fillet or chamfer that the kernel cannot make on the chosen edges alone, made together with the edges that meet them at their ends (`in_379`): the kernel rounds a corner only when the edges that meet there are in
 * the same operation. The fewest are tried (one, then two, then all of them): the first that works is used, and the answer says which. Null if none works.
 */
function withNeighbours(t, set, size, mode) {
  const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-4;
  const all = edgesOf(t);
  const mine = all.filter((e) => set.has(e.hashCode));
  const ends = mine.flatMap((e) => [e.startPoint, e.endPoint]);
  const next = all.filter((e) => !set.has(e.hashCode) && ends.some((p) => near(p, e.startPoint) || near(p, e.endPoint))).slice(0, 6);
  if (!next.length) return null;
  const subsets = [...next.map((e) => [e]), ...next.flatMap((e, i) => next.slice(i + 1).map((f) => [e, f])), ...(next.length > 2 ? [next] : [])];
  for (const extra of subsets) {
    const hashes = new Set([...set, ...extra.map((e) => e.hashCode)]);
    try {
      const pick = (ef) => ef.when(({ element }) => hashes.has(element.hashCode));
      const made = mode === "chamfer" ? t.chamfer(size, pick) : t.fillet(size, pick);
      if (isValidSolid(made)) return { shape: made, note: mode === "chamfer"
        ? (extra.length === 1 ? "the chamfer was made together with the edge that meets it at a corner: the kernel cannot blend that corner with this edge alone" : `the chamfer was made together with ${extra.length} edges that meet it at a corner: the kernel cannot blend that corner with this edge alone`)
        : (extra.length === 1 ? "the fillet was made together with the edge that meets it at a corner: the kernel cannot blend that corner with this edge alone" : `the fillet was made together with ${extra.length} edges that meet it at a corner: the kernel cannot blend that corner with this edge alone`) };
    } catch { /* the next */ }
  }
  return null;
}

/** Why a fillet or chamfer failed: the edges (their numbers in `refs`) that cannot take the size even alone, and the largest size the edges together can take (about; a few tries). Only for a few edges: each try costs a fillet. */
function diagnose(make, refs, count, v) {
  const takes = (size, list) => { try { make(size, list); return true; } catch { return false; } };
  let culprits = null;
  if (refs.length > 1 && refs.length <= 12) culprits = refs.flatMap((r, i) => (takes(v, [r]) ? [] : [i]));
  let largest = null;
  if (count <= 8) {
    let [lo, hi] = [0, v];
    for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (takes(mid, refs)) lo = mid; else hi = mid; }
    if (lo >= 0.02) largest = Math.floor(lo * 20) / 20; // (a size that was seen to work, to 0.05)
  }
  return { culprits, largest, searched: count <= 8, total: refs.length, size: v };
}

/** A copy of a solid that shares nothing with it (its surfaces and curves are its own): what is tried on the copy cannot change the solid. */
function ownCopy(shape) {
  try { const c = shape.clone().translate([0, 0, 0]); return c && facesOf(c).length === facesOf(shape).length ? c : shape; } catch { return shape; }
}
/** How near the point of a lasting name and the point of a face must be for the face to be the name's (both are read from the same body, so only rounding stands between them; as `NAMED_WALL_SAME`). */
const PAST_FACE_SAME = 1e-6;
/** mm within which a face and an edge touch: the faces a rounded edge lies on, and the ones it ends at, are at no distance from it, and only the kernel's rounding stands between that and nothing. */
const EDGE_TOUCHES = 1e-6;
/** How alike two faces' surfaces must be to be the same surface, before a round and after it (mm for a place, a radius and a box; the same number for how far two unit directions may differ): the round made the body again, so the same surface is read twice and only rounding is between them. */
const SAME_SURFACE = 1e-6;
/**
 * The steps whose faces a round reached although its edge has nothing to do with them, when the round is made after steps the list has after it (`op.past`: those steps' ops, `floatRounds` in `graph.ts`;
 * `in_2951` (2), rows 10 and 26 of the modelling session of `in_2991`). A round is put behind a later step so that it follows its edge when that step moves the edge or makes it longer. A step that made
 * something of its own which the round then meets is another matter (a hole drilled 3 mm from the edge of a fillet of 6): made after it, the round bulged beside the hole and the body was not the one the
 * person built (22 923.82 mm3 for 22 909.26). Those steps' ids are said back (`ranInto`), and `compile` asks again with this round kept in front of them (`held` of `buildGraph`).
 * Read from the body the round is made on (`t`) and the body it left (`made`): `names` are the lasting names of the faces of `t`, of which the ones a past step made begin with that step's id; `edges` are
 * the edges being rounded. A face of a past step counts when both hold:
 * - it does not touch a rounded edge. The faces beside the edge and the ones it ends at are the round's own business: a step that made the edge longer made them, and the round is to follow there (after
 *   review of `in_2997`: nearness alone took the round off a block made taller, 71 892.70 mm3 for 71 839.05);
 * - a face the round made (one of `made` whose surface no face of `t` has) is at no distance from it. A hole that stands near the edge but inside the round's arc is not met and does not count (after
 *   review: nearness alone sent such a model to the list's own order, where a later pull was made on the rounded body).
 * A hole whose mouth cuts the rounded edge in pieces touches it, so it is not said here: that round is as it was before `in_2997`.
 */
function roundRanInto(t, made, edges, names, past) {
  try {
    const mine = (names ?? []).filter((m) => m.c && past.some((id) => m.name.startsWith(`${id}:`)));
    if (!mine.length || !edges.length) return null;
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const offLine = (o, n, p) => { const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], k = dot3(d, n); return Math.hypot(d[0] - n[0] * k, d[1] - n[1] * k, d[2] - n[2] * k); };
    const sameSurface = (a, b) => a.kind === b.kind && (a.kind === "plane" ? dot3(a.n, b.n) >= 1 - SAME_SURFACE && Math.abs(dot3(a.n, [a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]])) <= SAME_SURFACE
      : a.kind === "cyl" ? Math.abs(Math.abs(dot3(a.n, b.n)) - 1) <= SAME_SURFACE && Math.abs(a.r - b.r) <= SAME_SURFACE && offLine(a.o, a.n, b.o) <= SAME_SURFACE
      : a.type === b.type && gap(a.lo, b.lo) <= SAME_SURFACE && gap(a.hi, b.hi) <= SAME_SURFACE);
    const faces = surfacesOf(t);
    const fresh = surfacesOf(made).filter((x) => !faces.some((f) => sameSurface(x, f))); // (what the round made)
    if (!fresh.length) return null;
    const apart = (a, b) => [0, 1, 2].some((k) => a.lo[k] > b.hi[k] + EDGE_TOUCHES || a.hi[k] < b.lo[k] - EDGE_TOUCHES); // (their boxes alone say they do not meet)
    const hit = new Set();
    for (const m of mine) {
      const id = past.find((x) => m.name.startsWith(`${x}:`));
      if (hit.has(id)) continue;
      const f = faces.find((x) => x.kind === (m.kind ?? "plane") && gap(x.c, m.c) <= PAST_FACE_SAME);
      if (!f) continue; // (not a face of this body: the round is made on one body of several)
      const met = fresh.filter((x) => !apart(x, f));
      if (!met.length || edges.some((e) => measureDistanceBetween(e, f.face) <= EDGE_TOUCHES)) continue; // (out of the round's way; or beside the edge, or at its end)
      if (met.some((x) => measureDistanceBetween(x.face, f.face) <= EDGE_TOUCHES)) hit.add(id);
    }
    return hit.size ? [...hit] : null;
  } catch { return null; } // (what cannot be read is not said: the round is as it was made)
}
/**
 * The pulls a cut does not stand clear of, of the pulls of flat faces that were put in front of it (`op.over` of an extrusion that cuts: each pull's op, its face's lasting name and its distance where
 * the cut stands; `floatRounds` and `cutsPassed` in `graph.ts`, `in_3017`). The list has such a pull after the cut, and what the person saw was the pull made on the body with the cut in it. Made before
 * the cut it gives the same body when the cut took nothing of the face (the pull then moved the whole of it) and its tool takes nothing of what the pull added:
 * - a face pulled out: the tool is at a distance from the slab between the face as it was and the face as it is (the face's own prism, back by the distance; its far end is the face as it was);
 * - a face pushed in: the tool is at a distance from the face as it was. What the push took and what the cut takes may then overlap, and the body is the same in either order.
 * `target` is the body the cut is made on, which has the pull in it, and `names` its faces' lasting names: the face is read where it is now. `tool` is what the cut takes (its longer tool when it is
 * kept through). A pull whose face cannot be read, or measured against, counts as met: `compile` then has it made where the list has it (`standing` of `buildGraph`). Null when every pull is clear.
 */
function pullsMet(target, names, tool, over, order) {
  const met = [];
  for (const whole of over) {
    const pieces = whole.cuts ? piecesOf(names, whole.name, whole.cuts, order).faces : [];
    for (const p of pieces.length > 1 ? pieces.map((m) => ({ ...whole, name: m.name })) : [whole]) {
    let clear = false;
    try {
      const ref = refOfName(names, p.name);
      if (ref && Number.isFinite(p.distance)) {
        const face = findFace(target, ref);
        const fn = face.normalAt(), fl = Math.hypot(fn.x, fn.y, fn.z);
        const back = [fn.x, fn.y, fn.z].map((v) => (-v / fl) * p.distance);
        const was = p.distance > 0 ? basicFaceExtrusion(face.clone(), new Vector(back)) : face.clone().translate(back);
        clear = measureDistanceBetween(tool, was) > EDGE_TOUCHES;
      }
    } catch { clear = false; }
    if (!clear && !met.includes(p.pull)) met.push(p.pull);
    }
  }
  return met.length ? met : null;
}
/**
 * The bodies a step of the whole model works on when bodies made later than the step stand before it in the list (`op.except`: the ops of the steps that added those bodies, `addedLater` in
 * `operation/frames.ts`; `in_3017`, row 11 of the modelling session of `in_2991`). A move, turn, scale, mirror or repeat that names no body was made for the bodies the model had then. With History
 * rolled back, a body drawn above it stood in the model when the step was made again, and was moved, turned or copied with the rest; a turn about the middle of the model was about the middle of both.
 * A body is named after the step that made it (`x_<step>`, `x_<step>.<n>`), so the bodies left alone are the ones named after a step of `except`.
 * Gives the solid, or the compound of the solids, to work on (`lump`), the solids left as they are (`rest`), and the ids and boxes of the bodies worked on (for the markers and the lasting names, which
 * move with them and with no other body: `moveMarkers`, `carried`). Null when there is nothing to leave out, which is every model made without rolling History back. When every body the step was made
 * for is gone and only later ones stand, the step has nothing to work on and says so, as a step that names a body which is gone does.
 */
function withoutLater(target, op) {
  const markers = target.markers ?? [];
  if (op.body || !op.except?.length || markers.length < 2) return null;
  const later = (m) => op.except.some((x) => m.id === x || m.id.startsWith(`${x}.`));
  const skip = markers.filter(later);
  if (!skip.length) return null;
  const keep = markers.filter((m) => !later(m));
  if (!keep.length) throw new Error(BODY_NOT_THERE);
  const found = lumpsByName(target.shape, markers, skip.map((m) => m.id));
  if (!found || !found.rest.length) return null;
  return { lump: found.rest.length === 1 ? found.rest[0] : makeCompound(found.rest), rest: found.picked, ids: keep.map((m) => m.id), boxes: found.rest.map((l) => quickBox(l)) };
}
/** What is said of a step whose body is not in the model: a move, a turn or a scale that says it is left out and the model is built on without it (`dec_skip_broken_step`, `nothingToMove`). */
const BODY_NOT_THERE = "that body is not there any more";
/**
 * Whether a failed op is one the model is built on without (`dec_skip_broken_step`): a move, a turn or a scale whose body is not there, so that there was nothing it could have done. Not one made beside the model,
 * and not one a later step counts on (`op.holds`, set by the graph: a drawing or a push / pull on that body, a repeat of a feature carried by it). Every other failure takes the steps after it with it, as before.
 */
function nothingToMove(op, e, from) {
  if (op.type !== "transform" || op.holds || !op.target || op.id.includes(ASIDE) || e?.message !== BODY_NOT_THERE) return false;
  if (from?.kind !== "solid") return false;
  const markers = from.markers ?? [];
  // (the same words are thrown for the body a turn's point is kept from: a body that is there now is not skipped for that)
  // (with several bodies, one that is listed but whose solid was not found is not gone: it could have been moved)
  return !op.body || (markers.length > 1 ? !markers.some((m) => m.id === op.body) : namesAnother(op.body, markers));
}
/** OCCT in WASM can throw opaque WebAssembly.Exception objects with no message; say so plainly. */
function describeError(e, op) {
  if (isMemoryError(e)) return TOO_BIG_SAID; // (out of memory in the middle of a step: said so, and the thread is restarted and tries once more, `dec_work_limits_hold` section 4)
  if (e?.detail && op?.type === "edgeMod") {
    const d = e.detail;
    const chamfer = op.mode === "chamfer", size = Math.round(d.size * 100) / 100;
    const some = d.culprits && d.culprits.length && d.culprits.length < d.total;
    // (whole sentences, one for each shape and place: they are translated as they stand, `dec_languages`)
    const where = some ? `on ${d.culprits.length} of the ${d.total} edges (they flash red)` : d.total === 1 ? "on this edge" : "on these edges";
    if (!d.searched) return chamfer ? `a chamfer of ${size} mm cannot be made ${where}: the faces beside it are too small for that size, or a fillet or chamfer made earlier meets it` : `a fillet of ${size} mm cannot be made ${where}: the faces beside it are too small for that size, or a fillet or chamfer made earlier meets it`;
    if (!d.largest) return chamfer ? `a chamfer cannot be made ${where} at any size: the kernel cannot blend the corner where it meets the other edges, even with them (select the edges that meet it too, or change the shape there)` : `a fillet cannot be made ${where} at any size: the kernel cannot blend the corner where it meets the other edges, even with them (select the edges that meet it too, or change the shape there)`;
    return chamfer ? `a chamfer of ${size} mm cannot be made ${where}: the most that works here is about ${d.largest} mm (a fillet or chamfer made earlier next to it can also stop it)` : `a fillet of ${size} mm cannot be made ${where}: the most that works here is about ${d.largest} mm (a fillet or chamfer made earlier next to it can also stop it)`;
  }
  // (a message of the kernel's library or of JavaScript itself is English for a programmer, not for the person: the plain sentence below is said instead)
  const own = (m) => !/BRep|Standard_|Geom[A-Za-z]*_|TopoDS|command not done|Cannot read|is not a function|is not defined|Aborted|RuntimeError/.test(m);
  if (e instanceof Error && !(e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError) && own(e.message)) return e.message;
  if (typeof e === "string" && own(e)) return e;
  if (e instanceof Error || typeof e === "string") console.warn("kernel:", e);
  // the kernel says nothing when it cannot build a shape: say what was being done, and the usual reason
  if (op?.type === "edgeMod") return op.mode === "chamfer" ? "the kernel could not make a chamfer of that size on this edge: it is probably too big for the faces beside it (try a smaller size)" : "the kernel could not make a fillet of that size on this edge: it is probably too big for the faces beside it (try a smaller size)";
  if (op?.type === "cylRadius" || op?.type === "cylMove" || op?.type === "faceExtrude" || op?.type === "faceExtend") return "the kernel could not make that size (it may be too small, too big, or run into another part of the model)";
  if (op?.type === "loft") return "the kernel could not loft through those sections (it gave no reason): a side of one that is almost straight, or two sides that nearly touch, can do it; try a small change of a size";
  return "the kernel could not make this step (it gave no reason)";
}

/**
 * What was worked out before, by what it was worked out from: an op is the same op if its description and everything it is built on are the same. A move at the end of a long
 * model therefore only redoes the move. Kept: the newest ones. (Booleans use up what they are given, so an op is handed a copy of its input, never the kept one.)
 */
/**
 * What a rough answer made of a round, a chamfer or a round wall's new size is the very solid a whole answer makes: the kernel is asked the same, and only checks that answer yes or no are left out
 * (`quickNow` below, at each place it is read). So the whole answer that follows a drag takes that solid and runs the checks that were left out, and builds the step again only when one of them says no
 * (`checkedDraft`). Only those two ops; only when the step was made of the very solids the whole answer has for it (else it is built, and so is what follows it). A new use of `quickNow` in either op that
 * changes what is built, not only what is checked, must not record (`test/draftreuse.test.ts` compares the two).
 */
let draftMade = { calls: 0, left: null }; // (of the step being made: how many times such an op ran in it, and what the one run left out)
const drafts = new Map(); // a step's key -> { value: as it came from the op, written, record, inputs, check, checked }
// Between the rough answer and the whole one, other work is done on the draft's solid and in the kernel: the later steps of a drag can widen a tolerance of it or leave curves on its edges (the B-rep and the
// BREP export then differ from a build's), and the record of what each face came from, which the names are read from, is replaced or given up in time. A draft is taken only when the solid is written as it
// was when made and the record says of its faces what it said then; else the step is built.
const asWritten = (shape) => fingerprint(shape.serialize());
function recordOfFaces(shape) {
  const hashes = new Set(facesOf(shape).map((f) => f.hashCode)), said = [];
  for (const h of hashes) { const was = lineageOf(h); said.push(`${h}:${was ?? ""}`); was?.forEach((x) => hashes.add(x)); } // (a face added while the set is walked is walked too: back to the first)
  return fingerprint(said.join(";"));
}
const notCrossing = (made, before) => () => !stage("checking the round does not cross itself", () => crossesItself(made, before));
const stillValid = (made) => () => isValidSolid(made);
/** The value a whole answer's step would have, taken from the rough answer, when its inputs are the same solids and every check it left out passes; null to build the step. */
function checkedDraft(draft, op, results) {
  try {
    if (!draft.inputs.every(([id, shape]) => results.get(id)?.value?.shape === shape && !isSpoiled(shape))) return null;
    if (isSpoiled(draft.value.shape) || asWritten(draft.value.shape) !== draft.written || recordOfFaces(draft.value.shape) !== draft.record || !draft.check()) return null;
    const value = { ...draft.value, ...(draft.checked ? { checked: true } : {}) };
    // (the checks every step gets, made here so that one that says no leads to the step being built, as if there had been no rough answer; what passes is kept by its identity and not looked at twice)
    const onto = op.target ? results.get(op.target)?.value : null;
    if (!value.checked && !isValidSolid(value.shape)) return null;
    if (!value.noCross && crossesItself(value.shape, onto?.kind === "solid" ? onto.shape : null)) return null;
    return value;
  } catch { return null; }
}

/**
 * What a kept-answer map holds is bounded by the faces of the solids it keeps, not by how many there are: a count of 64 was a cliff at forty or so plain parts (each part kept one or two), after which every step made
 * all of them again (50 parts: 0.1 s a step; 70: 2.5 s, `in_857`), and a heap of wheels of thousands of faces would have been more than the memory has. The oldest go first.
 */
const FACES_KEPT = 20000;
const weights = new WeakMap();
function keepWithin(map, key, solid) {
  let w = 1;
  try { w = Math.max(1, facesOf(solid).length); } catch { /* (not a solid: counted as one) */ }
  let w0 = weights.get(map);
  if (!w0) { w0 = new Map(); weights.set(map, w0); }
  w0.set(key, w);
  let total = 0;
  for (const v of w0.values()) total += v;
  while (map.size > 1 && (total > FACES_KEPT || map.size > 1500)) {
    const oldest = map.keys().next().value;
    total -= w0.get(oldest) ?? 0; w0.delete(oldest); map.delete(oldest);
  }
  for (const k of w0.keys()) if (!map.has(k)) w0.delete(k); // (an entry taken out by the map's own use)
}
const prisms = new Map(); // a body's own solid by what it was made from, not what came before it: key -> { solid, roles }
/**
 * The solid a revolve, loft or sweep makes of its own sketches, kept under a key made of those sketches' answers and its own settings, and not of the steps before it (as the extrude's is): a change to an earlier step leaves this body
 * the very same solid, so everything kept for a solid is found again and it is not built again (`dec_per_body_checks`). The roles of its faces by its sketches' own edges, and a sweep's note about a crease, are kept with it and replayed.
 */
function ownSolid(ctx, op, kind, ids, build) {
  const { id: _i, target: _t, mode: _m, together: _g, ...own } = op;
  const ownKey = ids.every((i) => ctx.keyOf?.(i)) ? fingerprint(JSON.stringify([kind, ctx.params, own, ids.map((i) => ctx.keyOf(i))])) : null;
  const kept = ownKey ? prisms.get(ownKey) : null;
  if (kept && (!ctx.roleFigs || kept.roles) && (!ctx.sweepNote || kept.note !== undefined)) {
    prisms.delete(ownKey); prisms.set(ownKey, kept);
    if (ctx.roleFigs) for (const [k, v] of kept.roles) if (!ctx.roleFigs.has(k)) ctx.roleFigs.set(k, v);
    if (ctx.sweepNote && kept.note) ctx.sweepNote.note = kept.note;
    kernelStats.prismsReused++;
    return kept.value;
  }
  kernelStats.prismsBuilt++;
  const had = new Set(ctx.roleFigs ? ctx.roleFigs.keys() : []);
  const value = build();
  if (ownKey && !value.rough) { // (a rough one, the pieces not fused, is not kept: the whole one is asked for next, `in_2198`)
    prisms.set(ownKey, { value, solid: value.solid, roles: ctx.roleFigs ? [...ctx.roleFigs.entries()].filter(([k]) => !had.has(k)) : null, note: ctx.sweepNote ? ctx.sweepNote.note ?? null : undefined });
    keepWithin(prisms, ownKey, value.solid);
  }
  return value;
}

/** How many bodies' own solids were built and how many were kept ones (read by the tests, `dec_per_body_checks`). */
export const kernelStats = { draftsChecked: 0, prismsBuilt: 0, prismsReused: 0, partialBooleans: 0, booleansKept: 0, apartSkipped: 0, failuresKept: 0, spoiledMade: 0 };
/** Forget what is kept of bodies, so that the next answer is worked out from nothing (for the tests: the kept and the worked-out answers are to be the same). */
export function clearKernelCaches() { prisms.clear(); booleans.clear(); validSolids.clear(); uncrossed.clear(); drafts.clear(); memo.clear(); failed.clear(); clearNameCaches(); clearLineage(); }
/** The size (MB) of the kernel's memory above which no step is made (`KERNEL_MEMORY_STOP_MB` in `kernel-async.ts` is the same number: a thread above it is restarted). */
let memoryStopMb = 3300;
export function setMemoryStop(mb) { memoryStopMb = mb; }
const heapMegabytes = () => { try { return Math.round((getOC().wasmMemory?.buffer.byteLength ?? 0) / 1048576); } catch { return 0; } };
const memo = new Map(); // key -> { value, own }
/**
 * Steps that could not be made, by the same key as the answers kept (`memo`): what a step is made from decides whether it can be made, so a step that failed on the same body with the same numbers fails the same way, and
 * is not tried again for as long as it takes (a fillet of a gear's face that the kernel cannot make took ten seconds to find out, and was found out three times in one change: by the change, by the answer that came after
 * it and by taking the step back). Only the answer of a whole (not a rough) try is kept, and not a failure of the kernel's memory or of a thread that went: those are of the moment, not of the step.
 */
const failed = new Map(); // key -> the error
const FAILED_COUNT = 200;
const ofTheMoment = (e) => /memory|out of|abort|unreachable|worker|stack|RuntimeError/i.test(`${e?.name ?? ""} ${e?.message ?? e}`);
/** What a failure thrown by the kernel itself says (it is a `WebAssembly.Exception`, not an `Error`), or null when it cannot be read. */
const kernelSays = (e) => { try { return typeof WebAssembly.Exception === "function" && e instanceof WebAssembly.Exception ? getOC().getExceptionMessage(e).join(" ") : null; } catch { return null; } };
/** Whether a failure is the step's own, to be found again the same way, and not one of the moment. A failure thrown by the kernel is kept only when it can be read, is not one of memory and the kernel has room (a failure for want of memory can be thrown under another name). */
function lasting(e) {
  if (e instanceof Error) return !ofTheMoment(e);
  const said = kernelSays(e);
  return said !== null && !/memory|bad_alloc|alloc/i.test(said) && heapMegabytes() < 2000;
}
const rememberFailure = (key, e) => { if (!lasting(e)) return; failed.delete(key); failed.set(key, e); while (failed.size > FAILED_COUNT) failed.delete(failed.keys().next().value); };
/**
 * The answers kept for the steps, the oldest forgotten first once they hold more than `MEMO_FACES` faces of their own (a step's own are the faces its answer has beyond its target's, the answers of a row of steps
 * sharing the solids of the bodies before them) or `MEMO_COUNT` answers. A count of 96 was a cliff at 48 plain parts (a sketch and a push each), after which every step made them all again (`in_857`).
 */
const MEMO_FACES = 150000, MEMO_COUNT = 2000;
const remember = (key, entry) => {
  memo.delete(key);
  memo.set(key, entry);
  let total = 0;
  for (const e of memo.values()) total += e.own ?? 1;
  while (memo.size > 1 && (total > MEMO_FACES || memo.size > MEMO_COUNT)) { const [k0, e0] = memo.entries().next().value; total -= e0.own ?? 1; memo.delete(k0); }
};

/**
 * A short name for a long text (two 32-bit hashes together). What an operation was worked out from includes what the operations it uses were worked out from, so written out in full a key is as long as
 * the chain behind it, and the keys of a chain of a hundred operations are the square of that (`in_252`: most of the time of a history of moves was spent writing and comparing them).
 */
function fingerprint(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}:${text.length}`;
}

/** Operations that change a face, an edge or a round wall of one body: with several bodies they work on the body that holds it and leave the others alone, even when what is pulled goes into another body (`in_270`). */
const LOCAL = {
  faceExtrude: (op) => [op.ref?.point],
  faceExtend: (op) => [op.ref?.point],
  faceTilt: (op) => [op.ref?.point],
  cylRadius: (op) => [op.ref?.center],
  cylMove: (op) => [op.ref?.center],
  cylDraft: (op) => [op.ref?.center],
  edgeMod: (op) => [].concat(op.ref ?? []).map((r) => r.mid),
  shell: (op) => [op.refs?.[0]?.point ?? op.keep?.[0]?.point ?? op.point], // (a hollow of one of several bodies: the body that has the first face named, or the point a closed one was made at)
};
/**
 * A copy of a body cut into pieces (`dec_split_screen`), with loose dowels. Flat planes: `grid` lists the cuts along x, y and z, each measured from the body's low side. Pie slices (`slices`): `n` of them round an axis
 * through the middle of the body, the first starting `turn` degrees round from the next axis, with a round core of radius `core` left in the middle where that is not 0, and the grid's cuts along that axis alone.
 * The pieces stand beside the body, `spread` apart; a dowel stands in the gap between the two pieces it joins, and each of them has a hole for half of it, `clearance` wider than the dowel.
 */
function splitGrid(op, ctx) {
  const target = ctx.get(op.target, "solid");
  const one = op.body && (target.markers?.length ?? 0) > 1 ? lumpOf(target.shape, target.markers, op.body) : null;
  if (op.body && (target.markers?.length ?? 0) > 1 && !one) throw new Error("that body is not there any more");
  bodyGone(op, target.markers ?? []);
  const t = one ? one.lump : target.shape;
  const b = bounds(t);
  const size = [0, 1, 2].map((i) => b.max[i] - b.min[i]);
  const cuts = [op.grid.x, op.grid.y, op.grid.z].map((list, i) => [...new Set(list)].filter((v) => v > 1e-3 && v < size[i] - 1e-3).sort((p, q) => p - q));
  const edges = cuts.map((c, i) => [b.min[i] - 1, ...c.map((v) => b.min[i] + v), b.max[i] + 1]);
  const spread = Math.max(0, op.spread);
  const cells = new Map(), joins = [];
  const piece = (key, shape, move) => { if (solidsOf(shape).length && measureVolume(shape) > 1e-6) cells.set(key, { shape, move, holes: [], boxes: [] }); };
  const join = (from, to, joint, face = "from") => { if (cells.has(from) && cells.has(to)) joins.push({ from: cells.get(from), to: cells.get(to), joint, face }); };
  const tooMany = (n) => { if (n > 512) throw new Error("that is more than 512 pieces: use a bigger piece size"); }; // (a guard against a slip in typing, not a limit of the method)
  if (op.draw) return splitDrawn(op, { target, t, b, size, spread });
  if (op.slices) splitSlices(op.slices, { t, b, size, edges, spread, cells, piece, join, tooMany });
  else {
    const count = cuts.map((c) => c.length + 1);
    tooMany(count[0] * count[1] * count[2]);
    for (let i = 0; i < count[0]; i++) for (let j = 0; j < count[1]; j++) for (let k = 0; k < count[2]; k++) {
      const at = [i, j, k];
      const shape = t.clone().intersect(makeBox(at.map((v, a) => edges[a][v]), at.map((v, a) => edges[a][v + 1])));
      // beside the body along x, and spread about the body's own middle across it
      piece(at.join(), shape, at.map((v, a) => (a === 0 ? size[0] + 20 + v * spread : (v - (count[a] - 1) / 2) * spread)));
    }
    for (let i = 0; i < count[0]; i++) for (let j = 0; j < count[1]; j++) for (let k = 0; k < count[2]; k++) for (let a = 0; a < 3; a++) {
      const at = [i, j, k], o = [0, 0, 0];
      o[a] = edges[a][at[a] + 1];
      join(at.join(), at.map((x, q) => (q === a ? x + 1 : x)).join(), flatJoint(o, [0, 1, 2].map((q) => (q === a ? 1 : 0))));
    }
  }
  return keyed(op, target, t, cells, joins, []);
}

/**
 * Dowels for the joints of a split, the holes cut, and the pieces stood apart beside the body (`splitGrid`, `splitDrawn`). A joint names two pieces and the face they share; with `strokes` it is a joint of a drawn cut,
 * whose face may be only partly shared, and a drawn line with no joint of its own has cut nothing.
 */
function keyed(op, target, t, cells, joins, strokes) {
  const meshes = new Map(); // (a piece is meshed once, before any hole is cut in it)
  const meshOf = (c) => { if (!meshes.has(c)) meshes.set(c, c.shape.mesh({ tolerance: 0.05, angularTolerance: 0.3 })); return meshes.get(c); };
  // (is there material all round a hole of this size: `room` out from the line, `depth` each way from the joint)
  const solidRound = (p, d, room, depth) => measureVolume(t.clone().intersect(makeCylinder(room, 2 * depth, p.map((x, k) => x - d[k] * depth), d))) >= 0.98 * 2 * Math.PI * room * room * depth;
  const { placed, used, unkeyed } = placeDowels(joins, op.dowel, { meshOf, solidRound });
  const cylinder = (h) => makeCylinder(h.r, h.len, h.from, h.d);
  const pins = placed.map(cylinder);
  for (const c of cells.values()) if (c.holes.length) c.holes = c.holes.map(cylinder);
  for (const c of cells.values()) if (c.holes.length) c.shape = c.shape.cut(makeCompound(c.holes));
  const pieces = [...cells.values()].flatMap((c) => lumpsOf(c.shape).map((lump) => lump.translate(c.move)));
  const loose = strokes.filter((s, i) => !used.has(i) && !(s.loop && !s.n)).length; // (a curved cut takes no dowel, and is not looked for)
  const notes = [...(unkeyed ? [`joints with no dowel: ${unkeyed}`] : []), ...(loose ? [`lines that cut nothing: ${loose}`] : [])];
  return { kind: "solid", shape: makeCompound([...lumpsOf(target.shape), ...pieces, ...pins]), ...(notes.length ? { note: notes.join("; ") } : {}) };
}

/** A solid without the loose faces a splitter leaves inside it (a drawn line that stopped part way through). */
function withoutInner(shape) {
  const oc = getOC(), shells = shellsOf(shape);
  const outer = shells.filter((s) => s.wrapped.Orientation() !== oc.TopAbs_Orientation.TopAbs_INTERNAL);
  if (outer.length === shells.length) return shape;
  const make = new oc.BRepBuilderAPI_MakeSolid();
  try {
    for (const s of outer) make.Add(oc.TopoDS.Shell(s.wrapped));
    return cast(make.Solid());
  } finally { make.delete(); }
}

/** A solid split by flat faces: the solids it comes to. */
function splitByFaces(shape, quads) {
  let faces;
  try { faces = quads.map((q) => makePolygon(q)); } catch { throw new Error("the part could not be cut along those lines"); }
  if (!faces.length) throw new Error("draw a line on the part first");
  const oc = getOC();
  const splitter = new oc.BRepAlgoAPI_Splitter(), args = new oc.NCollection_List_TopoDS_Shape(), tools = new oc.NCollection_List_TopoDS_Shape();
  let made;
  try {
    args.Append(shape.wrapped);
    for (const f of faces) tools.Append(f.wrapped);
    splitter.SetArguments(args);
    splitter.SetTools(tools);
    splitter.Build();
    if (!splitter.IsDone() || splitter.HasErrors()) throw new Error("the part could not be cut along those lines");
    made = cast(splitter.Shape());
  } finally { args.delete(); tools.delete(); splitter.delete(); }
  return solidsOf(made).filter((s) => measureVolume(s) > 1e-6).map(withoutInner);
}

/**
 * Cuts drawn on the part (`dec_split_screen`): each line's points, and the way the person was looking; each side of a line is a flat face run that way right through the body, and the body is split by all of them
 * together, so lines that only separate a piece between them do. The pieces stand beside the body, moved out from its middle.
 */
function splitDrawn(op, { target, t, b, size, spread }) {
  const long = 2 * Math.hypot(...size) + 10;
  const { planes, unit } = strokeCuts(op.draw, b.min, long);
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], less = (p, q) => p.map((x, i) => x - q[i]);
  const [through, stopping] = inStages(op.draw);
  let solids = splitByFaces(t, strokeCuts(through, b.min, long).quads);
  for (const seam of stopping) {
    const held = heldPieces(seam, b.min, solids, (s, p) => measureVolume(s.clone().intersect(makeBox(p.map((x) => x - 0.02), p.map((x) => x + 0.02)))) > 1e-8);
    const { quads } = strokeCuts(seam, b.min, long);
    solids = solids.flatMap((s) => (held.has(s) ? splitByFaces(s, quads) : [s]));
  }
  if (solids.length > 512) throw new Error("that is more than 512 pieces: use a bigger piece size");
  if (op.inplace) { // (the Part cutter, `dec_part_cutter`: the pieces stay where they are, in the place of the body)
    if (solids.length < 2) throw new Error("that line does not cut through the part");
    const others = lumpsOf(target.shape).filter((lump) => !(op.body && t !== target.shape ? lump.wrapped.IsSame(t.wrapped) : true));
    return { kind: "solid", shape: makeCompound([...others, ...solids]) };
  }
  const middle = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2), back = unit(op.draw[0].d).map((x) => -x);
  const at = [];
  const cells = new Map(solids.map((shape, i) => {
    const box = bounds(shape), c = [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2);
    const under = at.filter((q) => Math.hypot(...less(q, c)) < spread / 2).length; // (a plug and its ring share a middle: the later one is drawn out toward the person)
    at.push(c);
    const move = c.map((x, k) => (x - middle[k]) * 0.35 + back[k] * under * (spread + size.reduce((s, v, j) => s + v * Math.abs(back[j]), 0)));
    move[0] += size[0] * 1.3 + 20;
    return [i, { shape, move, holes: [], boxes: [] }];
  }));
  const joins = [];
  for (const { joint, lines } of planes) for (const [i, from] of cells) for (const [j, to] of cells) if (i !== j) joins.push({ from, to, joint, face: "from", pair: true, lines });
  return keyed(op, target, t, cells, joins, op.draw);
}

/** The pieces of a pie-sliced body and where they join (`splitGrid`). */
function splitSlices({ axis: a, n, turn, core }, { t, b, size, edges, spread, cells, piece, join, tooMany }) {
  const [u, v] = [(a + 1) % 3, (a + 2) % 3];
  const levels = edges[a].length - 1, theta = (2 * Math.PI) / n, start = (turn * Math.PI) / 180;
  tooMany((n + (core > 0 ? 1 : 0)) * levels);
  const reach = 2 * Math.hypot(size[0], size[1], size[2]) + 10;
  const at = (du, dv, h) => { const p = [0, 0, 0]; p[a] = h; p[u] = (b.min[u] + b.max[u]) / 2 + du; p[v] = (b.min[v] + b.max[v]) / 2 + dv; return p; };
  const way = [0, 1, 2].map((k) => (k === a ? 1 : 0));
  const dir = (angle, q = 0) => { const d = [0, 0, 0]; d[u] = Math.cos(angle + q); d[v] = Math.sin(angle + q); return d; };
  // the half of space on one side of a plane through the axis
  const side = (angle, lo, hi, ahead) => makeBox(at(-reach, ahead ? 0 : -reach, lo), at(reach, ahead ? reach : 0, hi)).rotate((angle * 180) / Math.PI, at(0, 0, 0), way);
  const out = n > 1 ? Math.max(spread / (2 * Math.sin(Math.PI / n)), core > 0 ? spread : 0) : 0;
  const base = (k, radial) => { const m = [0, 0, 0]; m[a] = (k - (levels - 1) / 2) * spread; if (radial !== null) { m[u] = out * Math.cos(radial); m[v] = out * Math.sin(radial); } m[0] += size[0] + 20 + out; return m; };
  const rod = (lo, hi) => makeCylinder(core, hi - lo, at(0, 0, lo), way);
  for (let k = 0; k < levels; k++) {
    const [lo, hi] = [edges[a][k], edges[a][k + 1]];
    for (let i = 0; i < n; i++) {
      const a0 = start + i * theta;
      let shape = t.clone().intersect(side(a0, lo, hi, true));
      if (n > 2) shape = shape.intersect(side(a0 + theta, lo, hi, false));
      if (core > 0) shape = shape.cut(rod(lo, hi));
      piece(`${i},${k}`, shape, base(k, a0 + theta / 2));
    }
    if (core > 0) piece(`c,${k}`, t.clone().intersect(rod(lo, hi)), base(k, null));
  }
  const middle = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2);
  for (let k = 0; k < levels; k++) {
    for (let i = 0; i < n; i++) {
      const a0 = start + i * theta, a1 = a0 + theta, here = `${i},${k}`;
      // across the flat face between this slice and the next
      const ahead = dir(a1);
      join(here, `${(i + 1) % n},${k}`, flatJoint(at(0, 0, 0), dir(a1, Math.PI / 2), (p) => [0, 1, 2].reduce((s, q) => s + (p[q] - (q === a ? 0 : middle[q])) * ahead[q], 0) > -1e-3));
      // to the slice above
      if (k + 1 < levels) join(here, `${i},${k + 1}`, flatJoint(at(0, 0, edges[a][k + 1]), way));
      // out from the core
      if (core > 0) join(`c,${k}`, here, roundJoint(a, middle, core, a0 + theta / 2, theta / 2), "to");
    }
    if (core > 0 && k + 1 < levels) join(`c,${k}`, `c,${k + 1}`, flatJoint(at(0, 0, edges[a][k + 1]), way));
  }
}

// a preview of an extrusion (`in_1064`) may leave out the boolean for a figure that is apart from the bodies it is near
{
  const extrude0 = OPS.extrude;
  OPS.extrude = (op, ctx) => { apartOk = !!op.preview; try { return extrude0(op, ctx); } finally { apartOk = false; } };
}
// a sweep may say that its sides crease (`in_655`): the note goes with its result like the notes of a fillet
{
  const sweep0 = OPS.sweep;
  OPS.sweep = (op, ctx) => { const sink = {}; ctx.sweepNote = sink; try { const v = sweep0(op, ctx); return sink.note && v?.kind === "solid" ? { ...v, note: sink.note } : v; } finally { ctx.sweepNote = null; } };
}

/**
 * A step that names its body (`op.body`: a move, a turn, a scale, a repeat or a reshape of one body) when the model has one body left, and it is another (`in_2997`, row 5 of
 * `docs/reviews/modelling_session_2026-12-17.md`): the body the step names is gone, which is an error on the step, as it is among several bodies. Before, a named body was only looked up among several, and
 * with one left the step was done to that one: a copy of a repeat lifted by a Move, the repeat then changed so its copies ran into one body, and the whole body was lifted with no word. A step that names no
 * body (every step made with one body), and a body that is told by no marker, are as before.
 */
/** Whether the model has one body left and it is another than the one named (the one body left carries the first body's name; where it is plainly another of them it says which, `is`, `oneLeft` in `bodies.mjs`: a step that names that one names the body that is there). */
const namesAnother = (body, markers) => !!body && markers?.length === 1 && markers[0].id !== body && markers[0].is !== body;
function bodyGone(op, markers) {
  if (namesAnother(op.body, markers)) throw new Error(BODY_NOT_THERE);
}

/** The steps of `LOCAL` that name a flat face ({ n, d, point } or a name): their body is told by that face when the point is in the boxes of several (`faceOfStep`). */
const FACE_LOCAL = { faceExtrude: true, faceExtend: true, faceTilt: true };
/**
 * The flat face a step names, as it is in the whole model now (by its name when the model keeps names, `namedRef`; else the numbers the step carries), for choosing the body the step works on; null when it cannot be
 * read here (the step then says why itself, as before).
 */
function faceOfStep(op, ctx) {
  if (!FACE_LOCAL[op.type] || !op.ref) return null;
  try { const ref = namedRef(op, ctx); return ref?.point && (ref.n || ref.axis !== undefined) ? ref : null; } catch { return null; }
}
/**
 * For a hollow of one of several bodies, the first face it names, where the model has it now by its lasting name, when that and not the point it was picked at has to say the body (item 11 of
 * `docs/naming_field_test.md`: the two had moved or swapped size, the point was in the other one, and the face, still there, was "not found"). Only when the body at that point has no face at all on the named
 * face's plane, facing its way: where it has one, either could be meant (the names of a cut body's faces pass between its pieces), and the step is made as before, with what that says of itself. Null then, and
 * for a round face and a face with no name.
 */
function hollowFace(op, ctx, from) {
  const r = op.type === "shell" ? op.refs?.[0] ?? op.keep?.[0] : null;
  // (only the wall a drawn line made: its name stays that wall's. A rank name, and an end of a body, pass between the pieces of a split, and the wrong face of the wrong body would be opened with no word)
  if (!r?.name || r.curved || !/:side:d\/[^#^|]+$/.test(r.name)) return null;
  try {
    const names = ctx.peek(op.target, "solid").faceNames ?? [], mine = names.find((m) => m.name === r.name);
    if (!mine || names.some((m) => m.name.startsWith(`${r.name}#`) || m.name.startsWith(`${r.name}^`))) return null; // (in pieces)
    const ref = refOfName(names, r.name);
    const at = LOCAL.shell(op)[0], here = ref?.point && at ? lumpAt(from.shape, at) : null;
    if (!here) return null;
    const { n, d } = refPlane(ref);
    if (r.n && r.n.some((v, k) => Math.abs(v - n[k]) > 1e-3)) return null; // (turned since it was picked)
    // (another face of the model on the same plane, facing the same way: the other half's, and either could be meant)
    if (names.some((m) => m !== mine && !m.kind && m.n[0] * n[0] + m.n[1] * n[1] + m.n[2] * n[2] > 1 - 1e-6 && Math.abs(n[0] * m.c[0] + n[1] * m.c[1] + n[2] * m.c[2] - d) <= 1e-3)) return null;
    return flatFacing(here.lump, n).some((f) => { const c = f.center; return Math.abs(n[0] * c.x + n[1] * c.y + n[2] * c.z - d) <= 1e-3; }) ? null : ref;
  } catch { return null; }
}
/** How well a solid has the flat face of `ref` (for `lumpAt`): a face facing that way, on that plane, its box holding the point (as `findFace` first looks for it); the number is how far that face's middle is from the point. Null: it has no such face. */
const faceFit = (ref) => (solid) => {
  const { n, d } = refPlane(ref), tol = 1e-3;
  let best = null;
  for (const f of flatFacing(solid, n)) {
    const c = f.center;
    if (Math.abs(n[0] * c.x + n[1] * c.y + n[2] * c.z - d) > tol) continue;
    const [lo, hi] = f.boundingBox.bounds;
    if (ref.point.some((p, i) => p < lo[i] - tol || p > hi[i] + tol)) continue;
    const gap = Math.hypot(c.x - ref.point[0], c.y - ref.point[1], c.z - ref.point[2]);
    if (best === null || gap < best) best = gap;
  }
  return best;
};

/** The lines a round or a chamfer names, as they are in the whole model now (by their lasting names where the model keeps names, `namedEdgeRefs`). */
const linesOfStep = (op, ctx) => linesNamed(ctx, op.target, op.ref ?? []);
/**
 * For a step that says which body it is on (`op.ofBody`, `in_2803`) and names no flat face to pull: whether a solid has what the step names (for `lumpAt`'s `same`: 0 when it has, null when not), or null when
 * that cannot be asked here (a round wall, a hollow with no face open: the bodies are then told by how near the middles of their boxes are). The lines of a round or a chamfer: every one of them, exactly where
 * the step has it (`edgeMatches`; by its lasting name where the model keeps names). A hollow: its first face.
 */
function sameOfStep(op, ctx) {
  try {
    if (op.type === "edgeMod") {
      const refs = linesOfStep(op, ctx);
      return refs.length ? (solid) => { const edges = edgesOf(solid); return refs.every((r) => edges.some((e) => edgeMatches(e, r))) ? 0 : null; } : null;
    }
    if (op.type === "shell") { const ref = op.refs?.[0] ?? op.keep?.[0]; return ref?.point && (ref.n || ref.axis !== undefined) ? faceFit(ref) : null; }
  } catch { /* (the step says why itself, as before) */ }
  return null;
}
/** The one body the faces named by the lines of a round or a chamfer are on (each line `A|B`, each face saying its body); null when they do not say, or say two. */
function bodyOfLines(op, ctx, from) {
  if (op.type !== "edgeMod") return null;
  try {
    const faces = from.faceNames ?? [], of = new Set();
    for (const r of linesOfStep(op, ctx)) for (const side of (r.name ?? "").replace(/#\d+$/, "").split("|")) of.add((faces.find((m) => m.name === side) ?? faces.find((m) => m.also?.includes(side)))?.body);
    return of.size === 1 ? [...of][0] ?? null : null;
  } catch { return null; }
}
/** What is said of a round or a chamfer whose lines two bodies have in the same place, when the step does not say for certain which one. */
const TWO_BODIES_LINE = "two bodies have this edge in the same place: check which one was changed";
/** Which way the faces of `solid` that the line `ref` lies between face at the line's middle (outward, sorted, written as in an edge's signature); empty when the solid has no such line. */
function sidesOfLine(solid, ref) {
  const edge = edgesOf(solid).find((e) => edgeMatches(e, ref));
  if (!edge) return "";
  return facesOf(solid).filter((f) => f.edges.some((e) => e.hashCode === edge.hashCode && e.wrapped.IsSame(edge.wrapped))).map((f) => {
    const n = f.geomType === "PLANE" ? f.normalAt() : f.normalAt(ref.mid);
    const l = Math.hypot(n.x, n.y, n.z) || 1;
    return normalKey([n.x / l, n.y / l, n.z / l]);
  }).sort().join("/");
}
/**
 * For `lumpAt`'s `alike` (`in_2803`, after review): whether a round or a chamfer would be the same step on two solids that both have its lines. Each line lies between faces that face the same ways on both: so
 * it is of two bodies in the same place there (two equal blocks, or one of them pulled taller: the lines at the bottom), and not of two bodies that only touch (a block standing on a plate has the plate's top
 * edge exactly, between its own bottom and side: another round). Null for any other step, and when it cannot be asked.
 */
function alikeOfStep(op, ctx) {
  if (op.type !== "edgeMod") return null;
  try { const refs = linesOfStep(op, ctx); return (a, b) => refs.every((r) => sidesOfLine(a, r) === sidesOfLine(b, r)); } catch { return null; }
}
/**
 * A step that names a flat face and says no body, written while a name could go over to another body's face (`nameFaces` before `in_2997`; the body was not written before 2026-12-14, the name from
 * 2026-12-07 on): of two level blocks, the first top pulled, the pull of the second top was written with the first top's name and the second top's plane and point. The name is on its own body's face again
 * now, which is not the face the step wrote, and the step was refused ("face not found"); before, it was made. Such a step is told by both of these: the body the name is on has no face at the plane and
 * point the step wrote, and another body has one exactly there. It is then read by what it wrote, as a step with no name is. A face that only moved (the name's body made taller) has no other body's face
 * at its old point, and goes by its name as before; so does a pull made before the moves it was recorded after (`moved`: its numbers are of another place).
 */
function swappedName(op, results, note) {
  if (op.type === "lip") return op; // (each face of a connector is looked for on its own body, and two pieces of a cut share one: its name on the other body is no older name)
  if (!FACE_LOCAL[op.type] || !op.ref?.name || op.ref.moved || !op.ref.point || !(op.ref.n || op.ref.axis !== undefined) || !op.target) return op;
  const from = results.get(op.target)?.value;
  if (from?.kind !== "solid" || (from.markers?.length ?? 0) < 2) return op;
  try {
    const at = (from.faceNames ?? []).find((x) => x.name === op.ref.name) ?? (from.faceNames ?? []).find((x) => x.also?.includes(op.ref.name));
    const own = at?.body !== undefined ? lumpOf(from.shape, from.markers, at.body) : null;
    if (!own) return op;
    const fit = faceFit(op.ref), there = (solid) => { const v = fit(solid); return v !== null && v <= BOX_SLACK; };
    if (there(own.lump) || !own.rest.some(there)) return op;
    note?.(TURNED_BACK); // (the name and the numbers say different bodies: the numbers are used, and that is said)
    const { name: _name, others: _others, ...ref } = op.ref;
    return { ...op, ref };
  } catch { return op; }
}
/**
 * A step that says which body it is on (`op.ofBody`) and names a face or lines by lasting names, with the names it was given of the other faces (lines) that lay in exactly the same place when it was made
 * (`others`; `in_2803`, after review): the step as it reads with, of those names, the one whose face (every line) the step's body has now, exactly. The app has one part for two faces in the same place and one
 * name for it, which may be the other body's; while the two bodies stand in the same place either name finds the same place and the first is kept, and once they do not (an earlier move changed, left out, or
 * the step put before it) the name of the step's own body is the one that is on it. A step with no such names, or whose body has none of them, is as it was written.
 */
function namedOnBody(op, ctx, results) {
  const note = (m) => ctx.note?.(m);
  if (op.ref?.cuts && op.ref.side) return op; // (a piece told by what bounds it, `pickedSide`: the face's name may be on another body than the step's, which is not an older name)
  if (op.ref?.cuts && op.target && op.type !== "split") { // (a face in pieces is found piece by piece, `splitStep`: nothing of the step's names or numbers is rewritten here)
    const names = results.get(op.target)?.value?.faceNames;
    const got = piecesOf(names, op.ref.name, op.ref.cuts, ctx.order);
    if (got.faces.length > 1 || got.unsure) return op; // (not sure which piece: `splitStep` chooses by where the face was)
  }
  if (!op.ofBody) return swappedName(op, results, ctx.note);
  const from = op.ofBody && LOCAL[op.type] && op.target ? results.get(op.target)?.value : null;
  if (from?.kind !== "solid" || (from.markers?.length ?? 0) < 2) return op;
  try {
    const solid = lumpOf(from.shape, from.markers, op.ofBody)?.lump;
    if (!solid) return op;
    if (FACE_LOCAL[op.type] && op.ref?.name) {
      const has = (name) => { const ref = refOfName(from.faceNames, name); const v = ref ? faceFit(ref)(solid) : null; return v !== null && v <= BOX_SLACK; };
      const name = [op.ref.name, ...(op.ref.others ?? [])].find(has);
      if (name) return name !== op.ref.name ? { ...op, ref: { ...op.ref, name } } : op;
      // The step's body has no face of the name, and the name is on a face of another body (`in_2997`, row 4 of `docs/reviews/modelling_session_2026-12-17.md`): a file made while a name could go over to
      // another body's face (`nameFaces` before it kept a name with its body) wrote that name for a face of this body. The name is not this step's face, and it is not a name the body has lost either: while
      // the step's own body has the face at the plane and point the step wrote, that is the face, as for a step that wrote no name. Where it has none there (the face moved, or it is on a piece a cut
      // split off), and for a pull made before the moves it was recorded after (`moved`: its numbers are of another place), the step is as it was written.
      const at = (from.faceNames ?? []).find((x) => x.name === op.ref.name) ?? (from.faceNames ?? []).find((x) => x.also?.includes(op.ref.name));
      if (!op.ref.moved && at && at.body !== undefined && at.body !== op.ofBody && op.ref.point && (op.ref.n || op.ref.axis !== undefined)) {
        const v = faceFit(op.ref)(solid);
        if (v !== null && v <= BOX_SLACK) { note(TURNED_BACK); const { name: _name, others: _others, ...ref } = op.ref; return { ...op, ref }; }
      }
      return op;
    }
    if (op.type === "edgeMod" && from.edgeNames && [].concat(op.ref ?? []).some((r) => r?.name && r.others?.length)) {
      const edges = edgesOf(solid);
      const has = (r, name) => { try { const now = namedEdgeRefs(from.edgeNames, [{ ...r, name }], from.faceNames, ctx.order); return now.length > 0 && now.every((q) => edges.some((e) => edgeMatches(e, q))); } catch { return false; } };
      let changed = false;
      const ref = [].concat(op.ref).map((r) => { const name = r?.name && r.others?.length ? [r.name, ...r.others].find((x) => has(r, x)) : null; if (!name || name === r.name) return r; changed = true; return { ...r, name }; });
      return changed ? { ...op, ref } : op;
    }
  } catch { /* (the step says why itself, as before) */ }
  return op;
}
/**
 * A step saved while the floor of a pocket went by its kept cutter's face name (`turnedBack`): the step with its faces and lines named as the body names them now, and whether anything was renamed, which is said
 * (`TURNED_BACK`). `op` itself when nothing was.
 */
function namedNow(op, results) {
  const from = op.target ? results.get(op.target)?.value : null;
  if (op.type === "lip" || from?.kind !== "solid" || !from.faceNames) return { op, renamed: false }; // (a connector, as in `swappedName`: the other side of a shared face is no older name)
  let renamed = false;
  const one = (r) => {
    if (!r?.name) return r;
    const name = r.mid ? turnedBackEdge(from.edgeNames, r) : turnedBack(from.faceNames, r.name, r.n, r.point, op.ofBody);
    if (!name) return r;
    renamed = true;
    return { ...r, name };
  };
  const out = { ...op };
  for (const k of ["ref", "refs", "keep", "face"]) if (op[k] && typeof op[k] === "object") out[k] = Array.isArray(op[k]) ? op[k].map(one) : one(op[k]);
  return renamed ? { op: out, renamed } : { op, renamed };
}
/** Where the face or the lines a step names by lasting names are in the whole model now, for choosing its body (`run`; first for a step that says its body, `in_2803`, after review, and since `in_3037` for any step with names); null when it names none that way or they cannot be read. */
function placesNow(op, ctx) {
  try {
    if (FACE_LOCAL[op.type]) return op.ref?.name ? [faceOfStep(op, ctx)?.point].filter(Boolean) : null;
    if (op.type === "edgeMod") return [].concat(op.ref ?? []).some((r) => r?.name) ? linesOfStep(op, ctx).map((r) => r.mid) : null;
  } catch { /* (as it is written) */ }
  return null;
}

/** A step that asks whether its cut comes out of the far side, as the same step is written when it does not ask (`dec_feature_through_cut`): the ways that are kept stay, the ways to be judged go, and with them the marks of the figures of the other way when nothing is left to tell. The order of what it says is kept, so it reads the same. */
function unasked(op) {
  const kept = typeof op.through === "object" ? { ...(op.through.fwd === 1 ? { fwd: 1 } : {}), ...(op.through.back === 1 ? { back: 1 } : {}) } : null;
  const through = kept && Object.keys(kept).length ? kept : undefined;
  return { ...op, through, ...(!through && op.also ? { also: op.also.map((f) => { if (!f.back) return f; const { back: _b, ...rest } = f; return rest; }) } : {}) };
}
/**
 * A pull that the graph put in front of another body's scale (`apart` on the op: each such scale's body and factor; `floatRounds` in `graph.ts`, question 2 of `in_2977`) keeps its distance, as that scale
 * was of another body. Whether it is another body is known only here: a scale that names a body scales the whole model when the one body left is that body (`transform`; when it is another, the scale is in error, `bodyGone`), and the body it names may be the one the
 * pulled face is on (`on`: that body's place among the model's, null when the pull is made on the whole). The distance is divided by every such scale that does act on the pulled face's body, as the graph
 * divides it by a scale of the whole model (`distanceBack`).
 */
function apartScale(op, from, on) {
  if (!Array.isArray(op.apart) || !op.apart.length || from?.kind !== "solid") return op;
  const many = (from.markers?.length ?? 0) > 1;
  let k = 1;
  for (const a of op.apart) {
    if (!(a.scale > 0)) continue;
    // (with one body left the scale acts on it only when it names that body; when it names another it is in error and scales nothing, `bodyGone`: the distance is then the step's own)
    if (many ? on !== null && lumpOf(from.shape, from.markers, a.body)?.index === on : !namesAnother(a.body, from.markers)) k *= a.scale;
  }
  if (k === 1) return op;
  return op.type === "cylRadius" ? { ...op, delta: op.delta / k } : { ...op, distance: op.distance / k };
}
/**
 * A step made while bodies were hidden (`op.spare`: their names, `dec_hidden_bodies`) is made on the other bodies as if those were not there, and they are put back as they were. A body the step itself names is
 * not set aside.
 */
function run(op, ctx, results) {
  const from = op.target ? results.get(op.target)?.value : null;
  if (!op.spare?.length || from?.kind !== "solid") return runOn(op, ctx, results);
  const named = new Set([op.body, op.ofBody, ...(op.bodies ?? [])]);
  const aside = (from.markers ?? []).filter((m) => op.spare.includes(m.id) && !named.has(m.id));
  const found = aside.length ? lumpsByName(from.shape, from.markers, aside.map((m) => m.id)) : null;
  if (!found) { if (aside.length) ctx.note?.(HIDDEN_GUESS); return runOn(op, ctx, results); }
  const lumps = lumpsOf(from.shape);
  const where = found.rest.map((l) => lumps.indexOf(l));
  const markers = from.markers.filter((m) => !aside.includes(m)).map((m) => (Number.isInteger(m.lump) ? { ...m, lump: where.indexOf(m.lump) } : m));
  const spared = found.picked.map((l) => l.clone());
  const said = aside.map((m, i) => ({ id: m.id, key: solidKey(spared[i]) })); // (the very solids they were: they keep their names)
  // every body set aside: a pull makes a body of its own, and there is nothing for anything else to work on
  if (!found.rest.length) {
    if (op.type !== "extrude" && op.type !== "revolve" && op.type !== "loft" && op.type !== "sweep") throw new Error("the bodies are all hidden");
    if (op.mode === "cut") throw new Error("there is nothing to cut: the bodies are all hidden");
    const made = runOn({ ...op, target: undefined, mode: "new" }, ctx, results);
    return made.kind === "solid" ? { ...made, pins: [...(made.pins ?? []), ...said], shape: makeCompound([...spared, ...lumpsOf(made.shape)]) } : made;
  }
  const worked = { ...from, markers, shape: found.rest.length === 1 ? found.rest[0] : makeCompound(found.rest) };
  if (from.faceNames) Object.defineProperty(worked, "edgeNames", { get: () => from.edgeNames, enumerable: true, configurable: true });
  const copy = () => ({ ...worked, shape: worked.shape.clone() });
  const only = { ...ctx, get: (id, kind) => (id === op.target ? copy() : ctx.get(id, kind)), peek: (id, kind) => (id === op.target ? worked : ctx.peek(id, kind)) };
  const value = runOn(op, only, new Map(results).set(op.target, { ...results.get(op.target), value: worked }));
  if (op.region) return value;
  if (value.kind === "empty") return { kind: "solid", shape: makeCompound(spared), note: "this cut the whole body away; the hidden bodies stay", ...(value.doubt ? { doubt: value.doubt } : {}) };
  if (value.kind !== "solid") return value;
  // (a move or a turn of everything in view moves the names of those bodies only, as `withoutLater` does)
  const tf = value.tf && !value.tf.only ? { ...value.tf, only: markers.map((m) => m.id), box: found.rest.map((l) => quickBox(l)) } : value.tf;
  return { ...value, ...(tf ? { tf } : {}), pins: [...(value.pins ?? []), ...said], shape: makeCompound([...spared, ...lumpsOf(value.shape)]) };
}
function runOn(op0, ctx, results) {
  const told = {};
  try { return runSplit(op0, ctx, results, told); } catch (e) { if (told.undivided && e && typeof e === "object") e.undivided = told.undivided; throw e; }
}
function runSplit(op0, ctx, results, told) {
  const from = op0.target ? results.get(op0.target)?.value : null;
  let op = op0;
  const split = splitStep(op, ctx, from);
  if (split?.value) return split.value;
  if (split) op = split.op;
  if (split?.undivided) told.undivided = split.undivided;
  const doubted = (value) => (value.kind !== "solid" || !(split?.doubt || split?.undivided) ? value : { ...value, ...(split.doubt ? { doubt: allDoubts([split.doubt, value.doubt]) } : {}), ...(split.undivided ? { undivided: split.undivided } : {}) });
  const many = !!LOCAL[op.type] && from?.kind === "solid" && (from.markers?.length ?? 0) > 1;
  // (the body the step says its face is on, `op.ofBody`, `in_2803`: of two bodies in the same place, which have the same face in the same place, the first in the list was taken whichever was picked. It is
  // taken only where it answers no worse than the solid found without it, `lumpAt`; a step that does not say, and a body that is not there, are as before)
  const own = many && op.ofBody ? lumpOf(from.shape, from.markers, op.ofBody)?.index ?? -1 : -1;
  // (after review: such a step looks for its body where its face or its lines are now, by their lasting names, not where they were when it was made. With the place it was made at, a step whose body an
  // earlier move had since taken elsewhere was made on whatever body stood at the old place, or failed for want of the line there. A step that says no body looks where it did, as before.)
  // (`in_2977`, after review: a round wall's step made before the turns it was recorded after looks for its body where the named wall is now, a point of the face itself; the centre it carries is of the place
  // after the turns. Where that point is in the boxes of several bodies, the body that has the face is the one)
  // (`in_2992`: the same for a flat face's pull made before the turns it was recorded after, whether or not it says its body: the named face's own point, not the point the step carries)
  const wall = many ? wallOfStep(op, ctx) : null;
  const flatMoved = many && FACE_LOCAL[op.type] && op.ref?.moved ? faceOfStep(op, ctx) : null;
  const opened = many ? hollowFace(op, ctx, from) : null;
  const now = wall ? [[...wall.c]] : flatMoved ? [[...flatMoved.point]] : opened ? [[...opened.point]] : many ? placesNow(op, ctx) : null; // (a step that names its face or lines looks for its body where they are now, whether or not it says its body: with the old point a second body whose box covered the old spot was taken, `in_3037`, item 18)
  const probes = (now?.length ? now : LOCAL[op.type]?.(op) ?? []).filter(Boolean);
  const sharer = many && op.type === "cylRadius" ? wallSharer(op, ctx, from, wall) : null;
  if (sharer?.unsure) ctx.note?.(BODY_GUESS);
  if (probes.length && many) {
    // (a step that names a face works on the body that has that face: the point alone chose the body whose box middle was nearest, and with the point in the boxes of two bodies the pull of a plate's top moved the floor
    // of a hole in the cube standing on it, without a word, `in_2689`, `print-pushpull-hits-other-body`)
    const face = faceOfStep(op, ctx) ?? opened;
    const same = own >= 0 && !face ? sameOfStep(op, ctx) : null;
    const alike = same ? alikeOfStep(op, ctx) : null;
    const fit = face ? faceFit(face) : wall ? wallFit(wall) : undefined;
    let here = lumpAt(from.shape, probes[0], fit, own, same, alike);
    if (sharer?.index >= 0) { const lumps = lumpsOf(from.shape); here = { lump: lumps[sharer.index], index: sharer.index, rest: lumps.filter((_, k) => k !== sharer.index) }; op = { ...op, apart: true }; }
    // (a kept cutter and the pocket it cut have their edges in the same place, and the place alone took either: the lines' names say which body they are on. A step that says another body than its names keeps
    // to what it says; where it does not say both ways alike, that is said)
    let byName = false, twice = false;
    const named = here ? bodyOfLines(op, ctx, from) : null, there = named !== null ? lumpOf(from.shape, from.markers, named) : null;
    if (there) {
      const has = sameOfStep(op, ctx);
      if (has && has(there.lump) === 0 && from.markers.some((m) => { const other = m.id === named ? null : lumpOf(from.shape, from.markers, m.id); return other && other.index !== there.index && has(other.lump) === 0; })) {
        if (here.index !== there.index && (!op.ofBody || op.ofBody === named)) { here = there; byName = true; }
        twice = op.ofBody ? op.ofBody !== named : byName; // (not where the place and the names agree)
      }
    }
    const said2 = (value) => (twice && value.kind === "solid" ? { ...value, doubt: allDoubts([TWO_BODIES_LINE, value.doubt]) } : value);
    // (only when everything the step names is in that one body: edges of two bodies are rounded together, on the whole shape)
    if (here && (op.apart || byName || face || wall || probes.every((p) => lumpAt(from.shape, p, undefined, own, same, alike)?.lump.hashCode === here.lump.hashCode))) {
      // (several boxes hold the point and nothing singles one out; the body the step says is good evidence, and lines in two places are said by `TWO_BODIES_LINE`)
      if (here.tie && !byName && op.type !== "edgeMod" && !(own >= 0 && here.index === own)) ctx.note?.(BODY_GUESS);
      const only = { ...ctx, get: (id, kind) => (id === op.target ? { kind: "solid", shape: here.lump.clone(), markers: [] } : ctx.get(id, kind)) };
      op = apartScale(op, from, here.index);
      const value = OPS[op.type](op.together ? { ...op, together: undefined } : op, only);
      // (a pull asked for its region alone, `op.region`, `dec_tool_region`: the piece the pull would add to this one body, with no other body beside it. Before (`in_2997`), the other bodies were handed back
      // with it as with a step's answer, and the preview that is clipped from the region had them in it; a move or a turn made on the region next, `floatRounds`, then found no body of its name.)
      // (after review: the region says whose it is, `alone`, and is named as that body. With no word it was named as the one body left is, by the first body's name, and a move, turn or scale of the face's own
      // body, which is what is carried onto the region, was refused for any body but the first: "that body is not there any more", `bodyGone`.)
      if (op.region && value.kind === "solid") { const alone = from.markers.find((m) => m.lump === here.index)?.id; return alone !== undefined ? { ...value, alone } : value; }
      const rest = here.rest.map((l) => l.clone());
      // (the step says its body and that body is the one worked on, `in_2803`: the other bodies are said to be the very solids they are, `pins`, as a boolean says of a body it keeps, `in_2705`. Their points do
      // not always say: of two bodies in the same place both points are in both, and where a pull made the body so much lower that its old middle is outside it, that point is in the other body, which
      // took its name. A step that does not say its body, every one saved before, names the bodies by their points as it did, that fault included.)
      const lumps = lumpsOf(from.shape);
      const pins = op.apart || byName || (own >= 0 && here.index === own) ? from.markers.flatMap((m) => {
        if (!Number.isInteger(m.lump) || m.lump === here.index || !lumps[m.lump] || solidKey(lumps[m.lump]) !== m.key) return [];
        return [{ id: m.id, key: solidKey(rest[m.lump - (m.lump > here.index ? 1 : 0)]) }];
      }) : [];
      const said = pins.length ? { pins } : {};
      // (the one body is cut away whole: the others stay; they went with it, `in_270`, `in_2689`. `gone` is the name of the body that went, so that its marker is not handed on: with it, the one body left took the name of
      // the body cut away, and of several the first whose box held its old middle did; and the step says that a body went)
      if (value.kind === "empty" && rest.length) { const gone = from.markers.find((m) => m.lump === here.index)?.id; return doubted({ kind: "solid", shape: makeCompound(rest), ...(gone ? { gone } : {}), ...said, ...(value.through !== undefined ? { through: value.through } : {}), ...(value.walls ? { walls: value.walls } : {}), note: "this cut one body away whole; the other bodies stay", ...(value.doubt ? { doubt: value.doubt } : {}) }); }
      // (`worked`: the one body this step was made on, the others being as they were: for the names of the faces, `nameFaces`)
      const worked = from.markers.find((m) => m.lump === here.index)?.id;
      return value.kind === "solid" ? said2(doubted({ ...value, ...said, ...(worked !== undefined ? { worked } : {}), shape: makeCompound([...rest, ...lumpsOf(value.shape)]) })) : value;
    }
  }
  return doubted(OPS[op.type](apartScale(op, from, null), ctx));
}

/**
 * For a round wall's new radius among several bodies: whether another body has a piece of the same wall (a post cut in two), and then which body the step is for (`index` in `lumpsOf`): the one the named wall is
 * on, else the one the step says (`ofBody`). Null when no wall is shared; `unsure` when it is and nothing says which. The new ring all the way round, made on the whole model, moved both pieces and joined them.
 */
function wallSharer(op, ctx, from, wall) {
  try {
    const ref = namedCyl(op, ctx), lumps = lumpsOf(from.shape);
    const has = lumps.flatMap((l, k) => (wallPieces(l, ref).length ? [k] : []));
    if (has.length < 2) return null;
    const named = wall ? has.filter((k) => wallFit(wall)(lumps[k]) === 0) : [];
    const own = op.ofBody ? lumpOf(from.shape, from.markers, op.ofBody)?.index ?? -1 : -1;
    const index = named.length === 1 ? named[0] : has.includes(own) ? own : -1;
    return index >= 0 ? { index } : { unsure: true };
  } catch { return null; }
}
/** The faces of a solid that are pieces of the round wall `ref` means: about its axis, of its radius, its kind (post or hole) and within its ends. */
function wallPieces(solid, ref) {
  const along = ref.dir ? ref.dir.map((v) => v / Math.hypot(...ref.dir)) : [0, 1, 2].map((i) => (i === ref.axis ? 1 : 0));
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const off = (p) => { const d = p.map((v, i) => v - ref.center[i]), h = dot(d, along); return d.map((v, i) => v - along[i] * h); };
  return facesOf(solid).filter((f) => {
    if (f.geomType !== "CYLINDRE") return false;
    const cy = f._geomAdaptor().Cylinder(), L = cy.Location(), D = cy.Axis().Direction(), at = [L.X(), L.Y(), L.Z()];
    if (Math.abs(dot([D.X(), D.Y(), D.Z()], along)) < 1 - 1e-6 || Math.hypot(...off(at)) > 1e-3 || Math.abs(cy.Radius() - ref.radius) > 1e-3) return false;
    const [lo, hi] = f.boundingBox.bounds; // (a tilted wall's ends are not told by its box)
    if (!ref.dir && (hi[ref.axis] <= ref.lo + 1e-3 || lo[ref.axis] >= ref.hi - 1e-3)) return false;
    if (ref.convex === undefined) return true;
    const pt = f.pointOnSurface(0.25, 0.5), n = f.normalAt(pt), rad = off([pt.x, pt.y, pt.z]);
    return (n.x * rad[0] + n.y * rad[1] + n.z * rad[2] > 0) === ref.convex;
  });
}
/**
 * What keeps a ring all the way round to the side of one body's piece of a wall (`op.apart`: another body has the rest of it): the flat faces beside the wall that run along its axis and have the whole body
 * behind them where the ring goes, each as the half of space behind it (the body may reach past that plane further off, an L-shaped one). None, for a piece of a wall: it cannot be changed alone, and the step
 * says so.
 */
function besideWall(t, face, exact, axis, R2) {
  const area = wallPieces(t, { axis, center: exact.center, radius: exact.radius, lo: exact.lo, hi: exact.hi }).reduce((a, f) => a + measureArea(f), 0);
  if (area > 0.98 * 2 * Math.PI * exact.radius * (exact.hi - exact.lo)) return null;
  const mine = new Set(wallPieces(t, { axis, center: exact.center, radius: exact.radius, lo: exact.lo, hi: exact.hi }).flatMap((f) => edgesOf(f).map((e) => e.hashCode)));
  const [a, b] = t.boundingBox.bounds, long = 4 * (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + R2 + exact.radius);
  const halves = [], way = [0, 1, 2].map((k) => (k === axis ? 1 : 0)), foot = exact.center.map((x, k) => (k === axis ? exact.lo : x));
  const about = t.clone().intersect(makeCylinder(Math.max(R2, exact.radius) + 0.01, exact.hi - exact.lo, foot, way)).boundingBox.bounds;
  for (const f of facesOf(t)) {
    if (f.geomType !== "PLANE" || !edgesOf(f).some((e) => mine.has(e.hashCode))) continue;
    const m = f.normalAt(), l = Math.hypot(m.x, m.y, m.z), n = [m.x / l, m.y / l, m.z / l], c = f.center, q = [c.x, c.y, c.z];
    if (Math.abs(n[axis]) > 1e-6) continue;
    const behind = [0, 1, 2, 3, 4, 5, 6, 7].every((i) => [0, 1, 2].reduce((s, k) => s + ((about[(i >> k) & 1][k]) - q[k]) * n[k], 0) <= 1e-4);
    if (!behind) continue;
    const u = [0, 1, 2].map((k) => (k === axis ? 1 : 0)), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const corner = (i, j) => q.map((x, k) => x + long * (i * u[k] + j * v[k]));
    halves.push({ quad: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], back: n.map((x) => -x * long) });
  }
  if (!halves.length) throw new Error(SHARED_WALL);
  return (shape) => halves.reduce((s, h) => s.intersect(basicFaceExtrusion(makePolygon(h.quad), new Vector(h.back))), shape);
}
const SHARED_WALL = "this round wall is in two bodies and this piece of it cannot be changed alone";

/** Every different thing not sure of one step, each said once, joined as `compile.ts` joins them (`{0}. Also: {1}` in the tables). */
const allDoubts = (list) => [...new Set(list.filter(Boolean))].join(". Also: ");
/** mm3 under which a body of this volume is not told to have changed: what the measure itself can differ by, nothing a person could have made. */
const tiny = (volume) => Math.max(1e-6, 1e-11 * Math.abs(volume));
const ROUND_IDLE = "an edge of this round or chamfer is only a line across a face now, so nothing was done there: check the edges";
const CUT_IDLE = "this cut takes nothing away from the body";
/**
 * What is said of a cut that took nothing (`left` is `target` after it): `doubt`, or nothing. `hair`: the volume of the sliver a tool begun behind its face has there, which is not a cut the person made.
 */
function idleCut(target, left, hair = 0) {
  try {
    const before = volumeOf(target);
    return before - volumeOf(left) <= Math.max(1.01 * hair, tiny(before)) ? { doubt: CUT_IDLE } : {};
  } catch { return {}; }
}
/**
 * How each figure of an extrusion or a revolve stands on the body it is made on (`op.foot`: the figures' profiles; `compile.ts` compares with what the step remembers and says what changed). A character for each:
 * `1` on a face of the body, `f` a cut's figure that runs to the edge of its face (made to run off it); `n` and `g` the same two for a cut on no face in its plane but inside the body (`g`: to its surface), `i` an
 * added figure on no face it could stand on but inside the body, `e` such a one where the step adds nothing at all, `0` part of it beyond the body, `x` it meets no material anywhere (`solidOf(figure)`: the whole
 * of what the step would make of that figure).
 * A cut is judged by the outlines of the faces of the body in the sketch's plane, filled: a pocket or a hole another step made inside a face takes nothing from under it (two cuts give the same body in either
 * order), an outline that has shrunk or been notched does. An added figure is judged by the faces themselves that look the way it grows (`ways`: 1 along the sketch plane's normal, -1 against it).
 */
function footing(ctx, target, figs, solidOf, ways, cut) {
  return figs.map((f) => {
    try {
      const q = ctx.get(f.profile, "sketch");
      if (typeof q.plane === "string") return "-";
      const z = q.plane.zDir, o = q.plane.origin, n = [z.x, z.y, z.z], d = n[0] * o.x + n[1] * o.y + n[2] * o.z;
      const slab = (from, to) => {
        const made = (h) => { const s = ctx.get(h, "sketch"); return s.drawing.sketchOnPlane(s.plane.translate(from * n[0], from * n[1], from * n[2]), s.origin).extrude(to - from); };
        let out = made(f.profile);
        for (const h of f.holes ?? []) out = out.cut(made(h));
        return out;
      };
      const thin = slab(-FOOT, FOOT), area = Math.abs(measureVolume(thin)) / (2 * FOOT);
      if (!(area > 0)) return "-";
      // (told without a boolean where no edge of the faces comes near the figure: it lies all on one of them or all off them; the boolean on a face with many holes was half of what this cost)
      let box = null;
      const covered = (faces) => {
        if (!faces.length) return false;
        box ??= quickBox(thin);
        const near = (e) => { const b = quickBox(e); return [0, 1, 2].every((i) => b.min[i] <= box.max[i] + 1e-3 && b.max[i] >= box.min[i] - 1e-3); };
        if (faces.some((x) => edgesOf(x).some(near))) return measureArea(commonOfFaces(makeCompound(faces), thin.clone(), true)) / area >= FOOTED;
        const mid = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2), off = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] - d, v = makeVertex(mid.map((c, i) => c - off * n[i]));
        try { return faces.some((x) => measureDistanceBetween(x, v) <= 1e-6); } finally { v.delete(); }
      };
      const meets = () => { const tool = solidOf(f), met = partMet(target, tool); return !!met && Math.abs(measureVolume(commonOfFaces(met, tool, true))) > 1e-6; };
      // (one way at a time: two bodies that lie on one another have faces both ways there)
      for (const way of ways) {
        const faces = flatFacing(target, n.map((v) => way * v)).filter((x) => Math.abs(planeAt(x, n) - d) <= 1e-3);
        if (!cut) { if (covered(faces.map((x) => x.clone()))) return "1"; continue; }
        const whole = covered(faces.map((x) => x.clone())), outlines = faces.map((x) => x.clone().outerWire());
        if (!whole) { // (in the outline but not all on the face: a pocket or a hole there, which may have left it nothing to cut)
          if (!covered(outlines.map((w) => makeFace(w.clone())))) continue;
          if (!meets()) return "x";
        }
        return outlines.some((w) => measureDistanceBetween(w, thin) <= 1e-6) ? "f" : "1";
      }
      // (under no face: inside the body, or beyond it)
      const filled = (from, to) => { const s = slab(from, to), met = partMet(target, s); return met ? Math.abs(measureVolume(commonOfFaces(met, s, true))) / (area * (to - from)) : 0; };
      // (a cut inside the body that runs to its surface, a groove drawn flush with a shaft, runs to the edge as one on a face does)
      const flush = () => { const faces = target.faces; try { return measureDistanceBetween(makeCompound(faces), thin) <= 1e-6; } finally { faces.forEach((x) => x.delete?.()); } };
      // (an added figure buried in the body: all the step would make is inside it already)
      const buried = () => { const tool = solidOf(f), all = Math.abs(measureVolume(tool)), met = partMet(target, tool); return !!met && all > 0 && Math.abs(measureVolume(commonOfFaces(met, tool, true))) >= all - tiny(all); };
      if (Math.max(filled(0, FOOT), filled(-FOOT, 0)) >= FOOTED) return cut ? (meets() ? (flush() ? "g" : "n") : "x") : buried() ? "e" : "i";
      return meets() ? "0" : "x";
    } catch { return "-"; }
  }).join("");
}
/** Where the plane of a flat face stands along `n`: read from the surface itself (the middle of a face is measured over all of it, which was most of what `footing` cost). */
const planeAt = (face, n) => { const su = face._geomAdaptor(), pl = su.Plane(), c = pl.Location(); try { return n[0] * c.X() + n[1] * c.Y() + n[2] * c.Z(); } finally { c.delete(); pl.delete(); su.delete?.(); } };
/** mm each way from the sketch's plane of the thin piece `footing` looks with, and the share of a figure that counts as all of it. */
const FOOT = 1e-2, FOOTED = 0.99;
const JOINED_SINCE = "an earlier change has joined this face with another since it was picked, so all of it was moved: check the shape";
const WHOLE_AGAIN = "the cut that divided this round wall does not divide it any more, so the change may be on another part of it: check which part changed";
const ONE_PIECE_LEFT = "this face of a half was in several pieces when it was picked and only one is left: check that it is the one you picked";
const UNSURE_PIECES = "a cut added earlier in the history divided this face again, so only one piece was changed: check which one";
const UNSURE_EACH = "a cut added earlier in the history divided this face again: check which pieces were changed";
const UNLEVEL_PIECES = "the pieces of this face were not level with each other: each was moved by the same distance from where it was";
const TWO_BODY_WALL = "this round wall is now in pieces on two bodies: only one piece of it was changed, so check which one";
const HIDDEN_PIECE = "a piece of this face is on a hidden body and was left as it is";
const PIECE_UNSURE = "the cut has changed: check which piece this step is on";
const PIECES_JOINED = "the cut no longer divides this face, so all of it was moved: check the shape";
const PIECE_GONE = "the piece of the face this step was on is gone: choose the face again";
/** A face in pieces that cannot be told from the others (`dec_split_face_both_pieces`): the step is not made, and Pick again is offered, rather than made on a piece that may never have been picked. */
const DIVIDED_AGAIN = "a cut added earlier in the history divided this face again: choose the face again";

/** Of the flat faces `kin`, the one that holds the point the face was picked by (`ref.point`, carried onto each face's plane); null when none or more than one does, or the point is of another place (`ref.moved`). */
function pickedPiece(ref, shape, kin) {
  if (ref.moved || !ref.point) return null;
  const on = kin.filter((m) => {
    try {
      const at = refOfName([m], m.name), face = findFace(shape, at);
      const h = at.d - (at.n[0] * ref.point[0] + at.n[1] * ref.point[1] + at.n[2] * ref.point[2]);
      const q = makeVertex(ref.point.map((v, k) => v + at.n[k] * h));
      try { return measureDistanceBetween(face, q) <= 1e-3; } finally { q.delete(); }
    } catch { return false; }
  });
  return on.length === 1 ? on[0] : null;
}

/**
 * The pieces a step on a flat face stands for when which were picked cannot be told by name: those inside the outline it kept, or, for a step saved without one, the one that holds the point it was picked by.
 * Throws when neither tells (a piece only partly inside is no telling either).
 */
function pickedPieces(ref, shape, kin) {
  const within = ref.outline && !ref.moved ? piecesWithin(ref.outline, ref.n, ref.point, kin, (m) => pieceSides(shape, m, ref.n)) : null;
  if (within) {
    if (within.partial || !within.inside.length) throw new Error(DIVIDED_AGAIN);
    return within.inside;
  }
  const m = pickedPiece(ref, shape, kin);
  if (!m) throw new Error(DIVIDED_AGAIN);
  return [m];
}

/** Whether the point the face was picked by, carried onto the plane of the face `m`, lies on the face's own outline. */
function onRim(ref, shape, m) {
  try {
    const at = refOfName([m], m.name), h = at.d - (at.n[0] * ref.point[0] + at.n[1] * ref.point[1] + at.n[2] * ref.point[2]);
    const q = makeVertex(ref.point.map((v, k) => v + at.n[k] * h));
    try { return edgesOf(findFace(shape, at)).some((e) => measureDistanceBetween(e, q) <= 1e-3); } finally { q.delete(); }
  } catch { return false; }
}

/** Of the round walls `kin`, the one that runs along its axis between the two ends the step's wall had (`ref.lo`, `ref.hi`); null when none does, or walls of two bodies do. Arcs of one ring are one. */
function pickedWall(op, ctx, from, kin) {
  if (op.ref.moved) return null;
  const on = kin.filter((m) => {
    try {
      const { cuts: _cuts, ...ref } = op.ref;
      const w = namedCyl({ ...op, ref: { ...ref, name: m.name } }, ctx);
      return w.axis === op.ref.axis && Math.abs(w.lo - op.ref.lo) <= 1e-3 && Math.abs(w.hi - op.ref.hi) <= 1e-3;
    } catch { return false; }
  });
  const lumps = lumpsOf(from.shape);
  return new Set(on.map((m) => lumps.findIndex((l) => wallFit(m)(l) !== null))).size === 1 ? on[0] : null;
}

/** The lines a step names, on the body of op `id` as it is now; a line whose face has been divided since it was picked is every piece of it (`namedEdgeRefs`). */
function linesNamed(ctx, id, ref, said) {
  const body = ctx.peek(id, "solid");
  return namedEdgeRefs(body.edgeNames, [].concat(ref), body.faceNames, ctx.order, said);
}

/** The name the face of a two-distance chamfer's first distance has now: of a divided face, the piece that was picked (`op.face.side`). */
function chamferFace(op, body, ctx) {
  const cuts = [...new Set([].concat(op.ref ?? []).flatMap((r) => r?.cuts ?? []))];
  return faceNow(body.faceNames, body.edgeNames ?? [], op.face.name, op.face.side, cuts, ctx.order).names?.[0] ?? op.face.name;
}

/** A two-distance chamfer on the edges of a face that is now in pieces (`dec_split_face_both_pieces`): no one face has every edge, so it is made on each piece's edges in turn, that piece the first distance's. Null when the edges are on one face. */
function twoSidedPieces(op, ctx) {
  if (!op.dist2 || !op.face?.name || !op.ref) return null;
  const cuts = [...new Set([].concat(op.ref).flatMap((r) => r?.cuts ?? []))];
  if (![].concat(op.ref).some((r) => r?.cuts)) return null;
  const body = ctx.peek(op.target, "solid");
  const got = piecesOf(body.faceNames, chamferFace(op, body, ctx), cuts, ctx.order), unsure = got.unsure;
  const pieces = unsure ? got.kin : got.faces; // (not sure: the edges, found by where they were, say which pieces)
  if (pieces.length < 2) return null;
  let shape = ctx.get(op.target, "solid").shape;
  let refs = linesNamed(ctx, op.target, op.ref);
  const groups = [];
  for (const m of pieces) {
    const at = refOfName([m], m.name);
    const face = findFace(shape, at);
    const on = new Set(edgesOf(face).map((e) => e.hashCode));
    const mine = refs.filter((r) => { const hit = resolveEdges(shape, [r]); return hit && [...hit].every((h) => on.has(h)); });
    refs = refs.filter((r) => !mine.includes(r));
    if (mine.length) groups.push({ ref: mine, face: { ...at, name: m.name } });
  }
  if (refs.length || !groups.length) return null; // (an edge on none of the pieces: the step says so itself)
  let value = null;
  for (const g of groups) {
    const now = shape;
    const only = { ...ctx, get: (id, kind) => (id === op.target ? { kind: "solid", shape: now.clone() } : ctx.get(id, kind)) };
    value = OPS.edgeMod({ ...op, ref: g.ref.map(({ cuts: _c, beside: _b, ...r }) => r), face: g.face, together: undefined }, only);
    shape = value.shape;
  }
  return unsure ? { ...value, doubt: UNSURE_PIECES } : value;
}

/**
 * A step on a face that an earlier step has since divided (`dec_split_face_both_pieces`, `in_3347`): a pull, a change of a round wall, a hollow. `value`: the answer, when the step is made piece by piece; `op`:
 * the step as it is then asked (a hollow's faces with every piece; a face whose own name is gone, by the one piece left); `doubt`: which piece is meant is not sure. Null for a step that does not say what had divided its face
 * (every step saved before), and for every other kind.
 */
function splitStep(op, ctx, from) {
  if (from?.kind !== "solid" || !from.faceNames) return null;
  if (op.type === "shell") return splitHollow(op, ctx, from);
  // (a cut body in two is made from one face's plane: which piece was meant is only said)
  if (op.type === "split") {
    if (!op.ref?.cuts || !op.ref.name) return null;
    const got = piecesOf(from.faceNames, op.ref.name, op.ref.cuts, ctx.order);
    if (got.unsure) return { op, doubt: UNSURE_PIECES };
    const told = pickedSide(op.ref, from, got, ctx);
    if (told?.gone) throw new Error(PIECE_GONE);
    if (!told) return null;
    const m = told.pieces.includes(told.own) ? told.own : told.pieces[0];
    // (and the body the piece is on: the names of the bodies a cut leaves can pass from one to the other as the face's do)
    return { op: { ...op, ref: { ...op.ref, name: m.name }, ...(m.body !== undefined && op.body ? { body: m.body } : {}), ...(m.body !== undefined && op.ofBody ? { ofBody: m.body } : {}) }, doubt: told.unsure ? PIECE_UNSURE : null };
  }
  if (!op.ref?.cuts) return lonePiece(op, from, ctx);
  if ((op.type !== "faceExtend" && op.type !== "cylRadius" && op.type !== "cylMove") || !op.ref.name) return null;
  // A round wall picked as one of several pieces is taken by its place along the axis, while there are as many as there were (`wallPlace`): the name goes to the longer piece, and moves with a groove.
  const [nth, of] = String(op.ref.nth ?? "").split("/").map(Number);
  const place = op.type !== "faceExtend" && of > 1 ? wallPlace(from.faceNames, op.ref.name) : null;
  const sameCount = !!place && place.list.length === of;
  if (sameCount && place.at !== nth) op = { ...op, ref: { ...op.ref, name: place.list[nth].name } };
  let got = piecesOf(from.faceNames, op.ref.name, op.ref.cuts, ctx.order);
  // a piece of a half of a split body (`#<n>`) whose pieces are one face now: that face, said below
  let joined = false;
  if (op.type === "faceExtend" && !got.faces.length && /#\d+$/.test(op.ref.name)) {
    const whole = op.ref.name.replace(/#\d+$/, "");
    if (!from.faceNames.some((m) => m.name.startsWith(`${whole}#`))) {
      const one = piecesOf(from.faceNames, whole, op.ref.cuts, ctx.order);
      if (one.faces.length === 1 && !one.unsure) { got = one; joined = true; op = { ...op, ref: { ...op.ref, name: whole } }; }
    }
  }
  if (got.unsure) { // (the name may be on a piece that was never picked: the pieces are found by where the face was, or the step is not made)
    let found;
    if (op.type === "faceExtend") found = pickedPieces(op.ref, from.shape, got.kin);
    else {
      const m = pickedWall(op, ctx, from, got.kin);
      if (!m) throw new Error(DIVIDED_AGAIN);
      found = [m];
    }
    if (found.length > 1) return { value: overPieces(op, ctx, from, found, UNSURE_EACH) };
    return { op: { ...op, ref: { ...op.ref, name: found[0].name }, ...(op.type === "faceExtend" ? { alone: true } : {}) }, doubt: UNSURE_PIECES };
  }
  // The piece picked, told by what bounds it: a cut moved past the name's point hands the name to another piece (`ref.side`; a step saved without it is only checked, `otherPiece`)
  let moved = null, picked = false;
  if (op.type === "faceExtend") {
    const told = pickedSide(op.ref, from, got, ctx, true);
    if (told?.gone) throw new Error(PIECE_GONE);
    if (told) {
      if (told.unsure) moved = told.whole ? PIECES_JOINED : PIECE_UNSURE;
      const pieces = told.pieces;
      if (pieces.length !== got.faces.length || pieces.some((m) => !got.faces.includes(m))) { got = { ...got, faces: pieces }; picked = true; }
    }
  }
  const own0 = from.faceNames.find((m) => m.name === op.ref.name) ?? from.faceNames.find((m) => m.also?.includes(op.ref.name));
  // a round wall that a cut before this step no longer divides (the groove slid off an end): the one wall left has the name, whichever part was picked
  const before = (cut) => (ctx.order.get(stepOfCut(cut)) ?? Infinity) < (ctx.order.get(op.id) ?? -1);
  // (so too a piece of a half of a split body that is the only one of its face now)
  const whole = !picked && (joined || got.faces.length === 1 && !sameCount && op.ref.cuts.some((c) => (op.type !== "faceExtend" || (c.includes("/") && op.ref.name.startsWith(`${stepOfCut(c)}:`))) && before(c) && !(own0?.split ?? []).some(([, by]) => stepOfCut(by) === stepOfCut(c))));
  const doubt = op.type === "faceExtend" && op.ref.joins && own0?.joins?.some((n) => !op.ref.joins.includes(n)) ? JOINED_SINCE : whole ? (op.type === "faceExtend" ? ONE_PIECE_LEFT : WHOLE_AGAIN) : moved;
  let pieces = got.faces;
  if (op.type !== "faceExtend") { // (two arcs of one wall between the same two heights are one ring: made once)
    const along = (m) => [m.lo, m.hi].map((p) => Math.round((p[0] * m.n[0] + p[1] * m.n[1] + p[2] * m.n[2]) * 1e4)).sort((a, b) => a - b).join();
    const once = [...new Map(pieces.filter((m) => m.lo).map((m) => [along(m), m])).values()];
    // (arcs of one height that are now on two bodies are not one ring, and a change of an arc alone is a whole ring round its axis: one is changed, and that is said)
    const lumps = lumpsOf(from.shape);
    const lumpHas = (m) => lumps.findIndex((l) => wallFit(m)(l) !== null);
    if (lumps.length > 1 && pieces.some((m) => m.lo && lumpHas(m) !== lumpHas(once.find((q) => along(q) === along(m))))) return { op, doubt: TWO_BODY_WALL };
    pieces = once;
  }
  // cuts that had divided the face when it was picked and, as the body is here, do not (only a round made before them would take them across it): said back, for `compile` (`pickedAfter`)
  const undivided = op.type === "faceExtend" && pieces.length <= 1 ? op.ref.cuts.filter((c) => before(c) && !(own0?.split ?? []).some(([, by]) => stepOfCut(by) === stepOfCut(c))).map(stepOfCut) : [];
  if (pieces.length > 1) return { value: overPieces(op, ctx, from, pieces, doubt) };
  const named = from.faceNames.some((m) => m.name === op.ref.name || m.also?.includes(op.ref.name));
  const one = (!named || picked) && pieces.length === 1 ? { ...op, ref: { ...op.ref, name: pieces[0].name } } : op;
  return { op: op.type === "faceExtend" && pieces.length === 1 ? { ...one, alone: true } : one, doubt, ...(undivided.length ? { undivided } : {}) };
}

/**
 * The piece of a divided flat face that a reference (`ref`: the face's name, what had divided it `cuts`, what bounds the picked piece `side`) was picked on, whatever piece has the name now (`got`: what `piecesOf`
 * said, not `unsure`). A reference kept without `side` is only checked (`otherPiece`): nothing is changed for it but what is said. `{ pieces, own, unsure, whole }` (`own`: the face that has the name), `{ gone }`,
 * or null: the name is to be taken as it stands.
 */
function pickedSide(ref, from, got, ctx, step) {
  const own = from.faceNames.find((m) => m.name === ref.name) ?? from.faceNames.find((m) => m.also?.includes(ref.name));
  const told = ref.side ? pieceBeside(from.faceNames, from.edgeNames ?? [], ref.side, ref.cuts, own, ref.n) : otherPiece(ref, from, own, got);
  if (!told || told.gone) return told;
  // (and every part a later cut has made of it since, which may have nothing beside it that tells)
  return { ...told, own, pieces: ref.side && !told.alike ? withHalves(from.faceNames, told.pieces, ref.cuts, ctx.order, step ? ref.side : undefined) : told.pieces };
}

/** A thin slab right under the flat face, to tell whether another face lies over the same place. */
const under = (face, n) => basicFaceExtrusion(face, new Vector(n.map((v) => -v * 0.001)));

/** Whether some of the picked face (`own`, `under`) is still where it was: the pull left a step or a sliver there, or did not move it at all. */
function stayed(made, own, n, c) {
  return facesOf(made).some((g) => {
    if (g.geomType !== "PLANE") return false;
    const m = g.normalAt(), at = g.center;
    if ((m.x * n[0] + m.y * n[1] + m.z * n[2]) / Math.hypot(m.x, m.y, m.z) < 1 - 1e-9 || Math.abs((at.x - c[0]) * n[0] + (at.y - c[1]) * n[1] + (at.z - c[2]) * n[2]) > 1e-6) return false;
    return measureVolume(own.intersect(under(g, n))) > 1e-6;
  });
}

/**
 * Whether the pull of the face `picked` moved another face of its plane too: `made` has more or less than `t` right over or right under it. A step on one piece of a face says so (`alone` of `splitStep`): the
 * other pieces stay, or the step is not made (`dec_split_face_both_pieces`). Every other face of the plane is looked at, not the pieces by name: the other piece may be named as a face of the cut.
 */
function movedToo(t, made, picked, n, c, dist) {
  const by = Math.sign(dist) * Math.min(Math.abs(dist), 0.01);
  return facesOf(t).some((g) => {
    if (g.hashCode === picked || g.geomType !== "PLANE") return false;
    const m = g.normalAt(), at = g.center;
    if ((m.x * n[0] + m.y * n[1] + m.z * n[2]) / Math.hypot(m.x, m.y, m.z) < 1 - 1e-9 || Math.abs((at.x - c[0]) * n[0] + (at.y - c[1]) * n[1] + (at.z - c[2]) * n[2]) > 1e-6) return false;
    const probe = basicFaceExtrusion(g, new Vector(n.map((v) => v * by)));
    return Math.abs(measureVolume(made.intersect(probe)) - measureVolume(t.intersect(probe))) > 1e-6;
  });
}

/**
 * A step saved before steps kept what had divided their face (no `cuts`) keeps to the one face that has the name. Where that face is one piece of a divided face and what the step stored is not all on it (the
 * point it was picked by, or for a round wall its length along the axis), only a piece may be changed: said (`in_3487`).
 */
function lonePiece(op, from, ctx) {
  const ref = op.ref;
  if (!ref || ref.moved) return null;
  if (!FACE_LOCAL[op.type]) return (op.type === "cylRadius" || op.type === "cylMove") && wallInTwo(from.shape, ref) ? { op, doubt: UNSURE_PIECES } : null;
  if (!ref.name || !ref.point) return null;
  const all = piecesOf(from.faceNames, ref.name, [], ctx.order);
  const own = from.faceNames.find((m) => m.name === ref.name) ?? from.faceNames.find((m) => m.also?.includes(ref.name));
  if (!own || ![...all.faces, ...all.kin].some((m) => m !== own)) return null;
  // (a point on the rim of the piece, as the middle of the face before a cut at its middle can be, says nothing for it)
  // (steps are numbered as they are made: a cut numbered after this step that divides the face before it was put into the history after the face was picked)
  const later = [own, ...all.kin].some((m) => (m.split ?? []).some(([face, by]) => (face === ref.name || face === own.name) && madeAt(by) > madeAt(op.id)));
  return !later && pickedPiece(ref, from.shape, [own]) && !onRim(ref, from.shape, own) ? null : { op, doubt: UNSURE_PIECES };
}
/** The number in an op's id that says when its step was made (NaN, which is never more or less than another, for an id with none). */
const madeAt = (id) => Number(/_(\d+)(?!.*_\d)/.exec(id)?.[1] ?? NaN);
/** Whether walls of the step's size on its axis stand along the stretch the step's wall had with a gap between them: the wall it was made on is in two. */
function wallInTwo(shape, ref) {
  const tol = 1e-3, ax = ref.axis;
  if (!ref.center || !(ref.hi - ref.lo > tol)) return false;
  // (`n`: the way the wall's axis runs, a world axis or, on a turned body, `ref.dir`; the heights are measured along it)
  const size = ref.dir ? Math.hypot(...ref.dir.map(Number)) : 1;
  const n = ref.dir ? ref.dir.map((v) => Number(v) / size) : [0, 1, 2].map((i) => (i === ax ? 1 : 0));
  const along = (p) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
  const spans = [];
  for (const f of facesOf(shape)) {
    if (f.geomType !== "CYLINDRE") continue;
    const cyl = f._geomAdaptor().Cylinder(), loc = cyl.Axis().Location(), dir = cyl.Axis().Direction();
    const d = [dir.X(), dir.Y(), dir.Z()], l = [loc.X(), loc.Y(), loc.Z()];
    const from = l.map((v, i) => v - ref.center[i]), k = along(from);
    if (Math.abs(Math.abs(along(d)) - 1) > 1e-6 || Math.abs(cyl.Radius() - ref.radius) > tol || from.some((v, i) => Math.abs(v - k * n[i]) > tol)) continue;
    // (a face's own length along its axis: its box does not say it for a tilted one, `axisEnds`)
    const uv = f.UVBounds, ends = [uv.vMin, uv.vMax].map((v) => along(l) + Math.sign(along(d)) * v).sort((a, b) => a - b);
    if (Math.min(ends[1], ref.hi) - Math.max(ends[0], ref.lo) > tol) spans.push(ends);
  }
  spans.sort((a, b) => a[0] - b[0]);
  let end = -Infinity, parts = 0;
  for (const [lo, hi] of spans) { if (lo > end + tol) parts++; end = Math.max(end, hi); }
  return parts > 1;
}

/**
 * A pull saved without what bounds its piece (`fside`): what can still be seen of the name having gone elsewhere, to be said. The name of a cut's face may now be on a face that looks another way: the one that
 * looks the step's way, holds its point and was divided is taken. A name may be on another piece: one that holds the picked point, or that reaches a side of the outline the step kept that the named one does not.
 * The piece is not changed for that, only said.
 */
function otherPiece(ref, from, own, got) {
  if (!own || ref.moved) return null;
  const said = { pieces: got.faces, unsure: true };
  if (/:\d+$/.test(ref.name) && ref.cuts.some((c) => ref.name.startsWith(`${stepOfCut(c)}:`)) && ref.n && own.n[0] * ref.n[0] + own.n[1] * ref.n[1] + own.n[2] * ref.n[2] < 1 - 1e-6) {
    const there = pickedPiece(ref, from.shape, from.faceNames.filter((m) => !m.kind && m.split?.length && m.n[0] * ref.n[0] + m.n[1] * ref.n[1] + m.n[2] * ref.n[2] > 1 - 1e-6));
    return there ? { ...said, pieces: [there] } : said;
  }
  if (got.faces.length !== 1 || got.kin.length < 2) return null;
  const holder = got.faces[0];
  const on = pickedPiece(ref, from.shape, got.kin);
  if (on) return on !== holder ? said : null;
  const outline = sidesOf(ref.outline);
  if (!outline) return pickedPiece(ref, from.shape, [holder]) ? null : said;
  const box = (sides) => [0, 1].flatMap((k) => [Math.min(...sides.map((s) => s[0][k])), Math.max(...sides.map((s) => s[0][k]))]);
  const was = box(outline);
  const reaches = (m) => { const sides = pieceSides(from.shape, m, ref.n); return sides ? box(sides).map((v, i) => Math.abs(v - was[i]) <= 0.03) : null; };
  const mine = reaches(holder);
  return mine && got.kin.some((m) => m !== holder && reaches(m)?.some((r, i) => r && !mine[i])) ? said : null;
}

/** A pull, or a change of a round wall, made on each of `pieces` in turn, each on the body it is on alone. */
function overPieces(op, ctx, from, pieces, unsure) {
  const flat = op.type === "faceExtend";
  const dist = flat ? resolve(op.distance, ctx.params) : 0;
  if (flat && !Number.isFinite(dist)) throw new Error("bad distance");
  let shape = ctx.get(op.target, "solid").shape;
  if (flat && Math.abs(dist) < 1e-6) return { kind: "solid", shape };
  const at = (m, by) => { const r = refOfName([m], m.name); const move = (p) => p.map((v, k) => v + r.n[k] * by); return { n: r.n, d: r.d + by, point: move(r.point), ...(r.lo ? { lo: move(r.lo), hi: move(r.hi) } : {}) }; };
  const fitIn = (m, by) => (flat ? faceFit(at(m, by)) : wallFit(m));
  const lumpWith = (lumps, fit) => { let best = -1, gap = Infinity; lumps.forEach((l, i) => { const v = fit(l); if (v !== null && v < gap) { best = i; gap = v; } }); return best; };
  const notes = [], doubts = unsure ? [unsure] : [];
  const todo = [];
  const first = lumpsOf(shape);
  for (const m of pieces) { // (every piece is found on the body as it was before any of them is changed)
    const i = lumpWith(first, fitIn(m, 0));
    if (i >= 0) todo.push({ m, lump: i });
    else if (op.spare?.includes(m.body)) notes.push(HIDDEN_PIECE);
    else throw new Error(`face not found (${m.name} is not a face of the body any more)`);
  }
  if (flat && todo.some(({ m }) => Math.abs(at(m, 0).d - at(todo[0].m, 0).d) > 1e-6)) notes.push(UNLEVEL_PIECES);
  const pulled = [], regions = [], gone = [];
  let parted = false;
  for (const { m, lump } of todo) {
    const lumps = lumpsOf(shape);
    const i = lumpWith(lumps, fitIn(m, 0));
    if (i < 0) {
      // (the round walls carried with an earlier piece took this one along: it is where the pull would have put it)
      if (flat && lumpWith(lumps, fitIn(m, dist)) >= 0) { pulled.push({ n: at(m, 0).n, c: [...m.c], dist }); continue; }
      throw new Error("the pieces of this face cannot be moved together: pull each one by itself");
    }
    const one = lumps.length > 1 ? lumps[i] : shape;
    const only = { ...ctx, get: (id, kind) => (id === op.target ? { kind: "solid", shape: one.clone(), markers: [] } : ctx.get(id, kind)) };
    const { cuts: _cuts, ...ref } = op.ref;
    const step = apartScale({ ...op, ref: flat ? at(m, 0) : { ...ref, name: m.name } }, from, lump);
    const value = OPS[op.type](step, only);
    if (value.note) notes.push(value.note);
    if (value.doubt) doubts.push(value.doubt);
    if (op.region) { regions.push(value.shape); continue; }
    if (value.pulled) { const { walls, ...own } = value.pulled; pulled.push(own, ...(walls ?? [])); }
    parted ||= !!value.parted;
    const rest = lumps.length > 1 ? lumps.filter((_, k) => k !== i) : [];
    if (value.kind === "empty") {
      if (!rest.length) return value;
      gone.push(from.markers?.find((q) => q.lump === lump)?.id);
      shape = makeCompound(rest);
    } else shape = rest.length ? makeCompound([...rest, ...lumpsOf(value.shape)]) : value.shape;
  }
  if (op.region) return { kind: "solid", shape: regions.length === 1 ? regions[0] : makeCompound(regions) };
  if (flat) { // (a piece that a later piece's stretch carried a second time: refused)
    const lumps = lumpsOf(shape);
    if (todo.some(({ m }) => lumpWith(lumps, fitIn(m, dist)) < 0 && lumpWith(lumps, fitIn(m, 2 * dist)) >= 0)) throw new Error("the pieces of this face cannot be moved together: pull each one by itself");
  }
  const [main, ...more] = pulled;
  const worked = todo.every((t) => t.lump === todo[0].lump) && (from.markers?.length ?? 0) > 1 ? from.markers.find((q) => q.lump === todo[0].lump)?.id : undefined;
  return { kind: "solid", shape, ...(main ? { pulled: { ...main, more } } : {}), ...(worked !== undefined && !gone.length ? { worked } : {}), ...(gone[0] ? { gone: gone[0] } : {}), ...(parted ? { parted } : {}), ...(notes.length ? { note: notes[0] } : {}), ...(doubts.length ? { doubt: allDoubts(doubts) } : {}) };
}

/** A hollow whose open (or kept) faces were divided since they were picked: every piece is open (kept); pieces on two bodies hollow each body. */
function splitHollow(op, ctx, from) {
  const key = op.refs ? "refs" : op.keep ? "keep" : null;
  if (!key || !op[key].some((r) => r.cuts)) return null;
  let doubt = null, more = false;
  const list = op[key].flatMap((r) => {
    if (!r.cuts || !r.name || r.curved) return [r];
    const got = piecesOf(from.faceNames, r.name, r.cuts, ctx.order);
    if (got.unsure) {
      const found = pickedPieces(r, from.shape, got.kin);
      doubt = found.length > 1 ? UNSURE_EACH : UNSURE_PIECES;
      more = true;
      return found.map((m) => refOfName([m], m.name));
    }
    const own = from.faceNames.some((m) => m.name === r.name || m.also?.includes(r.name));
    const told = pickedSide(r, from, got, ctx, true); // (a step's own pick, not a sketch's: of a sketch any half it may lie on counts)
    if (told?.gone) throw new Error(PIECE_GONE);
    let faces = got.faces;
    if (told) {
      if (told.unsure) doubt ??= PIECE_UNSURE;
      faces = told.pieces; // (as they are now, also the one that has the name: the stored point may be in another body)
    } else if (faces.length === 0 || (faces.length === 1 && own)) return [r];
    more = true;
    return faces.map((m) => refOfName([m], m.name));
  });
  if (!more) return { op, doubt };
  const whole = ctx.get(op.target, "solid").shape;
  const lumps = lumpsOf(whole);
  const of = lumps.map((l) => list.filter((r) => !r.curved && faceFit(r.name ? refOfName(from.faceNames, r.name) ?? r : r)(l) !== null));
  if (lumps.length < 2 || of.filter((x) => x.length).length < 2 || list.some((r) => r.curved)) return { op: { ...op, [key]: list }, doubt };
  const made = lumps.flatMap((l, i) => {
    if (!of[i].length) return [l.clone()];
    const only = { ...ctx, get: (id, kind) => (id === op.target ? { kind: "solid", shape: l.clone(), markers: [] } : ctx.get(id, kind)) };
    return lumpsOf(OPS.shell({ ...op, [key]: of[i] }, only).shape);
  });
  return { value: { kind: "solid", shape: makeCompound(made), ...(doubt ? { doubt } : {}) } };
}

/** The roles of a figure's faces; never fails the step (with none, its faces are named by their rank). */
function safeRoles(...args) { try { return figureRoles(...args); } catch { return []; } }

/**
 * The ops made beside the model (`heldPivots` in `graph.ts`: the rounds, moves and turns as they stood before a pull was put in front of them, their ids ending in `~was~<step>`) are the very ops the model was
 * built of before that pull was added, but for their ids, so opening a file, which goes through the steps one by one, built each a second time. This gives, for such a round, chamfer, move, turn or scale, the ops
 * it would be without the mark (as it is, and without `lenient`, which the kernel does not read), so that an answer kept for one of them serves and nothing is built.
 * Null for a whole set (all the ops with one mark) when any of them names something made by one of them, or starts from it by its plain id: a face made by `x_a~was~p` is named after that id, not after `x_a`, so
 * such a name does not find the same beside the model as in it, and an op built on a kept answer would find what it did not before. (`past` is not looked at: it only says what a round ran into, which is not read of these ops.)
 */
const ASIDE = "~was~"; // (as in `graph.ts`)
function unmarked(op, ops) {
  const mark = op.id.slice(op.id.indexOf(ASIDE));
  const plain = (id) => (typeof id === "string" && id.endsWith(mark) ? id.slice(0, -mark.length) : id);
  const set = ops.filter((o) => o.id.endsWith(mark));
  const said = set.map((o) => JSON.stringify({ ...o, id: 0, target: 0, pivotFrom: 0, past: 0 })).join("\n");
  if (set.some((o) => { const id = plain(o.id); return [`${id}:`, `${id}.`, `${id}_`, `"${id}"`].some((x) => said.includes(x)); })) return null;
  const as = { ...op, id: plain(op.id), target: plain(op.target), ...(op.pivotFrom ? { pivotFrom: { ...op.pivotFrom, op: plain(op.pivotFrom.op) } } : {}) };
  if (!as.lenient) return [as];
  const { lenient: _lenient, shifts: _shifts, ...strict } = as;
  return [as, strict];
}

/**
 * The kernel can change a body a step was only given to read: merging the faces of a boolean's result (`SimplifyResult`) rewrites edges the result shares with its arguments, and its safe setting does not stop it
 * (a half round face then measures as one and a half turns, the body's volume is wrong and the next boolean on it fails). The body kept for that step, and any before it that shares the edge, is then spoiled.
 * So the faces of each body a step is given are read before and after it; a body whose faces end elsewhere is dropped from what is kept and made again by its own steps. Bodies left alone keep their shapes, and so their faces.
 */
const outlines = new WeakMap(); // kept shape -> where its faces ended on their surfaces when it was made
/** Each face's ends on its surface, read from the edges' curves on it: what the merge rewrites, and a fifteenth of the time of measuring the area. */
const outlineOf = (shape) => { try { return facesOf(shape).flatMap((f) => { const b = f.UVBounds; return [b.uMin, b.uMax, b.vMin, b.vMax]; }); } catch { return null; } };
const solidOfResult = (r) => (r && (!r.error || r.passed) && r.value.kind === "solid" ? r.value.shape : null);
function measureInputs(ids, results) {
  return ids.map((id) => solidOfResult(results.get(id))).filter(Boolean);
}
const noteOutline = (value) => { if (value.kind === "solid" && !outlines.has(value.shape)) outlines.set(value.shape, outlineOf(value.shape)); };
const isSpoiled = (shape) => { const was = outlines.get(shape); if (!was) return false; const now = outlineOf(shape); return !now || now.length !== was.length || now.some((v, i) => Math.abs(v - was[i]) > 1e-6 * Math.max(1, Math.abs(was[i]))); };
function mendSpoiled(given, graph, results, quick) {
  if (!given.some(isSpoiled)) return;
  const spoiled = graph.ops.map((o, i) => [i, o.id, results.get(o.id)]).filter(([, , r]) => { const s = solidOfResult(r); return !!s && isSpoiled(s); });
  if (!spoiled.length) return;
  const others = [...memo].filter(([, e]) => e.value.kind === "solid" && isSpoiled(e.value.shape)); // (kept bodies this graph does not reach, an undone step's or another preview's, may share the edges)
  for (const [key, e] of others) { memo.delete(key); outlines.delete(e.value.shape); }
  for (const [, , r] of spoiled) { memo.delete(r.key); outlines.delete(r.value.shape); }
  booleans.clear(); prisms.clear(); validSolids.clear(); uncrossed.clear(); drafts.clear(); // (they may hold, or have judged, a spoiled shape)
  kernelStats.spoiledMade = (kernelStats.spoiledMade ?? 0) + spoiled.length;
  // (made again from the steps before them, which may mend those in turn: each time on a shorter list, so it ends)
  const last = Math.max(...spoiled.map(([i]) => i));
  const again = compile({ ...graph, ops: graph.ops.slice(0, last + 1) }, quick);
  for (const [, id] of spoiled) if (again.has(id)) results.set(id, again.get(id));
}

/** Compile the whole graph. Returns per-op results; never throws for op-level failures. */
/** `quick`: a rough answer for a picture while a size is dragged (`dec_speed_rules`): the safety checks are left out, and what was made without them is kept as unchecked, so that a whole answer asked for later makes it again with them. */
/** `enough`, if given, is told each op's result as the next is about to be made: when it says so, no more are made (the results are then of the ops before). */
export function compile(graph, quick = false, enough = null) {
  quickNow = quick;
  const params = graph.params ?? {};
  const results = new Map(); // id -> {value?, error?, ms}
  const keys = new Map(); // id -> what it was worked out from
  const ctx = {
    note: (m) => ctx.doubts?.push(m),
    params,
    order: new Map(graph.ops.map((o, i) => [o.id, i])), // (where each op stands, for `piecesOf`)
    /** What a step was worked out from (its kept answer's key), for a step that keeps part of its own work under a key of its own. */
    keyOf: (id) => keys.get(id) ?? null,
    get(id, kind) {
      const r = results.get(id);
      if (!r) throw new Error(`${id} not found (ops must be ordered after their dependencies)`);
      if (r.error && !r.passed) throw new Error(`upstream ${id} failed`);
      if (kind === "solid" && r.value.kind === "empty") throw new Error("an earlier step cut the whole body away"); // (`in_2073`; `compile.ts` reads these words, `BODY_CUT_AWAY`, and the `upstream` ones above, `upstreamOf`: change them there too)
      if (kind && r.value.kind !== kind) throw new Error(`${id} is a ${r.value.kind}, expected ${kind}`);
      return r.value.kind === "solid" ? { ...r.value, shape: r.value.shape.clone() } : r.value; // a copy: what an op does to it must not touch the kept one
    },
    /** The kept result itself, not a copy (a copy of a loft of a thousand faces takes a tenth of a second): only for an op that does nothing to it but stand beside it (`in_446`). */
    peek(id, kind) {
      const r = results.get(id);
      if (!r) throw new Error(`${id} not found (ops must be ordered after their dependencies)`);
      if (r.error && !r.passed) throw new Error(`upstream ${id} failed`);
      if (kind && r.value.kind !== kind) throw new Error(`${id} is a ${r.value.kind}, expected ${kind}`);
      return r.value;
    },
  };
  const pj = JSON.stringify([params, !!graph.names]);
  let previous = null;
  for (const op of graph.ops) {
    if (enough && previous !== null && enough(previous, results.get(previous))) break;
    previous = op.id;
    const t0 = performance.now();
    // A cut that asks whether it comes out of the far side (`dec_feature_through_cut`: `through` 2) is kept under the key of the same cut that does not ask: the answer "no" is then written into the step, which
    // stops asking, and finds what was made for the question, so no cut is made twice for having asked. One that was kept before it asked (it has no answer) is made again, once, to be judged.
    const asks = op.through === 2 || (!!op.through && typeof op.through === "object" && (op.through.fwd === 2 || op.through.back === 2));
    const keyOp = asks ? unasked(op) : op;
    const uses = [op.target, op.pivotFrom?.op, op.on?.body, op.profile, ...(op.holes ?? []), ...(op.others ?? []), ...(op.also ?? []).flatMap((f) => [f.profile, ...f.holes]), ...(op.sections ?? []).flatMap((s) => [s.profile, ...(s.holes ?? [])])];
    const from = uses.map((d) => (d ? keys.get(d) ?? null : null));
    const keyFor = (what) => fingerprint(JSON.stringify([what, pj, from]));
    let key = keyFor(keyOp);
    // (an op made beside the model takes what is kept of the same op as part of the model, `unmarked`, so what comes after it is kept under the same keys as what came after that one. Only an answer that can be
    // used as it is: one that had to be made again would be kept under the model's key with this op's names in it)
    if ((op.type === "edgeMod" || op.type === "transform") && op.id.includes(ASIDE) && !memo.has(key) && !failed.has(key)) {
      const usable = (k) => (memo.has(k) ? quick || !memo.get(k).unchecked : !quick && failed.has(k));
      key = unmarked(op, graph.ops)?.map(keyFor).find(usable) ?? key;
    }
    keys.set(op.id, key);
    const kept = memo.get(key);
    // whether it is made from a rough answer of a checked taper or move (`unproven`): what is made from one is no better, however it was made (a body moved whole is not checked), and is not kept as a whole answer either
    const rough = quick && uses.some((d) => d && results.get(d)?.rough);
    if (kept && !(kept.unchecked && !quick) && !(asks && kept.value?.through === undefined)) {
      remember(key, kept);
      if (quick && drafts.has(key)) { const d = drafts.get(key); drafts.delete(key); drafts.set(key, d); } // (the steps of the latest size of a drag are the last to be given up)
      results.set(op.id, { value: kept.value, ms: 0, key, cached: true, faces: kept.faces, ...(kept.rough ? { rough: true } : {}) });
      continue;
    }
    // the kernel's memory is nearly its 4 GB: a step that went on would be the end of the page's tab (a model of 1100 bodies killed it after 46 s, `in_997`); this step and the ones after it say so and nothing more is made
    if (memoryStopMb > 0) { const mb = heapMegabytes(); if (mb > memoryStopMb) { results.set(op.id, { error: `the model is too big for the kernel's memory (${mb} MB of 4096 used): use fewer or simpler parts, or save it and open it in pieces`, ms: 0 }); continue; } }
    let markMs = 0;
    let checkMs = 0;
    const given = measureInputs([op.target, op.pivotFrom?.op, op.on?.body, ...(op.others ?? [])].filter(Boolean), results);
    try {
      if (!OPS[op.type]) throw new Error(`unknown op type ${op.type}`);
      beginStages();
      watchRounds();
      const freshRoles = () => (graph.names && (op.type === "extrude" || op.type === "revolve" || op.type === "loft" || op.type === "sweep") ? new Map() : null);
      ctx.roleFigs = freshRoles();
      if (!quick && failed.has(key)) { kernelStats.failuresKept++; throw failed.get(key); } // (found out before, from the same body and the same numbers)
      ctx.doubts = []; // (what a search of this step said it had to guess, `FACE_GUESS`)
      bodyTie.hit = false;
      const guessed = (v) => {
        if (bodyTie.hit) ctx.note(BODY_GUESS);
        return ctx.doubts.length && v ? { ...v, doubt: allDoubts([...ctx.doubts, ...(v.doubt?.split(". Also: ") ?? [])]) } : v;
      };
      const now = namedNow(op, results); // (a pocket floor saved under its old name is named as the body names it now)
      const said = namedOnBody(now.op, ctx, results); // (the step as it reads on the body it says it is on: `op` itself for every step but one made on two faces in the same place, `in_2803`)
      ctx.keptTool = ctx.asUsed = false;
      let value;
      // A kept prism is tried as it was built. A few cuts come out broken with it and whole with the one an earlier boolean has had (`ring-through`, depth 3.5): when a step that took a kept prism fails or comes
      // out invalid, it is run once more with that one. (In a rough answer nothing is checked, so only a failure sends it round.)
      const once = () => {
        draftMade = { calls: 0, left: null };
        const v = guessed(run(said, ctx, results));
        if (ctx.keptTool && !ctx.asUsed && !quick && v.kind === "solid" && !v.checked && !isValidSolid(v.shape)) throw new Error("kernel returned an invalid solid");
        return v;
      };
      const draft = !quick && kept?.unchecked ? drafts.get(key) : undefined;
      value = draft ? checkedDraft(draft, op, results) : null;
      if (value) kernelStats.draftsChecked++;
      else {
        try { value = once(); } catch (e) {
          if (!ctx.keptTool) throw e;
          ctx.asUsed = true;
          ctx.roleFigs = freshRoles();
          value = guessed(run(said, ctx, results));
        }
        // (a rough answer's round or wall, kept for the whole one: as the op gave it, before the names and markers below are put on it)
        if (quick && !rough && draftMade.calls === 1 && draftMade.left && value.kind === "solid") {
          drafts.delete(key);
          drafts.set(key, { ...draftMade.left, value: { ...value }, written: asWritten(value.shape), record: recordOfFaces(value.shape), inputs: uses.filter((d) => d && results.get(d)?.value?.shape).map((d) => [d, results.get(d).value.shape]) });
          keepWithin(drafts, key, value.shape);
        }
      }
      draftMade = { calls: 0, left: null };
      if (!quick) drafts.delete(key);
      if (now.renamed && value.kind === "solid") value = { ...value, doubt: allDoubts([TURNED_BACK, value.doubt]) };
      const stagesOf = endStages();
      if (value.kind === "solid") {
        // which bodies the result has, by the markers of the body it was made from (moved with it if this was a move)
        const from = op.target ? results.get(op.target)?.value : null;
        const had = from?.markers ?? [];
        let prev = value.tf ? moveMarkers(had, value.tf) : had;
        const extras = (op.others ?? []).map((id) => results.get(id)).filter((r) => r && (!r.error || r.passed) && r.value.kind === "solid").map((r) => r.value); // (a join: the bodies of the other chains keep their names and their faces' names)
        if (extras.length) prev = [...prev, ...extras.flatMap((v) => v.markers ?? [])];
        const before = prev.map((m) => m.id); // (the bodies there were before this step, for the names of their faces: `nameFaces`)
        if (value.alone !== undefined) prev = prev.filter((m) => m.id === value.alone); // (a pull's region, handed back without the other bodies: it is of this body)
        if (value.gone) prev = prev.filter((m) => m.id !== value.gone); // (the body this step cut away whole: its name goes with it, `in_2689`)
        if (value.first) prev = [...prev.filter((m) => m.id === value.first), ...prev.filter((m) => m.id !== value.first)]; // (the body that stays keeps its name when bodies are combined)
        const tM = performance.now();
        if (value.used) prev = prev.filter((m) => !value.used.includes(m.id)); // (the bodies an intersection used up while others were kept: their names go with them, `in_2705`)
        // (a body cut in pieces: each keeps its own name by what the step remembers of it, `piecesNamed`)
        const roles = ctx.roleFigs ? [...ctx.roleFigs.values()].flat() : null;
        const told = !extras.length && !PLACES.has(op.type) && from?.faceNames?.byHash ? { names: from.faceNames.byHash, order: ctx.order, record: op.pieces, walls: (solid, made) => wallsOf(solid, made, roles), surfaces: surfacesOf } : null;
        value.markers = trackBodies(prev, value.shape, op.id, value.pins, extras.length ? null : from?.shape ?? null, told);
        if (told?.out) value.pieces = told.out;
        if (told?.unsure) value.doubt = allDoubts([value.doubt, BODY_GUESS]);
        if (op.gone) { // (pieces of a cut deleted since, `dec_part_cutter`: named with the rest, then left out, so that the others keep their names)
          const lumps = lumpsOf(value.shape), keep = value.markers.filter((m) => !op.gone.includes(m.id));
          if (keep.length && keep.length < value.markers.length) { value.shape = makeCompound(keep.map((m) => lumps[m.lump])); value.markers = keep.map((m, i) => ({ ...m, lump: i })); }
        }
        markMs = performance.now() - tM;
        if (graph.names) { const named = nameFaces(extras.length ? [...(from?.faceNames ?? []), ...extras.flatMap((v) => v.faceNames ?? [])] : from?.faceNames, value.tf, value.shape, op.id, (op.type === "extrude" || op.type === "revolve" || op.type === "loft" || op.type === "sweep") && ctx.roleFigs ? [...ctx.roleFigs.values()].flat() : op.type === "edgeMod" ? edgeRoles([].concat(said.ref ?? []).some((r) => r?.cuts) ? { ...said, ref: namedEdgeRefs(from?.edgeNames, [].concat(said.ref), from?.faceNames, ctx.order) } : said, from?.edgeNames) : op.type === "shell" ? shellRoles(from?.faceNames, resolve(op.thickness, ctx.params)) : op.type === "combine" ? combineRoles([...(from?.faceNames ?? []), ...extras.flatMap((v) => v.faceNames ?? [])]) : null, value.pulled, { markers: value.markers, before, worked: value.worked }, value.copies, op.type === "solid" || op.type === "import" || op.type === "importMesh", op.type === "edgeMod" || op.type === "fillet" || op.type === "chamfer", value.carries, extras.length ? new Map([from, ...extras].flatMap((v) => [...(v?.faceNames?.byHash ?? [])])) : undefined); value.faceNames = named.faces; Object.defineProperty(value, "edgeNames", { get: () => named.edges, enumerable: true, configurable: true }); } // (the names of the flat faces, carried from the body it was made from)
      }
      const rigid = op.type === "transform" && (op.mode === "move" || op.mode === "rotate"); // (moving a valid body cannot make it invalid: the check is skipped, it costs as much as the move)
      const tC = performance.now();
      const skipChecks = quick && value.kind === "solid" && !rigid;
      if (value.kind === "solid" && !rigid && !skipChecks && !value.checked && !isValidSolid(value.shape)) throw new Error("kernel returned an invalid solid");
      if (value.kind === "solid" && !rigid && !skipChecks && !value.noCross && crossesItself(value.shape, op.target && results.get(op.target)?.value?.kind === "solid" ? results.get(op.target).value.shape : null)) throw new Error("that would make the body pass through itself (one part of it goes through another)");
      // the safety net of a push / pull, fillet or chamfer: a body the check above passes can still have a face that cannot be drawn, and shows as a hole in the part; it is refused and the part stays as it was (`dec_push_safety_net`)
      if (value.kind === "solid" && !skipChecks && NETTED.has(op.type) && !drawable(value.shape, op.target && results.get(op.target)?.value?.kind === "solid" ? results.get(op.target).value.shape : null)) throw new Error("kernel returned an invalid solid");
      checkMs = performance.now() - tC;
      const fromRough = rough || (quick && !!value.unproven);
      const unchecked = fromRough || (skipChecks && !value.checked);
      results.set(op.id, { ...(fromRough ? { rough: true } : {}), value, ms: performance.now() - t0, key, markMs, checkMs, ...(Object.keys(stagesOf).length ? { stages: Object.fromEntries(Object.entries(stagesOf).map(([n, v]) => [n, Math.round(v * 10) / 10])) } : {}) });
      const faces = value.kind === "solid" ? facesOf(value.shape).length : 0;
      results.get(op.id).faces = faces;
      noteOutline(value);
      remember(key, { value, faces, own: Math.max(1, faces - (op.target ? results.get(op.target)?.faces ?? 0 : 0)), ...(unchecked ? { unchecked: true } : {}), ...(fromRough ? { rough: true } : {}) });
    } catch (e) {
      endStages();
      if (!quick) rememberFailure(key, e);
      // A round or a chamfer that belongs to an edge a later pull moved (`lenient`, set by the graph for the rounds a pull was made before, `dec_rounds_belong_to_edges`): when it cannot be made on the body as
      // pulled it is left out, and the body it was to be made on goes on to the steps after it. Losing a round is said and can be made again; losing the pull, or the model after it, was the worse failure (`in_2050`).
      const onto = op.type === "edgeMod" && op.target ? results.get(op.target) : null; // (every round and chamfer is left out when it cannot be made, not only the ones a pull moved: the steps after it that do not need it still build, `in_2617`)
      if (onto?.value?.kind === "solid") { const { note: _note, doubt: _doubt, ...body } = onto.value; results.set(op.id, { value: body, skipped: describeError(e, op), ms: performance.now() - t0, faces: onto.faces, ...(onto.rough ? { rough: true } : {}) }); continue; }
      // A step with nothing to work on is in error and hands on the body it was given, so the steps after it are still made (`dec_skip_broken_step`). Only the body: nothing the step before said is said again of this one.
      const before = op.target ? results.get(op.target) : null;
      if (nothingToMove(op, e, before?.value)) {
        const from = before.value;
        const body = { kind: "solid", shape: from.shape, markers: from.markers, ...(from.faceNames ? { faceNames: from.faceNames } : {}) };
        if (from.faceNames) Object.defineProperty(body, "edgeNames", { get: () => from.edgeNames, enumerable: true, configurable: true });
        keys.set(op.id, keys.get(op.target)); // (the body is the one before: what comes after is kept by what it was worked out from)
        results.set(op.id, { value: body, error: describeError(e, op), passed: true, ms: performance.now() - t0, key: before.key, faces: before.faces, ...(before.rough ? { rough: true } : {}) });
        continue;
      }
      results.set(op.id, { error: describeError(e, op), ms: performance.now() - t0, ...(e?.undivided ? { undivided: e.undivided } : {}), ...(e?.detail?.culprits?.length ? { culprits: e.detail.culprits } : {}) });
    } finally {
      mendSpoiled(given, graph, results, quick);
    }
  }
  return results;
}

/** Last op that produced a solid without error, or that was left out and handed one on (`dec_skip_broken_step`). */
export function finalSolid(graph, results) {
  for (let i = graph.ops.length - 1; i >= 0; i--) {
    const r = results.get(graph.ops[i].id);
    if (r && !r.error && r.value.kind === "empty") return null; // the body was deleted
    if (r && (!r.error || r.passed) && r.value.kind === "solid") return { id: graph.ops[i].id, shape: r.value.shape, key: r.key, markers: r.value.markers ?? [], ...(r.value.faceNames ? { faceNames: r.value.faceNames, edgeNames: r.value.edgeNames } : {}) };
  }
  return null;
}

/** A smooth loft whose surfaces are of at most this degree (`op.maxDegree`): the kernel's own goes up to a degree one under the number of sections, and a boolean with a surface of degree six takes four times as long as with one of degree three (a spiral bevel ring gear of 42 teeth: 40 s to 16 s, the same fit, `in_988`). */
function limitedLoft(sk, maxDegree) {
  const oc = getOC();
  const b = new oc.BRepOffsetAPI_ThruSections(true, false, 1e-6);
  try {
    b.SetMaxDegree(maxDegree);
    for (const s of sk) b.AddWire(s.wire.wrapped);
    b.Build();
    return cast(b.Shape());
  } finally { b.delete(); }
}
export function volume(shape) {
  return measureVolume(shape);
}

export { makeBox };

/** A loft that joins the outlines from the start and the way round each is given in: left to itself the kernel moves the starts and turns the outlines to twist least, which undid a start point or a direction that was chosen. */
function givenLoft(sk, ruled, maxDegree) {
  const oc = getOC();
  const b = new oc.BRepOffsetAPI_ThruSections(true, ruled, 1e-6);
  try {
    b.CheckCompatibility(false);
    if (maxDegree && !ruled) b.SetMaxDegree(maxDegree);
    for (const s of sk) b.AddWire(s.wire.wrapped);
    b.Build();
    return cast(b.Shape());
  } finally { b.delete(); }
}

/** A smooth loft through sections whose edges match one to one (the same number, the same start, the same way round), without the kernel's check of that, which it does with every section's edges against every other's. */
function matchedLoft(sk) {
  const oc = getOC();
  const b = new oc.BRepOffsetAPI_ThruSections(true, false, 1e-6);
  try {
    b.CheckCompatibility(false);
    for (const s of sk) b.AddWire(s.wire.wrapped);
    b.Build();
    return cast(b.Shape());
  } finally { b.delete(); }
}
