// The helper handles (`in_117`): Move shows X Y Z arrows you drag; Fillet / chamfer shows a double arrow on the edge (drag one way for a fillet, the other for a chamfer of that
// size); Rotate shows curved arrows round X Y Z at a centre you can move to the point you want to turn about. Pure geometry: where the handles are, which one is under the
// pointer, and what a drag of one means. The view draws them; the controller applies the drag.
import { currentCorners } from "./reshape.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, scale, sub, dot, cross, normalize, centroid } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { normalOfPlane } from "../operation/part.ts";
import type { Op } from "./operations.ts";
import { sectionsOf, valueOf } from "./operations.ts";
import { typedLength } from "../shared/units.ts";
import { patternValues, patternCentre } from "./pattern.ts";
import type { Camera } from "./camera.ts";
import { basis, reachAt } from "./camera.ts";
import { settings } from "../shared/settings.ts";
import { jointOfBody } from "./mate.ts";
import { axisOf, revolveCentre } from "./revolve.ts";
import { mirrorCentre } from "./mirror.ts";

/** THREE KINDS OF HANDLE (`in_593`, `dec_ui_unification`): an arrow (pulled along a line), a ring (turned about an axis) and an orb (moved about). What used to be a double arrow is an arrow with `both`, and a scale handle an arrow with `ratio`. */
export type HandleKind = "arrow" | "ring" | "orb" | "pane";
export interface Handle {
  id: string;
  kind: HandleKind;
  axis: 0 | 1 | 2 | null;
  /** an arrow: [from, to]; a ring: the points round it (closed); an orb: [at] */
  points: Vec3[];
  /** an arrow pulled either way, from its middle, with a head at each end (a push / pull, a fillet's size) */
  both?: true;
  /** an arrow whose value is a factor, taken from its start: how many times as far along it the pointer is as where it was taken hold of (scale) */
  ratio?: true;
  /** a turning ring: the axis it turns about */
  dir?: Vec3;
  /** a turning ring: which of its points carries the arrowhead */
  head?: number;
  /** a pane (`in_1181`): the two axes of the plane it moves in, and (in `dir`) the way that plane faces; its four corners are `points` */
  plane?: [0 | 1 | 2, 0 | 1 | 2];
}
/** (a pane, `in_1129`: a little square beside the junction of the mover, across the axis `axis`; a click on it puts the cross section plane there; its `points` are its four corners) */
export interface Gizmo { handles: Handle[]; centre: Vec3 }

/** A point that lies on the handle itself (its middle: an arrow's, the point half way round a ring): a finger that cannot reach a small handle drags a proxy that starts from here (`in_284`). */
export const handleMiddle = (h: Handle): Vec3 => h.points.length === 2 ? [(h.points[0]![0] + h.points[1]![0]) / 2, (h.points[0]![1] + h.points[1]![1]) / 2, (h.points[0]![2] + h.points[1]![2]) / 2] : h.points[h.points.length >> 1]!;

/** Where a finger's pad stands on a handle (`in_2808`, `in_2809`): an arrow's tip (the end of its last segment), a ring's arrowhead. */
export const handleTip = (h: Handle): Vec3 => h.kind === "ring" ? h.points[Math.min(h.head ?? 0, h.points.length - 1)]! : h.points[h.points.length - 1]!;

export const hasGizmo = (kind: Op["kind"]): boolean => kind !== "dimension";
const AXES: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const RING = 48;
/** One size for every arrow: a double arrow reaches this far each way from its middle (times the gizmo length), a single arrow is the same overall length. */
const HALF = 0.3;

/** Does this mesh (triangles, x y z for each corner) have a corner at `p`? */
function hasCorner(m: readonly number[], p: Vec3): boolean {
  for (let i = 0; i + 2 < m.length; i += 3) if (Math.abs(m[i]! - p[0]) < 2e-3 && Math.abs(m[i + 1]! - p[1]) < 2e-3 && Math.abs(m[i + 2]! - p[2]) < 2e-3) return true;
  return false;
}

/** The direction that is "out" of an edge of the body: the two faces that meet there, added. Dragging along it makes a fillet, against it a chamfer. */
export function edgeDirection(scene: Scene, a: Vec3, b: Vec3, radial?: Vec3): Vec3 {
  const normals: Vec3[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || p.curved || p.rounded) continue;
    const n = normalOfPlane(p);
    if (Math.abs(dot(n, sub(a, p.at))) < 1e-3 && Math.abs(dot(n, sub(b, p.at))) < 1e-3 && (!p.mesh || (hasCorner(p.mesh, a) && hasCorner(p.mesh, b)))) normals.push(n); // (in the plane is not enough: the other side of the gear has faces in the same plane, `in_266`)
  }
  if (normals.length < 2 && !radial) {
    // a flat face and a curved one (a tooth's flank and the round bottom between teeth): the curved face's outward normal where it touches the edge, from its triangles (`in_266`: the arrow stood at a made-up angle)
    for (const p of Object.values(scene.parts)) {
      if (normals.length >= 2) break;
      if (p.kind !== "plane" || p.origin !== "body" || !(p.curved || p.rounded) || !p.mesh) continue;
      const m = p.mesh;
      let n: Vec3 = [0, 0, 0];
      for (let i = 0; i + 8 < m.length; i += 9) {
        const t = [0, 3, 6].map((o) => [m[i + o]!, m[i + o + 1]!, m[i + o + 2]!] as Vec3);
        if (!t.some((q) => Math.hypot(...sub(q, a)) < 2e-3) || !t.some((q) => Math.hypot(...sub(q, b)) < 2e-3 || Math.hypot(...sub(q, a)) > 2e-3)) continue;
        n = add(n, cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!)));
      }
      if (Math.hypot(...n) > 1e-9) normals.push(normalize(n));
    }
  }
  if (normals.length >= 2) {
    const d = add(normals[0]!, normals[1]!);
    if (Math.hypot(...d) > 1e-6) return normalize(d);
  }
  // a curved edge (the rim of a post): out of the flat face and out from the middle of the curve
  if (radial) {
    const d = normals.length ? add(normals[0]!, radial) : radial;
    if (Math.hypot(...d) > 1e-6) return normalize(d);
  }
  const along = normalize(sub(b, a));
  const helper: Vec3 = Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  return normalize(cross(along, helper)); // a straight edge between parallel faces: any way across it
}

