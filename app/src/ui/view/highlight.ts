// The highlight (`in_073` to `in_075`): a thin ring on the surface under the pointer, the teal that spreads over a clicked surface from where it was clicked, teal lines and
// balls for picked lines and corners, amber for what a relation ties the selection to.
import { sketchIdOf, isConstruction } from "../../interaction/api.ts";
import * as THREE from "three";
import type { Scene, Ref, Vec3 } from "../../interaction/api.ts";
import { outlineOf, lookup, settings, normalOfPlane, faceEdges, edgeCentre, sketchOfEdge, splineWorld } from "../../interaction/api.ts";
import type { Camera } from "../../interaction/camera.ts";
import { surfaceTriangles } from "../../interaction/surfaces.ts";
import { centreDots } from "../../interaction/centredots.ts";
import { reachAt } from "../../interaction/camera.ts";
import { hoverOrb, selectOrb, fullOrb, orbMaterial, selectedLook } from "../orb.ts";
import type { Pen } from "./pen.ts";
import { borrowedMesh, keptMesh, rangesOf, type Borrowed } from "./shared.ts";
import { clearGroup, trisMesh, ringOf, sphereAt, spheresAt, rgb } from "./pen.ts";
import { UNIT } from "../../shared/style.ts";

export interface Highlight {
  /** drawn through whatever is in front of it (`in_2022`): for a moment after a row of a list chose what is selected */
  through?: number;
  /** the sketch that is open (null: a new one): what belongs to it is lit through the bodies in front of it, all the time (`in_2164`); undefined when none is open */
  seeThrough?: string | null;
  /** the triangles of the bodies of several that are selected or pointed at (ranges of the index list of the mesh): the fill of a body is all of them, not only the faces that are parts (`in_867`) */
  bodyTris?: Record<string, [number, number][]>;
  /** bodies drawn away from their place (the exploded view): their light is drawn as far away */
  shifts?: Record<string, readonly [number, number, number]>;
  hover: Ref | undefined;
  /** the point under the pointer on the hovered surface, for the ring */
  hoverPoint: Vec3 | null;
  /** a sketch is being drawn on or a tool is in use: the middle points of curves show only then (`in_2132`) */
  sketching?: boolean;
  selection: readonly Ref[];
  /** what the row of a list under the pointer is about (`in_3179`): lit as what is selected is, and through whatever is in front of it */
  listed?: readonly Ref[];
  /** the parts a focused relation ties the selection to */
  amber?: readonly Ref[];
  /** the parts a constraint that is made ties, while its bubble is pointed at or open: green, the colour of what is applied (`in_1916`) */
  held?: readonly Ref[];
  /** what a refused change would have broken: mild red, fading */
  red?: { refs: readonly Ref[]; alpha: number };
  /** what already held when it was asked for again: green, fading (`in_1103`) */
  green?: { refs: readonly Ref[]; alpha: number };
  /** the copies a repeat that is open would make: they do not exist yet, so they pulse in a soft teal (`in_244`) */
  temp?: readonly Ref[];
  /** the last selected surface spreads its colour from where it was clicked */
  spread: { ref: Ref; point: Vec3; startMs: number } | null;
}
type Kind = "select" | "hover" | "amber" | "held" | "red" | "green" | "temp";

const AXIS_LEN = 30; // the world axes are lines too: pointing at one highlights it to that length
const { tied: AMBER, refused: RED, held: GREEN } = settings.theme.sketch; // (the same in both themes; what a theme changes is read when it is drawn)
const teal = settings.orb.color;
const ringRgb = selectedLook(teal, settings.orb.selectOpacity, [...UNIT.ringGrey]);
const tealHex = rgb(teal).getHex();
export const TEAL = tealHex;

