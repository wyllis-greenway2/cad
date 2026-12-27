// Names for the flat faces of a body that last through the steps (`dec_stable_reference_mechanism`, option C, `in_559`): each flat face of a solid has a name made when an operation first made it (`<op id>:<rank>`)
// and keeps it through the operations after, found again by matching (the same plane, and the same place on it) after the motion the operation is known to have made. Nothing here is OCCT's own history.
// Plain numbers and replicad faces; nothing leaves the kernel folder.
import { lineageOf } from "./booleans.mjs";
import { piecesOf, edgeOnPieces } from "../splitfaces.mjs";
import { facesOf, edgesOf, solidsOf } from "./topo.mjs";
import { getOC, makeVertex, measureDistanceBetween } from "replicad";
import { moveMarkers, onlyHas } from "./bodies.mjs";

const TOL = 1e-3;
/** More freeform faces than this in a shape and their boxes are the quick ones. */
const QUICK_FROM = 64;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The flat faces of a shape: unit normal, a point of the face's mass, and its box. */
export function planesOf(shape) {
  const out = [];
  for (const f of facesOf(shape)) {
    if (f.geomType !== "PLANE") continue;
    const q = f.normalAt();
    const l = Math.hypot(q.x, q.y, q.z) || 1;
    const c = f.center;
    const [lo, hi] = f.boundingBox.bounds;
    out.push({ n: [q.x / l, q.y / l, q.z / l], c: [c.x, c.y, c.z], lo: [...lo], hi: [...hi], face: f });
  }
  return out;
}

/** The quick (not tight) box of a face, as `bodies.mjs` takes it for a body. */
function quickBounds(f) {
  const oc = getOC();
  const b = new oc.Bnd_Box();
  try { oc.BRepBndLib.Add(f.wrapped, b, false); const a = b.CornerMin(), z = b.CornerMax(); const r = [[a.X(), a.Y(), a.Z()], [z.X(), z.Y(), z.Z()]]; a.delete(); z.delete(); return r; } finally { b.delete(); }
}

/**
 * The flat faces and the round (cylindrical) faces of a shape (`dec_stable_reference_mechanism`, `in_613`): a flat face has its unit normal `n`, a point of its mass `c` and its box; a round face its axis direction `n`,
 * a point `o` of the axis, its radius `r`, a point `c` on its surface and its box. Other surfaces (a cone, a sphere, a torus, a spline) have no name yet.
 */
export function surfacesOf(shape, quickFrom = QUICK_FROM) {
  const solids = solidsOf(shape);
  // a shape that is not made of solids has its faces taken together, as they come
  if (!solids.length) { const all = facesOf(shape); return surfacesOfFaces(all, all.filter(isFreeform).length > quickFrom); }
  // a body of many freeform faces (a worm wheel's loft has 760) is named by the quick box of each: the exact box of a freeform face takes 5 ms, 4 s for the wheel. A loft's own sides are named by comparing their box with the box of the
  // sketch's corners, which asks for the exact one, so the few freeform faces of an ordinary body keep it.
  const infos = solids.map(infoOf);
  const quick = infos.reduce((a, i) => a + i.freeform, 0) > quickFrom;
  const out = [];
  infos.forEach((info, lump) => {
    // the faces of a body, with what each is, found once for the body (`dec_per_body_checks`): a step that adds or changes another body leaves this one's faces as they were
    const list = (info.lists[quick] ??= surfacesOfFaces(info.faces, quick));
    for (const e of list) out.push({ ...cloneFacts(e), owner: info, lump }); // (`lump`: the place of the face's solid among the shape's solids)
  });
  return out;
}

const isFreeform = (f) => f.geomType !== "PLANE" && f.geomType !== "CYLINDRE";
const solidInfos = new Map(); // solid hash -> [{ solid, faces, freeform, lists, edgeNames }]
let infosKept = 0;
/** What is kept of a body (a solid) for naming: its faces, how many are freeform, the list of what each face is, and the names of its edges for the names its faces were given. Found again by identity, and only for the same solid. */
function infoOf(solid) {
  const h = solid.hashCode;
  const list = solidInfos.get(h);
  const hit = list?.find((x) => x.solid.wrapped.IsSame(solid.wrapped));
  if (hit) return hit;
  if (infosKept > 400) { solidInfos.clear(); infosKept = 0; }
  const faces = facesOf(solid);
  const info = { solid, faces, freeform: faces.filter(isFreeform).length, lists: {}, edgeNames: new Map() };
  if (list) list.push(info); else solidInfos.set(h, [info]);
  infosKept++;
  return info;
}
/** Forget what is kept for naming (for the tests: the kept and the worked-out answers are to be the same). */
export function clearNameCaches() { solidInfos.clear(); faceFactCache.clear(); faceEdgeCache.clear(); edgePointCache.clear(); infosKept = 0; factsKept = 0; cached = 0; }

function surfacesOfFaces(all, quick) {
  const out = [];
  for (const f of all) {
    // what a face is (its kind, direction, place and box) is found once for the face, by its identity: a body that a step did not touch has the same faces in the next answer (`dec_per_body_checks`)
    const known = factsOf(f, quick);
    if (known) { out.push({ ...cloneFacts(known), face: f }); continue; }
    const before = out.length;
    const type = f.geomType;
    if (type === "PLANE") {
      const q = f.normalAt();
      const l = Math.hypot(q.x, q.y, q.z) || 1;
      const [lo, hi] = f.boundingBox.bounds;
      // a point of the face: the middle of its box, brought onto its plane (the face's centre of mass takes an integral over its outline: 90 ms for the two faces of a 60-tooth gear)
      const n = [q.x / l, q.y / l, q.z / l];
      const p = f.pointOnSurface(0.5, 0.5);
      const m = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
      const off = dot(n, [m[0] - p.x, m[1] - p.y, m[2] - p.z]);
      out.push({ kind: "plane", n, c: m.map((v, k) => v - n[k] * off), lo: [...lo], hi: [...hi], face: f });
    } else if (type === "CYLINDRE") {
      const cyl = f._geomAdaptor().Cylinder();
      const ax = cyl.Axis();
      const loc = ax.Location();
      const dir = ax.Direction();
      const p = f.pointOnSurface(0.5, 0.5);
      const [lo, hi] = f.boundingBox.bounds;
      const d = [dir.X(), dir.Y(), dir.Z()];
      const l = Math.hypot(...d) || 1;
      out.push({ kind: "cyl", n: d.map((v) => v / l), o: [loc.X(), loc.Y(), loc.Z()], r: cyl.Radius(), c: [p.x, p.y, p.z], lo: [...lo], hi: [...hi], face: f });
      for (const x of [dir, loc, ax, cyl]) x.delete?.();
    } else {
      // any other surface (a cone, a sphere, a torus, a spline: the sides of a loft, the round of a rim): named by its kind of surface and the box it lies in
      const [lo, hi] = quick ? quickBounds(f) : f.boundingBox.bounds;
      out.push({ kind: "surf", type: String(type), n: [0, 0, 1], c: [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), lo: [...lo], hi: [...hi], ...(quick ? { quick: true } : {}), face: f });
    }
    if (out.length > before) keepFacts(f, quick, out[out.length - 1]);
  }
  return out;
}

const faceFactCache = new Map(); // `${quick}|${face hash}` -> [{ face, facts }]
/** The same face, the same way round: `IsSame` alone takes a face for its reverse (the floor of a pocket is the tool's face turned over), whose normal is the opposite one. */
const sameFacing = (a, b) => a.wrapped.IsSame(b.wrapped) && a.wrapped.Orientation() === b.wrapped.Orientation();
let factsKept = 0;
function factsOf(f, quick) {
  const list = faceFactCache.get(`${quick}|${f.hashCode}`);
  return list?.find((x) => sameFacing(x.face, f))?.facts ?? null;
}
function keepFacts(f, quick, entry) {
  if (factsKept > 12000) { faceFactCache.clear(); factsKept = 0; }
  const { face: _f, ...rest } = entry;
  const facts = cloneFacts(rest); // (a copy: the answer that was just given is the caller's to change)
  const key = `${quick}|${f.hashCode}`;
  const list = faceFactCache.get(key);
  if (list) list.push({ face: f, facts }); else faceFactCache.set(key, [{ face: f, facts }]);
  factsKept++;
}
const cloneFacts = (e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]));

/**
 * The lines of a cutting figure whose walls a piece has (`made`: the identity numbers of the faces the operation made on it), by the roles of the tool's faces (`figureRoles`, `revolveRoles`): what tells which
 * side of each line the piece is on (`piecesNamed`).
 */
export function wallsOf(solid, made, roles) {
  const out = new Set();
  const sides = (roles ?? []).filter((r) => r.role?.startsWith("side:") && (!r.kind || r.kind === "cyl"));
  if (!sides.length || !made.size) return out;
  const t = 2 * TOL;
  const reaches = (m, f) => [0, 1, 2].every((k) => { const d = Math.min(m.hi[k], f.hi[k]) - Math.max(m.lo[k], f.lo[k]); return m.hi[k] - m.lo[k] > t && f.hi[k] - f.lo[k] > t ? d > t : d >= -t; });
  for (const f of surfacesOf(solid)) {
    if (f.kind === "surf" || !made.has(f.face?.hashCode)) continue;
    for (const r of sides) {
      if ((r.kind === "cyl") !== (f.kind === "cyl") || Math.abs(Math.abs(dot(f.n, r.n)) - 1) > 1e-6) continue;
      const on = f.kind === "cyl" ? Math.abs(f.r - r.r) <= t && lineGap(f.o, f.n, r.o) <= t : Math.abs(dot(r.n, [r.c[0] - f.c[0], r.c[1] - f.c[1], r.c[2] - f.c[2]])) <= t && (!r.span || reaches(r.span, f));
      if (on) out.add(r.role.slice(5));
    }
  }
  return out;
}

/** The body a name says its face is on, to be written into the name it becomes; nothing for a name that does not say. */
const bodySaid = (m) => ({ ...(m.body !== undefined ? { body: m.body } : {}), ...(m.cutFrom !== undefined ? { cutFrom: m.cutFrom } : {}), ...(m.split ? { split: m.split } : {}), ...(m.joins ? { joins: m.joins } : {}) });

/**
 * Which body each face of a shape is on, for `nameFaces` (`in_2997`, row 4 of `docs/reviews/modelling_session_2026-12-17.md`): `bodies.markers` are the bodies of the shape as `trackBodies` told them apart, each
 * with the place of its solid among the shape's solids (`lump`) and what that solid is known by (`key`, which begins with the solid's identity number). A face says its solid (`owner`, `lump`, from
 * `surfacesOf`); the body is taken only where the marker's solid is that very solid by its identity number, so a shape whose solids are not listed the same way twice names no body at all, and is as before.
 */
function bodiesOfFaces(faces, bodies) {
  const of = new Map(); // a face's solid (`owner`) -> the body's name
  if (!bodies?.markers?.length) return of;
  const at = new Map(); // place among the shape's solids -> that solid
  for (const f of faces) if (f.owner && !at.has(f.lump)) at.set(f.lump, f.owner);
  for (const m of bodies.markers) {
    const owner = Number.isInteger(m.lump) ? at.get(m.lump) : undefined;
    if (owner && typeof m.key === "string" && m.key.startsWith(`${owner.solid.hashCode}|`)) of.set(owner, m.id);
  }
  return of;
}

/** A name moved with the body: the point and the end of its normal are carried by the same motion (`tf`, as `moveMarkers` takes it). */
function carried(names, tf) {
  if (!tf) return names;
  // one body of several was moved, turned or scaled (`tf.only`, and `tf.box` where it stood): the names of its faces go with it and the names of the other bodies' faces stay. (The motion is told the body's name and a name is not a body's name: every name was left where it was, and the faces of the moved body that stand across the motion lost theirs, `in_999`.)
  // (a name that says its body, `body`, goes with that body and no other: the box of the moved body also holds the faces of a body that stands in it or against it, and their names went with it)
  // (several bodies of more, `in_3017`: a step of the whole model that does not work on a body made later than itself; `tf.only` is then their names and `tf.box` the box of each)
  const mine = (m) => !tf.only || !tf.box || (m.body !== undefined ? onlyHas(tf.only, m.body) : [].concat(tf.box).some((b) => [0, 1, 2].every((i) => m.c[i] >= b.min[i] - 1e-6 && m.c[i] <= b.max[i] + 1e-6)));
  const go = tf.only && tf.box ? { ...tf, only: null } : tf;
  const at = moveMarkers(names.map((m) => ({ id: m.name, at: m.c })), go);
  const tip = moveMarkers(names.map((m) => ({ id: m.name, at: [m.c[0] + m.n[0], m.c[1] + m.n[1], m.c[2] + m.n[2]] })), go);
  // (where each half of a face made one was: it goes with the body too, `spots`; a change of shape says nothing of where it went)
  const spots = (m) => {
    if (!m.spots || tf.mode === "reshape") return m.spots ? { spots: m.spots } : {};
    const to = (p) => moveMarkers([{ id: m.name, at: p }], go)[0].at;
    return { spots: Object.fromEntries(Object.entries(m.spots).map(([k, h]) => {
      const q = { c: to(h.c), r: h.r === undefined || tf.mode !== "scale" ? h.r : h.r * tf.v };
      if (h.lo && (tf.mode === "move" || tf.mode === "scale")) { const a = to(h.lo), b = to(h.hi); q.lo = [0, 1, 2].map((i) => Math.min(a[i], b[i])); q.hi = [0, 1, 2].map((i) => Math.max(a[i], b[i])); }
      return [k, q];
    })) };
  };
  return names.map((m, i) => {
    if (!mine(m)) return m;
    const d = [tip[i].at[0] - at[i].at[0], tip[i].at[1] - at[i].at[1], tip[i].at[2] - at[i].at[2]];
    const l = Math.hypot(...d) || 1;
    if (m.kind === "surf") { // (a surface of another kind is carried as its box: by a move or a scale it stays a box; by a turn it does not, and is not matched)
      if (tf.mode !== "move" && tf.mode !== "scale") return { name: m.name, kind: "surf", type: m.type, n: m.n, c: at[i].at, lo: [NaN, NaN, NaN], hi: [NaN, NaN, NaN], ...(m.quick ? { quick: true } : {}), ...(m.also ? { also: m.also } : {}), ...bodySaid(m) };
      const [a, b] = [moveMarkers([{ id: "lo", at: m.lo }], go)[0].at, moveMarkers([{ id: "hi", at: m.hi }], go)[0].at];
      return { name: m.name, kind: "surf", type: m.type, n: m.n, c: at[i].at, lo: [0, 1, 2].map((k) => Math.min(a[k], b[k])), hi: [0, 1, 2].map((k) => Math.max(a[k], b[k])), ...(m.quick ? { quick: true } : {}), ...(m.also ? { also: m.also } : {}), ...bodySaid(m) };
    }
    const q = { name: m.name, n: d.map((v) => v / l), c: at[i].at, ...spots(m), ...(m.also ? { also: m.also } : {}), ...bodySaid(m), ...(m.over ? { over: true } : {}) };
    // (a flat face's box goes with a move or a scale, which keep a box a box; a turn does not, and the name then has none: it is told from the faces round it by its middle alone, `in_3041`)
    if (!m.kind && m.lo && m.hi && (tf.mode === "move" || tf.mode === "scale")) { const [a, b] = [moveMarkers([{ id: "lo", at: m.lo }], go)[0].at, moveMarkers([{ id: "hi", at: m.hi }], go)[0].at]; q.lo = [0, 1, 2].map((k) => Math.min(a[k], b[k])); q.hi = [0, 1, 2].map((k) => Math.max(a[k], b[k])); }
    if (m.kind === "cyl") { q.kind = "cyl"; q.o = moveMarkers([{ id: "o", at: m.o }], go)[0].at; q.r = tf.mode === "scale" ? m.r * tf.v : m.r; }
    return q;
  });
}