// ---- the three kinds, made one way (`in_593`) ----
/** An arrow from `from` along the unit `dir`, `len` long (a negative length points the other way). `ratio`: its value is a factor (a scale handle). */
const arrowAlong = (id: string, axis: 0 | 1 | 2 | null, from: Vec3, dir: Vec3, len: number, ratio?: true): Handle => ({ id, kind: "arrow", axis, points: [from, add(from, scale(dir, len))], ...(ratio ? { ratio } : {}) });
/** An arrow through `mid` along `dir`, `half` each way, with a head at each end: pulled out or pushed in. */
const arrowBoth = (id: string, mid: Vec3, dir: Vec3, half: number): Handle => ({ id, kind: "arrow", both: true, axis: null, points: [add(mid, scale(dir, -half)), add(mid, scale(dir, half))] });
/** One arrow along each of three axes, named `prefix:x`, `prefix:y`, `prefix:z`. */
const axisArrows = (prefix: string, ax: readonly Vec3[], from: Vec3, len: number, ratio?: true): Handle[] => ax.map((d, i) => arrowAlong(`${prefix}:${"xyz"[i]}`, i as 0 | 1 | 2, from, d, len, ratio));
/** The three little panes between the arrows (`in_1181`): each a square in the plane of two of the axes, whose drag always moves in that plane (XY, XZ, YZ). `len` is the length of the arrows. */
export const axisPanes = (ax: readonly Vec3[], centre: Vec3, len: number): Handle[] =>
  ([[0, 1], [0, 2], [1, 2]] as const).map(([a, b]) => {
    const [from, to] = [0.25 * len, 0.5 * len];
    const at = (u: number, v: number): Vec3 => add(centre, add(scale(ax[a]!, u), scale(ax[b]!, v)));
    return { id: `pane:${"xyz"[a]}${"xyz"[b]}`, kind: "pane", axis: null, points: [at(from, from), at(to, from), at(to, to), at(from, to)], dir: normalize(cross(ax[a]!, ax[b]!)), plane: [a, b] } as Handle;
  });
/** An orb at a point: drag it to move it about. */
const orbAt = (id: string, at: Vec3): Handle => ({ id, kind: "orb", axis: null, points: [at] });

/**
 * The handles of the mover (`in_416`): arrows along x, y, z for a move, rings about them for a turn, and the sphere at their junction, which is where the mover measures from and turns about. With the sphere selected the
 * arrows that move it (`piv:`) are there in either tool (the move tool's own arrows give way to them, the turn tool's rings stay).
 */
function moverHandles(kind: "move" | "rotate" | "both", centre: Vec3, L: number, sphere: boolean, frame?: readonly [Vec3, Vec3, Vec3]): Gizmo {
  const ax: readonly Vec3[] = frame ?? AXES; // (the mover's own axes when it has been turned, `in_417`)
  const ball = orbAt("pivot", centre);
  const arrows = (id: string): Handle[] => axisArrows(id, ax, centre, 2 * HALF * L);
  // (the mover's turn handles are full circles again (`in_2142`; they were half arcs, `in_2020`, `in_2031`), as the revolve's and a joint's are: each round its own axis)
  const rings = (): Handle[] => ax.map((d, i) => ring(`rot:${"xyz"[i]}`, centre, d, L * 0.8, i as 0 | 1 | 2));
  // with the sphere selected both sets are up and they work on the mover itself: the arrows move it, the rings turn its axes
  // move and turn are two tools, each with its own handles, acting on the object (`in_421`); the cross section plane has both, as it has no tool to be in
  if (sphere) return { centre, handles: [...arrows("piv"), ...rings(), ball] };
  if (kind === "both") return { centre, handles: [...arrows("move"), ...rings(), ball] };
  return { centre, handles: kind === "move" ? [...arrows("move"), ball] : [...rings(), ball] };
}