/** The triangles of a fill: a list of their corners, or (the large ones) those already loaded, or a face's own list that stays the same. */
type Fill = number[] | Borrowed | { kept: readonly number[] };
/** More numbers than this in a face's list and it is not copied at each drawing. */
const LARGE = 30_000;
const fillMesh = (f: Fill, mat: THREE.Material): THREE.Mesh => (Array.isArray(f) ? trisMesh(f, mat) : "kept" in f ? keptMesh(f.kept, mat) : borrowedMesh(f, mat));
const emptyFill = (f: Fill): boolean => (Array.isArray(f) ? !f.length : "kept" in f ? !f.kept.length : !f.index.length);
/** How far the farthest corner of a fill is from a point. */
function farthest(f: Fill, p: readonly number[]): number {
  let reach = 0;
  const [v, n, at] = Array.isArray(f) ? [f, f.length / 3, (i: number) => 3 * i] : "kept" in f ? [f.kept, f.kept.length / 3, (i: number) => 3 * i] : [f.vertices, f.index.length, (i: number) => 3 * f.index[i]!];
  for (let i = 0; i < n; i++) { const a = at(i); reach = Math.max(reach, Math.hypot(v[a]! - p[0]!, v[a + 1]! - p[1]!, v[a + 2]! - p[2]!)); }
  return reach;
}
/** Whether a face's list is the whole mesh, triangle for triangle (a mesh body is one face). */
const isWhole = (mesh: readonly number[], b: { vertices: Float32Array; triangles: Uint32Array }): boolean =>
  mesh.length === b.triangles.length * 3 && [0, 1, 2, 3].every((q) => { const i = Math.floor((q * (b.triangles.length - 1)) / 3); return [0, 1, 2].every((c) => Math.abs(mesh[3 * i + c]! - b.vertices[3 * b.triangles[i]! + c]!) < 1e-3); });

/** The triangles a part is made of for a fill (a surface, or the whole body), or null for a line or a corner. */
function fillTriangles(s: Scene, ref: Ref, kind: Kind, body: { vertices: Float32Array; triangles: Uint32Array } | null, ranges?: [number, number][]): Fill | null {
  const p = s.parts[ref];
  if (!p) return null;
  if (p.origin === "world" && kind === "select") return null; // a world plane is never filled teal when picked (`in_116`); the hover ring still shows
  if (p.kind === "plane" && p.section && p.extent !== undefined) return null; // a cross section plane is only its frame, never filled (`in_2179`)
  if (p.kind === "body" && body && ranges) { // one body of several: all its triangles, from the kernel's faces of it
    const index = rangesOf(body.triangles, ranges);
    if (index.length) return { vertices: body.vertices, index };
  }
  if (p.kind === "body") {
    // one body of several: its own faces (`dec_independent_bodies`)
    const own = Object.values(s.parts).filter((q) => q.kind === "plane" && q.of === ref && q.mesh);
    if (own.length) return own.flatMap((q) => (q.kind === "plane" && q.mesh ? [...q.mesh] : []));
  }
  if (p.kind === "body" && body) return { vertices: body.vertices, index: body.triangles };
  if (p.kind === "plane" && p.mesh && p.mesh.length > LARGE) return body && isWhole(p.mesh, body) ? { vertices: body.vertices, index: body.triangles } : { kept: p.mesh };
  return surfaceTriangles(lookup(s), p);
}

/** The orb on a surface: a ring that follows the pointer, a fill that spreads from the click, or a fill all over. */
function surfaceOrb(kind: Kind, ref: Ref, tris: Fill, h: Highlight, nowMs: number): THREE.Mesh {
  const spread = h.spread?.ref === ref && kind === "select";
  const orb = kind === "hover" ? hoverOrb : spread ? selectOrb : fullOrb;
  if (kind === "hover") {
    hoverOrb.uOrbC.value.set(...(h.hoverPoint ?? [0, 0, 0]));
    hoverOrb.uOrbA.value = 0;
    hoverOrb.uOrbRingA.value = 0; // (a solid disc and no ring: a ring looked like a circle that a click would place, `in_300`)
    hoverOrb.uOrbDisc.value = settings.orb.hoverOpacity;
    hoverOrb.uOrbFill.value = 0;
    hoverOrb.uRingPx.value = settings.orb.ringPx;
  } else if (spread && h.spread) {
    const k = Math.min(1, (nowMs - h.spread.startMs) / settings.orb.fillMs);
    const reach = farthest(tris, h.spread.point);
    selectOrb.uOrbC.value.set(...h.spread.point);
    selectOrb.uOrbR.value = Math.max(1e-6, k * reach * settings.orb.reachFactor);
    selectOrb.uOrbA.value = settings.orb.selectOpacity;
    selectOrb.uOrbRingA.value = k < 1 ? 1 : 0;
    selectOrb.uOrbSoft.value = settings.orb.softFactor;
    selectOrb.uOrbFill.value = k;
    selectOrb.uRingPx.value = settings.orb.ringPx;
  } else {
    fullOrb.uOrbA.value = settings.orb.selectOpacity;
    fullOrb.uOrbRingA.value = 0;
    fullOrb.uOrbFill.value = 1;
  }
  return fillMesh(tris, orbMaterial(teal, ringRgb, orb, { offset: -2 }));
}