/** How unlike two boxes are: the most any corner of one is from the same corner of the other (a name's box and a face's, `in_3041`). */
const boxGap = (a, b) => Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(a.lo[k] - b.lo[k]), Math.abs(a.hi[k] - b.hi[k])]));

/** How far a point is from the line through `o` along the unit vector `n`. */
const lineGap = (o, n, p) => { const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; const k = dot(d, n); return Math.hypot(d[0] - n[0] * k, d[1] - n[1] * k, d[2] - n[2] * k); };
const near = (p, lo, hi, t) => [0, 1, 2].every((k) => p[k] >= lo[k] - t && p[k] <= hi[k] + t);

/**
 * The names of the faces of `shape` after an operation: `prev` are the names before it (`tf`: the motion the operation made of the whole body, if it was one). A face that is on the plane of a name, with the name's
 * point inside its box, is that name's (of two, the nearer); a face that matches none is new and is named `<opId>:<rank>`, the rank by the order of its normal and then of its place, so a change of a size makes the
 * same names. Returns the names in the order of the faces of `shape`, each with its normal and a point.
 *
 * A name stays with its own body (`bodies`, `in_2997`; rows 4 and 15 of `docs/reviews/modelling_session_2026-12-17.md`): `bodies.markers` are the bodies of `shape` (`trackBodies`) and `bodies.before` the names
 * of the bodies there were before the operation. Each name says the body its face is on (`body`), and a name whose body is still there is never given to a face of another body that was there before the
 * operation too (`foreign`), when the operation was made on one body alone (`bodies.worked`: a pull of a face of one body among several). Before this the nearest face on the name's plane took it, of any body: of two blocks of one height, the top of the first pulled up left its name's plane to the second block's
 * top alone, which took the name, and every later step that named the first block's top was made on the second. A face of a body the operation made (a piece a cut split off, a copy) and a name whose body is
 * gone (joined into another) are matched as before; with no `bodies`, or names that say no body, everything is as before.
 */