/** The Move tool's own handles at a point, for what is moved that is no step of the model (the exploded view, `dec_feature_assembly_aids`): the three arrows and the ball. */
/** The handles of the Part cutter's sheet picked: arrows, rings and the ball, as a cross section plane has. */
export const sheetHandles = (centre: Vec3, cam: Camera): Gizmo => moverHandles("both", centre, cam.distance * settings.gizmo.sizeOfView, false);
export const placeHandles = (centre: Vec3, cam: Camera): Gizmo => moverHandles("move", centre, cam.distance * settings.gizmo.sizeOfView, false);

/** A full circle round `axis` through `centre`, so which plane it turns in is plain to see; the arrowhead sits a little way round. */
/** With `middle` (a direction square to the axis): half of the circle, its middle that way and its two ends square to it (`in_2031`). */
function ring(id: string, centre: Vec3, axis: Vec3, R: number, i: 0 | 1 | 2 | null, middle?: Vec3): Handle {
  const u = middle ? normalize(cross(middle, axis)) : normalize(cross(Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], axis));
  const v = middle ? normalize(middle) : cross(axis, u);
  const points: Vec3[] = [];
  const [from, span] = middle ? [0, Math.PI] : [0, Math.PI * 2];
  for (let k = 0; k <= RING; k++) {
    const t = from + (k / RING) * span;
    points.push(add(centre, scale(add(scale(u, Math.cos(t)), scale(v, Math.sin(t))), R)));
  }
  return { id, kind: "ring", axis: i, points, dir: axis, head: middle ? RING - 1 : Math.round(RING / 8) };
}
const cornersOf = (scene: Scene, refs: readonly string[]): Vec3[] => refs.map((r) => scene.parts[r]).filter((p): p is Extract<NonNullable<Scene["parts"][string]>, { kind: "corner" }> => p?.kind === "corner").map((p) => p.at);
/** The box that holds the body's corners, or null with no body. With several bodies the box of the ones selected (`parts`), so the arrows and rings stand in the middle of what is selected, not of everything (`in_291`). */
function bodyBox(scene: Scene, parts: readonly string[] = []): { lo: Vec3; hi: Vec3 } | null {
  const mine = parts.map((r) => scene.parts[r]).filter((q): q is Extract<NonNullable<Scene["parts"][string]>, { kind: "body" }> => q?.kind === "body" && !!q.bbox);
  if (mine.length) {
    return { lo: [0, 1, 2].map((i) => Math.min(...mine.map((b) => b.bbox!.min[i]!))) as unknown as Vec3, hi: [0, 1, 2].map((i) => Math.max(...mine.map((b) => b.bbox!.max[i]!))) as unknown as Vec3 };
  }
  const pts = Object.values(scene.parts).filter((p) => p.kind === "corner" && p.origin === "body").map((p) => (p as { at: Vec3 }).at);
  if (!pts.length) return null;
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, p[i]!); hi[i] = Math.max(hi[i]!, p[i]!); }
  return { lo, hi };
}

/** Where the arrows of a move stand as it begins: the middle of the body's box, or of the corners of the drawn figure. Null with nothing to move. */
export function moveCentre(scene: Scene, op: Op): Vec3 | null {
  if (op.target === "sheet") { const p = scene.parts[op.parts[0]!]; return p?.kind === "plane" && p.extent !== undefined ? (add(p.at, scale(add(p.u, p.v), p.extent / 2)) as Vec3) : null; }
  if (op.target === "part" && op.sub) return centroid(currentCorners(scene, op.sub, op.stepsAt ?? scene.steps.length));
  if (op.target === "plane") { const pts = cornersOf(scene, op.parts); return pts.length ? centroid(pts) : null; }
  const box = bodyBox(scene, op.parts);
  return box ? scale(add(box.lo, box.hi), 0.5) : null;
}
/**
 * How far a move has taken what it moves since the move began (`in_230`): the position the bubbles show, starting at 0 and keeping on across drags until the move is put away. A body: the move
 * steps made since (so it is there the moment the step is, not when the kernel has answered); a drawn figure: where its middle is now against where it began.
 */
export function moveOffset(scene: Scene, op: Op): Vec3 {
  if (op.kind !== "move" || !op.from) return [0, 0, 0];
  if (op.target === "part") { const c = moveCentre(scene, op); return c ? sub(c, op.from) : [0, 0, 0]; }
  if (op.target === "plane" || op.target === "sheet") { const c = moveCentre(scene, op); return c ? sub(c, op.from) : [0, 0, 0]; }
  const out: [number, number, number] = [0, 0, 0];
  for (const st of scene.steps.slice(op.stepsAt ?? scene.steps.length)) {
    if (st.type !== "move" || st.parts[0] !== op.parts[0]) continue;
    if (st.params.vx !== undefined) { out[0] += Number(st.params.vx); out[1] += Number(st.params.vy); out[2] += Number(st.params.vz); } // (a body dragged free, `in_291`)
    else out[Number(st.params.axis ?? 0)]! += Number(st.params.value ?? 0);
  }
  if (op.free) { out[0] += op.free[0]; out[1] += op.free[1]; out[2] += op.free[2]; } // (and while it is being dragged: the arrows and the numbers go with it, `in_293`)
  return out;
}