/** A flat run of xyz as points. */
const chunk3 = (flat: readonly number[]): number[][] => { const out: number[][] = []; for (let i = 0; i + 2 < flat.length; i += 3) out.push([flat[i]!, flat[i + 1]!, flat[i + 2]!]); return out; };
const ringPairs = (o: { center: Vec3; radius: number; normal: Vec3 }): number[] => { const pts = ringOf(o.center, o.radius, o.normal); const out: number[] = []; for (let i = 0; i + 5 < pts.length; i += 3) out.push(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!, pts[i + 4]!, pts[i + 5]!); return out; };

/** The outline of a filled surface: the sides of its triangles that only one triangle has (so the edges of a selected face are teal too, as the rest of what is selected, `in_206`). Flat pairs of points. */
function outlineOfTriangles(tris: number[]): number[] {
  const key = (i: number) => `${Math.round(tris[i]! * 1e3)},${Math.round(tris[i + 1]! * 1e3)},${Math.round(tris[i + 2]! * 1e3)}`;
  const seen = new Map<string, { n: number; seg: number[] }>();
  for (let i = 0; i + 8 < tris.length; i += 9) {
    for (const [a, b] of [[0, 3], [3, 6], [6, 0]] as const) {
      const [ka, kb] = [key(i + a), key(i + b)];
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const e = seen.get(k) ?? { n: 0, seg: [tris[i + a]!, tris[i + a + 1]!, tris[i + a + 2]!, tris[i + b]!, tris[i + b + 1]!, tris[i + b + 2]!] };
      e.n++;
      seen.set(k, e);
    }
  }
  return [...seen.values()].filter((e) => e.n === 1).flatMap((e) => e.seg);
}

/** Rebuild the highlight group: amber first, then the selection, then what the pointer is over (unless it is selected). */
export function buildHighlight(overlay: THREE.Group, marks: THREE.Group, s: Scene | null, body: { vertices: Float32Array; triangles: Uint32Array } | null, h: Highlight, cam: Camera, pen: Pen, nowMs: number) {
  clearGroup(overlay);
  clearGroup(marks);
  pen.build("highlight", () => buildParts(overlay, marks, s, body, h, cam, pen, nowMs)); // (the lines it made before are let go)
  // a copy of each mark drawn through what is in front, as strong as `through` says: the highlight itself stays as it is under it, so as the copy fades nothing jumps (`in_2027`: it was the highlight itself, and cut off at the end)
  const k0 = h.through ?? 0;
  if (k0 > 0 || h.seeThrough !== undefined || h.listed?.length) for (const g of [overlay, marks]) {
    const all: THREE.Mesh[] = [];
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.material && m.parent) all.push(m); });
    for (const m of all) {
      let up: THREE.Object3D | null = m, thru = false; while (up) { if (up.userData.through) thru = true; up = up.parent; } // (the mark itself, or a group it is in, is of the open sketch)
      const k = thru ? 1 : k0;
      if (k <= 0) continue;
      const see = (x: THREE.Material) => { const c = x.clone(); c.depthTest = false; c.depthWrite = false; c.transparent = true; c.opacity = x.opacity * k; const u = (c as THREE.ShaderMaterial).uniforms; if (u) for (const n of ["uOrbA", "uOrbRingA", "uOrbDisc"]) if (u[n]) u[n].value *= k; /* (a surface's fill is a shader: its strength is these, not `opacity`, so it faded at once, not with the rest) */ return c; }; // (its own copies of the materials: the ones the pen keeps are not changed)
      const copy = m.clone(false);
      copy.material = Array.isArray(m.material) ? m.material.map(see) : see(m.material);
      copy.renderOrder = Math.max(m.renderOrder, 9);
      m.parent!.add(copy);
    }
  }
}

