// Anchors (`in_308`, `q_body_constraints`): the geometry of the body that a sketch can be held to, read-only. Found from the scene when asked; nothing is stored.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene, Relation, EdgeAnchor } from "./scene.ts";
import { lookup } from "./scene.ts";
import type { Plane, Part } from "./part.ts";
import { normalOfPlane, roundOf, traceOfFace } from "./part.ts";
import { edgeFits, handSaid, sameSide, samePiece, unranked } from "../shared/pieceside.mjs";
import { NONE, applyPoint, applyDir, compose, motionOf, leftAlone } from "./frames.ts";
import type { Rigid } from "./frames.ts";

export interface AnchorRound { ref: Ref; center: Vec3; radius: number; /** how far the edge is from the plane, along its facing (0: in it) */ offset: number }
export interface AnchorLine { ref: Ref; a: Vec3; b: Vec3; offset: number }
export interface AnchorCorner { ref: Ref; at: Vec3; offset: number }

const along = (pl: Plane, n: Vec3, p: Vec3): number => (p[0] - pl.at[0]) * n[0] + (p[1] - pl.at[1]) * n[1] + (p[2] - pl.at[2]) * n[2];
/** The point as it falls on the plane (straight down its facing). */
const onto = (pl: Plane, n: Vec3, p: Vec3): Vec3 => { const d = along(pl, n, p); return [p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d]; };
/** Of several that fall on one place, the one nearest the plane (`offset`). */
function nearest<T extends { offset: number }>(items: T[], same: (a: T, b: T) => boolean): T[] {
  const out: T[] = [];
  for (const it of [...items].sort((x, y) => Math.abs(x.offset) - Math.abs(y.offset))) if (!out.some((o) => same(o, it))) out.push(it);
  return out;
}
/** Which of the body's parts to offer: `seen` says whether a point of the model can be seen (`in_312`: an edge that is not in the plane and cannot be seen is not offered by proximity; it can still be chosen by selecting it). */
export interface AnchorOpts { seen?: Seen }
/** `key`: says the answers are the same wherever the key is (the same scene, eye and plane), so what was found with it can be kept. */
export type Seen = ((p: Vec3) => boolean) & { key?: string };

// What is offered depends on the scene, the plane and what can be seen, not on where the pointer is: it is found once and kept. Found afresh, several times for each move of the pointer, a face with a few holes
// took half a second a move.
const FOUND = new WeakMap<Scene, Map<string, unknown[]>>();
const KEPT_MAX = 24; // (a turning view makes a new key each time: the oldest goes)
function kept<T>(scene: Scene, pl: Plane, opts: AnchorOpts, what: string, find: () => T[]): T[] {
  if (opts.seen && opts.seen.key === undefined) return find();
  let of = FOUND.get(scene);
  if (!of) FOUND.set(scene, (of = new Map()));
  const key = `${what}|${pl.at.join()}|${normalOfPlane(pl).join()}|${opts.seen?.key ?? ""}`;
  let got = of.get(key) as T[] | undefined;
  if (!got) {
    of.set(key, (got = find()));
    if (of.size > KEPT_MAX) of.delete(of.keys().next().value!);
  }
  return got;
}
const near3 = (a: Vec3, b: Vec3, t = 1e-3): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= t;

/**
 * The short straight edges that are a curve drawn in pieces (`in_2260`): a rim made of a hundred 0.06 edges, each turning a few degrees from the last, is one curve, not a hundred lines. A line is a piece of one when it is short and, at each end, meets another
 * short body edge turning less than 25 degrees; they are no lines to be level with or square to (the curve is no straight edge to lean a line on).
 */
function curvePieces(scene: Scene): Set<Ref> {
  const get = lookup(scene);
  const short = 0.5, turn = Math.cos((25 * Math.PI) / 180);
  const ends = new Map<Ref, { ref: Ref; d: Vec3 }[]>();
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "line" || p.origin !== "body" || p.circle || p.mid) continue;
    const [a, b] = [get(p.a), get(p.b)];
    if (a?.kind !== "corner" || b?.kind !== "corner") continue;
    const d: Vec3 = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
    const len = Math.hypot(d[0], d[1], d[2]);
    if (!(len > 1e-9) || len >= short) continue;
    const u: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
    for (const [c, v] of [[p.a, u], [p.b, [-u[0], -u[1], -u[2]] as Vec3]] as const) ends.set(c, [...(ends.get(c) ?? []), { ref: p.ref, d: v }]);
  }
  const out = new Set<Ref>();
  const joined = (c: Ref, ref: Ref, d: Vec3): boolean => (ends.get(c) ?? []).some((o) => o.ref !== ref && -(o.d[0] * d[0] + o.d[1] * d[1] + o.d[2] * d[2]) > turn);
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "line" || p.origin !== "body" || p.circle || p.mid) continue;
    const mine = ends.get(p.a)?.find((o) => o.ref === p.ref);
    if (mine && joined(p.a, p.ref, mine.d) && joined(p.b, p.ref, ends.get(p.b)!.find((o) => o.ref === p.ref)!.d)) out.add(p.ref);
  }
  return out;
}

/**
 * The straight edges of the body as they fall on this plane (`in_310`, and not only the ones in it, `in_311`): a line drawn there can be level with them, parallel, square, on them. An edge that runs along the plane's
 * facing falls on a point and is left out; of two that fall on one line (the top and the bottom of a wall) the nearer to the plane is the one. `a` and `b` are the ends as they fall on the plane.
 */