export function nameFaces(prev, tf, shape, opId, roles, pulled, bodies, copies, inOrder, rounded, carries, splitFrom) {
  const faces = surfacesOf(shape);
  const old = carried(prev ?? [], tf);
  const bodyOf = bodiesOfFaces(faces, bodies);
  for (const f of faces) { const b = bodyOf.get(f.owner); if (b !== undefined) f.body = b; }
  const alive = new Set((bodies?.markers ?? []).map((m) => m.id));
  const before = new Set(bodies?.before ?? []);
  /** Whether face `f` is another body's than name `m`'s: the name's body is still there, and the face is on a different body that was there before the operation. */
  // (After review, `in_2997`: only where the operation was made on one body and left the others as they were, `bodies.worked`. Bodies combined with both names kept trade faces rightly: the part of one that
  // lies on the other's wall has that wall's name, and files round the edges by it. With every operation meant, those faces got rank names and five of ten such rounds were left out, "line not found".)
  const foreign = (m, f) => bodies?.worked !== undefined && m.body !== undefined && f.body !== undefined && f.body !== m.body && alive.has(m.body) && before.has(f.body);
  // Which solid is which body is told by a point in it (`trackBodies`), and files made before a step said its body can hand two bodies' names over to each other (`in_2801`, `in_2803`). The faces did not
  // move then, and their names are to stay on them as they did: so a face of another body is kept from a name only on the name's first try (`again` false); on the second, after every name has had its
  // turn, a face that stands at the name's very point (`tol`) and that no name of its own body took is the name's. A face a pull left behind is never at the very point of another body's face that
  // has no name: such a face has its own name, which took it on the first try.
  let wasBarred = false;
  const barred = (m, f, again) => {
    if (!foreign(m, f)) return false;
    if (again && Math.hypot(m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]) <= tol) return false;
    wasBarred = true;
    return true;
  };
  const diag = (() => { let m = 0; for (const f of faces) m = Math.max(m, Math.hypot(f.hi[0] - f.lo[0], f.hi[1] - f.lo[1], f.hi[2] - f.lo[2])); return m || 1; })();
  const tol = TOL + 1e-6 * diag;
  const key = (f) => [f.kind === "surf" ? 2 : f.kind === "cyl" ? 1 : 0, ...f.n.map((v) => Math.round(v * 1e4)), Math.round((f.kind === "cyl" ? f.r : dot(f.n, f.c)) * 1e3), ...f.c.map((v) => Math.round(v * 1e3))];
  const taken = new Set();
  const given = new Array(faces.length).fill(null);
  const alsoOf = new Map(old.filter((m) => m.also).map((m) => [m.name, m.also])); // (a name -> the other names its face answers to: a wall made of two sides in a row, `in_1966`)
  // (a name -> for each other name that came of two faces made one, the point `c` and box of the face that had it, and its radius: the face answers to it only while it still reaches there, or a half cut away again would be named for the other half)
  const spotsOf = new Map(old.filter((m) => m.spots).map((m) => [m.name, m.spots]));
  const sawAt = (name, ms) => spotsOf.set(name, Object.fromEntries([...Object.entries(spotsOf.get(name) ?? {}), ...ms.flatMap((m) => [...Object.entries(m.spots ?? {}), [m.name, { c: m.c, ...(m.lo && m.hi && [...m.lo, ...m.hi].every(Number.isFinite) ? { lo: m.lo, hi: m.hi } : {}), ...(m.kind === "cyl" ? { r: m.r } : {}) }]])].filter(([k]) => k !== name)));
  // the names that match a face exactly, in the order they were made; the faces are looked up by their normal's main direction and the offset of their plane (a body of a thousand faces would otherwise be a million comparisons)
  const bucket = (n, d) => { const a = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2; return `${a}${n[a] < 0 ? "-" : "+"}${Math.round(d / 0.05)}`; };
  const buckets = new Map();
  // round faces are looked up by their axis (when it runs along a world axis: which, and where it stands across it), and their radius: 144 posts would otherwise be twenty thousand comparisons for each step
  const CELL = 0.5;
  const axisOf = (n) => { const a = [0, 1, 2].find((k) => Math.abs(Math.abs(n[k]) - 1) < 1e-6); return a === undefined ? -1 : a; };
  const cylKey = (a, o, r, dx, dy, dr) => { const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]; return `${a}|${Math.round(r / 0.05) + dr}|${Math.round(o[u] / CELL) + dx}|${Math.round(o[v] / CELL) + dy}`; };
  const cylBuckets = new Map();
  const surfs = faces.map((f, i) => (f.kind === "surf" ? i : -1)).filter((i) => i >= 0);
  const cyls = []; // (the round faces whose axis is not along a world axis: looked through all)
  faces.forEach((f, i) => { if (f.kind === "surf") return; if (f.kind === "cyl") { const a = axisOf(f.n); if (a < 0) cyls.push(i); else { const k = cylKey(a, f.o, f.r, 0, 0, 0); cylBuckets.set(k, [...(cylBuckets.get(k) ?? []), i]); } return; } const k = bucket(f.n, dot(f.n, f.c)); buckets.set(k, [...(buckets.get(k) ?? []), i]); });
  // a round face is the same surface when its axis is the same line and its radius the same
  const sameCyl = (f, m) => Math.abs(Math.abs(dot(f.n, m.n)) - 1) < 1e-6 && Math.abs(f.r - m.r) <= tol && lineGap(f.o, f.n, m.o) <= tol && lineGap(m.o, m.n, f.o) <= tol;
  // A name whose face is now one face with another (the two halves a wall or a floor is cut in, made one by a boolean): the face answers to both names, as a wall of two sides does, so a step that named an edge by the
  // half it was on still finds it (a chamfer round a hollow's inside, its wall made again by a pull of the outer wall)
  const merged = (pool, m) => {
    for (const i of pool) {
      const f = faces[i];
      if (i < 0 || !taken.has(i) || !given[i]) continue;
      const same = m.kind === "cyl" ? f.kind === "cyl" && sameCyl(f, m) : f.kind !== "cyl" && f.kind !== "surf" && dot(f.n, m.n) >= 1 - 1e-6 && Math.abs(dot(f.n, [m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]])) <= tol;
      // (a round wall trimmed on the side where the name's point was still has part of that half in it: the boxes tell)
      if (!same || !(near(m.c, f.lo, f.hi, tol) || (m.kind === "cyl" && m.lo && reaches(m, f))) || foreign(m, f)) continue;
      alsoOf.set(given[i], [...new Set([...(alsoOf.get(given[i]) ?? []), m.name, ...(m.also ?? [])])].filter((x) => x !== given[i]));
      sawAt(given[i], [m]);
      return true;
    }
    return false;
  };
  // A face that does not hold the name's point is that name's only where it is what is left of the name's own face, or that face grown: their boxes share some of each way the name's face reached (`far`, the last try of a
  // name, after every name has had the face that holds its point and the kernel's record has been asked). A face of the same plane standing apart, another prong of a U or another boss of the same height, is not: the
  // name is then lost and the step that named it says so. A name with no box (turned, in a list put together) is matched as before.
  const reaches = (m, f) => !(m.lo && m.hi && f.lo && f.hi && [...m.lo, ...m.hi].every(Number.isFinite)) || [0, 1, 2].every((k) => { const d = Math.min(m.hi[k], f.hi[k]) - Math.max(m.lo[k], f.lo[k]); return m.hi[k] - m.lo[k] > tol && f.hi[k] - f.lo[k] > tol ? d > tol : d >= -tol; });
  const remade = new Set();
  // (a face's box made the other way: kept with the face's facts, so it is worked out once for a face and not once for every step and old name that asks)
  const otherBox = (i) => { const e = surfacesOfFaces([faces[i].face], !faces[i].quick)[0]; return [e.lo, e.hi]; };
  const place = (m, again, far) => {
    let best = -1, bestGap = Infinity, bestLike = Infinity;
    if (m.kind === "surf") {
      // (a surface carried through a turn has no box, NaN: every face of its kind then came within the allowed gap and the first of them took the name. It is matched only where it is the one face of its kind
      // left to take it; with two or more it is not told which, and the name is left to go, `in_3037`, item 4c)
      if (!m.lo.every(Number.isFinite) || !m.hi.every(Number.isFinite)) {
        const only = surfs.filter((i) => !taken.has(i) && faces[i].type === m.type && !barred(m, faces[i], again));
        if (only.length === 1) { taken.add(only[0]); given[only[0]] = m.name; return null; }
        return [];
      }
      for (const i of surfs) {
        const f = faces[i];
        if (taken.has(i) || f.type !== m.type || barred(m, f, again)) continue;
        // (a body of many freeform faces is boxed the quick way, `QUICK_FROM`, and the model passes that number or falls under it by steps on other bodies: a name's box is compared with a box made the same way)
        // (the tight box is slow to work out, and lies inside the quick one: a face whose quick box does not hold the name's tight box cannot match it and is not asked)
        if (f.quick && !m.quick && [0, 1, 2].some((k) => m.lo[k] < f.lo[k] - tol * 2 || m.hi[k] > f.hi[k] + tol * 2)) continue;
        const [lo, hi] = !!f.quick === !!m.quick || !f.face ? [f.lo, f.hi] : otherBox(i);
        // (the largest difference of the two boxes' corners, given up as soon as it is more than is allowed or than the best so far: a body of five thousand faces looked at every old name against every face, building arrays, was seconds, `in_857`)
        const limit = Math.min(tol * 2, bestGap);
        let gap = 0;
        for (let k = 0; k < 3 && gap <= limit; k++) { const a = Math.abs(lo[k] - m.lo[k]), b = Math.abs(hi[k] - m.hi[k]); if (a > gap) gap = a; if (b > gap) gap = b; }
        if (gap <= tol * 2 && gap < bestGap) { best = i; bestGap = gap; }
      }
      if (best >= 0) {
        taken.add(best); given[best] = m.name;
        // (found only by a box made again the other way: before, such a face was named by its rank, and it answers to that too)
        const f = faces[best];
        if (boxGap(m, f) > tol * 2) remade.add(best);
        return null;
      }
      return []; // (a surface of another kind answers to no other name's face: nothing for `merged` to look through)
    }
    if (m.kind === "cyl") {
      const am = axisOf(m.n);
      const pool = am < 0 ? [...cyls, ...[...cylBuckets.values()].flat()] : [...cyls, ...[-1, 0, 1].flatMap((dr) => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => cylBuckets.get(cylKey(am, m.o, m.r, dx, dy, dr)) ?? [])))];
      for (const i of pool) {
        const f = faces[i];
        if (taken.has(i) || !sameCyl(f, m) || barred(m, f, again)) continue;
        const gap = Math.hypot(m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]);
        const held = near(m.c, f.lo, f.hi, tol);
        if (!held && !(far && reaches(m, f))) continue;
        const score = held ? gap : gap + 1e6;
        if (score < bestGap) { best = i; bestGap = score; }
      }
      if (best >= 0) { taken.add(best); given[best] = m.name; return null; }
      return pool;
    }
    const d0 = Math.round(dot(m.n, m.c) / 0.05);
    const a0 = bucket(m.n, 0).slice(0, 2);
    for (const dk of [d0 - 1, d0, d0 + 1]) for (const i of buckets.get(`${a0}${dk}`) ?? []) {
      const f = faces[i];
      if (taken.has(i) || dot(f.n, m.n) < 1 - 1e-6 || barred(m, f, again)) continue;
      if (Math.abs(dot(f.n, [m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]])) > tol) continue; // not on its plane
      const inBox = near(m.c, f.lo, f.hi, tol);
      if (!inBox && !(far && reaches(m, f))) continue;
      const gap = Math.hypot(m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]);
      const score = inBox ? gap : gap + 1e6; // (a face the name's point is in, else the nearest of what is left of the name's face: a face that was split)
      // (two faces in one plane round the same middle, a ring and the island in it, are as near as each other by their middles: the one whose box is most like the name's own box, when the name has one, `in_3041`)
      const like = m.lo && m.hi && f.lo && f.hi ? boxGap(m, f) : 0;
      if (score < bestGap - tol || (score <= bestGap + tol && like < bestLike)) { best = i; bestGap = Math.min(score, bestGap); bestLike = like; }
    }
    if (best >= 0) { taken.add(best); given[best] = m.name; return null; }
    return [...[d0 - 1, d0, d0 + 1].flatMap((dk) => buckets.get(`${a0}${dk}`) ?? [])];
  };
  // Each name in the order it was made, first only for a face that holds its point. A name that found no face while a face of another body was kept from it is tried once more when every name has had its turn
  // (`held`): a face of another body that stands at the name's very point, and that no name took, is its face after all (`barred`). Then the kernel's record; then what is left of its own face (`far`, `reaches`); and a name
  // with no face is one its face answers to, where another name has the face (`merged`).
  const held = [];
  // A face that is the very face a name was on, turned over (the floor of a pocket is the floor of the tool that cut it: the same face to the kernel, facing the other way), is that name's before any matching by place,
  // which asks for the same direction. `over` marks the name: files saved before the direction of such a face was read rightly hold, after a move of the body, the rank name the move then gave it.
  const turned = []; // (a face that took the name of another body's face, turned over: see the end)
  if (prev?.byHash?.size) {
    const byName = new Map(old.map((m) => [m.name, m]));
    faces.forEach((f, i) => {
      if (f.kind !== "plane" || f.face === undefined) return;
      const m = byName.get(prev.byHash.get(f.face.hashCode));
      if (!m || m.kind || dot(f.n, m.n) > -1 + 1e-6 || Math.abs(dot(f.n, [m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]])) > tol) return;
      if (m.body !== undefined && f.body !== undefined && f.body !== m.body) turned.push({ i, m });
      given[i] = m.name; taken.add(i); byName.delete(m.name); f.over = true;
    });
  }
  const preset = new Set(given.filter((n) => n !== null));
  const unplaced = new Map(); // a name that no face holding its point took -> the faces to look through for `merged`, and whether it is tried against other bodies' faces
  for (const m of old) {
    if (preset.has(m.name)) continue;
    wasBarred = false;
    const pool = place(m, false, false);
    if (pool === null) continue;
    if (wasBarred) held.push(m); else unplaced.set(m, { pool, again: false });
  }
  for (const m of held) { const pool = place(m, true, false); if (pool !== null) unplaced.set(m, { pool, again: true }); }
  /** The names of before that the kernel's record traces face `h` back to, through the booleans a step of several made one after the other (`cutAll`). */
  const recordOf = (h) => {
    const names = new Set(), seen = new Set([h]);
    for (let todo = [h], hop = 0; todo.length && hop < 8; hop++) {
      const next = [];
      for (const x of todo) for (const was of lineageOf(x) ?? []) {
        if (prev.byHash.has(was)) names.add(prev.byHash.get(was));
        else if (!seen.has(was)) { seen.add(was); next.push(was); }
      }
      todo = next;
    }
    return [...names];
  };
  // A name no face took by place, whose face the kernel's own record of the boolean says went on (`q_kernel_history_names`, `in_3076`): it is given to the faces that came only from it, never to a face a name was
  // matched to already. Where the record says one face became several, the piece nearest the name's point takes it. This fills what matching lost; it does not change a name matching gave.
  if (prev?.byHash && prev.byHash.size) {
    const hashOf = new Map([...prev.byHash].map(([h, n]) => [n, h]));
    const kidsOf = new Map(); // an old name -> the faces with no name yet that the record says came only from it
    faces.forEach((f, i) => {
      const h = f.face?.hashCode;
      if (h === undefined || given[i] !== null) return;
      const parents = [...new Set((lineageOf(h) ?? []).filter((x) => prev.byHash.has(x)).map((x) => prev.byHash.get(x)))];
      if (parents.length === 1) kidsOf.set(parents[0], [...(kidsOf.get(parents[0]) ?? []), i]);
    });
    const named = new Set(given);
    for (const m of old) {
      if (named.has(m.name) || !hashOf.has(m.name) || !kidsOf.has(m.name)) continue;
      const kids = kidsOf.get(m.name).filter((i) => given[i] === null && !foreign(m, faces[i]));
      if (!kids.length) continue;
      const gap = (i) => Math.hypot(m.c[0] - faces[i].c[0], m.c[1] - faces[i].c[1], m.c[2] - faces[i].c[2]);
      // (pieces in the name's own surface are chosen as the matching by place chose among them, in its own numbers: files saved before hold that choice. A flat one: the nearer, of two as near the one whose box is
      // most like the name's; a round one: the nearer, of two as near the first. Far from the name's point is added as there, so that the last digits do not choose)
      const like = (i) => (m.lo && m.hi && faces[i].lo && faces[i].hi ? boxGap(m, faces[i]) : 0);
      const score = (i) => (near(m.c, faces[i].lo, faces[i].hi, tol) ? gap(i) : gap(i) + 1e6);
      const inIt = (i) => (m.kind === "cyl" ? faces[i].kind === "cyl" && sameCyl(faces[i], m) : !m.kind && faces[i].kind === "plane" && dot(faces[i].n, m.n) >= 1 - 1e-6 && Math.abs(dot(faces[i].n, [m.c[0] - faces[i].c[0], m.c[1] - faces[i].c[1], m.c[2] - faces[i].c[2]])) <= tol);
      // (every free piece of the name's own face in that surface, though the record names only some of them: the matching by place looked at them all)
      const level = faces.map((f, i) => i).filter((i) => given[i] === null && inIt(i) && !foreign(m, faces[i]) && (kids.includes(i) || reaches(m, faces[i])));
      let pick = null, least = Infinity, liked = Infinity;
      for (const i of level) if (m.kind === "cyl" ? score(i) < least : score(i) < least - tol || (score(i) <= least + tol && like(i) < liked)) { pick = i; least = Math.min(score(i), least); liked = like(i); }
      pick ??= kids.reduce((x, y) => (gap(y) < gap(x) ? y : x));
      given[pick] = m.name; taken.add(pick); named.add(m.name); unplaced.delete(m);
    }
  }
  for (const [m, { pool, again }] of unplaced) {
    const rest = place(m, again, true);
    if (rest !== null) merged(rest, m);
  }
  // (`alsoRank` roles, `in_3052`: a face that gets a role's name was to be named by its rank, and files made before name it so; the rank is worked out among all the new faces first, the faces no role names keep
  // theirs whatever the roles took, and a face named by such a role answers to its old rank name too)
  // the faces no name matched that lie on the plane of a role (the sketch's own edge, a cap): named by the role
  const ranks = () => new Map(faces.map((f, i) => ({ f, i })).filter((x) => given[x.i] === null || remade.has(x.i)).sort((a, b) => { const ka = key(a.f), kb = key(b.f); for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k]; return 0; }).map((x, r) => [x.i, r]));
  let preRank = null;
  const used = new Map(); // role index -> how many faces it has named
  const born = new Map(); // flat role index -> the faces named after it, when the step makes its face in pieces
  const namedBy = new Map(); // role -> how many faces have its name (a round face the kernel made of two halves is two faces of one role: the second is `#1`; two roles can have one name, two arcs of one side)
  const give = (i, role) => { const n = namedBy.get(role) ?? 0; namedBy.set(role, n + 1); given[i] = `${opId}:${role}${n ? `#${n}` : ""}`; return n; };
  // (the roles of the second round, `alsoRank`, came after files were made that name their faces by rank: the ranks are those there were before them, worked out between the two rounds)
  for (const later of roles?.length ? [false, true] : []) {
    if (later) { if (!roles.some((r) => r.alsoRank)) break; preRank = ranks(); }
    const order = faces.map((f, i) => i).filter((i) => given[i] === null).sort((a, b) => { for (let k = 0; k < 3; k++) { const d = Math.round(faces[a].c[k] * 1e3) - Math.round(faces[b].c[k] * 1e3); if (d) return d; } return 0; });
    for (const i of order) {
      const f = faces[i];
      let best = null, gap = Infinity;
      const twins = [];
      roles.forEach((r, k) => {
        if (!!r.alsoRank !== later) return;
        if (r.kind === "meridian") { // a cone, a ball or a ring a revolve made: a point of it, turned back into the profile's plane, lies on the profile's edge
          if (f.kind !== "surf" || !f.face) return;
          const p = f.face.pointOnSurface(0.5, 0.5);
          const g = r.off([dot([p.x - r.A[0], p.y - r.A[1], p.z - r.A[2]], r.k), lineGap(r.A, r.k, [p.x, p.y, p.z])]);
          if (g <= tol * 100 && g < gap) { gap = g; best = k; }
          return;
        }
        if (r.kind === "at") { // the face a point is on (a sweep's side, `sweptRoles`)
          if (used.has(k) || !f.face || !near(r.p, f.lo, f.hi, tol)) return;
          const at = makeVertex(r.p);
          let g;
          try { g = measureDistanceBetween(at, f.face); } finally { at.delete(); }
          if (g <= tol * 100 && g < gap) { gap = g; best = k; }
          return;
        }
        if (r.kind === "near") { // a face a fillet or chamfer made along a named edge: it holds the edge's middle in its box and runs along it (a round face: along its axis; a flat one: across it)
          if (f.kind === "surf") return;
          const along = Math.abs(dot(f.n, r.t));
          if (!(f.kind === "cyl" ? along > 1 - 1e-6 : along < 1e-6) || !near(r.c, f.lo, f.hi, tol + (r.reach ?? 0))) return;
          const g = Math.hypot(r.c[0] - f.c[0], r.c[1] - f.c[1], r.c[2] - f.c[2]);
          if (g < gap) { gap = g; best = k; }
          return;
        }
        if (r.kind === "box") { // a surface of another kind that lies in the box the corners of a side make (a loft's ruled side)
          if (f.kind !== "surf" || used.has(k)) return;
          const g = Math.max(...[0, 1, 2].flatMap((q) => [Math.abs(f.lo[q] - r.lo[q]), Math.abs(f.hi[q] - r.hi[q])]));
          if (g <= tol * 4 + r.slack && g < gap) { gap = g; best = k; }
          return;
        }
        if (f.kind === "surf") return;
        if (r.kind === "dir") { // a flat face across a direction, the one nearest a point, that no other role has taken
          if (f.kind === "cyl" || used.has(k) || Math.abs(Math.abs(dot(f.n, r.n)) - 1) > 1e-6) return;
          const g = Math.hypot(r.c[0] - f.c[0], r.c[1] - f.c[1], r.c[2] - f.c[2]);
          if (g < gap) { gap = g; best = k; }
          return;
        }
        if ((r.kind === "cyl") !== (f.kind === "cyl")) return;
        if (f.kind === "cyl") { if (!sameCyl(f, r)) return; }
        // (a role with a box names every piece of its face, and only what reaches into that box; one without names one face)
        else if ((r.span ? !reaches(r.span, f) : used.has(k)) || Math.abs(Math.abs(dot(f.n, r.n)) - 1) > 1e-6 || Math.abs(dot(r.n, [r.c[0] - f.c[0], r.c[1] - f.c[1], r.c[2] - f.c[2]])) > tol) return;
        else if (r.way && dot(f.n, r.n) < 0) return; // (the face looks the way the role says, `combineRoles`)
        else if (r.lo && ![0, 1, 2].every((q) => f.lo[q] <= r.hi[q] + tol && f.hi[q] >= r.lo[q] - tol)) return;
        const g = Math.hypot(r.c[0] - f.c[0], r.c[1] - f.c[1], r.c[2] - f.c[2]);
        // (two sides as near as each other: a wall made of two lines in a row is the wall of both, and its middle is halfway between theirs, so which was nearer turned on the last digits; the wall's name changed
        // from one answer to the next and a step that named its edge lost it. The side that comes first in the sketch names it, and the wall answers to the other's name as well, `in_1966`)
        const tie = best !== null && !roles[best].kind && !r.kind && f.kind !== "cyl" && Math.abs(g - gap) <= 1e-6;
        if (tie) { if (!used.has(k)) twins.push(k); return; }
        if (g < gap) { gap = g; best = k; twins.length = 0; }
      });
      if (best !== null) {
        const n = used.get(best) ?? 0; used.set(best, n + 1);
        const pieces = born.get(best);
        // (`^k`, not `#k`: an edge's name ends in `#k` for its place among the edges of the same two faces)
        if (pieces) given[i] = `${opId}:${roles[best].role}^${pieces.length}`; else give(i, roles[best].role);
        if (roles[best].span) born.set(best, [...(pieces ?? []), i]);
        if (twins.length && !roles[best].kind && !n) { for (const k of twins) used.set(k, (used.get(k) ?? 0) + 1); alsoOf.set(given[i], twins.map((k) => `${opId}:${roles[k].role}`)); }
      }
    }
  }
  // a name marked `over` (above) that this step carried to a face made anew: after a move, turn or scale a file saved before calls it `<op>:<rank>`, so it answers to that too; a face the step left as it was keeps the mark
  if (prev?.byHash?.size) {
    const over = new Set(old.filter((m) => m.over).map((m) => m.name));
    const moved = [];
    faces.forEach((f, i) => { if (f.kind !== "plane" || !over.has(given[i])) return; if (prev.byHash.get(f.face?.hashCode) === given[i]) f.over = true; else moved.push({ f, i }); });
    if (tf) moved.sort((a, b) => { const ka = key(a.f), kb = key(b.f); for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k]; return 0; }).forEach((x, rank) => alsoOf.set(given[x.i], [...new Set([...(alsoOf.get(given[x.i]) ?? []), `${opId}:${rank}`])]));
  }
  if (preRank) for (const [i, r] of preRank) if (given[i] !== null) alsoOf.set(given[i], [...new Set([...(alsoOf.get(given[i]) ?? []), `${opId}:${r}`])]);
  // the faces no name matched: new, named by the operation and their order
  const unnamed = faces.map((f, i) => ({ f, i })).filter((x) => given[x.i] === null || remade.has(x.i));
  unnamed.sort((a, b) => { const ka = key(a.f), kb = key(b.f); for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k]; return 0; });
  const fresh = unnamed.filter((x) => given[x.i] === null);
  unnamed.forEach((x, rank) => {
    const name = `${opId}:${preRank?.get(x.i) ?? rank}`;
    if (given[x.i] === null) given[x.i] = name; else alsoOf.set(given[x.i], [...new Set([...(alsoOf.get(given[x.i]) ?? []), name])]);
  });
  // A turn keeps no box a box, so faces alike in all but place took each other's names by the matching above, and a cone or a torus lost its name. The turn says which face became which (`tf.faces`): each name stays on
  // its face. A face the matching left to be named as new answers to that rank name too: files saved before name it so.
  if (tf?.faces && prev?.byHash?.size) {
    const byName = new Map(old.map((m) => [m.name, m]));
    const wasOf = new Map(tf.faces.map(([a, b]) => [b, a]));
    // (a pocket's floor or wall and the kept cutter's face are one face to the kernel, so `byHash` holds one name for both: a face the name is not of, by its body or the way it faces, takes the one that is)
    const flat = (f) => f.kind !== "cyl" && f.kind !== "surf";
    const isOf = (m, f) => (m.body === undefined || f.body === undefined || m.body === f.body) && (m.kind ?? "plane") === f.kind && (!flat(f) || dot(f.n, m.n) >= 1 - 1e-6);
    const there = (m, f) => Math.hypot(m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]) <= tol;
    const kept = faces.map((f) => {
      const h = f.face?.hashCode, m = byName.get(prev.byHash.get(wasOf.get(h) ?? h));
      if (!m) return null;
      if (isOf(m, f)) return m.name;
      const own = old.filter((x) => isOf(x, f) && there(x, f));
      return own.length === 1 ? own[0].name : null;
    });
    const primary = new Set(kept.map((name, i) => name ?? given[i]));
    const rank = new RegExp(`^${opId}:\\d+$`);
    const aliases = kept.map((name, i) => (name === null ? null : [...new Set([...(alsoOf.get(name) ?? []), ...(given[i] !== name && rank.test(given[i]) ? [given[i]] : [])])].filter((x) => !primary.has(x))));
    kept.forEach((name, i) => { if (name === null) return; given[i] = name; if (aliases[i].length) alsoOf.set(name, aliases[i]); else alsoOf.delete(name); });
  }
  // (`in_3077`) the faces of the copies a repeat made, and the pieces of a face a reshape cut, that no name matched: named by the face they copy or were cut from (`<op>:<name>@<k>` for a copy, `<name>`, `<name>#k` for a piece:
  // each is found again by what it copies, and not by its place among the new faces, which changes with the repeat's count or spacing); the rank name they had stays one they answer to, so a step of a file made before finds them
  if (copies?.length || carries?.length) {
    const ranked = given.slice();
    for (const x of fresh) given[x.i] = null;
    if (copies?.length) nameCopies(copies, old, faces, given, opId, tol, foreign, born);
    if (carries?.length) nameCarried(carries, faces, given, tol);
    for (const x of fresh) { if (given[x.i] === null) given[x.i] = ranked[x.i]; else alsoOf.set(given[x.i], [...new Set([...(alsoOf.get(given[x.i]) ?? []), ranked[x.i]])]); }
  }
  // (`in_3077`) the corner and cone faces of a round, which no edge's role named: each is named by the faces it lies between, `<op>:corner:<a>+<b>(+<c>)`, and answers to the rank name it had
  if (rounded) nameCorners(fresh, faces, given, alsoOf, opId, tol);
  // (`in_3077`) the faces of an imported file are named by their place in the file, which another place or size of the body does not change; the rank name they had stays one they answer to, so a step of a file made before finds them
  if (inOrder) for (const x of fresh) { const was = given[x.i]; given[x.i] = `${opId}:f${x.i}`; alsoOf.set(given[x.i], [...new Set([...(alsoOf.get(given[x.i]) ?? []), was])]); }
  // A face that was pulled keeps its name where it went (`in_2041`, `dec_rounds_belong_to_edges`): it is on another plane now (a round wall: at another radius), so nothing above matched it and it was named as a
  // new face. The name it had, when no face has it any more, goes to the new face that stands where the pull put it; the name it was given as new stays one it answers to (`also`), so a step of a file made
  // before, which named it or an edge of it that way, still finds it, and the ranks of the other new faces are what they were.
  for (const moved of pulled ? [pulled, ...(pulled.walls ?? []), ...(pulled.more ?? [])] : []) { // (the face itself, and the round walls that moved with it)
    const has = new Set(given);
    const isNew = (i) => typeof given[i] === "string" && given[i].startsWith(`${opId}:`) && /^\d+$/.test(given[i].slice(opId.length + 1));
    const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    // the names that were on what was pulled and are on nothing now, and the new faces that stand where the pull put it (a round wall can be two halves before and one face after, or the other way round)
    let olds, news;
    if (moved.cyl) {
      news = faces.map((f, i) => i).filter((i) => faces[i].kind === "cyl" && isNew(i) && Math.abs(Math.abs(dot(faces[i].n, moved.n)) - 1) <= 1e-6 && Math.abs(faces[i].r - moved.r1) <= tol && lineGap(moved.o1 ?? moved.o, moved.n, faces[i].o) <= tol);
      olds = old.filter((m) => m.kind === "cyl" && !has.has(m.name) && Math.abs(Math.abs(dot(m.n, moved.n)) - 1) <= 1e-6 && Math.abs(m.r - moved.r0) <= tol && lineGap(moved.o, moved.n, m.o) <= tol && !news.every((i) => foreign(m, faces[i]))); // (never the name of another body's wall about the same line)
    } else {
      const to = [0, 1, 2].map((k) => moved.c[k] + moved.n[k] * moved.dist);
      const on = (c, at) => Math.abs(dot(moved.n, [c[0] - at[0], c[1] - at[1], c[2] - at[2]])) <= tol;
      const got = faces.map((f, i) => i).filter((i) => faces[i].kind !== "cyl" && faces[i].kind !== "surf" && isNew(i) && dot(faces[i].n, moved.n) >= 1 - 1e-6 && on(faces[i].c, to)).sort((x, y) => gap(faces[x].c, to) - gap(faces[y].c, to))[0];
      news = got === undefined ? [] : [got];
      // (never the name of another body's face on the plane the pull left: a block's top level with the pulled one)
      const one = old.filter((m) => !m.kind && !has.has(m.name) && dot(m.n, moved.n) >= 1 - 1e-6 && on(m.c, moved.c) && !(got !== undefined && foreign(m, faces[got]))).sort((x, y) => gap(x.c, moved.c) - gap(y.c, moved.c))[0];
      olds = one ? [one] : [];
    }
    olds.sort((x, y) => x.name.length - y.name.length || (x.name < y.name ? -1 : 1)); // (the plain name before its `#1`)
    let left = [...olds];
    // one new face takes the names that were where it is now (the two halves of a wall made one), not those of every face the pull's surface had elsewhere, a gear's other tooth tips: where each old point went, out to the
    // new radius, is in its box. With none there, the nearest one.
    if (moved.cyl && news.length === 1 && left.length > 1) {
      const f = faces[news[0]];
      const went = (m) => { const o1 = moved.o1 ?? moved.o, d = [0, 1, 2].map((k) => m.c[k] - moved.o[k]), along = dot(d, moved.n); return [0, 1, 2].map((k) => o1[k] + moved.n[k] * along + (d[k] - moved.n[k] * along) * (moved.r1 / moved.r0)); };
      const there = left.filter((m) => near(went(m), f.lo, f.hi, tol));
      left = there.length ? there : [left.reduce((x, y) => (gap(went(y), f.c) < gap(went(x), f.c) ? y : x))];
    }
    const took = new Map(); // new face -> the old names it takes
    if (news.length === 1) { if (left.length) took.set(news[0], left.splice(0)); }
    else for (const i of news) { if (!left.length) break; let k = 0; left.forEach((m, j) => { if (gap(m.c, faces[i].c) < gap(left[k].c, faces[i].c)) k = j; }); took.set(i, left.splice(k, 1)); }
    for (const [i, ms] of took) { const asNew = given[i]; given[i] = ms[0].name; if (ms.length > 1) sawAt(ms[0].name, ms.slice(1)); alsoOf.set(ms[0].name, [...new Set([...(alsoOf.get(ms[0].name) ?? []), ...ms.slice(1).map((m) => m.name), ...ms.flatMap((m) => m.also ?? []), asNew])].filter((x) => x !== ms[0].name)); }
  }
  // a pulled face that came level with another and was made one with it: the face left says which name went into it
  const joins = new Map(old.filter((m) => m.joins).map((m) => [m.name, m.joins]));
  for (const moved of pulled ? [pulled, ...(pulled.more ?? [])] : []) {
    if (moved.cyl) continue;
    const to = [0, 1, 2].map((k) => moved.c[k] + moved.n[k] * moved.dist);
    const on = (c, at) => Math.abs(dot(moved.n, [c[0] - at[0], c[1] - at[1], c[2] - at[2]])) <= tol;
    const has = new Set(given.flatMap((n) => [n, ...(alsoOf.get(n) ?? [])]));
    const one = old.filter((m) => !m.kind && !has.has(m.name) && dot(m.n, moved.n) >= 1 - 1e-6 && on(m.c, moved.c)).sort((x, y) => Math.hypot(...x.c.map((v, k) => v - moved.c[k])) - Math.hypot(...y.c.map((v, k) => v - moved.c[k])))[0];
    const i = faces.findIndex((f) => f.kind === "plane" && dot(f.n, moved.n) >= 1 - 1e-6 && on(f.c, to) && near(to, f.lo, f.hi, tol));
    if (one && i >= 0) joins.set(given[i], [...new Set([...(joins.get(given[i]) ?? []), ...(one.joins ?? []), one.name])]);
  }
  // What is still named as new but the record traces to names no face has: a face a step of several booleans cut again, or two faces of a curved surface made one (a notch in a lofted cone). It takes the name
  // (of several, the first made) and answers to the others, and to the rank name it had, which files saved before hold. Done after the ranks, so the other new faces keep theirs.
  if (prev?.byHash?.size) {
    const has = new Set(given.flatMap((n) => [n, ...(alsoOf.get(n) ?? [])]));
    const newName = `${opId}:`;
    const found = faces.map((f, i) => {
      const h = f.face?.hashCode;
      const rank = typeof given[i] === "string" && given[i].startsWith(newName) && /^\d+$/.test(given[i].slice(newName.length));
      return h === undefined || !rank ? null : { i, names: new Set(recordOf(h)) };
    }).filter((x) => x?.names.size);
    for (const m of old) {
      if (has.has(m.name)) continue;
      const kids = found.filter((x) => x.names.has(m.name) && !foreign(m, faces[x.i]) && (m.kind ?? "plane") === faces[x.i].kind);
      if (!kids.length) continue;
      const gap = (x) => Math.hypot(m.c[0] - faces[x.i].c[0], m.c[1] - faces[x.i].c[1], m.c[2] - faces[x.i].c[2]);
      const { i } = kids.reduce((x, y) => (gap(y) < gap(x) - tol ? y : x));
      const was = given[i];
      const taken = was.startsWith(newName) && /^\d+$/.test(was.slice(newName.length));
      if (taken) given[i] = m.name; // (else another name of this loop has the face already: this one is one it answers to)
      alsoOf.set(given[i], [...new Set([...(alsoOf.get(given[i]) ?? []), ...(taken ? [was] : [m.name]), ...(m.also ?? [])])].filter((x) => x !== given[i]));
      has.add(m.name);
    }
  }
  // A piece cut off a named face is kept as such (`cutFrom`): when the piece that has the name is gone and this one is what is left of the face, it answers to that name, so a step or a sketch saved with it finds
  // what was left of its own face. (A face apart that only shares the plane was never cut from it and does not.)
  const cutFrom = new Map(old.filter((m) => m.cutFrom !== undefined).map((m) => [m.name, m.cutFrom]));
  if (prev?.byHash?.size) {
    const had = new Set(old.map((m) => m.name));
    faces.forEach((f, i) => {
      const h = f.face?.hashCode;
      if (h === undefined || had.has(given[i])) return;
      const parents = [...new Set((lineageOf(h) ?? []).filter((x) => prev.byHash.has(x)).map((x) => prev.byHash.get(x)))];
      if (parents.length === 1 && parents[0] !== given[i]) cutFrom.set(given[i], parents[0]);
    });
    const held = new Set(given.flatMap((n) => [n, ...(alsoOf.get(n) ?? [])]));
    for (const m of old) {
      if (held.has(m.name)) continue;
      const left = faces.map((f, i) => i).filter((i) => cutFrom.get(given[i]) === m.name && !foreign(m, faces[i]));
      if (!left.length) continue;
      const gap = (i) => Math.hypot(m.c[0] - faces[i].c[0], m.c[1] - faces[i].c[1], m.c[2] - faces[i].c[2]);
      const to = given[left.reduce((x, y) => (gap(y) < gap(x) - tol ? y : x))];
      alsoOf.set(to, [...new Set([...(alsoOf.get(to) ?? []), m.name, ...(m.also ?? [])])].filter((x) => x !== to));
      held.add(m.name);
    }
  }
  // a face made one of two answers to the second only while it reaches into where that one was (its box; with no box, its point): the place is taken along the face's normal onto it (a pull moves the whole face), a
  // round face's out to its radius. Trimming part of that half leaves the name, only the whole half cut away takes it.
  faces.forEach((f, i) => {
    const spots = spotsOf.get(given[i]);
    if (!spots || f.kind === "surf") return;
    const onto = (p, h) => {
      if (f.kind !== "cyl") { const off = dot(f.n, [h.c[0] - f.c[0], h.c[1] - f.c[1], h.c[2] - f.c[2]]); return p.map((v, k) => v - f.n[k] * off); }
      const d = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]], along = dot(d, f.n), out = d.map((v, k) => v - f.n[k] * along), l = h.r ?? (Math.hypot(...out) || 1);
      return p.map((v, k) => v + out[k] * (f.r / l - 1));
    };
    const there = (h) => (h.lo ? reaches({ lo: onto(h.lo, h), hi: onto(h.hi, h) }, f) : near(onto(h.c, h), f.lo, f.hi, tol));
    const gone = new Set(Object.keys(spots).filter((k) => !there(spots[k])));
    if (!gone.size) return;
    const kept = Object.fromEntries(Object.entries(spots).filter(([k]) => !gone.has(k)));
    spotsOf.set(given[i], kept);
    const left = (alsoOf.get(given[i]) ?? []).filter((x) => !gone.has(x));
    if (left.length) alsoOf.set(given[i], left); else alsoOf.delete(given[i]);
  });
  // A face of one body that took the name of another body's face, turned over (the floor of a pocket, above). Where that body is still there (a kept cutter), its own face has the name and the names it was just
  // given, and the floor is `<step>:back:<name>`, as the walls of the pocket are: a lasting name stays on its own body (`in_3229`). Where it is gone, the floor keeps the name and answers to `<step>:back:<name>`
  // too, so a step made while the cutter was kept still finds it. Done last, so that every other face has the name and the rank it had before (files saved then hold them).
  for (const { i, m } of turned) {
    const back = `${opId}:back:${m.name.replaceAll("|", "+")}`, also = alsoOf.get(m.name) ?? [];
    if (!alive.has(m.body)) { alsoOf.set(m.name, [...new Set([...also, back])]); continue; }
    const j = faces.findIndex((f) => f.kind === "plane" && f.body === m.body && dot(f.n, m.n) >= 1 - 1e-6 && Math.hypot(f.c[0] - m.c[0], f.c[1] - m.c[1], f.c[2] - m.c[2]) <= tol);
    if (j < 0 || given[j] === m.name) continue;
    const was = given[j];
    alsoOf.set(m.name, [...new Set([...also, was, ...(alsoOf.get(was) ?? [])])].filter((x) => x !== m.name && x !== back));
    alsoOf.delete(was);
    given[j] = m.name; given[i] = back;
  }
  const split = splitRecord(old, faces, given, splitFrom ?? prev?.byHash, carries, opId, tol, copies);
  // a face the step made in pieces (a cut put earlier in the history runs across it): each piece is told so, as of a face divided later (`dec_split_face_both_pieces`), so a step made while it was whole takes
  // every piece. The count is in the mark: another count is another cutting of the face (`piecesOf`).
  for (const list of born.values()) if (list.length > 1) for (const i of list) split.set(given[i], [...(split.get(given[i]) ?? []), [given[list[0]], `${opId.split("~was~")[0]}/${list.length}`]]);
  const names = faces.map((f, i) => ({ ...bodySaid(f), ...(joins.has(given[i]) || spotsOf.has(given[i]) ? { joins: [...new Set([...(joins.get(given[i]) ?? []), ...Object.keys(spotsOf.get(given[i]) ?? {})])].sort() } : {}), ...(split.has(given[i]) ? { split: split.get(given[i]) } : {}), ...(cutFrom.has(given[i]) ? { cutFrom: cutFrom.get(given[i]) } : {}), ...(spotsOf.has(given[i]) ? { spots: spotsOf.get(given[i]) } : {}), ...(f.kind === "cyl" ? { name: given[i], kind: "cyl", n: f.n, c: f.c, o: f.o, r: f.r, lo: f.lo, hi: f.hi } : f.kind === "surf" ? { name: given[i], kind: "surf", type: f.type, n: f.n, c: f.c, lo: f.lo, hi: f.hi, ...(f.quick ? { quick: true } : {}) } : { name: given[i], n: f.n, c: f.c, ...(f.lo && f.hi ? { lo: f.lo, hi: f.hi } : {}), ...(f.over ? { over: true } : {}) }), ...(alsoOf.has(given[i]) ? { also: alsoOf.get(given[i]) } : {}) }));
  // the edge names are worked out when somebody asks (the next step that names an edge, or the answer): most steps are followed by one that does not, and each takes a look at every face's edges
  let edges = null;
  // (`q_kernel_history_names`, `in_3076`) the identity number of the face each name is on, kept beside the names, not in them: the next step's boolean says which of these faces became which, and a name is then found by that record
  // (`byHash`), not by place. Said apart from the names so the names are as they were; a list that is rebuilt (bodies put together) has none, and the names are matched as before.
  Object.defineProperty(names, "byHash", { value: new Map(faces.map((f, i) => [f.face?.hashCode, given[i]]).filter(([h]) => h !== undefined)), enumerable: false });
  if (typeof process !== "undefined" && process.env.LINEAGE_REPORT) reportLineage(prev, faces, given, alsoOf, opId);
  return { faces: names, get edges() { return (edges ??= nameEdges(faces, given, alsoOf)); } };
}