/**
 * What the highlight is made from, as one string, or null when it is moving and must be made again for every frame (a refused change flashing, the copies of a repeat breathing, the colour spreading over a face): while the string is the
 * same the highlight that was built is still right, so turning the view (which changes none of it) does not build it again. `stamp` is what the view says of its own scene, picture and sections; `unit` the distance of the camera, which sizes the balls.
 */
export function highlightKey(h: Highlight, nowMs: number, unit: number, stamp: string): string | null {
  if (h.temp?.length || h.red?.refs.length || h.green?.refs.length) return null;
  const spreading = !!h.spread && nowMs - h.spread.startMs < settings.orb.fillMs + 50;
  if (spreading) return null;
  return JSON.stringify([stamp, unit, h.through ?? 0, h.seeThrough, h.hover ?? null, h.hoverPoint, !!h.sketching, h.selection, h.listed ?? [], h.shifts ?? null, h.amber ?? [], h.held ?? [], h.spread ? [h.spread.ref, h.spread.point] : null]);
}

/**
 * Whether the disc under the pointer is moved by telling its shader where the pointer is, with nothing built again: building the highlight again copies every triangle of what it lights, a quarter of a million on a big mesh.
 * Not for a world plane, whose disc is made of its own triangles, nor while copies of the materials are drawn through the bodies (they keep their own place).
 */
export function discFollows(s: Scene | null, h: Highlight): boolean {
  const p = s && h.hover !== undefined ? s.parts[h.hover] : undefined;
  return !!h.hoverPoint && !(h.through ?? 0) && h.seeThrough === undefined && !h.listed?.length && !(p?.kind === "plane" && p.origin === "world");
}
export const moveDisc = (at: Vec3): void => { hoverOrb.uOrbC.value.set(...at); };
/** The disc's size, by the depth of the point it is at, so that it keeps its size on the screen however near the view comes (the view's own centre can be far nearer than the surface). */
export const sizeDisc = (at: Vec3, cam: Camera): void => { hoverOrb.uOrbR.value = settings.orb.radius * reachAt(cam, at); };
/** Where the last build put something that is sized by its depth: a change of size there builds it again. */
let sized: Vec3[] = [];
export const sizedKey = (cam: Camera): string => sized.slice(0, 64).map((a) => Math.round(Math.log(reachAt(cam, a)) * 10)).join();
/** How large a ball of this share of the view is where it stands. */
const ballAt = (at: Vec3, cam: Camera, share: number): number => { if (sized.length < 64) sized.push(at); return share * reachAt(cam, at); };

/** More selected points than this and their dots are not drawn. */
const CROWDED = 300;

/** What a part is drawn as, kept to be drawn together: the lines of one look are one object, and so are the balls (a selected gear is 800 parts, and was 800 objects built again for every frame). */
interface Batch { thru: boolean; kind: Kind; col: number; width: number; depth: boolean; alpha: number; segs: number[]; balls: { at: Vec3; radius: number }[] }

