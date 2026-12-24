// Holes (and the hardware in them) from before they kept their face are given the record just before a change (`dec_fastener_holes_follow_face`): from the model as it stands before the command, and only where
// there is one answer: the face has the rim of the hole round its mouth, and every face that does says the same. Nothing is moved by this, and nothing is done on opening a file. A screw that "Screw in" put
// into a hole before it kept which one is given that the same way.
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, length, normalize } from "../math/vec.ts";
import type { Ref } from "../shared/ref.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { figureRefs, isSuppressed } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { NONE, applyPoint, applyDir } from "../operation/frames.ts";
import { normalOfPlane } from "../operation/part.ts";
import type { Plane } from "../operation/part.ts";
import { holeOfStep, screwOfStep } from "../operation/fasteners.ts";
import type { HoleRecord } from "../operation/fasteners.ts";
import { hostFrame, motionTo, motionUsed, rimRound, movedBodies } from "../operation/holehost.ts";
import type { HostRecord } from "../operation/holehost.ts";
import { hostOfFace, namedHost } from "./faceedit.ts";

const bodyFaces = (s: Scene): Plane[] => Object.values(s.parts).flatMap((p) => (p.kind === "plane" && p.origin === "body" && p.mesh?.length ? [p] : []));

/**
 * The record of the face that the point `mouth` of the step at `i` is on, the way `dir` out of the body (both as that step sees the model), with the rim of a hole of this size round it; null when there is none,
 * or two that do not agree. A face known only by its name is taken only when no step after the hole changes a shape, since the name says where it is now.
 */
function recordFor(s: Scene, i: number, mouth: Vec3, dir: Vec3, size: string): HostRecord | null {
  const onlyMoves = s.steps.slice(i + 1).every((x) => x.type === "move" || x.type === "rotate" || x.type === "scale" || x.params.fcut !== undefined || !!holeOfStep(x) || !!screwOfStep(x));
  const found: HostRecord[] = [];
  for (const body of movedBodies(s.steps, i)) {
    const m = motionTo(s.steps, i, s.steps.length, body, dir);
    if (!m) continue;
    const at = applyPoint(m, mouth), way = normalize(applyDir(m, dir));
    for (const f of bodyFaces(s)) {
      if (f.rounded) continue;
      if (!f.curved && (dot(normalOfPlane(f), way) < 1 - 1e-6 || Math.abs(dot(way, sub(at, f.at))) > 1e-3)) continue;
      if (!rimRound(f, at, size)) continue;
      const rec = f.curved ? null : hostOfFace(s, f.ref);
      if (rec) {
        const then = hostFrame(s, rec, i); // (the face as the hole's own step sees it)
        if (then && dot(then.n, dir) > 1 - 1e-6 && Math.abs(dot(then.n, sub(mouth, then.o))) < 1e-3) found.push({ ...rec, f: then });
      } else if (onlyMoves && m.k === 1 && length(sub(at, mouth)) < 1e-6 && length(sub(way, dir)) < 1e-6) {
        const named = namedHost(s, f.ref, mouth, dir);
        if (named) found.push(named);
      }
    }
  }
  return found.length && found.every((r) => r.id === found[0]!.id && r.kind === found[0]!.kind && r.face === found[0]!.face) ? found[0]! : null;
}

/** The middle of what a step draws: of its circle, else of the corners of its lines. */
export function middleOf(s: Scene, st: Step): Vec3 | null {
  const pts: Vec3[] = [];
  for (const r of figureRefs(st)) {
    const p = s.parts[r];
    const ends = p?.kind === "circle" ? [p.center] : p?.kind === "line" ? [p.a, p.b] : [];
    for (const e of ends) { const c = s.parts[e as Ref]; if (c?.kind === "corner") pts.push(c.at); }
  }
  return pts.length ? scale(pts.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / pts.length) : null;
}
const offAxis = (p: Vec3, hole: HoleRecord): number => { const d = sub(p, hole.at); return length(sub(d, scale(hole.dir, dot(d, hole.dir)))); };
/** How far into the body what a hole's step draws goes. */
function depthOf(s: Scene, st: Step, hole: HoleRecord): number {
  let low = 0;
  for (const r of figureRefs(st)) { const l = s.parts[r]; if (l?.kind === "line") for (const e of [l.a, l.b]) { const c = s.parts[e]; if (c?.kind === "corner") low = Math.min(low, dot(sub(c.at, hole.at), hole.dir)); } }
  return -low;
}

/** Whether a screw or a washer stands on the axis of the hole a step cut. */
export function hardwareIn(s: Scene, id: string): boolean {
  const st = s.steps.find((x) => x.id === id), hole = st ? holeOfStep(st) : null;
  return !!hole && s.steps.some((x) => (!!screwOfStep(x) || /^Washer M\d+$/.test(String(x.params.label ?? ""))) && ((mid) => !!mid && offAxis(mid, hole) < 1e-2)(screwOfStep(x)?.at ?? middleOf(s, x)));
}