/**
 * Which step divided which face (`dec_split_face_both_pieces`, `splitfaces.mjs`): for each name, `[the face that was divided, the op]`, kept from before and handed down to what a face became. `byHash`: the
 * names of the faces of before by their identity numbers (of a join or a combine, of every body put together); a face that is in no record inherits nothing. A face was divided when the record of this op traces
 * two or more faces in its own surface back to it (the piece that keeps the name is one of them), and so for the pieces a reshape cut (`carries`). A face of a repeat's or a mirror's copy (`<op>:<name>@<k>`,
 * `nameCopies`) was divided as the face it copies was, told in the copy's own names, so a cut put before the copy divides the copy's face too.
 */
function splitRecord(old, faces, given, byHash, carries, opId, tol, copies) {
  const split = new Map(old.filter((m) => m.split).map((m) => [m.name, m.split]));
  const at = opId.split("~was~")[0];
  const add = (map, name, entry) => { const had = map.get(name) ?? []; if (!had.some((e) => e[0] === entry[0] && e[1] === entry[1])) map.set(name, [...had, entry]); };
  if (byHash?.size) {
    const byName = new Map(old.map((m) => [m.name, m]));
    const sameSurface = (m, f) => (m.kind === "cyl" ? f.kind === "cyl" && Math.abs(Math.abs(dot(m.n, f.n)) - 1) <= 1e-6 && Math.abs(m.r - f.r) <= tol && lineGap(m.o, m.n, f.o) <= tol
      : !m.kind && f.kind === "plane" && dot(m.n, f.n) >= 1 - 1e-6 && Math.abs(dot(f.n, [m.c[0] - f.c[0], m.c[1] - f.c[1], m.c[2] - f.c[2]])) <= tol);
    const parentsOf = (h) => {
      if (byHash.has(h)) return [byHash.get(h)];
      const names = new Set(), seen = new Set([h]);
      for (let todo = [h], hop = 0; todo.length && hop < 8; hop++) {
        const next = [];
        for (const x of todo) for (const was of lineageOf(x) ?? []) {
          if (byHash.has(was)) names.add(byHash.get(was));
          else if (!seen.has(was)) { seen.add(was); next.push(was); }
        }
        todo = next;
      }
      return [...names];
    };
    const parents = faces.map((f) => { const h = f.face?.hashCode; return h === undefined ? [] : parentsOf(h).filter((p) => byName.has(p) && sameSurface(byName.get(p), f)); });
    const kids = new Map();
    for (const ps of parents) for (const p of ps) kids.set(p, (kids.get(p) ?? 0) + 1);
    const before = new Map(split);
    faces.forEach((_, i) => {
      for (const p of parents[i]) {
        for (const e of before.get(p) ?? []) add(split, given[i], e);
        if (kids.get(p) > 1) add(split, given[i], [p, at]);
      }
    });
  }
  if (copies?.length) {
    for (const n of given) {
      const copy = n?.startsWith(`${opId}:`) ? /^(.*)@(\d+)$/.exec(n.slice(opId.length + 1)) : null;
      if (copy) for (const [face, op] of split.get(copy[1]) ?? []) add(split, n, [`${opId}:${face}@${copy[2]}`, op]);
    }
  }
  for (const name of new Set((carries ?? []).map((c) => c.name))) {
    const pieces = given.filter((n) => n === name || (n.startsWith(`${name}#`) && /^\d+$/.test(n.slice(name.length + 1))));
    if (pieces.length > 1) for (const n of pieces) add(split, n, [name, at]);
  }
  return split;
}