function buildParts(overlay: THREE.Group, marks: THREE.Group, s: Scene | null, body: { vertices: Float32Array; triangles: Uint32Array } | null, h: Highlight, cam: Camera, pen: Pen, nowMs: number) {
  if (!s) return;
  const batches = new Map<string, Batch>();
  let listedNow = false; // (the part being marked is what a row of a list is about)
  let thruNow = false; // (the part being marked belongs to the open sketch: what it lights is seen through the bodies)
  const batchFor = (kind: Kind, col: number, width: number, depth: boolean, alpha: number): Batch => {
    const key = `${kind}|${col}|${width}|${depth}|${alpha}|${thruNow}`;
    let b = batches.get(key);
    if (!b) { b = { thru: thruNow, kind, col, width, depth, alpha, segs: [], balls: [] }; batches.set(key, b); }
    return b;
  };
  const pairsOf = (pts: readonly (readonly number[])[]): number[] => { const out: number[] = []; for (let i = 0; i + 1 < pts.length; i++) out.push(...pts[i]!, ...pts[i + 1]!); return out; };
  const flushBatches = () => {
    for (const b of batches.values()) {
      const fade = <T extends THREE.Object3D>(m: T): T => { if (b.kind === "amber" || b.kind === "held") m.traverse((c) => { c.renderOrder = 8; }); /* (the hint's amber is drawn over the teal of a selected circle or face it is about, `in_301`) */ if (b.alpha < 1) m.traverse((c) => { const mat = (c as THREE.Mesh).material as THREE.Material | undefined; if (mat) { mat.transparent = true; mat.opacity = b.alpha; } }); return m; };
      const tag = <T extends THREE.Object3D>(m: T): T => { if (b.thru) m.userData.through = true; return m; };
      if (b.segs.length) overlay.add(tag(fade(b.depth ? pen.raise(pen.segments(b.segs, b.col, b.width, true)) : pen.segments(b.segs, b.col, b.width, false))));
      if (b.balls.length) overlay.add(tag(fade(spheresAt(b.balls, b.col, b.depth))));
    }
  };
  const get = lookup(s);
  const unit = cam.distance; // (dashes only; what is round is sized by its own depth)
  sized = [];
  // a large selection (a whole traced drawing) shows its lines only: thousands of end and through points bury them. Pointing at one, or selecting a few, shows them as ever.
  let points = 0;
  for (const r of h.selection) { const p = get(r); if (p?.kind === "corner") points++; else if (p?.kind === "line" && p.spline && p.movable) points += p.spline.length; }
  const crowded = points > CROWDED;
  // the middle point of a selected curved edge of the body is drawn on the edge: pointed at, it lights there (`in_214`)
  const centreAt = new Map<Ref, Vec3>();
  if (h.sketching) for (const r of h.selection) { const e = sketchOfEdge(s, r); if (e?.centre && e.centreRef) centreAt.set(e.centreRef, e.centre); }
  const mark = (ref: Ref, kind: Kind) => {
    const p = get(ref);
    if (!p) return;
    thruNow = h.seeThrough !== undefined && p.origin === "drawn" && (p.sketch ?? (p.kind === "face" ? sketchIdOf(s, (p.disk ?? p.loop[0])!) : undefined) ?? null) === h.seeThrough; // (a region has no sketch of its own: that of its sides)
    if (listedNow) thruNow = true;
    const n0 = overlay.children.length;
    mark0(ref, kind, p);
    if (thruNow) for (let i = n0; i < overlay.children.length; i++) overlay.children[i]!.userData.through = true;
    thruNow = false;
  };
  const mark0 = (ref: Ref, kind: Kind, p: NonNullable<ReturnType<typeof get>>) => {
    const onEdge = centreAt.get(ref);
    if (onEdge && kind === "hover" && p.kind === "corner") { overlay.add(sphereAt(onEdge, ballAt(onEdge, cam, settings.pick.vertexScale), tealHex, false)); return; }
    if (kind === "hover" && p.kind === "plane" && p.origin === "world") {
      // an infinite world plane has nothing to fill: the ring alone, drawn as a plain thin circle so it cannot smear over a plane seen at a shallow angle
      if (h.hoverPoint) { // (a flat disc, as on any other surface, `in_300`)
        const ring = ringOf(h.hoverPoint, ballAt(h.hoverPoint, cam, settings.orb.radius), normalOfPlane(p));
        const tris: number[] = [];
        for (let i = 0; i + 5 < ring.length; i += 3) tris.push(...h.hoverPoint, ring[i]!, ring[i + 1]!, ring[i + 2]!, ring[i + 3]!, ring[i + 4]!, ring[i + 5]!);
        overlay.add(trisMesh(tris, new THREE.MeshBasicMaterial({ color: tealHex, transparent: true, opacity: settings.orb.hoverOpacity, side: THREE.DoubleSide, depthWrite: false })));
      }
      return;
    }
    if ((kind === "red" || kind === "green") && (p.kind === "face" || p.kind === "body" || (p.kind === "plane" && p.origin !== "world"))) {
      // a surface a refused change would have broken flashes red all over, as an edge does, with its constraint's bubble (`in_434`)
      const ft = fillTriangles(s, ref, "select", body, h.bodyTris?.[ref]);
      if (ft && !emptyFill(ft)) {
        const a = (kind === "green" ? h.green?.alpha : h.red?.alpha) ?? 1;
        overlay.add(fillMesh(ft, new THREE.MeshBasicMaterial({ color: kind === "green" ? GREEN : RED, transparent: true, opacity: 0.5 * a, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
        return;
      }
    }
    const tris = kind === "amber" || kind === "held" || kind === "red" || kind === "green" || kind === "temp" ? null : fillTriangles(s, ref, kind, body, h.bodyTris?.[ref]);
    if (!tris && p.origin === "world" && p.kind === "plane") return; // nothing to draw for a picked world plane (its tint is the pulse below)
    if (tris && kind === "hover" && p.kind === "face" && p.origin === "drawn") {
      // a closed sketch under the pointer fills with teal all over: it is closed and can be extruded (`in_194`); the ring still follows the pointer on it
      const fill = fillMesh(tris, new THREE.MeshBasicMaterial({ color: tealHex, transparent: true, opacity: settings.theme.sketchHoverOpacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      overlay.add(fill, surfaceOrb(kind, ref, tris, h, nowMs));
      return;
    }
    if (tris && kind === "select" && (p.kind === "face" || (p.kind === "plane" && p.origin !== "world"))) {
      // a selected face has its edges in the selected teal too
      // (a body's face: its own edges, since the triangles of a curved face can be split unevenly and their sides would show all over it)
      const edge = p.kind === "plane" && p.origin === "body" ? faceEdges(s, p).flatMap((r) => { const l = get(r); const o = l ? outlineOf(get, l) : null; return o?.shape === "polyline" ? o.pts.slice(1).flatMap((q, i) => [...o.pts[i]!, ...q]) : o?.shape === "segment" ? [...o.a, ...o.b] : o?.shape === "circle" ? ringPairs(o) : []; }) : Array.isArray(tris) ? outlineOfTriangles(tris) : [];
      if (edge.length) { const line = pen.raise(pen.segments(edge, tealHex, settings.pick.edgeWidthPx, true)); line.renderOrder = 5; overlay.add(line); }
    }
    if (tris) { const lit = surfaceOrb(kind, ref, tris, h, nowMs); const by = h.shifts?.[ref]; if (by) lit.position.set(...(by as [number, number, number])); return void overlay.add(lit); }
    const o = outlineOf(get, p);
    const w = kind === "select" ? settings.pick.edgeWidthPx * (p.origin === "body" && (p.kind === "line" || p.kind === "circle") ? 1.7 : 1) : settings.pick.edgeHoverWidthPx; // (a picked edge of a body is heavier than the outline of a picked face, so a face and an edge together can be told from the face alone, `in_2673`)
    const col = kind === "amber" ? AMBER : kind === "red" ? RED : kind === "green" || kind === "held" ? GREEN : kind === "temp" ? settings.theme.sketch.copies : tealHex;
    const alpha = kind === "red" ? h.red?.alpha ?? 1 : kind === "green" ? h.green?.alpha ?? 1 : kind === "temp" ? 0.5 + 0.4 * Math.sin(nowMs / 280) : 1; // (the copies breathe: they are not there yet)
    const wide = kind === "red" || kind === "green" || kind === "temp" ? 3.4 : w;
    // a construction line is dashed, and so is what lights it: only the dashes turn teal, the gaps stay clear (the dash as the drawn one has it, `in_2771`)
    if (isConstruction(p) && (o.shape === "segment" || o.shape === "polyline" || o.shape === "circle")) {
      const pts = o.shape === "segment" ? [...o.a, ...o.b] : o.shape === "polyline" ? o.pts.flatMap((q) => [...q]) : ringOf(o.center, o.radius, o.normal);
      const dash = unit * 0.012 * settings.theme.sketch.constructionDash, line = pen.raise(pen.dashed(pts, col, wide, dash, true));
      if (alpha < 1) { const m = line.material as THREE.Material; m.transparent = true; m.opacity = alpha; }
      line.renderOrder = 5;
      overlay.add(line);
      return;
    }
    const b = batchFor(kind, col, wide, true, alpha);
    if (o.shape === "point") { if (kind === "select" && crowded) return; batchFor(kind, col, 0, true, alpha).balls.push({ at: o.at, radius: ballAt(o.at, cam, settings.pick.vertexScale * (kind === "select" ? settings.pick.vertexSelectScale : 1)) }); }
    else if (o.shape === "polyline") b.segs.push(...pairsOf(o.pts));
    else if (o.shape === "segment") b.segs.push(...o.a, ...o.b);
    else if (o.shape === "circle") b.segs.push(...pairsOf(chunk3(ringOf(o.center, o.radius, o.normal))));
    else if (p.kind === "axis") overlay.add(pen.line([...p.at, ...[0, 1, 2].map((i) => p.at[i]! + p.dir[i]! * AXIS_LEN)], col, w, false));
  };
  // the middle of a circle or an arc is always shown: a small dot, so it can be picked to line the curve up with other things (`in_159`). It is in `marks`, not in `overlay`: a body dragged on the graphics card moves the overlay (its highlight) by the body's matrix, and a dot of a sketch that is not the body's must not go with it (what is the body's is already carried in the scene shown)
  const dots = h.sketching ? centreDots(s) : [];
  if (dots.length) { const d = spheresAt(dots.map((at) => ({ at, radius: ballAt(at, cam, settings.pick.vertexScale * 0.7) })), settings.theme.sketch.dot, true); if (h.seeThrough !== undefined) d.userData.through = true; marks.add(d); }
  for (const r of h.amber ?? []) mark(r, "amber");
  for (const r of h.held ?? []) mark(r, "held");
  for (const r of h.red?.refs ?? []) mark(r, "red");
  for (const r of h.green?.refs ?? []) mark(r, "green");
  for (const r of h.temp ?? []) mark(r, "temp");
  for (const r of h.selection) mark(r, "select");
  for (const r of h.listed ?? []) {
    const n0 = overlay.children.length;
    listedNow = true;
    if (!h.selection.includes(r)) mark(r, "select");
    listedNow = false;
    for (let i = n0; i < overlay.children.length; i++) overlay.children[i]!.userData.through = true;
  }
  // a selected arc or circle shows its centre vertex too, so it can be picked to line the curve up with other things (`in_143`)
  if (h.sketching) for (const r of h.selection) { const p = get(r); if (p && (p.kind === "circle" || (p.kind === "line" && p.center)) && p.center && !h.selection.includes(p.center)) mark(p.center, "hover"); }
  // a selected curved edge of the body shows its middle too, as the curve of a sketch does (`in_209`)
  if (h.sketching) for (const r of h.selection) { const p = get(r); const c = p && p.kind === "line" && p.origin === "body" ? edgeCentre(s, p) : null; if (c) overlay.add(sphereAt(c, ballAt(c, cam, settings.pick.vertexScale * 0.7), settings.theme.sketch.dot, false)); }
  // a selected spline shows the points it passes through, to take hold of and move (`dec_spline_and_cams`)
  const through: { at: Vec3; radius: number }[] = []; // (one object for them all: a large sketch has thousands)
  for (const r of crowded ? [] : h.selection) { const p = get(r); const w = p && p.kind === "line" && p.spline && p.movable ? splineWorld(get, p) : null; if (w) for (const q of w.slice(1, -1)) through.push({ at: q, radius: ballAt(q, cam, settings.pick.vertexScale * 0.9) }); }
  if (through.length) overlay.add(spheresAt(through, tealHex, false));
  // (a part a hint is about stays in the hint's amber: the hover teal would be drawn over it, and the circle or arc the line is tangent to would not look lit, `in_230`)
  if (h.hover && !h.selection.includes(h.hover) && !(h.amber ?? []).includes(h.hover) && !(h.held ?? []).includes(h.hover)) {
    mark(h.hover, "hover");
    const hp = get(h.hover);
    if (hp && hp.kind === "line" && hp.twin && !h.selection.includes(hp.twin)) mark(hp.twin, "hover"); // (the other half of a rim)
  }
  flushBatches();
}