/** The handles for the operation that is being set up (or whose handle shows up by itself), sized to the view (about a sixth of the view distance). */
export function gizmoFor(scene: Scene, op: Op, cam: Camera, sphere = false): Gizmo | null {
  const L = (op.origin ? reachAt(cam, op.origin) : cam.distance) * settings.gizmo.sizeOfView;
  if ((op.kind === "extrude" || op.kind === "pushpull" || op.kind === "offset" || op.kind === "hollow" || op.kind === "split" || op.kind === "offsetplane") && op.origin && op.normal) {
    // the arrow normal to the figure or the face, pointing both ways: drag it out to pull, in to push
    // (a pulled face whose number is measured back through the body, `in_2045`: one tip, out of the material; the dashed line the other way is what the number measures)
    // (a face of the body: a head at each end, the inward one ON the face and not inside the body, `in_2064`)
    if (op.kind === "pushpull") return { centre: op.origin, handles: [{ id: "pull", kind: "arrow", both: true, axis: null, points: [op.origin, add(op.origin, scale(op.normal, 2 * HALF * L))] }] };
    // an extrusion's arrow is two halves, out of the sketch's plane and into it, each taken on its own; both chosen, it goes both ways (`in_3240`)
    if (op.kind === "extrude") return { centre: op.origin, handles: [arrowAlong("pull", null, op.origin, op.normal, HALF * L), arrowAlong("pull:in", null, op.origin, op.normal, -HALF * L)] };
    return { centre: op.origin, handles: [arrowBoth("pull", op.origin, op.normal, HALF * L)] };
  }
  if (op.kind === "mirror" && op.mirrorBox && op.mirrorAt) {
    // the mover's arrows from the middle of what is mirrored, each ending at the plane across its axis; taking one chooses that plane, pulling it moves the plane (`in_437`); the orb marks where they start
    const centre = mirrorCentre(op);
    const c = op.pivot ?? centre; // (the orb, where the arrows start: the middle of what is mirrored unless it was put elsewhere, `in_440`)
    if (sphere) return moverHandles("move", c, L, true, op.frame);
    const handles: Handle[] = [orbAt("pivot", c)];
    (op.frame ?? AXES).forEach((d, i) => {
      const away = op.mirrorAt![i]! - centre[i]!; // (how far the plane stands from the orb along this axis)
      const len = Math.sign(away || 1) * Math.max(Math.abs(away), 0.35 * L);
      handles.push(arrowAlong(`mir:${"xyz"[i]}`, i as 0 | 1 | 2, c, d, len));
    });
    return { centre: c, handles };
  }
  if (op.kind === "revolve" && sphere && op.pivot) return moverHandles("move", op.pivot, L, true, op.frame); // (the orb selected: the mover's own arrows and rings put and turn it anywhere in space, `in_438`)
  if (op.kind === "revolve") {
    // a full circle round the line the figure turns about (drag it round, and on past one turn), and an arrow along the line (drag it for the advance of a spiral): both stand on the axis, by the figure (`dec_spiral_extrude`)
    const a = axisOf(op);
    const c = revolveCentre(op);
    if (!a || !c) return null;
    const orb = orbAt("pivot", c); // (the mover's orb: it moves when another line is clicked or when it is dragged, `in_436`, `in_468`)
    // the rotate orb: a ring about each of the three axes, wherever the orb stands and however it is turned; the ring taken is the axis that is turned about (`in_468`). On each axis, as on the linear repeat, two arrows
    // in line: the first (`piv:`) puts the orb along that axis, the second, past it (`rev:adv:`), sets the spiral along that axis (`in_529`)
    const ax: readonly Vec3[] = op.frame ?? AXES;
    const rings = ax.map((d, i) => ring(`rev:turn:${"xyz"[i]}`, c, d, L * 0.5, i as 0 | 1 | 2));
    const place = axisArrows("piv", ax, c, L * 0.8);
    // (the spiral shifts the figure along the line it turns about, across the plane of the turn: only that one arrow, `in_2137`)
    const spiral = ax.flatMap((d, i) => i !== op.axis ? [] : [arrowAlong(`rev:adv:${"xyz"[i]}`, i as 0 | 1 | 2, add(c, scale(d, L * 0.95)), d, L * 0.35)]);
    return { centre: c, handles: [orb, ...rings, ...place, ...spiral] };
  }
  if (op.kind === "edge") {
    // one double arrow, on the edge selected last, through its middle, along the way out of the corner; the size you drag applies to all the selected edges, so one arrow and one bubble are all there is to work with
    const last = (op.edges ?? []).at(-1);
    // a size that changes along the edge (`in_2130`): an arrow at the start, one at each cut between the sections and one at the end, each sets its own size; the one at the start is the one that is pulled to make the round
    const stations = !!last?.ends && !!op.variable && !!op.round?.vary && !op.round?.rimVary && !op.twoDist;
    // two distances (`in_2134`): an arrow lying on each of the two faces, from the edge into the face; each one sets the distance along its face
    if (op.twoDist && op.round?.vary && last?.ends && op.round.swap) { // (two faces to measure along)
      const [a, b] = last.ends, e = normalize(sub(b, a)), faces = op.round.faces, n = faces.length, ix = (op.dfaceIx ?? 0) % n;
      const into = (spec: string): Vec3 => {
        const v = spec.split(",").map(Number), nrm: Vec3 = [v[0]!, v[1]!, v[2]!], p: Vec3 = [v[4]!, v[5]!, v[6]!];
        const u = normalize(cross(e, nrm));
        return dot(u, sub(p, last.mid)) >= 0 ? u : scale(u, -1);
      };
      // the tip of each arrow stands at its distance along its face, so it follows the pointer as it is pulled; before there is a distance it has its own length
      const first = op.typed !== "" ? Math.abs(typedLength(op.typed) ?? 0) : Math.abs(valueOf(op) ?? 0);
      const second = (op.endTyped ?? "") !== "" ? Math.abs(typedLength(op.endTyped!) ?? 0) : first;
      const reach = (d: number): number => (d > 1e-6 ? Math.max(d, 0.15 * HALF * L) : 1.6 * HALF * L); // (a very small distance still leaves an arrow that can be taken)
      return { centre: last.mid, handles: [arrowAlong("edge:d0", null, last.mid, into(faces[ix]!.spec), reach(first)), arrowAlong("edge:d1", null, last.mid, into(faces[(ix + 1) % n]!.spec), reach(second))] };
    }
    const E = op.edges?.length ? reachAt(cam, op.edges.at(-1)!.mid) * settings.gizmo.sizeOfView : L; // (an edge's arrows are sized where the edge is)
    const handles: Handle[] = (op.edges ?? []).slice(-1).map((e, i) => arrowBoth(`edge:${i}`, stations ? e.ends![0] : e.mid, e.dir, HALF * E));
    if (stations) {
      const [a, b] = last!.ends!, n = sectionsOf(op);
      for (let i = 1; i < n; i++) handles.push(arrowBoth(`edge:cut:${i - 1}`, add(a, scale(sub(b, a), i / n)), last!.dir, HALF * E));
      handles.push(arrowBoth("edge:end", b, last!.dir, HALF * E));
    }
    return handles.length ? { centre: scale(add(handles[0]!.points[0]!, handles[0]!.points[1]!), 0.5), handles } : null;
  }
  if (op.kind === "linear" || op.kind === "circular") {
    const v = patternValues(op);
    if (v.length < 6) return null;
    const ax: readonly Vec3[] = op.frame ?? AXES; // (the axes of the mover, if it was turned: the copies run along them and the rings are about them, `in_440`)
    if (sphere && op.kind === "circular") return moverHandles("move", [v[3]!, v[4]!, v[5]!], L, true, op.frame);
    if (sphere) return moverHandles("move", op.pivot ?? patternCentre(scene, op), L, true, op.frame);
    if (op.kind === "circular") {
      // the same rings and ball as a rotation: the ring you take sets the axis, the ball is the point the copies turn about
      const pivot: Vec3 = [v[3]!, v[4]!, v[5]!];
      // the rings choose the axis; short arrows along x, y and z move the pivot point (its vertex in the scene), so it can be placed or typed exactly (`in_384`)
      const arrows = axisArrows("piv", ax, pivot, L * 0.45);
      return { centre: pivot, handles: [...ax.map((d, i) => ring(`rot:${"xyz"[i]}`, pivot, d, L * 0.8, i as 0 | 1 | 2)), ...arrows, orbAt("pivot", pivot)] }; // (the orb, as on the mover: drag it to place the point the copies turn about, `in_437`)
    }
    // an arrow along each axis whose end is where the next copy goes (pull it for the distance between them), and a short arrow past the last copy (pull it for how many)
    const c = op.pivot ?? patternCentre(scene, op);
    const handles: Handle[] = [orbAt("pivot", c)]; // (the mover's orb where the arrows start, `in_437`)
    ax.forEach((d, i) => {
      const sp = v[2 * i + 1]!;
      const n = Math.max(1, Math.round(v[2 * i]!));
      const sgn = sp < 0 ? -1 : 1;
      const cap = L * 2.2; // (the arrows are drawn no longer than this, so they stay in view whatever the spacing is, `in_382`)
      handles.push(arrowAlong(`lin:${"xyz"[i]}`, i as 0 | 1 | 2, c, d, sgn * 0.6 * (Math.abs(sp) < 1e-9 ? L : Math.min(Math.abs(sp), cap)))); // (a distance typed as 0 keeps its arrow and so its boxes: they were gone until another number was typed) (short of the next copy's middle: a picture of the direction to pull, the number is for precision, `in_437`)
      // the stub for how many starts a good way past the last copy (and so well clear of the spacing arrow, which ends at the first), and stays close to the copies once there are some
      const slot = add(c, scale(d, sgn * (Math.min(Math.abs(sp) * n, cap) + L * (n > 1 ? 0.35 : 0.6))));
      handles.push(arrowAlong(`cnt:${"xyz"[i]}`, i as 0 | 1 | 2, slot, d, sgn * L * 0.3));
    });
    return { centre: c, handles };
  }
  if (op.target === "shape" && op.kind === "scale" && op.pivot) {
    const first = op.parts[0] ? scene.parts[op.parts[0]] : undefined;
    const pl = op.plane ? scene.parts[op.plane] : undefined;
    const far = first?.kind === "corner" ? first.at : first?.kind === "circle" && pl?.kind === "plane" ? add(op.pivot, scale(pl.u, first.radius)) : null;
    if (!far) return null;
    // along the axes of its plane (when it faces along a world axis) an arrow each scales the figure that way alone; the ball scales it all together (`in_390`)
    const n = pl?.kind === "plane" ? normalOfPlane(pl) : null;
    const c = n ? [0, 1, 2].find((i) => Math.abs(Math.abs(n[i]!) - 1) < 1e-6) : undefined;
    const pts = cornersOf(scene, op.parts);
    const ext = (i: number) => (first?.kind === "circle" ? first.radius : pts.length ? Math.max(...pts.map((q) => Math.abs(q[i]! - op.pivot![i]!))) : 0);
    const arrows = c === undefined ? [] : AXES.flatMap((d, i): Handle[] => (i === c ? [] : [arrowAlong(`scale:${"xyz"[i]}`, i as 0 | 1 | 2, op.pivot!, d, ext(i) + 0.5 * L, true)]));
    const across = c === undefined ? scale(normalize(pl?.kind === "plane" ? pl.u : [1, 0, 0]), -1) : normalize(AXES.reduce<Vec3>((a, d, i) => (i === c ? a : sub(a, d)), [0, 0, 0])); // (the all-together arrow runs out from the other side, at the same angle to the axes of the figure's plane, `in_2189`)
    return { centre: op.pivot, handles: [...arrows, arrowAlong("scale", null, op.pivot, across, Math.max(...[0, 1, 2].map((i) => (i === c ? 0 : ext(i)))) + 0.5 * L, true)] };
  }
  if (op.target === "part" && op.sub) {
    // a corner, an edge or a face of the body: the same X Y Z arrows and rings as an object, at the middle of its corners (the pivot of a turn can be moved)
    const c = centroid(currentCorners(scene, op.sub, op.stepsAt ?? scene.steps.length));
    return op.kind === "move" || op.kind === "rotate" ? moverHandles(op.kind, op.kind === "rotate" ? (op.pivot ?? c) : c, L, sphere, op.frame) : null;
  }
  if (op.target === "plane") {
    // a drawn figure: the same X Y Z arrows and rings as an object, at the figure's middle (the pivot of a turn can be moved)
    const pts = cornersOf(scene, op.parts);
    if (!pts.length) return null;
    const centre = op.kind === "rotate" || op.kind === "move" ? (op.pivot ?? centroid(pts)) : centroid(pts);
    return op.kind === "move" || op.kind === "rotate" ? moverHandles(op.kind, centre, L, sphere, op.frame) : null;
  }
  if (op.target === "sheet") { const c = moveCentre(scene, op); return c && (op.kind === "move" || op.kind === "rotate") ? moverHandles(op.kind, c, L, false, op.frame) : null; } // (a cross section plane: the same orb as a body's, at its middle, `in_2186`)
  const box = bodyBox(scene, op.parts);
  if (!box) return null;
  // a move that has begun keeps its arrows where the body is by the steps made (the kernel's box lags behind them: the arrows would jump back for a moment, `in_230`)
  const centre = op.kind === "rotate" ? (op.pivot ?? scale(add(box.lo, box.hi), 0.5)) : op.kind === "move" && op.pivot ? add(op.pivot, moveOffset(scene, op)) : op.kind === "move" && op.from ? add(op.from, moveOffset(scene, op)) : scale(add(box.lo, box.hi), 0.5);
  if (op.kind === "move" || op.kind === "rotate") return moverHandles(op.kind, centre, L, sphere, op.frame);
  if (op.kind === "scale") {
    // an arrow along each axis scales along that axis alone, the diagonal ball scales all together (`in_387`)
    // (all of them stand at the middle and are as long as the mover's, not tied to the body's own size: on a thin body they stay apart and clear of it; the all-together arrow runs out at the same angle to the three)
    // they stand at the point that stays still: the middle, or the point the person picked (`in_2705` point 8). The orb marks it, as it marks where every mover works from (`in_440`): a click on it and then on a
    // corner, an edge or a face puts it there, and it can be dragged. With the orb selected only its own arrows are up, which move it; a scale works along the world's axes, so there are no rings to turn them.
    const len = 2 * HALF * L;
    const at = op.pivot ?? centre;
    if (sphere) return { centre: at, handles: [...axisArrows("piv", AXES, at, len), orbAt("pivot", at)] };
    const arrows = axisArrows("scale", AXES, at, len, true);
    return { centre: at, handles: [...arrows, arrowAlong("scale", null, at, normalize([-1, -1, -1]), len, true), orbAt("pivot", at)] };
  }
  return null;
}

