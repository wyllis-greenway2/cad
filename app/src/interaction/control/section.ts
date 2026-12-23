// The cross section (`in_392`, `in_394`): a view of the model cut by one plane, nothing is cut. It begins at once, a plane through the middle of the part across the axis the view looks along, with the half nearer the
// camera not drawn so the inside shows; chips on the plane swap which axis it is across, which half is cut away, and whether its handles move it (arrows along x, y, z) or turn it (rings about x, y, z).
// Pure state changes on the app state; the picture (the clipping, the solid cut face with its hatching) is the view's.
import type { Vec3 } from "../../math/vec.ts";
import { add, sub, scale, dot, cross, normalize, centroid } from "../../math/vec.ts";
import { about, aboutDir } from "../../math/rotation.ts";
import type { Command } from "../../operation/commands.ts";
import type { Scene } from "../../operation/scene.ts";
import { lookup } from "../../operation/scene.ts";
import { segmentOf, circleOf, normalOfPlane } from "../../operation/part.ts";
import { partIndex } from "../../operation/partindex.ts";
import type { Ref } from "../../shared/ref.ts";
import { drawnRef } from "../../shared/ref.ts";
import { nextId } from "../../operation/scene.ts";
import { basis, position } from "../camera.ts";
import { scene as sceneOf, selection as selectionOf, run } from "../session.ts";
import type { AppState } from "./state.ts";
import { animateTo, planeView } from "./state.ts";
import type { Plane } from "../../operation/part.ts";
import { surfaceAxes, valueOf, axisVec } from "../operations.ts";
import { selectedBodies } from "./bodies.ts";

const AXES: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** The cross section plane `ref` stands clear of every body: all of the box's corners on one side of it. */
export function sectionPastModel(sc: Scene, ref: Ref): boolean {
  const p = sc.parts[ref], b = modelBox(sc);
  if (p?.kind !== "plane" || !p.section || p.extent === undefined || !b) return false;
  const n = normalize(cross(p.u, p.v)), mid = add(p.at, scale(add(p.u, p.v), p.extent / 2)) as Vec3;
  const sides = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => dot(sub([k & 1 ? b.hi[0] : b.lo[0], k & 2 ? b.hi[1] : b.lo[1], k & 4 ? b.hi[2] : b.lo[2]] as Vec3, mid), n));
  return sides.every((d) => d > 1e-6) || sides.every((d) => d < -1e-6);
}

/** The box that holds every body of the scene, or null with no body. */
function modelBox(sc: Scene, only?: readonly Ref[]): { lo: Vec3; hi: Vec3 } | null {
  const bodies = partIndex(sc).bodies.filter((p) => p.bbox && (!only || only.includes(p.ref))); // (`only`: the bodies chosen, the box of those alone, `in_2816`)
  if (!bodies.length) return null;
  const mins = bodies.map((b) => (b as { bbox: { min: Vec3 } }).bbox.min);
  const maxs = bodies.map((b) => (b as { bbox: { max: Vec3 } }).bbox.max);
  return { lo: [0, 1, 2].map((i) => Math.min(...mins.map((m) => m[i]!))) as unknown as Vec3, hi: [0, 1, 2].map((i) => Math.max(...maxs.map((m) => m[i]!))) as unknown as Vec3 };
}

/** The names (`Body.id`) of the bodies `refs`, the ones a cross section is to cut (`in_2816`). */
const bodyNames = (sc: Scene, refs: readonly Ref[]): string[] => refs.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "body" && p.id ? [p.id] : []; });

/** The axis (0, 1, 2) the plane is across, when its normal is along one; else null (it has been turned). */
function sectionAxis(n: Vec3): 0 | 1 | 2 | null {
  const k = [0, 1, 2].find((i) => Math.abs(Math.abs(n[i]!) - 1) < 1e-6);
  return k === undefined ? null : (k as 0 | 1 | 2);
}