export function anchorLines(scene: Scene, pl: Plane, opts: AnchorOpts = {}): AnchorLine[] {
  return kept(scene, pl, opts, "anchorLines", () => findLines(scene, pl, opts));
}
function findLines(scene: Scene, pl: Plane, opts: AnchorOpts): AnchorLine[] {
  const get = lookup(scene);
  const n = normalOfPlane(pl);
  const found: AnchorLine[] = [];
  const pieces = curvePieces(scene);
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "line" || p.origin !== "body" || p.circle || p.mid || p.piece || pieces.has(p.ref)) continue;
    const [a, b] = [get(p.a), get(p.b)];
    if (a?.kind !== "corner" || b?.kind !== "corner") continue;
    const [pa, pb] = [onto(pl, n, a.at), onto(pl, n, b.at)];
    if (Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]) < 1e-6) continue;
    const off = Math.max(Math.abs(along(pl, n, a.at)), Math.abs(along(pl, n, b.at)));
    if (off > 1e-3 && opts.seen && ![a.at, b.at, [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2, (a.at[2] + b.at[2]) / 2] as Vec3].some(opts.seen)) continue; // (out of sight)
    found.push({ ref: p.ref, a: pa, b: pb, offset: Math.max(Math.abs(along(pl, n, a.at)), Math.abs(along(pl, n, b.at))) });
  }
  // the flat faces of the body that cut the plane: the line where each does (`in_313`); where an edge is that line already, the edge stays
  for (const p of Object.values(scene.parts)) {
    const t = p.kind === "plane" && p.origin === "body" ? traceOfFace(p, pl) : null;
    if (t) found.push({ ref: p.ref, a: t[0], b: t[1], offset: 0 });
  }
  return nearest(found, (x, y) => (near3(x.a, y.a) && near3(x.b, y.b)) || (near3(x.a, y.b) && near3(x.b, y.a)));
}

/**
 * The corners of the cut where a plane cuts the body (`in_398`): the places where the lines the flat faces cut in it meet. Each is named by the faces that meet there, since a point of the cut is no part of its own: a point made on one is
 * held by being on each of those lines.
 */
export function anchorCutCorners(scene: Scene, pl: Plane): { at: Vec3; refs: Ref[] }[] {
  return kept(scene, pl, {}, "anchorCutCorners", () => findCutCorners(scene, pl));
}
function findCutCorners(scene: Scene, pl: Plane): { at: Vec3; refs: Ref[] }[] {
  const out: { at: Vec3; refs: Ref[] }[] = [];
  for (const l of anchorLines(scene, pl)) {
    if (l.offset !== 0) continue; // (the cut of a flat face: its trace, or, with the cut face a real face of the body, the edge of it that is there: the real edge wins where both fall on one line, `in_681`)
    for (const end of [l.a, l.b]) {
      const at = out.find((o) => near3(o.at, end));
      if (at) { if (!at.refs.includes(l.ref)) at.refs.push(l.ref); } else out.push({ at: end, refs: [l.ref] });
    }
  }
  return out.filter((o) => o.refs.length >= 2); // (a corner is where two of the cut's edges meet)
}

/** The corners of the body as they fall on this plane, the nearer to the plane where two fall on one place: a point or a curve drawn there can be put on them. */
export function anchorCorners(scene: Scene, pl: Plane, opts: AnchorOpts = {}): AnchorCorner[] {
  return kept(scene, pl, opts, "anchorCorners", () => findCorners(scene, pl, opts));
}
function findCorners(scene: Scene, pl: Plane, opts: AnchorOpts): AnchorCorner[] {
  const n = normalOfPlane(pl);
  const found = Object.values(scene.parts).flatMap((p): AnchorCorner[] => (p.kind === "corner" && p.origin === "body" && !(Math.abs(along(pl, n, p.at)) > 1e-3 && opts.seen && !opts.seen(p.at)) ? [{ ref: p.ref, at: onto(pl, n, p.at), offset: along(pl, n, p.at) }] : []));
  return nearest(found, (x, y) => near3(x.at, y.at));
}

/** The circular edges of the body as they fall on this plane (their circle faces the same way as the plane; its centre falls on the plane): a circle or an arc drawn there can be tied to them. */
export function anchorRounds(scene: Scene, pl: Plane, opts: AnchorOpts = {}): AnchorRound[] {
  return kept(scene, pl, opts, "anchorRounds", () => findRounds(scene, pl, opts));
}
function findRounds(scene: Scene, pl: Plane, opts: AnchorOpts): AnchorRound[] {
  const get = lookup(scene);
  const n = normalOfPlane(pl);
  const found: AnchorRound[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "line" || p.origin !== "body" || !p.circle) continue; // (an edge that is another curve is no round, `in_375`)
    const r = roundOf(get, p.ref);
    if (!r?.normal || Math.abs(r.normal[0] * n[0] + r.normal[1] * n[1] + r.normal[2] * n[2]) < 1 - 1e-4) continue;
    const offset = along(pl, n, r.center);
    if (Math.abs(offset) > 1e-3 && opts.seen) {
      const [a, b] = [get(p.a), get(p.b)];
      const samples: Vec3[] = [...(a?.kind === "corner" ? [a.at] : []), ...(b?.kind === "corner" ? [b.at] : []), ...(p.mid ? [p.mid] : [])]; // (the ends and the middle of the edge)
      if (p.circle) { // (a rim that is a circle of its own: eight points round it)
        const c = p.circle;
        const ref0: Vec3 = Math.abs(c.normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        const u0: Vec3 = [c.normal[1] * ref0[2] - c.normal[2] * ref0[1], c.normal[2] * ref0[0] - c.normal[0] * ref0[2], c.normal[0] * ref0[1] - c.normal[1] * ref0[0]];
        const ul = Math.hypot(u0[0], u0[1], u0[2]) || 1;
        const u: Vec3 = [u0[0] / ul, u0[1] / ul, u0[2] / ul];
        const v: Vec3 = [c.normal[1] * u[2] - c.normal[2] * u[1], c.normal[2] * u[0] - c.normal[0] * u[2], c.normal[0] * u[1] - c.normal[1] * u[0]];
        for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4; samples.push([c.center[0] + c.radius * (Math.cos(t) * u[0] + Math.sin(t) * v[0]), c.center[1] + c.radius * (Math.cos(t) * u[1] + Math.sin(t) * v[1]), c.center[2] + c.radius * (Math.cos(t) * u[2] + Math.sin(t) * v[2])]); }
      }
      if (!samples.some(opts.seen)) continue; // (out of sight)
    }
    found.push({ ref: p.ref, center: onto(pl, n, r.center), radius: r.radius, offset });
  }
  // the round faces of the body (a post, a hole, a piece of one): the circle each cuts across its axis (`in_313`). The plane cuts the face when it is within the face's own extent along the axis (offset 0); else the circle is only
  // where the face falls on it, as far from the plane as the nearer end of the face, and it must be seen to be offered (`in_312`)
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || p.mesh.length < 9) continue;
    const r = roundOf(get, p.ref);
    if (!r?.normal || Math.abs(r.normal[0] * n[0] + r.normal[1] * n[1] + r.normal[2] * n[2]) < 1 - 1e-4) continue;
    const m = p.mesh;
    let [lo, hi] = [Infinity, -Infinity];
    for (let i = 0; i + 2 < m.length; i += 3) { const d = along(pl, n, [m[i]!, m[i + 1]!, m[i + 2]!]); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const offset = lo <= 1e-3 && hi >= -1e-3 ? 0 : lo > 0 ? lo : hi;
    if (Math.abs(offset) > 1e-3 && opts.seen) {
      const samples: Vec3[] = [];
      const step = Math.max(3, Math.floor(m.length / 3 / 12) * 3); // (about twelve vertices of the face)
      for (let i = 0; i + 2 < m.length; i += step) samples.push([m[i]!, m[i + 1]!, m[i + 2]!]);
      if (!samples.some(opts.seen)) continue; // (out of sight)
    }
    found.push({ ref: p.ref, center: onto(pl, n, r.center), radius: r.radius, offset });
  }
  return nearest(found, (x, y) => near3(x.center, y.center) && Math.abs(x.radius - y.radius) <= 1e-3);
}

