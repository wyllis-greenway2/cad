// Snaps between bodies, as a sketch has them between what is drawn (`in_2016`..`in_2018`): a face that is pulled, or a body that is dragged free, stops where one of its flat faces comes into the plane of a flat
// face of another body, or the axis of one of its round faces onto the axis of another's, when it is within the snap distance of that. Every snap is paired with the mate that would keep it (`BODY_SNAP_OF`,
// `snapmap.ts`), offered after the drag as a sketch's snaps are; nothing is made unless the offer is clicked. Pure: the scene and the numbers in, the place and the snaps out.
// A body that is dragged also stops by the rows of the one table of alignments that are marked `snap` (`operation/aligntable.ts`, `dec_body_alignment` section 3, `in_2662`): a corner of it level with or on a
// corner of another body, a straight edge in one line with another's, a face centred on another's. It does so along whatever it may move: one arrow, the plane of two, or free.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, normalize, cross, dist, mid } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import { normalOfPlane, roundOf } from "../operation/part.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { faceMiddle } from "../operation/mates.ts";
import { applyPoint } from "../operation/frames.ts";
import { square, without } from "../math/turn.ts";
import type { AlignPart } from "../operation/alignparts.ts";
import { partsOfBody, alignPartOf, findPart, sharersOf, bodyBox } from "../operation/alignparts.ts";
import { ALIGN_ROWS } from "../operation/aligntable.ts";
import { inHiddenBody } from "./objects.ts";
import { BODY_SNAP_OF } from "./snapmap.ts";

/**
 * A snap a drag has taken: the face of the other body it came to (amber while it holds), and a point of the dragged face or axis where it stands, by which that face is found again once the step is made.
 * `part`: a snap by a row of the table that is not between two faces (a corner, an edge, a face centred): `target` is then the corner, edge or face of the other body. `row`: the row of the table it is
 * (`aligntable.ts`; a pulled face has none until it is settled). `guide`: from the source to the part of the dragged body that lines up with it, in the model, for the dashed line while it holds. `mover`: the
 * part of the dragged body as it will stand once the step is made (its name goes with the move: it is found again by what it is).
 */
export interface BodySnap { kind: "flat" | "axis" | "part"; target: Ref; at: Vec3; row?: string; guide?: [Vec3, Vec3]; mover?: AlignPart }

interface Flat { ref: Ref; body: Ref | null; at: Vec3; mid: Vec3; n: Vec3 }
interface Round { ref: Ref; body: Ref | null; c: Vec3; d: Vec3 }
const PARALLEL = 1 - 1e-6;
const ON_MM = 1e-3; // (how near two faces are to count as in one plane, once the step is made)

const memo = new WeakMap<Scene, { flats: Flat[]; rounds: Round[] }>();
function facesOf(scene: Scene): { flats: Flat[]; rounds: Round[] } {
  const had = memo.get(scene);
  if (had) return had;
  const get = lookup(scene);
  const flats: Flat[] = [], rounds: Round[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || inHiddenBody(scene, p)) continue;
    const body = bodyOfPart(scene, p.ref);
    if (p.curved || p.round) { const r = roundOf(get, p.ref); if (r?.normal) rounds.push({ ref: p.ref, body, c: r.center, d: normalize(r.normal) }); continue; }
    if (p.rounded || p.sphere || p.cone) continue;
    flats.push({ ref: p.ref, body, at: p.at, mid: faceMiddle(scene, p.ref) ?? p.at, n: normalOfPlane(p) });
  }
  const out = { flats, rounds };
  memo.set(scene, out);
  return out;
}
const across = (w: Vec3, d: Vec3): Vec3 => sub(w, scale(d, dot(w, d)));
const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);

/**
 * A face pulled along `normal` from `origin` (the arrow of a push / pull or an extrude): the value at which it comes into the plane of a flat face of a body, if `value` is within `tol` of it. `skip`: the faces
 * pulled; `not`: a value that is no snap (where the face stands now, when the step is already made: its own plane). `seen`: whether a point is on the page (a face out of view is not snapped to).
 */