/** A cross section plane as a part (`in_396`): its `at` is a corner of a square of side `extent`, `u` and `v` across it; this is the same plane from its middle and its normal (the half the normal points to is cut away). */
function planeFrom(centre: Vec3, n: Vec3, extent: number): { at: Vec3; u: Vec3; v: Vec3 } {
  const nn = normalize(n);
  const u = normalize(cross(Math.abs(nn[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], nn));
  const v = cross(nn, u);
  return { at: sub(centre, scale(add(u, v), extent / 2)) as Vec3, u, v };
}

/** The cross section that is on (`in_396`): the plane part that is selected, with where its middle is, its normal and the sizes the handles work with; while its handles are dragged, the place the drag has taken it to. Null when no such plane is selected: it is then only a plane inserted in the part. */
/** How far the plane `ref` is being taken along an axis of its mover by a drag or a number, live, before the step is made (`in_2186`); null when it is not. */
const shiftOf = (s: AppState, ref: Ref): Vec3 | null => (s.op && s.op.kind === "move" && s.op.target === "sheet" && s.op.parts[0] === ref ? (scale(axisVec(s.op), valueOf(s.op) ?? 0) as Vec3) : null);
/** A direction of the plane `ref` (its normal, its u or its v) as a turn of its mover is taking it (about the axis of the ring, live, before the step is made); the direction itself when it is not being turned. */
const turnedNormal = (s: AppState, ref: Ref, n: Vec3): Vec3 => {
  const o = s.op;
  if (!o || o.kind !== "rotate" || o.target !== "sheet" || o.parts[0] !== ref) return n;
  const m = aboutDir(axisVec(o), valueOf(o) ?? 0);
  return [m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[3] * n[0] + m[4] * n[1] + m[5] * n[2], m[6] * n[0] + m[7] * n[1] + m[8] * n[2]];
};
/**
 * A cross section plane as it is now: its middle, the normal, the side of its square and the two directions across the square (`u`, `v`: the stored ones, shifted and turned live with a drag of its handles, exactly
 * as the step will store them). The square is drawn, picked and sketched on from these, never made afresh from the normal alone (after review of `in_2704`).
 */
export interface SectionLive { ref: Ref; centre: Vec3; n: Vec3; extent: number; u: Vec3; v: Vec3; /** the bodies it cuts, by name (`Plane.bodies`, `in_2816`); absent: every body */ bodies?: string[] }
export function sectionNow(s: AppState): SectionLive | null {
  const sc = sceneOf(s.session);
  const ref = selectionOf(s.session).find((r) => { const p = sc.parts[r]; return p?.kind === "plane" && !!p.section; });
  const p = ref ? sc.parts[ref] : undefined;
  if (!ref || p?.kind !== "plane" || !p.section || p.extent === undefined) return null;
  const by = shiftOf(s, ref), c = add(p.at, scale(add(p.u, p.v), p.extent / 2)) as Vec3;
  return { ref, centre: by ? (add(c, by) as Vec3) : c, n: turnedNormal(s, ref, normalize(cross(p.u, p.v))), extent: p.extent, u: turnedNormal(s, ref, p.u), v: turnedNormal(s, ref, p.v) };
}


/** Every sheet that is cutting the view (`in_416`, `in_459`: any number at once): its middle, and the normal that points to the half cut away (the place a drag has taken it to while its handles are dragged). */
export function cutsNow(s: AppState): SectionLive[] {
  const sc = sceneOf(s.session);
  const temp = sketchCut(s);
  return [...(temp ? [temp] : []), ...partIndex(sc).sections.flatMap((p) => {
    if (!p.cut || p.extent === undefined) return [];
    const by = shiftOf(s, p.ref), c = add(p.at, scale(add(p.u, p.v), p.extent / 2)) as Vec3;
    const n = turnedNormal(s, p.ref, normalize(cross(p.u, p.v)));
    return [{ ref: p.ref, centre: by ? (add(c, by) as Vec3) : c, n: p.flip ? (scale(n, -1) as Vec3) : n, extent: p.extent, u: turnedNormal(s, p.ref, p.u), v: turnedNormal(s, p.ref, p.v), ...(p.bodies?.length ? { bodies: [...p.bodies] } : {}) }];
  })];
}

/**
 * The plane of the cut the view is cut by, as a surface a right click can be on (`in_2218`): the surface being sketched on while its cut is on, else the cut face (`cap`) of a sheet that is cutting. Where the pointer is over
 * nothing of the body (a hollow of the cut, the empty space past the part), the cut is what is there: what shows through is behind it. Null when no cut gives a plane.
 */
export function cutSurfaceRef(s: AppState): Ref | null {
  if (s.sketchOn && !s.sketchOn.off) return s.sketchOn.ref;
  const sheets = cutsNow(s).filter((c) => c.ref !== ("sketch:cut" as Ref));
  if (!sheets.length) return null;
  const sc = sceneOf(s.session);
  for (const c of sheets) {
    const cap = Object.values(sc.parts).find((p) => p.kind === "plane" && !!p.cap && Math.abs(dot(normalOfPlane(p), c.n)) > 0.999 && Math.abs(dot(sub(p.at, c.centre), c.n)) < 1e-3);
    if (cap) return cap.ref;
  }
  return null;
}

const SKETCHING = new Set(["rect", "circle", "polygon", "line", "arc", "spline"]);
/** The plane a sketch tool is on: the plane it has, else the surface selected (a face, or a plane). */
export function planeOfTool(s: AppState): Ref | null {
  const t = s.tool;
  if (!t || !SKETCHING.has(t.kind)) return null;
  const sc = sceneOf(s.session);
  return t.plane ?? selectionOf(s.session).find((r) => { const q = sc.parts[r]; return q?.kind === "plane" && !q.section && !q.cap; }) ?? null;
}
/**
 * The cut along a plane, for sketching on it (`in_1351`, `in_1375`): the plane or face, and the middle of it and the way it looks out (the half it looks out to is cut away: a face of the body outward; any other plane,
 * a world plane or a sheet, towards the camera, so the cut is seen from where the view is). Null for a sheet that cuts already, a cut's own cap, or a round face, which has no plane to cut along.
 */
export function planeCutOf(s: AppState, ref: Ref | null, world = true): { ref: Ref; centre: Vec3; n: Vec3; known: Ref[] } | null {
  if (!ref) return null;
  const sc = sceneOf(s.session);
  const p = sc.parts[ref];
  if (!p || p.kind !== "plane" || p.section || p.cap || (!world && p.origin === "world")) return null; // (a sketch tool begun with a world plane selected draws on whatever is clicked: it does not cut by that plane; only going normal to the plane does)
  if (p.origin === "body") {
    const m = p.mesh;
    const ax = surfaceAxes(sc, p);
    if (!m || m.length < 9 || !ax) return null;
    let [x, y, z, k] = [0, 0, 0, 0];
    for (let i = 0; i + 2 < m.length; i += 3) { x += m[i]!; y += m[i + 1]!; z += m[i + 2]!; k++; }
    return { ref, centre: [x / k, y / k, z / k], n: ax[2], known: facesNow(sc) };
  }
  const n = normalize(cross(p.u, p.v));
  if (p.onBody) return { ref, centre: p.at, n, known: facesNow(sc) };
  const toCamera = dot(sub(position(s.cam), p.at), n) >= 0 ? 1 : -1; // (a plane that is no face: the half the camera is on)
  return { ref, centre: p.at, n: toCamera > 0 ? n : (scale(n, -1) as Vec3), known: facesNow(sc) };
}
/** The faces of the bodies as they are now (flat or round, not a cut's cap): what a sketch's cut is of. */
const facesNow = (sc: Scene): Ref[] => Object.values(sc.parts).filter((p) => p.kind === "plane" && p.origin === "body" && !p.cap && !p.section).map((p) => p.ref);
/** The faces made since sketch mode began: they are not cut (`in_1385`), and with none known (a state kept from before) nothing is left out. */
export function newFaces(s: AppState): Ref[] {
  const on = s.sketchOn;
  if (!on || on.off || !on.known || on.edit) return []; // (a sketch opened again to be edited makes no new face: changing its figure, a diameter, re-makes the faces of the step it feeds under new names (a round face's name holds its radius), the same body reshaped, which stays cut)
  const known = new Set(on.known);
  return Object.values(sceneOf(s.session).parts).filter((p) => p.kind === "plane" && p.origin === "body" && !p.cap && !p.section && !known.has(p.ref)).map((p) => p.ref);
}
/**
 * The one way the view goes normal to a surface (`in_1378`): the camera turns straight to it (`alternate`: pressed again, the back) and the view is cut along it, unless the cut was switched off with the
 * bar's icon (that choice is kept from one surface to the next). Double click, the Look action, N and a sketch tool begun on a surface all come here; X, Y, Z are views of the world and leave sketch mode.
 */
export function turnToPlane(s: AppState, pl: Plane, alternate: boolean, now: number): AppState {
  const turned = animateTo(s, planeView(s.cam, pl, alternate), now);
  const on = planeCutOf(s, pl.ref);
  const open = s.sketchOn, keep = open && open.ref === on?.ref ? { ...(open.edit ? { edit: open.edit } : {}), ...(open.pending !== undefined ? { pending: open.pending } : {}) } : {}; // (the view turned square to the plane of the sketch that is open stays that sketch: it was made a new one with no name, so its own figures were dashed and had no bubbles, `in_2902`)
  return on ? { ...turned, sketchOn: !s.sketchOn || s.sketchOn.off ? { ...on, ...keep, off: true } : { ...on, ...keep } } : turned; // (not cut unless the cut icon was turned on, which is kept from one surface to the next; `in_2143`)
}
/** The cut made for the surface being sketched on (`in_1351`): it stays until Exit sketch is pressed (`in_1375`). It is no part of the model. */
function sketchCut(s: AppState): SectionLive | null {
  if (!s.sketchOn || s.sketchOn.off) return null;
  // an Offset plane being pulled: the cut goes with the plane, live (`in_2179`)
  const dist = s.op?.kind === "offsetplane" ? valueOf(s.op) : null;
  const by = s.op?.kind === "offsetplane" && s.op.normal && dist ? scale(normalize(s.op.normal), dist) : null;
  const g = planeFrom(s.sketchOn.centre, s.sketchOn.n, 60); // (no stored square: it is no part, its square is made from its normal)
  return { ref: "sketch:cut" as Ref, centre: by ? (add(s.sketchOn.centre, by) as Vec3) : s.sketchOn.centre, n: s.sketchOn.n, extent: 60, u: g.u, v: g.v };
}

/** A click on a sheet: it is selected, as a face is (its icon goes through its modes, `in_459`; the click no longer switches its cut, `in_416`). */
export function doSectionClick(s: AppState, ref: Ref): AppState {
  const p = sceneOf(s.session).parts[ref];
  if (p?.kind !== "plane" || !p.section) return s;
  return select({ ...s, menu: null, session: { ...s.session, message: null } }, [ref]);
}

const select = (s: AppState, refs: Ref[]): AppState => ({ ...s, session: { ...s.session, click: { ...s.session.click, selection: refs } } });

/** A new sheet (`in_459`): a plane through the middle of the part across the axis the camera looks along, or lying on the flat surface selected; cutting (a cross section) or not. */
export function doPlaneNew(s: AppState, cutting: boolean): AppState {
  const sc = sceneOf(s.session);
  const chosen = selectedBodies(sc, selectionOf(s.session)); // (a body chosen: the plane stands at the middle of that body, not of all of them, `in_2816`)
  const names = bodyNames(sc, chosen);
  const b = (chosen.length ? modelBox(sc, chosen) : null) ?? modelBox(sc);
  if (!b) return { ...s, menu: null, session: { ...s.session, message: "make a body first: there is nothing to slice" } };
  let centre = scale(add(b.lo, b.hi), 0.5) as Vec3;
  const f = basis(s.cam).forward;
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(f[i]!) > Math.abs(f[m]!) ? i : m), 0);
  const toward = dot(AXES[k]!, sub(position(s.cam), centre)) >= 0 ? 1 : -1; // (the normal points at the camera: that half is the one cut away)
  let normal = scale(AXES[k]!, toward) as Vec3;
  // a flat surface selected: the plane lies on it, facing out of it (`in_419`), so moving it in cuts a slice off that side
  const picked = selectionOf(s.session).length === 1 ? sc.parts[selectionOf(s.session)[0]!] : undefined;
  const axes = surfaceAxes(sc, picked);
  const surface = picked?.kind === "face" && picked.plane ? sc.parts[picked.plane] : picked;
  if (axes && surface?.kind === "plane") {
    normal = axes[2];
    const m = surface.mesh;
    centre = m && m.length >= 9 ? (centroid(Array.from({ length: Math.floor(m.length / 3) }, (_, i) => [m[3 * i]!, m[3 * i + 1]!, m[3 * i + 2]!] as Vec3)) as Vec3) : (sub(centre, scale(normal, dot(normal, sub(centre, surface.at)))) as Vec3);
  }
  const extent = Math.max(...[0, 1, 2].map((i) => b.hi[i]! - b.lo[i]!)) * 1.5 || 30;
  const ref = drawnRef(nextId(sc, "p"));
  const g = planeFrom(centre, normal, extent);
  const session = run(s.session, { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: true, section: true, cut: cutting, extent, ...(names.length && modelBox(sc, chosen) ? { bodies: names } : {}), ...g } }); // (it cuts the bodies that were chosen and no other, `in_2816`; none chosen: every body, as before)
  // (no message: the bottom bar's words for the plane chosen, with "Stop cutting" / "Cut the view", show at once. A message here took the bar's place and covered the very button it pointed to, `in_2689`,
  // `onshape-section-no-off-switch`, `f360-section-no-way-off`)
  return select({ ...s, menu: null, session: { ...session, message: null } }, [ref]);
}