const set = (id: string, params: Record<string, number | string>): Command => ({ type: "setStepParams", id, params });

/** The changes that give every hole, and what is in it, its record, where one can be told. Empty when there is nothing to do. */
export function adoptHoles(s: Scene): Command[] {
  const out: Command[] = [];
  s.steps.forEach((st, i) => {
    const hole = st.params.host === undefined && !isSuppressed(st) ? holeOfStep(st) : null;
    if (!hole) return;
    const dir = normalize(hole.dir);
    const near = recordFor(s, i, hole.at, dir, hole.size);
    if (!near) return;
    // the far face of a hole that goes right through: a face looking the other way that the drawing reaches past, with the rim round the axis
    let far: HostRecord | null = null;
    const depth = depthOf(s, st, hole), back: Vec3 = scale(dir, -1);
    for (const body of movedBodies(s.steps, i)) {
      const m = motionTo(s.steps, i, s.steps.length, body, dir);
      if (!m || far) continue;
      const way = normalize(applyDir(m, back)), mouth = applyPoint(m, hole.at);
      for (const f of bodyFaces(s)) {
        if (f.curved || f.rounded || dot(normalOfPlane(f), way) < 1 - 1e-6) continue;
        const d = dot(sub(f.at, mouth), way) / m.k;
        if (d > 1e-3 && d < depth - 1e-3) far ??= recordFor(s, i, add(hole.at, scale(back, d)), back, hole.size);
      }
    }
    out.push(set(st.id, { host: JSON.stringify(near), ...(far ? { hfar: JSON.stringify(far) } : {}) }));
    // the screw, washer and nuts that went in with it stand on its axis; the far nut takes the far face
    let screwBefore = false;
    for (let j = i + 1; j < s.steps.length; j++) {
      const x = s.steps[j]!;
      const isScrew = !!screwOfStep(x);
      const hardware = isScrew || /^(Nut|Washer) M\d+$/.test(String(x.params.label ?? "")) || (screwBefore && x.params.mode === "cut") || (st.params.fcut !== undefined && x.params.fcut === st.params.fcut && !holeOfStep(x));
      screwBefore = isScrew;
      const mid = hardware && x.params.host === undefined ? screwOfStep(x)?.at ?? middleOf(s, x) : null;
      if (!mid || offAxis(mid, hole) > 1e-2) continue;
      const below = !!far?.f && dot(sub(mid, hole.at), dir) < dot(sub(far.f.o, hole.at), dir) / 2; // (the far nut and its pocket: nearer the far face)
      const rec = below ? far : near;
      if (rec) out.push(set(x.id, { host: JSON.stringify(rec) }));
    }
  });
  return [...out, ...adoptScrews(s)];
}

/** A "Screw in" made before it kept its hole: the hole whose seat the screw stands on. */
function adoptScrews(s: Scene): Command[] {
  const out: Command[] = [];
  s.steps.forEach((mv, i) => {
    if (mv.type !== "move" || mv.params.into !== undefined || !/^Screw M\d+ into its hole$/.test(String(mv.params.label ?? ""))) return;
    const body = String(mv.params.body ?? "");
    const at = s.steps.findIndex((x) => body === `x_${x.id}` || body.startsWith(`x_${x.id}.`));
    const screw = at < 0 ? null : screwOfStep(s.steps[at]!);
    if (!screw) return;
    let seat = screw.seat, way = screw.dir, m = NONE as typeof NONE | null;
    for (let j = at + 1; j <= i && m; j++) { const x = s.steps[j]!; if (x.params.body !== body) continue; m = motionUsed(x); if (m) { seat = applyPoint(m, seat); way = applyDir(m, way); } }
    if (!m) return;
    const hits: Record<string, number | string>[] = [];
    s.steps.slice(0, i).forEach((h, k) => {
      const hole = isSuppressed(h) ? null : holeOfStep(h);
      if (!hole) return;
      for (const b of movedBodies(s.steps, k)) {
        const hm = b === body ? null : motionTo(s.steps, k, i, b, hole.dir);
        if (!hm) continue;
        const mouth = applyPoint(hm, hole.at), dir = normalize(applyDir(hm, hole.dir));
        if (dot(dir, normalize(way)) < 1 - 1e-6 || length(sub(seat, add(mouth, scale(dir, -hole.seat)))) > 1e-3) continue;
        hits.push({ into: h.id, ...(b ? { ibody: b } : {}), ix: mouth[0], iy: mouth[1], iz: mouth[2], idx: dir[0], idy: dir[1], idz: dir[2] });
        break;
      }
    });
    if (hits.length === 1) out.push(set(mv.id, hits[0]!));
  });
  return out;
}