export function pullSnap(scene: Scene, origin: Vec3, normal: Vec3, value: number, skip: readonly Ref[], not: number | null, tol: number, seen: (p: Vec3) => boolean): { value: number; snap: BodySnap } | null {
  const n = normalize(normal);
  let best: { value: number; snap: BodySnap } | null = null;
  for (const f of facesOf(scene).flats) {
    if (skip.includes(f.ref) || Math.abs(dot(f.n, n)) < PARALLEL) continue;
    const v = dot(sub(f.at, origin), n);
    if (Math.abs(v) < ON_MM || (not !== null && Math.abs(v - not) < ON_MM) || Math.abs(v - value) > tol || !seen(f.mid)) continue;
    if (!best || Math.abs(v - value) < Math.abs(best.value - value)) best = { value: Math.round(v * 1e6) / 1e6, snap: { kind: "flat", target: f.ref, at: add(origin, scale(n, v)) } };
  }
  return best;
}

const WORLD: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const RANK = { point: 0, line: 1, plane: 2 } as const;
const SKEW = 0.1; // (how much of a direction a snap fixes must lie in what the drag may move along for the drag to reach it: an arrow nearly in a face's plane never brings that face to another)
const BODIES_MAX = 6, PARTS_MAX = 64; // (the cost of a drag's every move is kept bounded: the nearest bodies, and of each the nearest parts)
/** A snap that could be taken: `shift` is the smallest move that makes it true from where the body is dragged to; `holds`: the directions (unit, square to each other) it then fixes the body along. */
interface Found { rank: number; shift: Vec3; holds: Vec3[]; span: number; snap(out: Vec3): BodySnap }
const movedPart = (p: AlignPart, v: Vec3): AlignPart => (p.kind === "line" && p.ends ? { ...p, at: add(p.at, v), ends: [add(p.ends[0], v), add(p.ends[1], v)] } : { ...p, at: add(p.at, v) });
const nearest = (parts: readonly AlignPart[], to: Vec3, n: number): readonly AlignPart[] => (parts.length <= n ? parts : [...parts].sort((p, q) => dist(p.at, to) - dist(q.at, to)).slice(0, n));
/** The rows of the table a drag is helped by, beyond the faces' own two snaps above: those marked `snap` between two parts of one kind. (Two flat faces touching or level are found by their planes, as they were.) */
const PART_ROWS = ALIGN_ROWS.filter((r) => r.offered === "snap" && r.kinds[0] === r.kinds[1] && r.id !== "touching" && r.id !== "level"); // (by name: "Centred" is of two faces as well and has a lock of its own now, `dec_body_alignment` stage 4, and it is still one of these)

/**
 * The snaps of the table between the corners, straight edges, axes and flat faces of the dragged bodies and those of the bodies near them (`dec_body_alignment` section 3): a row is a snap where the body
 * need not turn for it and the move that makes it true is within `tol`. What a row fixes is read from the row itself: the directions of the target part along which a move of the body changes that move.
 * Only bodies whose box comes within `tol` of the dragged ones' along one of the world's axes are looked at, the nearest few, and of each the parts nearest (a gear has thousands of corners).
 */