const dot3 = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** Where along its facing a point stands in the box of the body it is in (0 at the bottom, 1 at the top); with no body box, 0.5. */
const BOXES = new WeakMap<Scene, { bbox: { min: Vec3; max: Vec3 } }[]>();
/** the boxes of the scene's bodies, found once for a scene (asked once for each candidate edge: every face and edge of two gears made it a scan of all their parts each time) */
function boxesOf(scene: Scene): { bbox: { min: Vec3; max: Vec3 } }[] {
  let b = BOXES.get(scene);
  if (!b) { b = Object.values(scene.parts).flatMap((p) => (p.kind === "body" && p.bbox ? [{ bbox: p.bbox as { min: Vec3; max: Vec3 } }] : [])); BOXES.set(scene, b); }
  return b;
}
function heightIn(scene: Scene, at: Vec3, normal: Vec3): number {
  const boxes = boxesOf(scene);
  const inside = (b: { min: Vec3; max: Vec3 }) => [0, 1, 2].every((i) => at[i]! >= b.min[i]! - 1e-3 && at[i]! <= b.max[i]! + 1e-3);
  const box = boxes.find((b) => inside(b.bbox!))?.bbox ?? boxes[0]?.bbox;
  if (!box) return 0.5;
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k): Vec3 => [k & 1 ? box.max[0] : box.min[0], k & 2 ? box.max[1] : box.min[1], k & 4 ? box.max[2] : box.min[2]]);
  const along = corners.map((c) => dot3(c, normal));
  const [lo, hi] = [Math.min(...along), Math.max(...along)];
  return hi - lo < 1e-9 ? 0.5 : (dot3(at, normal) - lo) / (hi - lo);
}

/** How the name of a circle's seam point starts (`cornerNames`). */
const SEAM = "@seam:";
const CORNERS = new WeakMap<Scene, Map<Ref, string>>();
/**
 * What a corner goes by: the faces of the edges that meet there, taken from their names. None where an edge there has no name, fewer than three faces are named, or a name has a rank (`#k` goes by place and passes to
 * another corner), and none for a corner whose faces another corner of its body has too (they do not tell it apart).
 *
 * The seam point of a whole circle (a rim, one edge that ends where it starts) has two faces only. It goes by that edge's name, one with no rank and no other edge of the body's, and by the way it stands from the
 * circle's middle (item 12 of `docs/naming_field_test.md`: a changed wall moved it, and the constraint to it was marked "?" although it had gone with its circle).
 */
function cornerNames(scene: Scene): Map<Ref, string> {
  let out = CORNERS.get(scene);
  if (out) return out;
  const faces = new Map<Ref, Set<string> | null>();
  for (const p of Object.values(scene.parts)) {
    if (p.origin !== "body" || p.kind !== "line" || p.cut || p.piece || p.mid) continue;
    const stable = (p as { stable?: string }).stable;
    for (const c of [p.a, p.b]) {
      const had = faces.get(c);
      if (had === null) continue;
      faces.set(c, !stable || stable.includes("#") ? null : new Set([...(had ?? []), ...stable.split("|")]));
    }
  }
  const named = [...faces].flatMap(([c, f]): [Ref, string][] => (f && f.size >= 3 ? [[c, `@${[...f].sort().join("+")}`]] : []));
  const told = ([c, n]: [Ref, string]): string => `${(scene.parts[c] as { of?: string } | undefined)?.of ?? ""} ${n}`;
  const often = new Map<string, number>();
  for (const e of named) often.set(told(e), (often.get(told(e)) ?? 0) + 1);
  out = new Map(named.filter((e) => often.get(told(e)) === 1));
  const lines = Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "line" }> => p.origin === "body" && p.kind === "line" && !p.cut && !p.piece);
  const edgesAt = new Map<Ref, number>(), borne = new Map<string, number>();
  for (const p of lines) {
    for (const c of new Set([p.a, p.b])) edgesAt.set(c, (edgesAt.get(c) ?? 0) + 1);
    if (p.stable) borne.set(`${p.of} ${p.stable}`, (borne.get(`${p.of} ${p.stable}`) ?? 0) + 1);
  }
  for (const p of lines) {
    const c = scene.parts[p.a], round = p.circle;
    if (!round || p.a !== p.b || !p.stable || p.stable.includes("#") || edgesAt.get(p.a) !== 1 || borne.get(`${p.of} ${p.stable}`) !== 1 || c?.kind !== "corner") continue;
    const d = [0, 1, 2].map((k) => c.at[k]! - round.center[k]!), length = Math.hypot(...d);
    out.set(p.a, `${SEAM}${p.stable}:${d.map((v) => Math.round((v / length) * 1e4) / 1e4 || 0).join(",")}`);
  }
  CORNERS.set(scene, out);
  return out;
}