/** Whether a box lies on one side of the plane through `c` with normal `n`, touching it (to within `t`): the patch of a round that runs out into a flat face, on that face's plane. */
const touchesPlane = (lo, hi, n, c, t) => {
  let under = false, over = false, touch = false;
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
    const d = dot(n, [x - c[0], y - c[1], z - c[2]]);
    if (d < -t) under = true; else if (d > t) over = true; else touch = true;
  }
  return touch && !(under && over);
};
/**
 * Names for the faces of a round no role named (a corner patch where rounds meet, a cone or a sphere). The faces it lies between are the named flat faces of the body it touches (its box on their plane and against their box)
 * and the named round faces its box meets; two or more of them make the name. Two patches with the same neighbours are told apart by `#k`, in the order of their places. Never takes a face that has a name.
 */
function nameCorners(fresh, faces, given, alsoOf, opId, tol) {
  const own = (i) => typeof given[i] === "string" && given[i].startsWith(`${opId}:`);
  const seen = new Map();
  const cands = fresh.filter((x) => faces[x.i].kind !== "plane").sort((a, b) => { for (let k = 0; k < 3; k++) { const d = Math.round(faces[a.i].c[k] * 1e3) - Math.round(faces[b.i].c[k] * 1e3); if (d) return d; } return 0; });
  for (const x of cands) {
    const f = faces[x.i];
    const next = [];
    faces.forEach((g, j) => {
      if (j === x.i || given[j] === null || own(j) || g.kind === "surf") return;
      if (!(f.lo.every((v, k) => v <= g.hi[k] + tol) && f.hi.every((v, k) => v >= g.lo[k] - tol))) return;
      if (g.kind === "cyl" ? false : !touchesPlane(f.lo, f.hi, g.n, g.c, tol)) return;
      next.push(given[j]);
    });
    const sides = [...new Set(next)].sort();
    if (sides.length < 2) continue;
    const base = `${opId}:corner:${sides.join("+")}`, k = seen.get(base) ?? 0;
    seen.set(base, k + 1);
    const was = given[x.i];
    given[x.i] = k ? `${base}#${k}` : base;
    // (a neighbour that was named by rank before it had a name of its own: the corner answers to the name made of that rank, which a file saved before holds)
    const ranked = sides.map((n) => (alsoOf.get(n) ?? []).find((a) => /^[^:|]+:\d+$/.test(a)) ?? n).sort();
    const before = `${opId}:corner:${ranked.join("+")}${k ? `#${k}` : ""}`;
    alsoOf.set(given[x.i], [...new Set([...(alsoOf.get(given[x.i]) ?? []), was, ...(before !== given[x.i] ? [before] : [])])]);
  }
}
/** The faces a step says the named faces went to (`carries`: `{ name, at, n }`, a point in the new face and its direction): the flat face that holds the point and lies across the direction takes the name, a second piece of one face `#1`, and so on. */
function nameCarried(carries, faces, given, tol) {
  const has = new Set(given);
  const used = new Map();
  const order = carries.map((c, i) => i).sort((a, b) => { for (let k = 0; k < 3; k++) { const d = Math.round(carries[a].at[k] * 1e3) - Math.round(carries[b].at[k] * 1e3); if (d) return d; } return 0; });
  for (const ci of order) {
    const c = carries[ci];
    const i = faces.findIndex((f, j) => given[j] === null && f.kind === "plane" && dot(f.n, c.n) >= 1 - 1e-6 && near(c.at, f.lo, f.hi, tol) && Math.abs(dot(f.n, [c.at[0] - f.c[0], c.at[1] - f.c[1], c.at[2] - f.c[2]])) <= tol);
    if (i < 0) continue;
    const k = used.get(c.name) ?? 0;
    const name = k ? `${c.name}#${k}` : c.name;
    if (has.has(name)) continue;
    used.set(c.name, k + 1);
    given[i] = name;
    has.add(name);
  }
}
/** The most (copies x names x faces) `nameCopies` looks at: a repeat of a body of many faces by many copies keeps the rank names it had. */
const COPY_WORK_MAX = 4e6;
/** A point turned `deg` degrees about the axis through `pivot` along `dir` (the right-hand rule, Rodrigues). */
export function turnedAbout(p, pivot, dir, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const l = Math.hypot(...dir) || 1, k = dir.map((x) => x / l);
  const d = [0, 1, 2].map((i) => p[i] - pivot[i]);
  const kd = k[0] * d[0] + k[1] * d[1] + k[2] * d[2];
  const cr = [k[1] * d[2] - k[2] * d[1], k[2] * d[0] - k[0] * d[2], k[0] * d[1] - k[1] * d[0]];
  return [0, 1, 2].map((m) => pivot[m] + d[m] * c + cr[m] * s + k[m] * kd * (1 - c));
}
/**
 * Names for the faces of a repeat's copies. `copies` are `{ k, point(p), dir(n) }`: where the copy numbered `k` puts a point and a direction. A new face that lies where a named face would be in a copy (a flat face on its
 * plane with the mapped middle in its box; a round face of the same radius on the mapped axis) is `<op>:<that name>@<k>`. A name is given once; a face two names fit takes the nearer; none changes a face that has a name.
 */
function nameCopies(copies, old, faces, given, opId, tol, foreign, born) {
  const open = faces.map((f, i) => i).filter((i) => given[i] === null && faces[i].kind !== "surf");
  const named = old.filter((m) => m.kind !== "surf");
  if (!open.length || !named.length || copies.length * named.length * open.length > COPY_WORK_MAX) return;
  const has = new Set(given);
  const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const sectioned = copies.filter((c) => c.section);
  if (sectioned.length) {
    const lists = new Map(); // name -> the faces that are it
    for (const i of open) {
      const f = faces[i];
      let best = null, bg = Infinity;
      for (const cp of sectioned) {
        // the face is of this half when its body lies on the half's side of the cut, moved as the half was
        const { n, at } = cp.section, q = cp.point(at);
        const side = (p) => dot(n, [p[0] - q[0], p[1] - q[1], p[2] - q[2]]);
        const box = [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z) => [x ? f.hi[0] : f.lo[0], y ? f.hi[1] : f.lo[1], z ? f.hi[2] : f.lo[2]])));
        if (!box.every((p) => side(p) * cp.way >= -tol)) continue;
        if (f.kind === "plane" && dot(f.n, n) * cp.way < -1 + 1e-6 && Math.abs(side(f.c)) <= tol && !named.some((m) => !m.kind && dot(cp.dir(m.n), f.n) >= 1 - 1e-6 && near(cp.point(m.c), f.lo, f.hi, tol))) { best = `${opId}:cut@${cp.k}`; bg = -1; continue; }
        for (const m of named) {
          if ((m.kind === "cyl") !== (f.kind === "cyl") || foreign(m, f) || !m.lo) continue;
          const d = cp.dir(m.n), lo = cp.point(m.lo), hi = cp.point(m.hi);
          if (f.kind === "cyl") { if (Math.abs(Math.abs(dot(d, f.n)) - 1) > 1e-6 || Math.abs(m.r - f.r) > tol || lineGap(cp.point(m.o), d, f.o) > tol) continue; }
          else if (dot(d, f.n) < 1 - 1e-6 || Math.abs(dot(d, [lo[0] - f.c[0], lo[1] - f.c[1], lo[2] - f.c[2]])) > tol) continue;
          if (![0, 1, 2].every((k) => Math.min(lo[k], hi[k]) <= f.hi[k] + tol && Math.max(lo[k], hi[k]) >= f.lo[k] - tol)) continue;
          const g = gap(cp.point(m.c), f.c);
          if (g < bg) { bg = g; best = `${opId}:${m.name}@${cp.k}`; }
        }
      }
      if (best) lists.set(best, [...(lists.get(best) ?? []), i]);
    }
    // (several pieces of one face in one half are told as faces made in pieces are: with another number of them, which one was picked is not sure)
    for (const [name, list] of lists) { list.forEach((i, k) => { given[i] = k ? `${name}#${k}` : name; }); born.set(name, list); }
    return;
  }
  for (const i of open) {
    const f = faces[i];
    let best = null, bg = Infinity;
    for (const cp of copies) for (const m of named) {
      if ((m.kind === "cyl") !== (f.kind === "cyl") || foreign(m, f)) continue;
      const at = cp.point(m.c), n = cp.dir(m.n);
      if (!near(at, f.lo, f.hi, tol)) continue;
      if (f.kind === "cyl") { if (Math.abs(Math.abs(dot(n, f.n)) - 1) > 1e-6 || Math.abs(m.r - f.r) > tol || lineGap(cp.point(m.o), n, f.o) > tol) continue; }
      else if (dot(n, f.n) < 1 - 1e-6 || Math.abs(dot(n, [at[0] - f.c[0], at[1] - f.c[1], at[2] - f.c[2]])) > tol) continue;
      // (copies numbered by place: a face merged from several takes the lowest number that fits, not the nearest middle, which another count moves; a face that is one copy exactly is that copy's)
      const g = !cp.byPlace ? gap(at, f.c) : m.lo && gap(at, f.c) <= tol && [0, 1, 2].every((a) => Math.abs(f.hi[a] - f.lo[a] - (m.hi[a] - m.lo[a])) <= tol * 2) ? -1 : cp.k;
      const name = `${opId}:${m.name}@${cp.k}`;
      if (g < bg && !has.has(name)) { bg = g; best = name; }
    }
    if (best) { given[i] = best; has.add(best); }
  }
}

/**
 * The names of the straight and curved edges that lie between two flat faces (`dec_stable_reference_mechanism`): an edge is named by the names of its two faces, `<a>|<b>` (sorted); where several edges lie between the
 * same two faces (a face cut in two by a hole), each also gets its rank by place, `#k`. An edge with a face beside it that has no name (a cone, a sphere, a spline) has no name. Each comes with its ends and middle as the shape has them now.
 */
/**
 * The edges of a face, and the ends and middle of an edge, are found once for the face or edge (`dec_per_body_checks`): a body that a step did not touch has the same faces and edges in the next answer, and listing the edges of a thousand
 * faces is most of what naming the edges costs. Found again by identity number, and only taken for the same when the kernel says it is the same shape (identity numbers can be shared by two shapes).
 */