/**
 * The square of the plane `p` taken to a new middle and normal by the shortest turn (`in_2704`): its own u and v turned from the old normal to the new one (not made afresh from the normal alone), so a plane that
 * keeps its normal only shifts, and what is tied to the plane (a sketch drawn on it, `sketchPlaneOnSection`) turns the short way with it and never spins in the plane for a move.
 */
function frameTaken(p: { u: Vec3; v: Vec3 }, centre: Vec3, n: Vec3, extent: number): { at: Vec3; u: Vec3; v: Vec3 } {
  const [n0, n1] = [normalize(cross(p.u, p.v)), normalize(n)];
  const c = Math.max(-1, Math.min(1, dot(n0, n1)));
  let [u, v] = [p.u, p.v];
  if (c < 1 - 1e-12) {
    const m = aboutDir(c < -1 + 1e-9 ? p.u : normalize(cross(n0, n1)), (Math.acos(c) * 180) / Math.PI); // (turned right round: about its own u)
    const turn = (q: Vec3): Vec3 => [m[0] * q[0] + m[1] * q[1] + m[2] * q[2], m[3] * q[0] + m[4] * q[1] + m[5] * q[2], m[6] * q[0] + m[7] * q[1] + m[8] * q[2]];
    u = normalize(sub(turn(u), scale(n1, dot(turn(u), n1)))); // (square to the new normal exactly, so many turns one after another do not drift)
    v = cross(n1, u);
  }
  return { at: sub(centre, scale(add(u, v), extent / 2)) as Vec3, u, v };
}