type Faces = Map<string, string>; // (face name -> what bounds it where it is a piece, else "")
const AT_CORNERS = new WeakMap<Scene, Map<Ref, { faces: Faces; cuts: string[] }>>();
/** The faces that meet at each corner of the body, each with what bounds it: told from the edges there, as `cornerNames` tells them. */
function cornerFaces(scene: Scene): Map<Ref, { faces: Faces; cuts: string[] }> {
  let out = AT_CORNERS.get(scene);
  if (out) return out;
  out = new Map();
  for (const p of Object.values(scene.parts)) {
    if (p.origin !== "body" || p.kind !== "line" || p.cut || p.piece || p.mid || !p.stable) continue;
    const names = p.stable.replace(/#\d+$/, "").split("|"), sides = (p.beside ?? "").split("|");
    for (const c of [p.a, p.b]) {
      let at = out.get(c);
      if (!at) out.set(c, (at = { faces: new Map(), cuts: [] }));
      for (const [i, n] of names.entries()) if (!at.faces.get(n)) at.faces.set(n, sides[i] ?? "");
      for (const cut of p.cuts ?? []) if (!at.cuts.includes(cut)) at.cuts.push(cut);
    }
  }
  AT_CORNERS.set(scene, out);
  return out;
}
/** Whether the faces at a corner now are those kept: "same", "other" (a face that keeps its name is another piece), or null. */
function cornerFits(kept: [string, string][], now: Faces, cuts: string[]): "same" | "other" | null {
  const left = new Map(now);
  // (beside a piece told by its hand, the other faces' ranks go round with the pieces: they are compared without them)
  const placed = kept.some(([, s]) => handSaid(s)), name = (n: string): string => (placed ? unranked(n) : n);
  // (pieces first, by what bounds them; then the rest by name)
  for (const [n, s] of [...kept].sort((x, y) => Number(!!y[1]) - Number(!!x[1]))) {
    const hit = [...left].find(([m, t]) => { const v = samePiece(s, t, cuts); return v === "same" || (v === null && name(m) === name(n)); });
    if (!hit) return kept.some(([m, was]) => samePiece(was, now.get(m), cuts) === "other") ? "other" : null;
    left.delete(hit[0]);
  }
  return left.size ? null : "same";
}
/** What a description keeps of the pieces it is on (`beside`, `cuts`): nothing where no face beside the part is one piece of a divided face. */
function piecesKept(scene: Scene, ref: Ref): { beside?: string; cuts?: string[] } {
  const p = scene.parts[ref];
  if (p?.kind === "corner") {
    const at = cornerFaces(scene).get(ref);
    return at && [...at.faces.values()].some(Boolean) ? { beside: [...at.faces].map(([n, s]) => `${n}=${s}`).join(";"), cuts: at.cuts } : {};
  }
  return (p?.kind === "line" || p?.kind === "plane") && p.beside ? { beside: p.beside, cuts: p.cuts ?? [] } : {};
}

/**
 * Where a description on a piece of a divided face has gone, told by what bounds the pieces (`dec_split_face_both_pieces`): a cut moved or resized hands a face's name to another piece, and the edge, corner or
 * face then under the old name, or standing at the old place, is not the one. `{ to }`: the one that is. `{ lost }`: the name is now on another piece and the kept one cannot be told. Null: read as ever.
 */
function onItsPiece(scene: Scene, kept: EdgeAnchor, inOwnBody: (r: Ref) => boolean): { to: Ref } | { lost: true } | null {
  if (!kept.beside || !kept.name || kept.name.startsWith(SEAM)) return null;
  const cuts = kept.cuts ?? [];
  let all: { ref: Ref; fit: "same" | "other" | null; named: boolean }[];
  if (kept.kind === "point") {
    const faces = kept.beside.split(";").map((t): [string, string] => { const at = t.lastIndexOf("="); return [t.slice(0, at), t.slice(at + 1)]; });
    const names = cornerNames(scene);
    all = [...cornerFaces(scene)].map(([ref, at]) => ({ ref, fit: cornerFits(faces, at.faces, cuts), named: names.get(ref) === kept.name }));
  } else {
    const face = kept.kind === "face";
    const base = (n: string): string => (face ? n : n.replace(/#\d+$/, ""));
    all = Object.values(scene.parts).flatMap((p) => {
      if (p.origin !== "body" || p.kind !== (face ? "plane" : "line") || !("stable" in p) || !p.stable) return [];
      const beside = (p as { beside?: string }).beside;
      const fit = face ? sameSide(kept.beside, beside, cuts) : edgeFits({ name: kept.name!, beside: kept.beside! }, { name: p.stable, ...(beside ? { beside } : {}) }, cuts);
      return [{ ref: p.ref, fit, named: base(p.stable) === base(kept.name!) }];
    });
  }
  // (something has the name and is not another piece: as ever)
  if (all.some((x) => x.named && x.fit !== "other")) return null;
  let found = all.filter((x) => x.fit === "same");
  // (its own body's first: of two bodies a cut leaves, the names can pass from one to the other as the faces' do)
  if (found.length > 1) found = found.filter((x) => inOwnBody(x.ref));
  const rank = /#\d+$/.exec(kept.name)?.[0];
  if (found.length > 1 && rank) found = found.filter((x) => (scene.parts[x.ref] as { stable?: string }).stable?.endsWith(rank));
  if (found.length === 1) return { to: found[0]!.ref };
  return all.some((x) => x.named) ? { lost: true } : null;
}

/** How a circular edge, a straight edge or a corner of the body looks now, or null if the part is none of these. `axis`: the facing of the sketch's plane, for a straight edge and a corner. */
function describeEdge(scene: Scene, ref: Ref, axis: Vec3 | null): EdgeAnchor | null {
  const get = lookup(scene);
  const p = get(ref);
  if (p?.origin !== "body") return null;
  const r = roundOf(get, ref);
  if (r?.anchor && r.normal) return { center: [...r.center] as [number, number, number], radius: r.radius, normal: [...r.normal] as [number, number, number], t: heightIn(scene, r.center, r.normal) };
  if (p.kind === "plane" && p.mesh && p.mesh.length >= 9 && !p.curved && !p.round && !p.rounded) { // a flat face: where it is and which way it faces (`in_313`)
    const m = p.mesh;
    let [x, y, z, k] = [0, 0, 0, 0];
    for (let i = 0; i + 2 < m.length; i += 3) { x += m[i]!; y += m[i + 1]!; z += m[i + 2]!; k++; }
    const centre: [number, number, number] = [x / k, y / k, z / k];
    const nf = normalOfPlane(p);
    return { kind: "face", center: centre, radius: 0, normal: [...nf] as [number, number, number], t: heightIn(scene, centre, nf) };
  }
  if (!axis) return null;
  const ax = [...axis] as [number, number, number];
  if (p.kind === "corner") return { kind: "point", center: [...p.at] as [number, number, number], radius: 0, normal: ax, t: heightIn(scene, p.at, axis), axis: ax };
  if (p.kind === "line" && !p.circle && !p.mid) {
    const [a, b] = [get(p.a), get(p.b)];
    if (a?.kind !== "corner" || b?.kind !== "corner") return null;
    const d: Vec3 = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
    const len = Math.hypot(d[0], d[1], d[2]);
    if (len < 1e-9) return null;
    const mid: [number, number, number] = [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2, (a.at[2] + b.at[2]) / 2];
    return { kind: "line", center: mid, radius: len / 2, normal: [d[0] / len, d[1] / len, d[2] / len], t: heightIn(scene, mid, axis), axis: ax };
  }
  return null;
}

const ranksAt = (scene: Scene, ref: Ref): number | undefined => (scene.parts[ref] as { ranked?: number } | undefined)?.ranked;

/** A description answered with "Keep it" on a ranked line, written again from the piece it is on, so that the piece is not asked about again. */
export function redescribed(scene: Scene, ref: Ref, a: EdgeAnchor): EdgeAnchor {
  if (a.kind !== "line" || !a.name || !/\|.*#\d+$/.test(a.name)) return a;
  const now = describeEdge(scene, ref, (a.axis ?? a.normal) as Vec3);
  const name = (scene.parts[ref] as { stable?: string } | undefined)?.stable;
  if (!now || !name) return a;
  const same = dot3(now.normal, a.normal) >= 0; // (its direction stays the one the relation's side is counted from)
  return { ...a, ...now, name, ...piecesKept(scene, ref), ...(ranksAt(scene, ref) ? { ranked: ranksAt(scene, ref)! } : {}), normal: same ? now.normal : [-now.normal[0], -now.normal[1], -now.normal[2]], after: scene.steps[scene.steps.length - 1]?.id ?? "" };
}

/** The relation with a description of each part of the body it names (a circular edge, a straight edge, a corner), so that the part can be found again (`in_309`, `in_310`). */
export function withAnchors(scene: Scene, rel: Relation): Relation {
  const get = lookup(scene);
  const drawn = rel.parts.map((r) => get(r)).find((p) => p?.origin === "drawn" && p.kind !== "plane" && "plane" in p && p.plane);
  const pl = drawn && "plane" in drawn && drawn.plane ? get(drawn.plane) : undefined;
  const axis = pl?.kind === "plane" ? normalOfPlane(pl) : null; // (the facing of the sketch the relation is in)
  const anchors: Record<string, EdgeAnchor> = { ...(rel.anchors ?? {}) };
  const after = scene.steps[scene.steps.length - 1]?.id ?? "";
  for (const r of rel.parts) if (!(r in anchors)) {
    const a = describeEdge(scene, r, axis);
    const of = get(r)?.of, owner = of ? get(of) : undefined, body = owner?.kind === "body" ? owner.id : undefined;
    const named = a?.kind === "point" ? cornerNames(scene).get(r) : (get(r) as { stable?: string } | undefined)?.stable;
    if (a) anchors[r] = { ...a, after, ...(body ? { body } : {}), ...(named ? { name: named } : {}), ...(a.kind === "line" && ranksAt(scene, r) ? { ranked: ranksAt(scene, r)! } : {}), ...(named ? piecesKept(scene, r) : {}) };
  }
  return Object.keys(anchors).length ? { ...rel, anchors } : rel;
}

/**
 * The description as the body has it now (`dec_normal_cad_sketches` stage 4, `in_1963`): taken through the moves, turns and scales its body has had since it was written. A relation to an edge of a body is a reference:
 * it follows the body wherever a step takes it, and is looked for by likeness only for what else changed. One written before this was kept (no `after`) is as it was.
 */
function carried(scene: Scene, a: EdgeAnchor): EdgeAnchor {
  if (a.after === undefined) return a;
  const from = a.after === "" ? -1 : scene.steps.findIndex((st) => st.id === a.after);
  if (from < 0 && a.after !== "") return a;
  let m: Rigid = NONE;
  for (const st of scene.steps.slice(from + 1)) {
    if (st.params.body && st.params.body !== a.body) continue; // (a move of another body alone)
    if (!st.params.body && a.body && leftAlone(scene.steps, st, String(a.body))) continue; // (a step of the whole model leaves a body made later than itself as it is, `in_3017`, `leftAlone`)
    const r = motionOf(st);
    if (r) m = compose(m, r);
  }
  if (m === NONE) return a;
  const kind = a.kind ?? "circle";
  // (a corner's `normal` and every `axis` are the facing of the sketch's plane, which stays)
  return { ...a, center: applyPoint(m, a.center) as [number, number, number], radius: a.radius * m.k, ...(kind === "point" ? {} : { normal: applyDir(m, a.normal) as [number, number, number] }) };
}

/**
 * A relation measured from a straight edge keeps `side`: which side of the edge's line the corner was on, counted from the edge's own direction (a to b). The edge the relation is moved to may run the other way (the body's
 * name for an edge starts at whichever end it lists first): the side is turned with it, and the description's direction too, or the corner is thrown to the far side of the edge it was dimensioned from (`gaps-02`).
 */
function turnedWith(scene: Scene, rel: Relation, was: EdgeAnchor, to: Ref): { params: Relation["params"]; anchor: EdgeAnchor } | null {
  if (was.kind !== "line" || rel.kind !== "distance") return null; // (a corner's distance from a line: the one relation whose `side` is counted from the line's direction)
  const get = lookup(scene);
  if (rel.parts.some((q) => get(q)?.kind === "line")) return null; // (a gap between two lines is counted from the first of them: not told apart here)
  const p = get(to);
  if (p?.kind !== "line") return null;
  const [a, b] = [get(p.a), get(p.b)];
  if (a?.kind !== "corner" || b?.kind !== "corner") return null;
  const d: Vec3 = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-9 || dot3(d, was.normal) / len >= 0) return null; // (running the same way, or not enough to say)
  const side = rel.params?.side ?? 1; // (a relation kept with no side is on side 1, as the solver reads it: turned with the edge like any other)
  return { params: { ...rel.params, side: -side }, anchor: { ...was, normal: [-was.normal[0], -was.normal[1], -was.normal[2]] } };
}

/** Two names of edges that differ only by the rank `#k` at their end. */
const samePieceName = (a: string, b: string): boolean => a.includes("|") && a !== b && a.replace(/#\d+$/, "") === b.replace(/#\d+$/, "");

/**
 * A straight edge found by a ranked name `A|B#k` whose line is in another number of pieces than when it was described, and that stands off the stretch the picked one had: ranks go by place, so the name passed to a sibling piece. The one sibling on the old stretch that has one of the picked piece's ends, else the piece
 * found; either way not sure (`facenames.mjs`, `passedOn`). Null: as many pieces as then, or no record of how many; the piece is on its old stretch, has its old length (it was moved as it is) or has no sibling.
 */
function passedOn(scene: Scene, to: Ref, name: string, want: EdgeAnchor): Ref | null {
  if (want.kind !== "line" || !want.ranked || !/\|.*#\d+$/.test(name) || ranksAt(scene, to) === want.ranked) return null;
  const run = (ref: Ref): { radius: number; on: boolean } | null => {
    const now = describeEdge(scene, ref, (want.axis ?? want.normal) as Vec3);
    if (!now || now.kind !== "line" || Math.abs(dot3(now.normal, want.normal)) < 1 - 1e-6) return null;
    const apartAlong = Math.abs(dot3(now.center, want.normal) - dot3(want.center, want.normal));
    return { radius: now.radius, on: apartAlong < now.radius + want.radius - 1e-6 };
  };
  const found = run(to);
  if (!found || found.on || Math.abs(found.radius - want.radius) < 1e-3) return null;
  const base = name.replace(/#\d+$/, "");
  const siblings = Object.values(scene.parts).filter((p) => { const s = (p as { stable?: string }).stable; return p.origin === "body" && p.kind === "line" && p.ref !== to && !!s && s.replace(/#\d+$/, "") === base; });
  if (!siblings.length) return null;
  // (and has one of the ends the picked piece had: a piece that merely covers the old stretch, after the cuts were moved, is another one)
  const endsOf = (e: { center: Vec3; radius: number }): Vec3[] => [-1, 1].map((s) => [0, 1, 2].map((k) => e.center[k]! + s * e.radius * want.normal[k]!) as unknown as Vec3);
  const sharesEnd = (ref: Ref): boolean => {
    const now = describeEdge(scene, ref, (want.axis ?? want.normal) as Vec3);
    return !!now && endsOf(now).some((p) => endsOf(want).some((q) => near3(p, q)));
  };
  const there = siblings.filter((p) => run(p.ref)?.on && sharesEnd(p.ref));
  return there.length === 1 ? there[0]!.ref : to;
}
/** Whether the edge with this ref has the length and direction the anchor describes: the same line, wherever it is now. */
function sameShape(scene: Scene, ref: Ref, kept: EdgeAnchor): boolean {
  const now = describeEdge(scene, ref, (kept.axis ?? kept.normal) as Vec3);
  return !!now && Math.abs(now.radius - kept.radius) < 1e-3 && Math.abs(dot3(now.normal, kept.normal)) > 1 - 1e-6;
}
/**
 * The relations whose part of the body is gone (the body changed: a depth, a size, a chamfer) name the one that looks most like it now (`dec_stable_references`: names first, geometry as the fallback). A circular edge: facing the same way,
 * its centre and radius changed least, at the same height in the body; a straight edge: parallel, its middle moved least across the sketch's plane, its length changed least, at the same height; a corner: moved least across the plane, at the
 * same height. Only a clear winner is taken; with none, or two that are alike, the relation is left pointing at nothing and is listed in `lost`.
 */
export function rebindAnchors(scene: Scene): { scene: Scene; lost: string[]; /** the relations moved to another edge: the body was reshaped under them */ moved: ReadonlySet<string> } {
  if (!scene.relations.some((r) => r.anchors)) return { scene, lost: [], moved: new Set() };
  const get = lookup(scene);
  const kindOf = (a: EdgeAnchor) => a.kind ?? "circle";
  const now: { ref: Ref; kind: string; a: EdgeAnchor }[] = [];
  const seen = { circle: false, line: false, point: false, face: false };
  const lazy = (kind: "circle" | "line" | "point" | "face") => {
    if (seen[kind]) return;
    seen[kind] = true;
    for (const p of Object.values(scene.parts)) {
      if (p.origin !== "body") continue;
      const isCircle = (p.kind === "line" && !!p.circle) || (p.kind === "plane" && !!roundOf(get, p.ref)); // (a rim, or a round face)
      const isLine = p.kind === "line" && !p.circle && !p.mid; // (a straight edge: another curve is neither, `in_375`)
      const isFace = p.kind === "plane" && !isCircle && !!p.mesh && !p.curved && !p.round && !p.rounded;
      if (kind === "circle" ? !isCircle : kind === "line" ? !isLine : kind === "face" ? !isFace : p.kind !== "corner") continue;
      const a = describeEdge(scene, p.ref, [0, 0, 1]); // (the axis is only the stand-in for the height: it is replaced below by the one each relation kept)
      if (a) now.push({ ref: p.ref, kind, a });
    }
  };
  const lost: string[] = [];
  const bodyOf = (ref: Ref): string | undefined => { const of = get(ref)?.of, owner = of ? get(of) : undefined; return owner?.kind === "body" ? owner.id : undefined; };
  const bodies = new Set(Object.values(scene.parts).flatMap((p) => (p.kind === "body" && p.id ? [p.id] : [])));
  const relations = scene.relations.map((rel) => {
    if (!rel.anchors) return rel;
    let parts = rel.parts;
    let anchors = rel.anchors;
    let params = rel.params;
    const follow = (to: Ref, kept: EdgeAnchor): EdgeAnchor => { const t = turnedWith(scene, { ...rel, params }, kept, to); if (!t) return kept; params = t.params; return t.anchor; };
    /** Sets or clears the mark of a guess on the anchor of `at`. */
    const mark = (at: Ref, guessed: boolean): void => { const a = anchors[at]; if (!a || !!a.guessed === guessed) return; const { guessed: _was, ...rest } = a; anchors = { ...anchors, [at]: guessed ? { ...rest, guessed: 1 } : rest }; };
    for (const [i, ref] of rel.parts.entries()) {
      const kept = rel.anchors[ref];
      const there = get(ref) as { stable?: string } | undefined;
      // (not a named part of the body, or still there; a part standing at the old place that has another lasting name is not the one: an equal hole came to stand where the first was, `in_3037`, item 23)
      if (!kept) continue;
      // (the face beside it that was picked may have handed its name to another piece: told by what bounds each, before the name or the place is believed)
      const told = onItsPiece(scene, kept, (r) => !(bodies.has(kept.body ?? "") && bodyOf(r) !== undefined && bodyOf(r) !== kept.body));
      // (what stands at the old place is another piece: the relation is marked where it is, "?"; with nothing there it is lost)
      if (told && "lost" in told) { if (there) mark(ref, true); else lost.push(rel.id); continue; }
      if (told) {
        const to = told.to;
        const name = kept.kind === "point" ? cornerNames(scene).get(to) : (get(to) as { stable?: string }).stable;
        const at: EdgeAnchor = follow(to, { ...kept, ...(name ? { name, ...piecesKept(scene, to) } : {}), ...(kept.kind !== "point" && ranksAt(scene, to) ? { ranked: ranksAt(scene, to)! } : {}) });
        parts = parts.map((q, k) => (k === i ? to : q));
        const { [ref]: _was, ...others } = anchors;
        anchors = { ...others, [to]: at };
        mark(to, false);
        continue;
      }
      // a corner is told by the faces that meet at it (`cornerNames`): the one corner of its body with them is it. One still at the place stays unless its own is elsewhere.
      if (kept.kind === "point" && kept.name?.startsWith("@")) {
        const own = [...cornerNames(scene)].filter(([c, n]) => n === kept.name && !(bodies.has(kept.body ?? "") && bodyOf(c) !== undefined && bodyOf(c) !== kept.body)).map(([c]) => c);
        if (there && cornerNames(scene).get(ref) === kept.name) { mark(ref, false); continue; }
        if (own.length === 1) { const to = own[0]!; parts = parts.map((q, k) => (k === i ? to : q)); const { [ref]: _was, ...others } = anchors; anchors = { ...others, [to]: kept }; mark(to, false); continue; }
        if (there) continue;
      }
      if (there && !(kept.name && there.stable && there.stable !== kept.name)) {
        if (kept.guessed) { // (cleared when the name is there again, on the stretch it had, or with no name, the very place)
          const now = kept.name ? null : describeEdge(scene, ref, (kept.axis ?? kept.normal) as Vec3), want = kept.name ? null : carried(scene, kept);
          if (kept.name ? there.stable === kept.name && !passedOn(scene, ref, kept.name, carried(scene, kept)) : !!now && near3(now.center, want!.center) && Math.abs(now.radius - want!.radius) <= 1e-3) mark(ref, false);
        } else if (kept.name && there.stable === kept.name) { // (the number it had is there, but the rank may have passed to another piece)
          const to = passedOn(scene, ref, kept.name, carried(scene, kept));
          if (to && to !== ref) { parts = parts.map((q, k) => (k === i ? to : q)); const { [ref]: _was, ...others } = anchors; anchors = { ...others, [to]: follow(to, kept) }; }
          if (to) mark(to, true);
        }
        continue;
      }
      // (the same line in the same place under another rank: a line between the same two faces was cut again and the ranks, which go by place, passed along. It is kept, under the name it has now; following the old rank would jump to another piece)
      // (not when the edge that has the old name is the anchor's own line moved: then a sibling came to stand in its place, equal pieces a pitch apart moved by the pitch)
      const movedOn = (): boolean => Object.values(scene.parts).some((p) => p.origin === "body" && p.kind === "line" && p.ref !== ref && (p as { stable?: string }).stable === kept!.name && sameShape(scene, p.ref, kept!));
      if (kept.guessed && there?.stable && kept.name && samePieceName(there.stable, kept.name)) continue; // (not sure which piece: the description and its mark stay until it is answered)
      if (there?.stable && kept.name && samePieceName(there.stable, kept.name) && !movedOn()) { anchors = { ...anchors, [ref]: { ...kept, name: there.stable, ...(ranksAt(scene, ref) ? { ranked: ranksAt(scene, ref)! } : {}) } }; mark(ref, false); continue; }
      // by its lasting name first: the edge or face the body has under that name now is the one, however the body changed underneath (`dec_normal_cad_sketches` stage 6, `in_1975`)
      const bearing = kept.name && !kept.name.startsWith("@") ? Object.values(scene.parts).filter((p) => p.origin === "body" && (p.kind === "line" || p.kind === "plane")) as { ref: Ref; stable?: string; stableAlso?: string[] }[] : [];
      const own = bearing.filter((p) => p.stable === kept.name);
      const same = own.length ? own : bearing.filter((p) => p.stableAlso?.includes(kept.name!)); // (a name it only answers to, as in a file saved before it had its own)
      if (same.length === 1) {
        const off = passedOn(scene, same[0]!.ref, kept.name!, carried(scene, kept)), to = off ?? same[0]!.ref;
        if (to !== ref) { parts = parts.map((q, k) => (k === i ? to : q)); const { [ref]: _was, ...others } = anchors; anchors = { ...others, [to]: follow(to, kept) }; mark(to, !!off); continue; }
      }
      if (there) { mark(ref, !(there as { stableAlso?: string[] }).stableAlso?.includes(kept.name!)); continue; } // (it is there under another name and the old name is nowhere or in two places: left as it was, and said, `in_3487`)
      const want = carried(scene, kept); // (where the body's moves since have taken it)
      const kind = kindOf(want) as "circle" | "line" | "point" | "face";
      lazy(kind);
      const axis = (want.axis ?? want.normal) as Vec3;
      const scored = now
        .filter((e) => e.kind === kind && !(bodies.has(kept.body ?? "") && bodyOf(e.ref) !== undefined && bodyOf(e.ref) !== kept.body)) // (never to another body's edge while its own body is there)
        .flatMap((e) => {
          const cand = kind === "circle" || kind === "face" ? e.a : describeEdge(scene, e.ref, axis);
          if (!cand) return [];
          // not facing / running the same way (a face must face the same way, not the opposite one); a wall or an edge may turn a little when a size changes (a tangent line between two circles), so up to eight degrees, with the turn counted against it
          const cosine = dot3(cand.normal, want.normal);
          const loose = kind === "face" || kind === "line";
          if (kind === "face" ? cosine < 0.99 : kind === "line" ? Math.abs(cosine) < 0.99 : kind !== "point" && Math.abs(cosine) < 1 - 1e-4) return [];
          const turn = loose ? 30 * Math.acos(Math.min(1, Math.abs(cosine))) : 0;
          const d = [cand.center[0] - want.center[0], cand.center[1] - want.center[1], cand.center[2] - want.center[2]];
          const ax = (kind === "circle" || kind === "face" ? want.normal : axis) as readonly number[];
          const along = dot3(d, ax);
          const across = Math.hypot(d[0]! - along * ax[0]!, d[1]! - along * ax[1]!, d[2]! - along * ax[2]!);
          return [{ ref: e.ref, score: (kind === "face" ? Math.abs(along) : across + Math.abs(cand.radius - want.radius)) + 5 * Math.abs(cand.t - want.t) + turn }]; // (a face is judged by how far along its facing it moved, not by how it grew)
        })
        .sort((x, y) => x.score - y.score);
      const [best, next] = scored;
      const reach = kind === "point" || kind === "face" ? 3 : 0.6 * want.radius + 1;
      if (!best || best.score > reach || (next && next.score - best.score < 0.5)) { lost.push(rel.id); continue; }
      parts = parts.map((q, k) => (k === i ? best.ref : q));
      const { [ref]: _old, ...rest } = anchors;
      anchors = { ...rest, [best.ref]: follow(best.ref, kept) }; // (the description stays the one it was made with, but for its direction: the next change is judged against it)
      // (not where the body's moves took it, so told by likeness. Said when the name it had is gone, or with no name, when another was nearly as like: a corner moved by a change of size is the one there is, `in_3487`)
      // (a seam point whose name is found nowhere, its circle turned or gone, is judged as one with no name, as it was before it had one)
      mark(best.ref, best.score >= 1e-3 && ((!!kept.name && !kept.name.startsWith(SEAM)) || (!!next && next.score <= best.score * 2)));
    }
    return parts === rel.parts && anchors === rel.anchors ? rel : { ...rel, parts, anchors, ...(params ? { params } : {}) }; // (a new piece number alone is kept too: the next change of the body is followed by it)
  });
  return { scene: relations.some((r, i) => r !== scene.relations[i]) ? { ...scene, relations } : scene, lost, moved: new Set(relations.flatMap((r, i) => (r.parts !== scene.relations[i]!.parts ? [r.id] : []))) };
}

/**
 * The command with each relation it adds already described (`withAnchors`): what is saved is the command, and a file opened in the browser is replayed before the kernel has answered, when the body is not there to describe;
 * the description made when the relation was, is in the command (`in_316`).
 */
export function describedCommand<C extends { type: string }>(scene: Scene, c: C): C {
  const cmd = c as unknown as { type: string; relation?: Relation; commands?: { type: string }[] };
  if (cmd.type === "addRelation" && cmd.relation) return { ...c, relation: withAnchors(scene, cmd.relation) } as C;
  if (cmd.type === "batch" && cmd.commands) return { ...c, commands: cmd.commands.map((x) => describedCommand(scene, x)) } as C;
  return c;
}