const faceEdgeCache = new Map(); // face hash -> [{ face, edges }]
const edgePointCache = new Map(); // edge hash -> [{ edge, item }]
let cached = 0;
function edgesOfFace(face) {
  const h = face.hashCode;
  const list = faceEdgeCache.get(h);
  const hit = list?.find((x) => x.face.wrapped.IsSame(face.wrapped));
  if (hit) return hit.edges;
  if (cached > 12000) { faceEdgeCache.clear(); edgePointCache.clear(); cached = 0; }
  const edges = edgesOf(face);
  if (list) list.push({ face, edges }); else faceEdgeCache.set(h, [{ face, edges }]);
  cached++;
  return edges;
}
function itemOfEdge(edge) {
  const h = edge.hashCode;
  const list = edgePointCache.get(h);
  const hit = list?.find((x) => x.edge.wrapped.IsSame(edge.wrapped));
  if (hit) return hit.item;
  const [a, b, m] = [edge.startPoint, edge.endPoint, edge.pointAt(0.5)];
  const item = { a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], mid: [m.x, m.y, m.z] };
  if (list) list.push({ edge, item }); else edgePointCache.set(h, [{ edge, item }]);
  return item;
}
function nameEdges(faces, given, alsoOf = new Map()) {
  // each body's edges are named from its own faces' names (an edge lies between two faces of one body), and what was found for a body with the names its faces had is kept: a body a step did not touch is not looked through again
  const byOwner = new Map();
  faces.forEach((f, i) => { const list = byOwner.get(f.owner ?? null); if (list) list.push(i); else byOwner.set(f.owner ?? null, [i]); });
  const out = [];
  for (const [owner, idx] of byOwner) {
    const key = idx.map((i) => given[i] + (alsoOf.has(given[i]) ? "\u0002" + alsoOf.get(given[i]).join("\u0002") : "")).join("\u0001");
    const kept = owner?.edgeNames.get(key);
    const made = kept ?? namedEdgesOf(idx.map((i) => faces[i]), idx.map((i) => given[i]), alsoOf);
    if (owner && !kept) { if (owner.edgeNames.size > 4) owner.edgeNames.clear(); owner.edgeNames.set(key, made); }
    for (const e of made) out.push({ name: e.name, pairs: e.pairs, a: [...e.a], b: [...e.b], mid: [...e.mid], ...(e.also ? { also: e.also } : {}) });
  }
  return out;
}
function namedEdgesOf(faces, given, alsoOf = new Map()) {
  const sides = new Map(); // edge hash -> { edge, names }
  faces.forEach((f, i) => {
    for (const e of edgesOfFace(f.face)) {
      const h = e.hashCode;
      const have = sides.get(h) ?? { edge: e, names: [] };
      have.names.push(given[i]);
      sides.set(h, have);
    }
  });
  const groups = new Map();
  for (const { edge, names } of sides.values()) {
    if (names.length !== 2 || names[0] === names[1]) continue;
    const key = [...names].sort().join("|");
    const item = itemOfEdge(edge);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const out = [];
  for (const [key, list] of groups) {
    list.sort((p, q) => { for (let k = 0; k < 3; k++) { const d = Math.round(p.mid[k] * 1e3) - Math.round(q.mid[k] * 1e3); if (d) return d; } return 0; });
    // (an edge of a face that answers to a second name answers to the name made with it too)
    const [x, y] = key.split("|");
    const others = [x, ...(alsoOf.get(x) ?? [])].flatMap((p) => [y, ...(alsoOf.get(y) ?? [])].map((q) => [p, q].sort().join("|"))).filter((o) => o !== key);
    // (`pairs`: the pairs of faces the edge lies between, without the rank: a `#k` at the end of a name may be the rank or the second face's own)
    list.forEach((it, k) => out.push({ name: list.length > 1 ? `${key}#${k}` : key, pairs: [key, ...others], a: [...it.a], b: [...it.b], mid: [...it.mid], ...(others.length ? { also: others.map((o) => (list.length > 1 ? `${o}#${k}` : o)) } : {}) }));
  }
  return out;
}

/** How near two points of an edge are to be the same (mm). */
const SAME_PLACE = 1e-3;
const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** Whether an edge stands exactly where a reference last saw its line: the same middle and the same ends, either way round. */
const standsAt = (x, r) => !!(r.a && r.b && r.mid) && apart(x.mid, r.mid) < SAME_PLACE && ((apart(x.a, r.a) < SAME_PLACE && apart(x.b, r.b) < SAME_PLACE) || (apart(x.a, r.b) < SAME_PLACE && apart(x.b, r.a) < SAME_PLACE));
/** Whether an edge is the reference's line or a part of it: where it stood (`standsAt`), or, both straight, with its ends and middle on the stretch from the line's one end to its other. */
function liesWithin(x, r) {
  if (standsAt(x, r)) return true;
  if (!r.a || !r.b) return false;
  const ab = [0, 1, 2].map((k) => r.b[k] - r.a[k]), len = dot(ab, ab);
  if (len < SAME_PLACE * SAME_PLACE) return false;
  const on = (q) => {
    const t = [0, 1, 2].reduce((s, k) => s + (q[k] - r.a[k]) * ab[k], 0) / len;
    const slack = SAME_PLACE / Math.sqrt(len);
    return t >= -slack && t <= 1 + slack && apart(q, [0, 1, 2].map((k) => r.a[k] + ab[k] * t)) < SAME_PLACE;
  };
  return (!r.mid || on(r.mid)) && on(x.a) && on(x.mid) && on(x.b);
}
/**
 * Whether an edge runs abreast of a reference's stored line: a straight edge has its stored middle between its ends, along itself, or runs along part of the stretch the line had (the edge may have moved across, with a
 * wall that was pulled, and have grown shorter, with a body made less deep); an arc has the middle within the angle it spans (its radius may have changed). A sibling piece of a split line or circle does neither.
 */
function abreast(x, r) {
  const p = r.mid;
  if (!p) return true;
  const ab = [x.b[0] - x.a[0], x.b[1] - x.a[1], x.b[2] - x.a[2]], am = [x.mid[0] - x.a[0], x.mid[1] - x.a[1], x.mid[2] - x.a[2]];
  if (apart(x.a, x.b) < SAME_PLACE) return true; // (a whole circle)
  const circle = circleOf(x.a, x.mid, x.b);
  const len = dot(ab, ab);
  if (!circle || Math.hypot(...[0, 1, 2].map((k) => am[k] - (ab[k] * dot(am, ab)) / len)) < SAME_PLACE) { // straight
    const along = (q) => dot([q[0] - x.a[0], q[1] - x.a[1], q[2] - x.a[2]], ab) / len;
    const t = along(p);
    if (t >= -1e-6 && t <= 1 + 1e-6) return true;
    if (!r.a || !r.b) return false;
    const [u, v] = [along(r.a), along(r.b)];
    return Math.min(1, Math.max(u, v)) - Math.max(0, Math.min(u, v)) > 1e-6;
  }
  const n = [ab[1] * am[2] - ab[2] * am[1], ab[2] * am[0] - ab[0] * am[2], ab[0] * am[1] - ab[1] * am[0]];
  const l = Math.hypot(...n) || 1, k = n.map((v) => -v / l); // (turning from a through mid to b is positive about `k`)
  const u = [0, 1, 2].map((i) => x.a[i] - circle.o[i]);
  const w = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]];
  const angle = (q) => { const d = [0, 1, 2].map((i) => q[i] - circle.o[i]); const a = Math.atan2(dot(d, w), dot(d, u)); return a < -1e-6 ? a + 2 * Math.PI : a; };
  return angle(p) <= angle(x.b) + 1e-6;
}
/**
 * Whether an edge is the reference's line carried elsewhere: the same chord and the same way from its start to its middle, either way round. So is the line a name is on after its body moved, and then an edge standing
 * where the line was is only a sibling that came there (equal pieces a pitch apart, moved by the pitch).
 */
const carriedLine = (x, r) => {
  if (!(r.a && r.b && r.mid)) return false;
  const same = (p, q) => [0, 1, 2].every((k) => Math.abs(p[k] - q[k]) < SAME_PLACE);
  const from = (p, q) => [0, 1, 2].map((k) => q[k] - p[k]);
  return (same(from(x.a, x.b), from(r.a, r.b)) && same(from(x.a, x.mid), from(r.a, r.mid))) || (same(from(x.b, x.a), from(r.a, r.b)) && same(from(x.b, x.mid), from(r.a, r.mid)));
};
/** Whether an edge runs along the same line or circle as the reference's stored one, so that `abreast` says which of the two stretches it is: straight edges parallel, arcs about one centre. A turned body does not. */
function alongside(x, r) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const bent = (e) => { const c = circleOf(e.a, e.mid, e.b); return c && apart(e.mid, e.a.map((v, k) => (v + e.b[k]) / 2)) > SAME_PLACE ? c : null; };
  if (apart(x.a, x.b) < SAME_PLACE || apart(r.a, r.b) < SAME_PLACE) return false;
  const [p, q] = [bent(x), bent(r)];
  if (p || q) return !!p && !!q && apart(p.o, q.o) < SAME_PLACE;
  const u = sub(x.b, x.a), v = sub(r.b, r.a);
  return Math.abs(dot(u, v)) > (1 - 1e-6) * Math.hypot(...u) * Math.hypot(...v);
}
/**
 * The edge a ranked name `A|B#k` means when the line now has another number of pieces than when it was picked (`r.ranked`) and the piece that has the name stands off the stretch the picked one had: ranks go by
 * place, so cutting the line again, or taking a cut out, passes `#k` to a sibling. The one sibling (an edge of the same two faces) that stands on the old stretch and still has one of the picked piece's ends (the count
 * and the place are those of the day it was picked: a sibling that merely covers the old stretch, after its cuts were moved, is another piece); with none or several, the named one. Either way it is said. Null: as many pieces as then (the line was only resized or moved), no record of how many (an older file), the named piece is where it was or was moved as it is, or has no sibling.
 */