/** The handles moved along with what they are dragging (the arrows of a move or a pull follow the object live). */
export function followed(g: Gizmo, drag: { dir: Vec3; kind: HandleKind; ratio?: true; id: string } | null, value: number | null): Gizmo {
  // (the orb's own arrows, `piv:` and the revolve's `rev:`, are built from where the orb is: the number a revolve holds is an angle, not a distance, and must not slide them along)
  if (!drag || value === null || drag.kind !== "arrow" || drag.ratio || drag.id.startsWith("edge") || drag.id.startsWith("piv:") || drag.id.startsWith("rev:")) return g;
  const by = scale(drag.dir, value);
  return { centre: add(g.centre, by), handles: g.handles.map((h) => ({ ...h, points: h.points.map((p) => add(p, by)) })) };
}

// ---- which handle is under the pointer ----
const segDist = (p: [number, number], a: [number, number], b: [number, number]): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
};
/** The handle nearest the pointer within `tolPx`, if any. The orb wins over what is under it. */
/** Whether a point is inside a polygon of screen points (the even-odd rule). */
function insidePoly(pts: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [p, q] = [pts[i]!, pts[j]!];
    if ((p[1] > y) !== (q[1] > y) && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside;
  }
  return inside;
}
export function hitHandle(g: Gizmo, project: (p: Vec3) => [number, number], x: number, y: number, tolPx = settings.gizmo.hitPx, prefer?: string): Handle | null {
  let best: { h: Handle; d: number } | null = null;
  let wanted: { h: Handle; d: number } | null = null;
  for (const h of g.handles) {
    const pts = h.points.map(project);
    if (h.kind === "pane") { // a pane is hit anywhere inside it, and only inside it, a little behind the arrows and rings (a handle that is near wins, `in_1127`, `in_1129`)
      const inside = insidePoly(pts, x, y);
      if (inside && (!best || tolPx < best.d)) best = { h, d: tolPx };
      if (inside && h.id === prefer) wanted = { h, d: tolPx };
      continue;
    }
    const d = (h.kind === "orb" ? Math.hypot(x - pts[0]![0], y - pts[0]![1]) - 4 : Math.min(...pts.slice(1).map((q, i) => segDist([x, y], pts[i]!, q)))) - (h.id.startsWith("joint:") ? 3 : 0); // (a joint's handle wins over a move arrow along the same axis, `in_323`)
    if (d <= tolPx && (!best || d < best.d)) best = { h, d };
    if (d <= tolPx && h.id === prefer) wanted = { h, d };
  }
  // where two rings are close, the one already chosen keeps the touch, but only while the pointer is not plainly on another: a finger near another ring does not swap the axis (`in_383`), a pointer on it does (`in_2191`: the chosen ring kept every touch within the whole reach, so another ring could not be taken)
  return wanted && (!best || wanted.d <= best.d + 4) ? wanted.h : best?.h ?? null;
}