/** The plane put at a new middle and normal: one step. */
export function placeSection(s: AppState, centre: Vec3, n: Vec3): AppState {
  const now = sectionNow(s);
  const p = now ? sceneOf(s.session).parts[now.ref] : undefined;
  if (!now || p?.kind !== "plane") return s;
  const g = frameTaken(p, centre, n, now.extent);
  return { ...s, session: run(s.session, { type: "placePlane", ref: now.ref, ...g }) };
}

/**
 * The plane a sketch on a cross section plane is drawn on (`in_2704`: "you can sketch on them after clicking to select them"): a plane of its own, lying on the section plane with its `at` at the middle of the
 * square, that names the section plane it was made from (`Plane.from`, the tie an offset of a plane has to its plane, `in_2212`). The one that is there already is used again, so a plane has one sketch plane
 * however often it is sketched on; one that was since moved off the section plane by itself is no longer on it, and a new one is made. `command` is null when nothing has to be made.
 */
export function sketchPlaneOnSection(sc: Scene, ref: Ref): { plane: Ref; command: Command | null } | null {
  const p = sc.parts[ref];
  if (p?.kind !== "plane" || !p.section || p.extent === undefined) return null;
  const n = normalize(cross(p.u, p.v)), mid = add(p.at, scale(add(p.u, p.v), p.extent / 2)) as Vec3;
  const there = Object.values(sc.parts).find((q) => q.kind === "plane" && q.origin === "drawn" && !q.section && q.from === ref && Math.abs(dot(normalize(cross(q.u, q.v)), n)) > 1 - 1e-9 && Math.abs(dot(sub(q.at, mid), n)) < 1e-6);
  if (there) return { plane: there.ref, command: null };
  const made = drawnRef(nextId(sc, "p"));
  return { plane: made, command: { type: "addPart", part: { ref: made, kind: "plane", origin: "drawn", plane: null, movable: true, at: mid, u: p.u, v: p.v, from: ref } } };
}
/** The cross section plane a sketch is to be begun on: the one thing selected, or with nothing selected the thing the right click was on. */
export function sectionToSketchOn(s: AppState): Ref | null {
  const sc = sceneOf(s.session), sel = selectionOf(s.session);
  const r = sel.length === 1 ? sel[0]! : !sel.length && !s.sketchOn ? s.menu?.over ?? null : null;
  const p = r ? sc.parts[r] : undefined;
  return r && p?.kind === "plane" && !!p.section && p.extent !== undefined ? r : null;
}
/**
 * A sketch is about to begin with a cross section plane chosen: the plane the sketch is drawn on is made (or found) and is what is selected, so everything after it meets an ordinary plane, as after an Offset
 * plane is accepted. Null when no cross section plane is chosen. The section plane goes on cutting or not as it was set.
 */