function passedOn(names, x, r, said) {
  if (!r.ranked || !/#\d+$/.test(r.name) || !(r.a && r.b && r.mid) || carriedLine(x, r) || !alongside(x, r) || abreast(x, r)) return null;
  const base = (n) => n.replace(/#\d+$/, "");
  if (names.filter((y) => base(y.name) === base(r.name)).length === r.ranked) return null;
  const siblings = names.filter((y) => y !== x && y.name !== x.name && y.pairs?.some((p) => x.pairs?.includes(p)));
  if (!siblings.length) return null;
  const ends = (y) => [y.a, y.b].some((p) => apart(p, r.a) < SAME_PLACE || apart(p, r.b) < SAME_PLACE);
  const there = siblings.filter((y) => alongside(y, r) && abreast(y, r) && ends(y));
  if (said) said.guess = true;
  return there.length === 1 ? there[0] : x;
}
/** The one edge that stands exactly where the reference saw its line and still lies on one of its two faces, or null: what a saved name means when one of its faces has gone by another face's name since. */
const standingBeside = (names, r) => {
  const sides = r.name.replace(/#\d+$/, "").split("|");
  const stood = names.filter((x) => standsAt(x, r) && x.pairs?.some((p) => p.split("|").some((n) => sides.includes(n))));
  return stood.length === 1 ? stood[0] : null;
};
/**
 * A line saved while the floor of a pocket went by its kept cutter's face name (`turnedBack`, `splitfaces.mjs`): no edge has the reference's name, and exactly one edge that stands where the reference saw its line
 * lies between the same faces with that one (or both) turned over, `<step>:back:<face>`. Its name, or null. To be said as not sure.
 */
export function turnedBackEdge(names, r) {
  if (!names || !r?.name || !r.mid || names.some((x) => x.name === r.name || x.also?.includes(r.name) || x.pairs?.includes(r.name))) return null;
  const want = r.name.replace(/#\d+$/, "").split("|");
  const matches = (pair) => {
    const sides = pair.split("|");
    let turned = false;
    return want.every((w) => sides.includes(w) || (sides.some((s) => s.endsWith(`:back:${w}`)) && (turned = true))) && turned;
  };
  const found = names.filter((x) => standsAt(x, r) && x.pairs?.some(matches));
  return found.length === 1 ? found[0].name : null;
}

/**
 * The edge that has the name of a reference: null when no edge has it. Ranks `#k` go by place, so they pass to other pieces when a line is cut again: an edge of the same two faces that stands exactly where the
 * reference saw its line is that line, whatever its rank now, unless the edge with the name is that same line moved (`carriedLine`). Two edges can carry one written name (a rank and a face's own `#1` are written the
 * same): the one where the line stood, else the one clearly nearer to it; with neither, an error. A name only answered to (`also`) gives way to the edge standing at the very place (`standingBeside`).
 */
export function edgeByName(names, r, said) {
  let found = names.filter((x) => x.name === r.name);
  const own = found.length > 0;
  if (!found.length) found = names.filter((x) => x.also?.includes(r.name));
  if (!found.length) return null;
  const here = found.find((x) => standsAt(x, r));
  if (here) return here;
  if (!(found.length === 1 && carriedLine(found[0], r))) {
    const pairs = new Set(found.flatMap((x) => x.pairs ?? []));
    const moved = names.find((x) => x.pairs?.some((p) => pairs.has(p)) && standsAt(x, r)) ?? (own ? null : standingBeside(names, r));
    if (moved) { if (own && said && moved.name !== r.name) said.guess = true; return moved; } // (another edge stands where this one's name has left)
  }
  if (found.length === 1) return passedOn(names, found[0], r, said) ?? found[0];
  if (!r.mid) return found[0];
  const [first, second] = found.map((x) => ({ x, d: apart(x.mid, r.mid) })).sort((p, q) => p.d - q.d);
  if (first.d < second.d / 2) { if (said) said.guess = true; return first.x; }
  throw new Error(`line not found (${r.name} names two edges of the body)`);
}

/**
 * The edges a step names, as the lines they are now (`dec_stable_reference_mechanism`): a reference with a `name` takes the ends and middle the body has for that name; a name the body has lost is an error, never another
 * edge; a body with no names leaves the reference as it is. A lost name is still found in two cases: a line named with no rank that is cut into pieces (all of them), and pieces made one again (the edge now between
 * the two faces, where it runs abreast of where the piece was). A lost piece among pieces is not another piece.
 */
export function namedEdgeRefs(names, refs, faces, order, said) {
  if (!names) return refs;
  return refs.flatMap((r) => {
    if (!r?.name) return [r];
    const { rank: _rank, sig: _sig, cuts, beside: _beside, ...rest } = r;
    // (a face beside the edge has handed its name to another piece than the one picked: told by what bounds each, never by the name or by where the edge was)
    const told = edgeOnPieces(names, faces, r, order);
    if (told?.gone) { if (said) said.gone = true; throw new Error(`line not found (${r.name} was on a piece that is not there any more)`); } // i18n:ok never shown: `plainError` says it in plain words
    if (told?.unsure && said) said.moved = true;
    // (`was`: the name the step has, which the round's own face keeps being called by, `edgeRoles`)
    if (told?.found) return told.found.map((x) => ({ ...rest, name: x.name, a: x.a, b: x.b, mid: x.mid, ...(told.found.length === 1 ? { was: r.name } : {}) }));
    const split = cuts && faces ? edgesOfPieces(names, r, cuts, faces, order, said) : null;
    if (split) return split.map((x) => ({ ...rest, name: x.name, a: x.a, b: x.b, mid: x.mid }));
    const m = edgeByName(names, r, said);
    if (m) return [{ ...rest, a: m.a, b: m.b, mid: m.mid }];
    const of = (pair) => names.filter((x) => x.pairs?.includes(pair));
    let same = of(r.name);
    const ranked = /^(.*)#\d+$/.exec(r.name);
    if (!same.length && ranked) {
      const pieces = of(ranked[1]);
      same = pieces.length === 1 && abreast(pieces[0], r) ? pieces : pieces.filter((x) => standsAt(x, r)).slice(0, 1);
      if (same.length && said) said.guess = true; // (one piece of a line stands in for the ranked piece that was picked)
    }
    if (!same.length) { const stood = standingBeside(names, r); if (stood) { same = [stood]; if (said) said.guess = true; } } // (a file saved when one of the two faces went by another face's name)
    if (!same.length) throw new Error(`line not found (${r.name} is not an edge of the body any more)`);
    return same.map((x) => ({ ...rest, name: x.name, a: x.a, b: x.b, mid: x.mid }));
  });
}

/**
 * The edges of the line `A|B` of a step picked before a later step divided `A` or `B` (`dec_split_face_both_pieces`): the edges between every piece of the one and every piece of the other. Null when neither
 * face has pieces the step was not made with, and for a line picked as one `#k` piece of several: the name is then found as it always is.
 * Not sure which piece was meant (`piecesOf`, `unsure`), the name is not trusted: only edges between faces cut from `A` and from `B` that lie within the stretch the line had are it; none is an error.
 */
function edgesOfPieces(names, r, cuts, faces, order, said) {
  const { name } = r;
  const sides = name.replace(/#\d+$/, "").split("|");
  if (sides.length !== 2) return null;
  const pieces = sides.map((side) => piecesOf(faces, side, cuts, order));
  if (pieces.some((got) => got.unsure)) {
    if (said) said.unsure = true;
    const [a, b] = sides.map((side, i) => [side, ...pieces[i].kin.map((m) => m.name)]);
    const pairs = new Set(a.flatMap((x) => b.map((y) => [x, y].sort().join("|"))));
    const within = names.filter((x) => x.pairs?.some((p) => pairs.has(p)) && liesWithin(x, r));
    if (!within.length) throw new Error(`line not found (${name} was divided again by a cut added earlier)`); // i18n:ok never shown: `plainError` says it in plain words
    return within;
  }
  if (/#\d+$/.test(name)) return null;
  let more = false;
  const [a, b] = sides.map((side, i) => {
    const got = pieces[i];
    if (got.faces.length > 1 || (got.faces.length === 1 && got.faces[0].name !== side && !got.faces[0].also?.includes(side))) more = true;
    return [...new Set([side, ...got.faces.map((m) => m.name)])];
  });
  if (!more) return null;
  const pairs = new Set(a.flatMap((x) => b.map((y) => [x, y].sort().join("|"))));
  const found = names.filter((x) => x.pairs?.some((p) => pairs.has(p)));
  return found.length ? found : null;
}

/** The place a name stands for in a shape now: the plane and a point of the face, as the face references of the operations take it ({ n, d, point }); null when the name is not there (it was cut away). */
export function refOfName(names, name) {
  const m = (names ?? []).find((x) => x.name === name) ?? (names ?? []).find((x) => x.also?.includes(name));
  return m ? { n: m.n, d: dot(m.n, m.c), point: m.c, ...(!m.kind && m.lo && m.hi && [...m.lo, ...m.hi].every(Number.isFinite) ? { lo: m.lo, hi: m.hi } : {}) } : null; // (`lo`, `hi`: the face's own box, with which a face of the same plane round the same middle is told apart, `in_3041`)
}

/** The most flat faces a hollow names by the face they lie against (`shellRoles`): the roles are looked through for each new face, so a body of thousands of faces keeps its ranks (`in_3052`). */
const SHELL_ROLES_MOST = 400;
/**
 * The roles of the faces a hollow makes (`in_3052`, item 3 of `docs/reviews/position_lookups_2026-12-17.md`): the wall's inner face against a face the body had is that face's twin, `<step>:in:<its name>`: against
 * a flat face, on the plane the wall's thickness `th` (positive: into the body) away from it, parallel to it; against a round one, about the same axis with a radius `th` less or more. A name that means the face it
 * lies against holds when the body gets one more face or one fewer, where a rank means a neighbour; the rank name stays one the face answers to (`alsoRank`), so a file made before finds it. A body of many faces is
 * named by rank as before.
 */
export function shellRoles(names, th) {
  const flat = (names ?? []).filter((m) => !m.kind);
  const round = (names ?? []).filter((m) => m.kind === "cyl");
  if (flat.length > SHELL_ROLES_MOST || !Number.isFinite(th)) return [];
  const role = (m) => `in:${m.name.replaceAll("|", "+")}`;
  const twins = flat.map((m) => ({ role: role(m), n: m.n, c: [0, 1, 2].map((k) => m.c[k] - m.n[k] * th), alsoRank: true }));
  if (round.length <= SHELL_ROLES_MOST) for (const m of round) {
    const d = [0, 1, 2].map((k) => m.c[k] - m.o[k]), along = dot(d, m.n);
    for (const r of [m.r - th, m.r + th]) if (r > 1e-3) twins.push({ role: role(m), kind: "cyl", n: m.n, o: m.o, r, c: [0, 1, 2].map((k) => m.o[k] + m.n[k] * along + ((d[k] - m.n[k] * along) * r) / m.r), alsoRank: true });
  }
  return twins;
}

/**
 * The roles of the flat faces a combine makes of the faces its bodies had: a further piece of one of them is `<step>:of:<its name>`, one turned over (the wall a taken-away body leaves) `<step>:back:<its name>`. They
 * were named by rank, which another depth of a body handed to the next face. The rank name stays one the face answers to (`alsoRank`).
 */
export function combineRoles(names) {
  const flat = (names ?? []).filter((m) => !m.kind);
  if (flat.length > SHELL_ROLES_MOST) return [];
  return flat.flatMap((m) => {
    const box = m.lo && m.hi && [...m.lo, ...m.hi].every(Number.isFinite) ? { lo: m.lo, hi: m.hi } : {};
    return [["of", m.n], ["back", m.n.map((v) => -v)]].map(([way, n]) => ({ role: `${way}:${m.name.replaceAll("|", "+")}`, n, c: m.c, way: true, ...box, alsoRank: true }));
  });
}

/** What the extrusion needs of a sketch to name its faces, as plain numbers, read before the extrusion uses the sketch up: its edges' ends in the order of its wire, and the direction it is extruded along. */
export function edgeEnds(sketch) {
  const d = sketch.defaultDirection;
  return { dir: [d.x, d.y, d.z], edges: edgesOf(sketch.wire).map((e) => { const p = (v) => [v.x, v.y, v.z]; const line = e.geomType === "LINE"; return { a: p(e.startPoint), b: p(e.endPoint), line, ...(line ? {} : { mid: p(e.pointAt(0.5)), p1: p(e.pointAt(1 / 3)), p2: p(e.pointAt(2 / 3)) }) }; }) };
}

/**
 * The roles of the faces a fillet or chamfer makes (`dec_stable_reference_mechanism`, `in_614`): each edge the step names by a lasting name, as the body has it before the step (`edgeNames`), gives the role
 * `round:<the edge's name>` to the new face that holds its middle in its box and runs along it. The faces are matched in `nameFaces`; an edge with no name, or a curved one with no direction, gives none.
 */
export function edgeRoles(op, edgeNames, size) {
  const roles = [];
  for (const r of [].concat(op.ref ?? [])) {
    if (!r?.name) continue;
    const e = (edgeNames ?? []).find((x) => x.name === r.name);
    if (!e) continue;
    const t = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]];
    const l = Math.hypot(...t);
    if (l < 1e-9) continue; // (a closed edge: a circle has no one direction)
    roles.push({ role: `round:${(r.was ?? r.name).replaceAll("|", "+")}`, kind: "near", c: e.mid, t: t.map((v) => v / l), reach: 0 });
  }
  return roles;
}

/** The circle through three points in space: its centre and radius; null when they are on a line. */
function circleOf(a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const nx = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const n2 = dot(nx, nx);
  if (n2 < 1e-18) return null;
  const abl = dot(ab, ab), acl = dot(ac, ac);
  // centre = a + ((|ac|^2 (ab x ac) x ab) + (|ab|^2 ac x (ab x ac))) / (2 |ab x ac|^2)
  const t1 = [nx[1] * ab[2] - nx[2] * ab[1], nx[2] * ab[0] - nx[0] * ab[2], nx[0] * ab[1] - nx[1] * ab[0]];
  const t2 = [ac[1] * nx[2] - ac[2] * nx[1], ac[2] * nx[0] - ac[0] * nx[2], ac[0] * nx[1] - ac[1] * nx[0]];
  const o = [0, 1, 2].map((k) => a[k] + (acl * t1[k] + abl * t2[k]) / (2 * n2));
  return { o, r: Math.hypot(a[0] - o[0], a[1] - o[1], a[2] - o[2]) };
}

/**
 * The roles of the flat faces one figure of an extrusion makes, by the sketch's own edges (`dec_stable_reference_mechanism`, `in_561`), worked out from the sketch and the distance (no second prism): the start cap, the end
 * cap and one side for each straight edge of the sketch. A side is `side:<the id of the sketch edge>` (the sketch op's `sides`, one for each corner: the line that runs from it to the next), so it is the same face when
 * the sketch's other sides change or sides are added; it lies on the plane through the edge along the extrusion. Only the main figure's caps are named (`start`, `end`). Plain planes (`n`, `c`, `role`) for `nameFaces` to
 * find among the new faces. Nothing is returned when the sketch does not say its sides or has not as many edges as sides.
 *
 * Each flat role says the box its face lies in (`span`: the side's rectangle, or the profile at that end), so a face left on the same plane beside it (of an earlier cut flush with this figure) is not named as
 * the figure's (`nameFaces`). `past`: how far the tool may go past the figure along the extrusion, either way (a cut kept through, `dec_feature_through_cut`). `ways`: every depth the
 * same figure is extruded by in this step (a cut going both ways, `dec_cut_tools`: its walls are one wall each, named by the roles of the first way, so their boxes reach over both).
 */
export function figureRoles(ends, distance, sides, caps, past = 0, ways = []) {
  ends = ends ?? null;
  const roles = [];
  if (!ends || !sides || !sides.length || !Number.isFinite(distance)) return roles;
  // a circle is drawn as two halves in the wire but is one side of the sketch
  if (sides.length === 1 && ends.edges.length > 1 && ends.edges.every((e) => !e.line)) ends = { ...ends, edges: [ends.edges[0]] };
  if (ends.edges.length !== sides.length) return roles;
  const dir = ends.dir;
  const dl = Math.hypot(...dir) || 1;
  const u = dir.map((v) => v / dl);
  const half = u.map((v) => (v * distance) / 2);
  const boxOf = (ps) => ({ lo: [0, 1, 2].map((k) => Math.min(...ps.map((p) => p[k]))), hi: [0, 1, 2].map((k) => Math.max(...ps.map((p) => p[k]))) });
  const moved = (ps, d) => ps.map((p) => p.map((v, k) => v + u[k] * d));
  if (caps) {
    const pts = ends.edges.map((e) => e.a);
    const c0 = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    const all = ends.edges.flatMap((e) => (e.line ? [e.a, e.b] : [e.a, e.b, e.mid, e.p1, e.p2]));
    // (a round edge reaches past its points: the whole circle's box)
    const round = ends.edges.flatMap((e) => { const k = e.line ? null : circleOf(e.a, e.p1, e.p2); return k ? [k.o.map((v) => v - k.r), k.o.map((v) => v + k.r)] : []; });
    const flat = [...all, ...round];
    roles.push({ role: "start", n: u, c: c0, span: boxOf(flat) }, { role: "end", n: u, c: c0.map((v, k) => v + u[k] * distance), span: boxOf(moved(flat, distance)) });
  }
  ends.edges.forEach((e, i) => {
    if (!sides[i]) return;
    if (!e.line) { // an arc or a circle: the round face along the extrusion through its three points
      const k = circleOf(e.a, e.p1, e.p2);
      if (k) roles.push({ role: `side:${sides[i]}`, kind: "cyl", n: u, o: k.o, r: k.r, c: [0, 1, 2].map((q) => e.mid[q] + half[q]) });
      return;
    }
    const tan = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]];
    const n = [tan[1] * u[2] - tan[2] * u[1], tan[2] * u[0] - tan[0] * u[2], tan[0] * u[1] - tan[1] * u[0]];
    const l = Math.hypot(...n);
    if (l < 1e-9) return; // (an edge along the extrusion: no side)
    const from = Math.min(0, distance, ...ways) - past, to = Math.max(0, distance, ...ways) + past;
    roles.push({ role: `side:${sides[i]}`, n: n.map((v) => v / l), c: [0, 1, 2].map((k) => (e.a[k] + e.b[k]) / 2 + half[k]), span: boxOf([...moved([e.a, e.b], from), ...moved([e.a, e.b], to)]) });
  });
  return roles;
}

/** A point turned about the axis through `a` along the unit vector `k` by `deg` degrees (the right-hand rule). */
function turned(p, a, k, deg) {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const d = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const kd = dot(k, d);
  const cr = [k[1] * d[2] - k[2] * d[1], k[2] * d[0] - k[0] * d[2], k[0] * d[1] - k[1] * d[0]];
  return [0, 1, 2].map((m) => a[m] + d[m] * c + cr[m] * s + k[m] * kd * (1 - c));
}

/** How far a point is from an edge drawn in a plane: a straight one through its two ends, an arc through its ends and middle (its whole circle). */
function offEdge(pts) {
  if (pts.length === 2) {
    const [a, b] = pts, d = [b[0] - a[0], b[1] - a[1]], l = d[0] * d[0] + d[1] * d[1] || 1;
    return (p) => { const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); };
  }
  const c = circleOf(...pts.map((p) => [p[0], p[1], 0]));
  return c ? (p) => Math.abs(Math.hypot(p[0] - c.o[0], p[1] - c.o[1]) - c.r) : offEdge([pts[0], pts[2]]);
}

/**
 * The roles of the faces a plain revolve makes (`dec_stable_reference_mechanism`, `in_614`), by the profile's own edges: an edge parallel to the axis turns into a round face along it (`side:<id>`, a cylinder of
 * the edge's distance from the axis), an edge across the axis into a flat ring (`side:<id>`), and, for a turn of less than a whole one, the profile's own plane is `start` and the plane it ends in `end` (the main
 * figure only). A slanted edge (a cone) and an arc (a sphere or a torus) make `side:<id>` too, found by a point of the face (`meridian`). A spiral and a twist make faces with no name (the axis along the plane's normal, or an advance). `A` is a point
 * of the axis and `D` its direction.
 */
export function revolveRoles(ends, A, D, angle, advance, sides, caps) {
  const roles = [];
  if (!ends || !sides || !sides.length || ends.edges.length !== sides.length || Math.abs(advance) > 1e-9) return roles;
  const dl = Math.hypot(...D) || 1;
  const k = D.map((v) => v / dl);
  const nl = Math.hypot(...ends.dir) || 1;
  const N = ends.dir.map((v) => v / nl);
  if (Math.abs(Math.abs(dot(N, k)) - 1) < 1e-6) return roles; // (the axis along the plane's normal: a twist)
  if (caps && Math.abs(angle) < 360 - 1e-6) {
    const pts = ends.edges.map((e) => e.a);
    const c0 = [0, 1, 2].map((q) => pts.reduce((s, p) => s + p[q], 0) / pts.length);
    const sgn = angle > 0 ? 1 : -1;
    const n1 = turned([N[0] + A[0], N[1] + A[1], N[2] + A[2]], A, k, sgn * Math.abs(angle)).map((v, q) => v - A[q]);
    roles.push({ role: "start", n: N, c: c0 }, { role: "end", n: n1, c: turned(c0, A, k, sgn * Math.abs(angle)) });
  }
  ends.edges.forEach((e, i) => {
    if (!sides[i]) return;
    // (a slanted line turns into a cone, an arc into a ball or a ring: found by a point of the face, where the axis lies in the profile's plane, `meridian`)
    const meridian = () => { if (Math.abs(dot(N, k)) > 1e-6 || Math.abs(dot(N, [e.a[0] - A[0], e.a[1] - A[1], e.a[2] - A[2]])) > 1e-6) return; const flat = (p) => [dot([p[0] - A[0], p[1] - A[1], p[2] - A[2]], k), lineGap(A, k, p)]; roles.push({ role: `side:${sides[i]}`, kind: "meridian", A, k, c: e.mid ?? e.a, off: offEdge((e.line ? [e.a, e.b] : [e.a, e.mid, e.b]).map(flat)), alsoRank: true }); };
    if (!e.line) return meridian();
    const t = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]];
    const l = Math.hypot(...t);
    if (l < 1e-9) return;
    const along = Math.abs(dot(t, k)) / l;
    const mid = [0, 1, 2].map((q) => (e.a[q] + e.b[q]) / 2);
    if (along > 1 - 1e-6) { // parallel to the axis: a cylinder at its distance
      const r = lineGap(A, k, mid);
      if (r > 1e-6) roles.push({ role: `side:${sides[i]}`, kind: "cyl", n: k, o: A, r, c: mid });
    } else if (along < 1e-6) { // across the axis: a flat ring
      roles.push({ role: `side:${sides[i]}`, n: k, c: mid });
    } else meridian();
  });
  return roles;
}