function partSnaps(scene: Scene, bodies: ReadonlySet<Ref>, free: Vec3, tol: number, seen: (p: Vec3) => boolean): Found[] {
  const own = [...bodies].flatMap((b) => partsOfBody(scene, b));
  const boxes = [...bodies].map((b) => bodyBox(scene, b)).filter((b): b is NonNullable<typeof b> => !!b);
  if (!own.length || !boxes.length) return [];
  const lo = ([0, 1, 2] as const).map((k) => Math.min(...boxes.map((b) => b.low[k])) + free[k]) as unknown as Vec3;
  const hi = ([0, 1, 2] as const).map((k) => Math.max(...boxes.map((b) => b.high[k])) + free[k]) as unknown as Vec3;
  const centre = mid(lo, hi);
  const others = Object.values(scene.parts).flatMap((p) => { const box = p.kind === "body" && !bodies.has(p.ref) ? bodyBox(scene, p.ref) : null; return box ? [{ ref: p.ref, box, gaps: ([0, 1, 2] as const).map((k) => Math.max(0, box.low[k] - hi[k], lo[k] - box.high[k])) }] : []; })
    .filter((o) => o.gaps.some((g) => g <= tol)).sort((a, b) => Math.hypot(...a.gaps) - Math.hypot(...b.gaps)).slice(0, BODIES_MAX);
  const face = (ref: Ref): boolean => scene.parts[ref]?.kind === "plane";
  const found: Found[] = [];
  for (const o of others) {
    const theirs = nearest(partsOfBody(scene, o.ref), centre, PARTS_MAX).filter((b) => seen(b.at)); // (only parts on the page are sources)
    if (!theirs.length) continue;
    for (const a0 of nearest(own, sub(o.box.mid, free), PARTS_MAX)) {
      const a = movedPart(a0, free);
      for (const b of theirs) {
        if (a.kind !== b.kind) continue;
        if (a.kind === "plane" && b.kind === "plane" && Math.abs(dot(a.normal, b.normal)) < PARALLEL) continue; // (a face is centred on one it is parallel to)
        if (a.kind === "line" && face(a0.ref) && face(b.ref)) continue; // (two round faces: the axis snap of the faces, above)
        for (const row of PART_ROWS) {
          if (row.kinds[0] !== a.kind || (row.fits && !row.fits(a, b)) || row.off(a, b, null) > tol) continue;
          const m = row.motion(a, b, null);
          if (m.turn[0] + m.turn[4] + m.turn[8] < 1 + 2 * PARALLEL) continue; // (a drag does not turn the body: the row is a snap only where it is a move alone)
          const shift = sub(applyPoint(m, a.at), a.at);
          const d = b.kind === "point" ? null : b.kind === "line" ? b.dir : b.normal;
          const u = d ? square(d) : null;
          const holds = (d && u ? [u, cross(d, u), d] : WORLD).filter((e) => { const a2 = movedPart(a, e); return Math.abs(dot(sub(sub(applyPoint(row.motion(a2, b, null), a2.at), a2.at), shift), e)) > 0.5; });
          if (!holds.length) continue;
          found.push({ rank: RANK[a.kind], shift, holds, span: dist(a.at, b.at), snap: (out) => ({ kind: "part", target: b.ref, at: add(a0.at, out), row: row.id, guide: [b.at, add(a0.at, out)], mover: movedPart(a0, out) }) });
        }
      }
    }
  }
  return found;
}

/**
 * Bodies dragged by `free`: the shift that brings a flat face of theirs into the plane of a flat face of another body, a round face's axis onto another's, or makes a row of the table true between a corner, an
 * edge or a face of theirs and one of another body (`partSnaps`), when it is within `tol` of it. `held`: the directions the drag may move along (one: an arrow; two: the plane of two arrows; none or three:
 * free); every shift stays in them, so a body on one arrow stops where a face comes touching or level and never leaves its line. One snap for each direction that is still free, each leaving the ones taken
 * before it true: a row that says a point before one that says a line before one that says a plane, then the smallest move (`dec_helpers_one_rule`). Along arrows, what is true where the body stands when the
 * drag begins is no snap (it would hold the body there); a body dragged free still slides in the plane it stands in, as it did.
 */