export function onSectionSketchPlane(s: AppState): AppState | null {
  const ref = sectionToSketchOn(s);
  const got = ref ? sketchPlaneOnSection(sceneOf(s.session), ref) : null;
  if (!got) return null;
  const session = got.command ? run({ ...s.session, click: { ...s.session.click, selection: [] } }, got.command) : s.session;
  if (!(got.plane in sceneOf(session).parts)) return null;
  return { ...s, session: { ...session, click: { ...session.click, selection: [got.plane] }, message: null }, menu: s.menu ? { ...s.menu, plane: got.plane } : s.menu };
}

/** The corners of the square with its middle at `centre`, side `extent`, across `u` and `v`: the square of a cross section plane as it is stored (and as a drag is taking it), the one a click finds and a sketch on it lies square to. */
export function squareOf(centre: Vec3, u: Vec3, v: Vec3, extent: number): Vec3[] {
  const at = sub(centre, scale(add(u, v), extent / 2)) as Vec3;
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, k]) => add(add(at, scale(u, a! * extent)), scale(v, k! * extent)) as Vec3);
}
/** The corners of the square of a plane at `centre` with normal `n` and side `extent`, for a plane that has no square of its own (the mirror's guide): made from the normal alone. */
export function sectionQuad(centre: Vec3, n: Vec3, extent: number): Vec3[] {
  const g = planeFrom(centre, n, extent);
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, k]) => add(add(g.at, scale(g.u, a! * extent)), scale(g.v, k! * extent)) as Vec3);
}