// ---- what a drag means ----
export interface Ray { o: Vec3; d: Vec3 }
/** Where on the line `p + t u` (u a unit vector) the ray comes closest, as t. Null when the ray is parallel to the line. */
export function paramOnLine(p: Vec3, u: Vec3, ray: Ray): number | null {
  const w = sub(p, ray.o);
  const b = dot(u, ray.d);
  const den = 1 - b * b;
  if (den < 1e-6) return null;
  return (b * dot(ray.d, w) - dot(u, w)) / den;
}
const hitPlane = (ray: Ray, at: Vec3, n: Vec3): Vec3 | null => {
  const den = dot(n, ray.d);
  if (Math.abs(den) < 1e-6) return null;
  const t = dot(n, sub(at, ray.o)) / den;
  return t > 0 ? add(ray.o, scale(ray.d, t)) : null;
};

export interface Drag {
  id: string;
  kind: HandleKind;
  /** an arrow whose value is a factor (`Handle.ratio`) */
  ratio?: true;
  axis: 0 | 1 | 2 | null;
  /** the line, the turning centre or the orb's position where the drag began */
  origin: Vec3;
  /** the unit direction of the line, or the axis turned about */
  dir: Vec3;
  /** the parameter, angle (radians) or offset at the start (a ratio arrow: the base the factor is counted against, not below a fraction of the arrow, `in_2809`) */
  start: number;
  /** a ratio arrow: how far along the arrow, as a fraction of its length, it was taken */
  press?: number;
  offset: Vec3 | null;
  /** an arrow seen nearly end-on: a small move of the pointer would be a big move along it, so the value follows the pointer across the screen instead, at a steady rate (`in_163`) */
  screen?: { x0: number; y0: number; ux: number; uy: number; pxPerMm: number };
  /** the rounding of the value, when it is not the usual distance step */
  step?: number;
}