export function moveSnap(scene: Scene, bodies: ReadonlySet<Ref>, free: Vec3, tol: number, seen: (p: Vec3) => boolean, held?: readonly Vec3[]): { free: Vec3; snaps: BodySnap[] } | null {
  const { flats, rounds } = facesOf(scene);
  const mine = <T extends { body: Ref | null }>(f: T) => f.body !== null && bodies.has(f.body);
  const faces: Found[] = [];
  const others = flats.filter((f) => !mine(f) && seen(f.mid));
  for (const m of flats) {
    if (!mine(m)) continue;
    for (const t of others) {
      if (Math.abs(dot(m.n, t.n)) < PARALLEL) continue;
      const d = dot(sub(t.at, add(m.at, free)), t.n);
      if (Math.abs(d) <= tol) faces.push({ rank: RANK.plane, shift: scale(t.n, d), holds: [t.n], span: dist(add(m.mid, free), t.mid), snap: (out) => ({ kind: "flat", target: t.ref, at: add(m.mid, out), row: dot(m.n, t.n) < 0 ? "touching" : "level", guide: [t.mid, add(m.mid, out)] }) });
    }
  }
  const otherRounds = rounds.filter((r) => !mine(r) && seen(r.c));
  for (const m of rounds) {
    if (!mine(m)) continue;
    for (const t of otherRounds) {
      if (Math.abs(dot(m.d, t.d)) < PARALLEL) continue;
      const w = across(sub(t.c, add(m.c, free)), t.d);
      if (len(w) > tol) continue;
      const u = square(t.d);
      faces.push({ rank: RANK.line, shift: w, holds: [u, cross(t.d, u)], span: dist(add(m.c, free), t.c), snap: (out) => ({ kind: "axis", target: t.ref, at: add(m.c, out), row: "inLine", guide: [t.c, add(m.c, out)] }) });
    }
  }
  // (a corner level with a corner where a face is already found in that face's plane says nothing more, and the faces' snap is the one that has a mate to offer: the faces' is kept)
  const parts = partSnaps(scene, bodies, free, tol, seen).filter((g) => !faces.some((f) => f.holds.length === g.holds.length && len(sub(f.shift, g.shift)) < 1e-6));
  const along = held && (held.length === 1 || held.length === 2) ? held.map(normalize) : null;
  const fresh = (f: Found): boolean => !along || f.holds.some((h) => Math.abs(dot(f.shift, h) + dot(free, h)) >= ON_MM); // (along arrows: not what was true before the drag moved anything)
  const found = [...faces, ...parts].filter(fresh);
  if (!found.length) return null;
  found.sort((a, b) => a.rank - b.rank || (Math.abs(len(a.shift) - len(b.shift)) > 1e-9 ? len(a.shift) - len(b.shift) : 0) || a.span - b.span);
  // what the body may still move along, as directions square to each other; each snap taken takes away the directions it fixes
  let room: Vec3[] = !along ? [...WORLD] : along.length === 1 ? [along[0]!] : [along[0]!, normalize(across(along[1]!, along[0]!))];
  const within = (h: Vec3): Vec3 => room.reduce<Vec3>((sum, e) => add(sum, scale(e, dot(h, e))), [0, 0, 0]);
  let moved: Vec3 = [0, 0, 0];
  const taken: Found[] = [];
  // a face that a snap taken before it has ALSO brought into another's plane (two boxes on one floor: the edges came into one line, and so the faces came touching) is said too, though it moved nothing: it is
  // the one with a mate to offer, and it was offered before the corners and edges were looked at (`in_2018`). One for a direction, three at most, no dashed line of its own.
  const byFace = new Set(faces), also: Found[] = [];
  const said = (f: Found): boolean => [...taken, ...also].some((g) => byFace.has(g) && g.holds.length === f.holds.length && Math.abs(dot(g.holds[0]!, f.holds[0]!)) > PARALLEL);
  for (const f of found) {
    const before = room;
    let step: Vec3 = [0, 0, 0], reached = true, used = false;
    for (const h of f.holds) {
      const left = dot(f.shift, h) - dot(add(moved, step), h); // (how far it still is from true along this direction)
      const p = within(h), size = len(p);
      if (size < 1e-6) { if (Math.abs(left) > 1e-6) { reached = false; break; } continue; } // (the body cannot move along it: true already and kept by what was taken, or out of reach)
      if (size < SKEW) { reached = false; break; }
      step = add(step, scale(p, left / (size * size)));
      room = without(room, scale(p, 1 / size));
      used = true;
    }
    if (reached && !used && taken.length && byFace.has(f) && [...taken, ...also].filter((g) => byFace.has(g)).length < 3 && !said(f)) also.push(f);
    if (!reached || !used || len(step) > tol) { room = before; continue; }
    moved = add(moved, step);
    taken.push(f);
  }
  if (!taken.length) return null;
  const sum = add(free, moved);
  const out: Vec3 = [Math.round(sum[0] * 1e6) / 1e6, Math.round(sum[1] * 1e6) / 1e6, Math.round(sum[2] * 1e6) / 1e6];
  const quiet = (b: BodySnap): BodySnap => ({ kind: b.kind, target: b.target, at: b.at, ...(b.row ? { row: b.row } : {}) });
  return { free: out, snaps: [...taken.map((k) => k.snap(out)), ...also.map((k) => quiet(k.snap(out)))] };
}