/** The plane through a section's corners (Newell's normal and their middle), or null when they are not in one plane. */
function sectionPlane(edges) {
  const pts = edges.map((e) => e.a);
  if (pts.length < 3) return null;
  const n = [0, 0, 0];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); });
  const l = Math.hypot(...n);
  if (l < 1e-12) return null;
  const u = n.map((v) => v / l);
  const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
  const scale = Math.max(1, ...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
  return pts.every((p) => Math.abs(dot(u, [p[0] - c[0], p[1] - c[1], p[2] - c[2]])) < 1e-6 * scale) ? { n: u, c } : null;
}

/**
 * The roles of the flat faces a loft makes (`dec_stable_reference_mechanism`, `in_618`), by the sketches' own edges: `sections` are the figures in order, each with its edges' ends (`edgeEnds`) and the id of each
 * edge (`sides`, kept in step with the points by the matching of the sketches). The first and the last section's planes are `start` and `end` (the main figure only); a side between edge i of one section and the same edge
 * of the next is `side:<the id of that edge in the earlier section>` when the four corners are in one plane (a ruled side of straight edges that are parallel or meet); a curved side has none. A loft that is
 * not ruled bends between three or more sections and its sides are splines, which no name is made for.
 */
export function loftRoles(sections, caps, smooth = false, capsOnly = false) {
  const roles = [];
  if (!sections || sections.length < 2 || sections.some((s) => !s.ends || !s.sides)) return roles;
  if (caps) {
    const first = sectionPlane(sections[0].ends.edges), last = sectionPlane(sections[sections.length - 1].ends.edges);
    if (first) roles.push({ role: "start", n: first.n, c: first.c });
    if (last) roles.push({ role: "end", n: last.n, c: last.c });
  }
  if (capsOnly) return roles; // (a wheel: the end faces only)
  if (smooth && sections.length > 2) { // a loft bent through three or more sections: one spline side for each edge, from the first section to the last, in the box of that edge's corners in every section
    const first = sections[0];
    if (first.sides.length === first.ends.edges.length && sections.every((s) => s.ends.edges.length === first.ends.edges.length)) {
      first.sides.forEach((id, i) => {
        if (!id) return;
        const pts = sections.flatMap((s) => [s.ends.edges[i].a, s.ends.edges[i].b]);
        const lo = [0, 1, 2].map((q) => Math.min(...pts.map((p) => p[q]))), hi = [0, 1, 2].map((q) => Math.max(...pts.map((p) => p[q])));
        roles.push({ role: `side:${id}`, kind: "box", lo, hi, c: lo.map((v, q) => (v + hi[q]) / 2), slack: 0.1 * Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])) });
      });
    }
    return roles;
  }
  for (let j = 0; j + 1 < sections.length; j++) {
    const [A, B] = [sections[j], sections[j + 1]];
    if (A.ends.edges.length !== B.ends.edges.length || A.sides.length !== A.ends.edges.length) continue;
    A.ends.edges.forEach((e, i) => {
      const f = B.ends.edges[i];
      if (!A.sides[i] || !e.line || !f.line) return;
      const u = [e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]], v = [f.a[0] - e.a[0], f.a[1] - e.a[1], f.a[2] - e.a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      let l = Math.hypot(...n);
      if (l < 1e-9) { // (the two edges' ends run along one line from the first corner: use the other corner)
        const w = [f.b[0] - e.a[0], f.b[1] - e.a[1], f.b[2] - e.a[2]];
        const n2 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        l = Math.hypot(...n2);
        if (l < 1e-9) return;
        n[0] = n2[0]; n[1] = n2[1]; n[2] = n2[2];
      }
      const k = n.map((x) => x / l);
      const size = Math.max(1, Math.hypot(...u), Math.hypot(...v));
      const flat = Math.abs(dot(k, [f.b[0] - e.a[0], f.b[1] - e.a[1], f.b[2] - e.a[2]])) <= 1e-6 * size; // (not flat: a twisted side, a surface of another kind)
      const pts = [e.a, e.b, f.a, f.b];
      const lo = [0, 1, 2].map((q) => Math.min(...pts.map((p) => p[q]))), hi = [0, 1, 2].map((q) => Math.max(...pts.map((p) => p[q])));
      const c = [0, 1, 2].map((q) => (e.a[q] + e.b[q] + f.a[q] + f.b[q]) / 4);
      if (flat) roles.push({ role: `side:${A.sides[i]}`, n: k, c }); // (a flat side: the kernel may make it a plane)
      roles.push({ role: `side:${A.sides[i]}`, kind: "box", lo, hi, c, slack: smooth ? 0.05 * Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])) : 0 }); // (else a surface of another kind in the box of its four corners)
    });
  }
  return roles;
}

/**
 * The roles of the sides of a body swept along a path that bends or has several pieces, taken from the swept solid itself: the face that has the profile's edge on it is that edge's side, `side:<id>`, and the face that goes
 * on from it along the next piece of the path `side:<id>:<n>`. Such a side was named by its rank, which a corner of the profile dragged handed to another wall. The rank name stays one it answers to (`alsoRank`).
 * `ends` and `sides` as `figureRoles` takes them, `pieces` the number of lines and arcs of the path.
 */
export function sweptRoles(solid, ends, sides, pieces) {
  if (!ends || !sides?.length) return [];
  // (a circle is drawn as two halves in the wire but is one side of the sketch)
  const circle = sides.length === 1 && ends.edges.length > 1 && ends.edges.every((e) => !e.line);
  if (!circle && ends.edges.length !== sides.length) return [];
  const faces = facesOf(solid);
  const edges = faces.map((f) => edgesOf(f));
  const items = edges.map((es) => es.map((e) => ({ ...itemOfEdge(e), h: e.hashCode })));
  const size = Math.max(1, ...ends.edges.map((e) => apart(e.a, e.b)));
  const t = TOL + 1e-6 * size;
  const same = (p, e) => { const mid = e.mid ?? [0, 1, 2].map((k) => (e.a[k] + e.b[k]) / 2); return apart(p.mid, mid) < t && ((apart(p.a, e.a) < t && apart(p.b, e.b) < t) || (apart(p.a, e.b) < t && apart(p.b, e.a) < t)); };
  // (the face at the start of the path is the profile itself: it has every one of its edges)
  const cap = items.findIndex((it) => ends.edges.every((e) => it.some((p) => same(p, e))));
  if (cap < 0) return [];
  const roles = [];
  const beyond = new Set(); // the edges the walk goes on across: the end cap is the face all of whose edges are among them
  ends.edges.forEach((e, i) => {
    const id = sides[circle ? 0 : i];
    if (!id) return;
    let edge = null;
    let at = items.findIndex((it, j) => j !== cap && (edge = it.find((p) => same(p, e))));
    for (let n = 0; at >= 0 && n < pieces; n++) {
      // a point of the face: of a flat one, halfway between its two long edges (the middle of a flat band that bends is not on it)
      const long = faces[at].geomType === "PLANE" ? items[at].filter((q) => q.h !== edge.h && [q.a, q.b].some((v) => apart(v, edge.a) < t || apart(v, edge.b) < t)) : [];
      const s = long.length === 2 ? null : faces[at].pointOnSurface(0.5, 0.5);
      roles.push({ role: n ? `side:${id}:${n}` : `side:${id}`, kind: "at", p: s ? [s.x, s.y, s.z] : [0, 1, 2].map((k) => (long[0].mid[k] + long[1].mid[k]) / 2), alsoRank: true });
      // on to the next piece: across the edge of this face that shares no end with the one it was come to by
      const far = items[at].filter((q) => q.h !== edge.h && [q.a, q.b].every((v) => apart(v, edge.a) > t && apart(v, edge.b) > t));
      if (far.length !== 1) break;
      edge = far[0];
      beyond.add(edge.h);
      at = items.findIndex((it, j) => j !== at && j !== cap && it.some((q) => q.h === edge.h));
    }
  });
  const last = items.map((it, j) => j).filter((j) => j !== cap && faces[j].geomType === "PLANE" && items[j].every((q) => beyond.has(q.h)));
  if (last.length === 1) { const f = faces[last[0]], q = f.normalAt(), [lo, hi] = f.boundingBox.bounds, p = f.pointOnSurface(0.5, 0.5); const l = Math.hypot(q.x, q.y, q.z) || 1; roles.push({ role: "end", n: [q.x / l, q.y / l, q.z / l], c: [p.x, p.y, p.z], way: true, span: { lo: [...lo], hi: [...hi] } }); }
  return roles;
}

/** The roles of a sweep's flat faces that the sketch alone gives (`in_618`): the profile's own plane is `start`; the cap at the other end is the flat face standing across the path's last direction `t`, nearest the path's end `end` (a `dir` role). The sides depend on the path: a straight one names them here, any other from the swept solid (`sweptRoles`). */
export function endTangent(seg) {
  if (!seg.m) return [seg.b[0] - seg.a[0], seg.b[1] - seg.a[1], seg.b[2] - seg.a[2]];
  const k = circleOf(seg.a, seg.m, seg.b);
  if (!k) return [seg.b[0] - seg.a[0], seg.b[1] - seg.a[1], seg.b[2] - seg.a[2]];
  const u = [seg.m[0] - seg.a[0], seg.m[1] - seg.a[1], seg.m[2] - seg.a[2]], v = [seg.b[0] - seg.m[0], seg.b[1] - seg.m[1], seg.b[2] - seg.m[2]];
  const N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const r = [seg.b[0] - k.o[0], seg.b[1] - k.o[1], seg.b[2] - k.o[2]];
  const t = [N[1] * r[2] - N[2] * r[1], N[2] * r[0] - N[0] * r[2], N[0] * r[1] - N[1] * r[0]];
  return dot(t, v) < 0 ? t.map((x) => -x) : t; // (the way the path is going at its end)
}
export function sweepRoles(ends, t, end, caps, sides, straight) {
  const roles = [];
  if (!ends || !caps) return roles;
  const p = sectionPlane(ends.edges);
  if (p) roles.push({ role: "start", n: p.n, c: p.c });
  const l = Math.hypot(...t);
  if (l > 1e-9 && straight && p) roles.push({ role: "end", n: p.n, c: p.c.map((v, k) => v + t[k]) });
  // a path of one straight line carries each straight side of the profile along it, as an extrusion does: the same roles (`side:<id>`)
  if (straight && sides && l > 1e-9) roles.push(...figureRoles({ dir: t, edges: ends.edges }, straight, sides, false));
  return roles;
}

/**
 * How much the sides of a swept body crease where the path's curvature changes (`in_655`): a profile that is not square to the path is carried rigidly, so each of its corners goes along a curve whose direction jumps where the
 * path's curvature does (a line into an arc, two arcs of different radius, an S bend). The jump in direction is the change of curvature times how far the corner stands off the path along the path's direction (its lever),
 * about (change of curvature) x (lever). `segs` are the path's lines and arcs (`a`, `b`, and `m` for an arc), `points` the profile's points and `a0` where the path starts on it. Returns `{ deg, tilt }` (the crease in degrees
 * at the worst joint and the angle by which the profile is off square to the path's start), or null for a path that is not flat (the curvature has no one sign), one segment, or a profile that is square to it.
 */
export function creaseOf(segs, points, a0) {
  if (!segs || segs.length < 2) return null;
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
  const info = segs.map((s) => {
    if (!s.m) { const t = unit([s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]]); return t ? { t0: t, kappa: 0, n: null } : null; }
    const k = circleOf(s.a, s.m, s.b);
    if (!k || k.r < 1e-9) return null;
    const u = [s.m[0] - s.a[0], s.m[1] - s.a[1], s.m[2] - s.a[2]], v = [s.b[0] - s.m[0], s.b[1] - s.m[1], s.b[2] - s.m[2]];
    const n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    if (!n) return null;
    const r = [s.a[0] - k.o[0], s.a[1] - k.o[1], s.a[2] - k.o[2]];
    const t0 = unit([n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]]); // (counter-clockwise about n, the way the arc goes)
    return t0 ? { t0, kappa: 1 / k.r, n } : null;
  });
  if (info.some((x) => !x)) return null;
  // a flat path: every arc's plane has the same normal, up to its sign; the curvature is signed by it
  const ref = info.find((x) => x.n)?.n;
  if (!ref) return null;
  for (const x of info) if (x.n && Math.abs(Math.abs(dot(x.n, ref)) - 1) > 1e-3) return null;
  const kap = info.map((x) => (x.n ? x.kappa * Math.sign(dot(x.n, ref)) : 0));
  let dk = 0;
  for (let i = 1; i < kap.length; i++) dk = Math.max(dk, Math.abs(kap[i] - kap[i - 1]));
  const T0 = info[0].t0;
  let lever = 0;
  for (const p of points) lever = Math.max(lever, Math.abs(dot([p[0] - a0[0], p[1] - a0[1], p[2] - a0[2]], T0)));
  const deg = (dk * lever * 180) / Math.PI;
  return deg > 0 ? { deg, T0 } : null;
}

/**
 * Where the names given by place and the kernel's own record of what each face became disagree (`q_kernel_history_names`): said into `globalThis.lineageReport`, only when `LINEAGE_REPORT` is set. A face the record
 * says came from exactly one named face, that is given another name than that face's (or one it answers to), is a disagreement.
 */
function reportLineage(prev, faces, given, alsoOf, opId) {
  const was = prev?.byHash;
  if (!was) return;
  const report = (globalThis.lineageReport ??= { checked: 0, agreed: 0, differed: [] });
  const oldNames = new Set(was.values());
  const children = new Map(); // an old name -> the faces the record says came from it
  faces.forEach((f, i) => {
    const h = f.face?.hashCode;
    if (h === undefined) return;
    const parents = [...new Set([...(was.has(h) ? [h] : []), ...(lineageOf(h) ?? []).filter((x) => was.has(x))])];
    const names = [...new Set(parents.map((x) => was.get(x)))];
    if (names.length === 1) children.set(names[0], [...(children.get(names[0]) ?? []), i]);
  });
  for (const [name, kids] of children) {
    report.checked++;
    const has = (i) => given[i] === name || (alsoOf.get(given[i]) ?? []).includes(name);
    if (kids.some(has)) { report.agreed++; continue; } // (a face cut in two: one piece keeps the name, as it should)
    // nobody has the name the record says survives: lost, or given to a face that did not come from it
    report.differed.push({ op: opId, record: name, matched: kids.map((i) => given[i]).join(" "), wrong: kids.some((i) => oldNames.has(given[i])) });
  }
}