/** Begin dragging a handle with the pointer ray at the press. Null if the ray cannot be turned into a drag (the view is along the line). */
export function startDrag(g: Gizmo, h: Handle, ray: Ray, cam: Camera): Drag | null {
  if (h.kind === "arrow" && h.ratio) {
    // the handle slides along the diagonal from the centre: how far along it the pointer is, relative to where you took hold, is the factor
    const dir = sub(h.points[1]!, h.points[0]!);
    const t = paramOnLine(h.points[0]!, normalize(dir), ray);
    if (t === null) return null;
    // (`in_2809` item 2: a press near the pivot made the start almost 0 and the factor a huge or a zero number for a finger's width of drag. The factor starts at 1 where it was pressed, and one step of the arrow's length is counted against a base that is at least a fraction of the whole arrow: `press`, `start`)
    const press = t / Math.hypot(...dir);
    return { id: h.id, kind: "arrow", ratio: true, axis: h.axis, origin: h.points[0]!, dir, start: Math.max(settings.op.scaleBaseFraction, press), press, offset: null };
  }
  if (h.kind === "arrow") {
    const dir = normalize(sub(h.points[1]!, h.points[0]!));
    const origin = h.both ? scale(add(h.points[0]!, h.points[1]!), 0.5) : h.points[0]!;
    const t = paramOnLine(origin, dir, ray);
    return t === null ? null : { id: h.id, kind: "arrow", axis: h.axis, origin, dir, start: t, offset: null };
  }
  if (h.kind === "ring") {
    const dir = h.dir ?? AXES[h.axis!]!;
    const p = hitPlane(ray, g.centre, dir);
    return p ? { id: h.id, kind: "ring", axis: h.axis, origin: g.centre, dir, start: angleIn(g.centre, dir, p), offset: null } : null;
  }
  if (h.kind === "pane") { // a pane moves in its own plane when it has one (`in_1127`): the pointer's ray meets that plane, and the drag is how far it has gone from where it was taken; a pane of the cross section (across an axis) is clicked, not dragged (`in_1129`)
    if (!h.plane) return null;
    const dir = h.dir ?? AXES[2]!;
    const p = hitPlane(ray, g.centre, dir);
    return p ? { id: h.id, kind: "pane", axis: null, origin: g.centre, dir, start: 0, offset: sub(p, g.centre) } : null;
  }
  const dir = basis(cam).forward;
  const p = hitPlane(ray, g.centre, dir);
  return p ? { id: h.id, kind: "orb", axis: null, origin: g.centre, dir, start: 0, offset: sub(p, g.centre) } : null;
}
/** The angle of a point round an axis through `centre` (right-handed about the axis), in radians. */
function angleIn(centre: Vec3, axis: Vec3, p: Vec3): number {
  const u = normalize(cross(Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], axis));
  const v = cross(axis, u);
  const r = sub(p, centre);
  return Math.atan2(dot(r, v), dot(r, u));
}
const snap = (v: number, step: number) => Math.round(v / step) * step;
const clean = (v: number) => Math.round(v * 1e6) / 1e6 + 0;