/**
 * The snaps of a drag, once its step is made, as the constraints they are paired with: for each, the face of another body that now lies in the target's plane (or the round face on its axis), nearest to where the
 * dragged one stood. Faces that face each other are touching; faces that face the same way are level. A snap whose two faces are of one body has no mate to offer and is left out. `row`: the row of the table
 * each is (`dec_body_alignment`: one name everywhere). A snap by a row that has no mate (a corner level with a corner, an edge in one line with an edge, a face centred) is named `align:<row>`: nothing is
 * offered for it, it is only remembered as an alignment that was applied.
 */
export function settleSnaps(scene: Scene, snaps: readonly BodySnap[]): { kind: string; parts: Ref[]; row: string; of?: [Ref, Ref] }[] {
  const { flats, rounds } = facesOf(scene);
  const out: { kind: string; parts: Ref[]; row: string; of?: [Ref, Ref] }[] = [];
  for (const s of snaps) {
    if (s.kind === "part") {
      const row = ALIGN_ROWS.find((r) => r.id === s.row);
      // (a corner dropped on a corner, an edge on the whole of an edge: the two are ONE part now, which may name the dragged body: what it was dropped on is then that part as the other body's, `sharersOf`)
      const named = alignPartOf(scene, s.target);
      const b = named && s.mover && named.body === s.mover.body ? sharersOf(scene, s.target).map((o) => alignPartOf(scene, s.target, o)).find((q) => !!q) ?? named : named;
      if (!b || !row || !s.mover) continue;
      let best: AlignPart | null = null;
      const dragged = s.mover.body && scene.parts[s.mover.body]?.kind === "body" && s.mover.body !== b.body ? s.mover.body : null;
      for (const p of Object.values(scene.parts)) {
        if (p.kind !== "body" || p.ref === b.body || (dragged && p.ref !== dragged)) continue; // (the body that was dragged, while the scene still has it by that name: a third body with a corner at the same place is not it)
        const a = findPart(scene, p.ref, s.mover);
        if (a && a.kind === row.kinds[0] && b.kind === row.kinds[1] && row.off(a, b, null) <= ON_MM && (!best || dist(a.at, s.at) < dist(best.at, s.at))) best = a;
      }
      if (best?.body && b.body) out.push({ kind: `align:${row.id}`, parts: [best.ref, b.ref], row: row.id, of: [best.body, b.body] }); // (never a `mate:` here: its lock is the padlock of the alignment it is remembered as, `suggest.ts` `lockOffers`; `of`: whose part each is, for the two may be one part by now; two round faces are the axis snap below)
      else if (best) out.push({ kind: `align:${row.id}`, parts: [best.ref, b.ref], row: row.id });
    } else if (s.kind === "flat") {
      const t = flats.find((f) => f.ref === s.target);
      if (!t) continue;
      let best: Flat | null = null;
      for (const f of flats) {
        if (f.body === t.body || Math.abs(dot(f.n, t.n)) < PARALLEL || Math.abs(dot(sub(f.at, t.at), t.n)) > ON_MM) continue;
        if (!best || len(sub(f.mid, s.at)) < len(sub(best.mid, s.at))) best = f;
      }
      if (best) out.push(dot(best.n, t.n) < 0 ? { kind: BODY_SNAP_OF.touching, parts: [best.ref, t.ref], row: "touching" } : { kind: BODY_SNAP_OF.level, parts: [best.ref, t.ref], row: "level" });
    } else {
      const t = rounds.find((r) => r.ref === s.target);
      if (!t) continue;
      let best: Round | null = null;
      for (const r of rounds) {
        if (r.body === t.body || Math.abs(dot(r.d, t.d)) < PARALLEL || len(across(sub(r.c, t.c), t.d)) > ON_MM) continue;
        if (!best || len(across(sub(r.c, s.at), t.d)) + len(sub(r.c, s.at)) * 1e-3 < len(across(sub(best.c, s.at), t.d)) + len(sub(best.c, s.at)) * 1e-3) best = r;
      }
      if (best) out.push({ kind: BODY_SNAP_OF.sameAxis, parts: [best.ref, t.ref], row: "inLine" });
    }
  }
  return out;
}