/** What a click on the part under the pointer does to the plane while its sphere is selected (`in_1129`, as the mover's sphere goes where a click says): a corner or the centre of a circle is where the middle goes; a straight edge, its middle, and the plane stands across it; a flat face of a body, the place clicked
 * on it, the plane lying on it (facing out, so moving it in slices that side off); anything else curved, the place clicked. `hit` is where the click lands on a surface, when it lands on one. */
export function sheetPlaceAt(sc: Scene, ref: Ref, hit: Vec3 | null, centre: Vec3, n: Vec3): { centre: Vec3; n: Vec3 } | null {
  const p = sc.parts[ref];
  if (!p) return null;
  const get = lookup(sc);
  if (p.kind === "corner") return { centre: p.at, n };
  if (p.kind === "circle") { const c = circleOf(get, p.ref); return c ? { centre: c.center, n } : null; }
  if (p.kind === "line") {
    const sg = segmentOf(get, p.ref);
    if (!sg) return null;
    const mid: Vec3 = [(sg[0][0] + sg[1][0]) / 2, (sg[0][1] + sg[1][1]) / 2, (sg[0][2] + sg[1][2]) / 2];
    return p.circle || p.mid ? { centre: mid, n } : { centre: mid, n: normalize(sub(sg[1], sg[0])) };
  }
  if (p.kind === "plane" && p.origin === "body") {
    const axes = surfaceAxes(sc, p);
    const at = hit ?? centre;
    return axes ? { centre: at, n: axes[2] } : { centre: at, n };
  }
  return null;
}

/**
 * A click on an arrow of the plane's orb (`in_2179`): the plane lies across that arrow (its normal is the arrow's, the half the arrow points to is cut away); the next click on the same arrow turns the cut round, so the other half is cut away.
 * A plane whose cutting is switched off stays off (`in_2704`: the cutting is turned on and off by its own button, and by nothing else): the click only lays it across the arrow.
 */
export function doSectionArrow(s: AppState, k: 0 | 1 | 2): AppState {
  const now = sectionNow(s);
  const p = now ? sceneOf(s.session).parts[now.ref] : undefined;
  if (!now || p?.kind !== "plane") return s;
  const along = sectionAxis(now.n) === k;
  const flip = along && !!p.cut ? !p.flip : false; // (already across this axis and cutting: the other half; else the half the arrow points to)
  const g = frameTaken(p, now.centre, along ? now.n : (AXES[k] as Vec3), now.extent); // (turned the short way from where it is, so a sketch on it goes with it, `in_2704`)
  if (!p.cut) {
    if (along) return { ...s, session: { ...s.session, message: "the plane lies across this arrow but is not cutting: use Cut the view below" } };
    const moved = run(s.session, { type: "placePlane", ref: now.ref, ...g, flip });
    return { ...s, session: { ...moved, message: "the plane lies across this arrow but is not cutting: use Cut the view below" } };
  }
  const session = run(s.session, { type: "placePlane", ref: now.ref, ...g, flip });
  return { ...s, session: { ...session, message: flip ? "the other half is cut away (click the arrow again to turn it back)" : "the plane lies across this arrow, the half it points to is cut away (click it again to turn the cut round)" } };
}