/** The value a drag has reached: a distance along a line (arrows, the edge), degrees for a turn, or the new position of the ball. */
export function dragTo(d: Drag, ray: Ray, pointer?: readonly [number, number]): { value: number } | { pivot: Vec3 } | null {
  if (d.kind === "arrow" && d.ratio) {
    const t = paramOnLine(d.origin, normalize(d.dir), ray);
    return t === null ? null : { value: clean(Math.max(0.05, snap(1 + (t / Math.hypot(...d.dir) - (d.press ?? d.start)) / d.start, 0.01))) }; // (1 where it was taken; the same as the distance over the start where it was taken beyond the base)
  }
  if (d.kind === "arrow") {
    const step = d.step ?? settings.op.stepMm ?? settings.op.distanceStep;
    if (d.screen && pointer) return { value: clean(snap(((pointer[0] - d.screen.x0) * d.screen.ux + (pointer[1] - d.screen.y0) * d.screen.uy) / d.screen.pxPerMm, step)) };
    const t = paramOnLine(d.origin, d.dir, ray);
    return t === null ? null : { value: clean(snap(t - d.start, step)) };
  }
  if (d.kind === "ring") {
    const p = hitPlane(ray, d.origin, d.dir);
    if (!p) return null;
    let a = angleIn(d.origin, d.dir, p) - d.start;
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a <= -Math.PI) a += 2 * Math.PI;
    return { value: clean(snap((a * 180) / Math.PI, settings.gizmo.angleStep)) };
  }
  const p = hitPlane(ray, d.origin, d.dir);
  return p && d.offset ? { pivot: sub(p, d.offset) } : null;
}

/** The handles of a body that is free to turn and slide on a mate (`in_323`): a ring round the shared axis (turn) and an arrow along it, past the body's end (slide), or two across the face of a flat mate; none for a body with no such mate. */
export function jointHandles(scene: Scene, body: Ref, cam: Camera): Handle[] {
  const j = jointOfBody(scene, body);
  const b = scene.parts[body];
  if (!j || b?.kind !== "body" || !b.bbox) return [];
  const L = cam.distance * settings.gizmo.sizeOfView;
  const c = scale(add(b.bbox.min, b.bbox.max), 0.5);
  const at = add(j.point, scale(j.dir, dot(sub(c, j.point), j.dir))); // (the middle of the body, on the axis)
  if (j.flat) { // a flat mate (`in_3488`): the ring at the body's middle height, and two arrows lying in the plane of the mated face, each past the body's side
    const size = sub(b.bbox.max, b.bbox.min);
    const out = (d: Vec3): number => (Math.abs(d[0]) * size[0] + Math.abs(d[1]) * size[1] + Math.abs(d[2]) * size[2]) / 2;
    return [ring("joint:turn", at, j.dir, L * 0.6, null), ...j.flat.map((d, k) => arrowAlong(k ? "joint:slide2" : "joint:slide", null, add(j.point, scale(d, out(d) + HALF * L * 0.2)), d, HALF * L * 1.2))];
  }
  const half = Math.abs(dot(sub(b.bbox.max, b.bbox.min), j.dir)) / 2;
  const start = add(at, scale(j.dir, half + HALF * L * 0.2));
  return [ring("joint:turn", at, j.dir, L * 0.6, null), arrowAlong("joint:slide", null, start, j.dir, HALF * L * 1.2)];
}
