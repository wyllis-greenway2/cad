// What the scene looks like: drawn lines, corners and circles in ink, translucent faces, and the body (a grey physical material with a thin outline where faces meet at a sharp angle).
import * as THREE from "three";
import type { Scene, Ref } from "../../interaction/api.ts";
import { outlineOf, lookup, settings, consumed } from "../../interaction/api.ts";
import { surfaceTriangles } from "../../interaction/surfaces.ts";
import { linePairsBySketch } from "../../interaction/linepairs.ts";
import type { Pen } from "./pen.ts";
import { clearGroup, trisMesh, rgb } from "./pen.ts";
import { cornerEdgesOf } from "./edges.ts";
import { ownSegments } from "./split.ts";

export interface BodyMesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; /** the sharp edges found by the kernel (`dec_sharp_edges_once`) and the angle they were found for */ sharp?: Float32Array; sharpDeg?: number }

/**
 * One look for every line (`in_115`): drawn lines and the body's outline are the same thin charcoal line, from the same material. Corners are not dotted anywhere:
 * a corner shows as a ball when you point at it or pick it, whatever it belongs to.
 */
/** How long the last build took, and the part of it that found the body's sharp edges (`cornerEdges`): read by the page's timing (`in_494`). */
export const buildStats = { runs: 0, totalMs: 0, cornersMs: 0, triangles: 0 };
/** whether a sketch is open: the lines drawn show through the bodies (kept here so a picture built again starts as it was) */
/** a plane (a normal and a point on it) */
export type Plane3 = { n: readonly [number, number, number]; at: readonly [number, number, number] };
let sketchApply: ((on: Plane3 | null, focus?: string | null) => void) | null = null;
/** Put the open sketch into what was last built: what is drawn shows through the bodies, the other sketches fade (`in_2146`, `in_2151`). Works with no body in the scene too. */
export const setSketchSeen = (on: Plane3 | null, focus?: string | null): void => { sketchApply?.(on, focus); };
let sketchThroughNow: Plane3 | null = null;
/** the material of the faded dashed sketches as last built */
let fadedNow: THREE.LineDashedMaterial | null = null;
/** The length of a dash of a measured arrow in the view as it is now: the faded sketches take it (`pen.dashed` has the dash and the gap of 0.7 of it). */
export const setFadedDash = (dash: number): void => { if (fadedNow && dash > 0 && Math.abs(fadedNow.dashSize - dash) > dash * 1e-3) { fadedNow.dashSize = dash; fadedNow.gapSize = dash * 0.7; } };
/** the sketch that is open (null: a new one, nothing drawn in it yet; undefined: no sketch is open): the other sketches are faded and dashed (`in_2151`) */
let sketchFocusNow: string | null | undefined;
const onPlane = (pl: Plane3, x: number, y: number, z: number): boolean => Math.abs((x - pl.at[0]) * pl.n[0] + (y - pl.at[1]) * pl.n[1] + (z - pl.at[2]) * pl.n[2]) < 5e-3;
/** the lines of the pairs that lie on the plane, as a flat list of positions */
function onlyOn(pairs: ArrayLike<number>, pl: Plane3): number[] {
  const out: number[] = [];
  for (let i = 0; i + 5 < pairs.length; i += 6) if (onPlane(pl, pairs[i]!, pairs[i + 1]!, pairs[i + 2]!) && onPlane(pl, pairs[i + 3]!, pairs[i + 4]!, pairs[i + 5]!)) out.push(...Array.from({ length: 6 }, (_, k) => pairs[i + k]!));
  return out;
}
/** the distance along the line at each end of each segment, going on from one segment to the next when one starts where the one before ended */
function runLengths(list: readonly number[]): Float32Array {
  const d = new Float32Array(list.length / 3);
  let acc = 0;
  for (let i = 0; i + 5 < list.length; i += 6) {
    const joined = i > 0 && list[i] === list[i - 3] && list[i + 1] === list[i - 2] && list[i + 2] === list[i - 1];
    if (!joined) acc = 0;
    d[i / 3] = acc;
    acc += Math.hypot(list[i + 3]! - list[i]!, list[i + 4]! - list[i + 1]!, list[i + 5]! - list[i + 2]!);
    d[i / 3 + 1] = acc;
  }
  return d;
}

import type { Stretch } from "../../interaction/stretch.ts";
export function buildContent(content: THREE.Group, s: Scene, mesh: BodyMesh | null, pen: Pen, envMap: THREE.Texture): { material: THREE.MeshPhysicalMaterial; body: THREE.Group; /** the picture with some of its points moved while an operation is pending (`dec_arrow_ghost` rule 7); null puts them back */ stretch: (st: Stretch | null) => void; /** the body's edges that lie behind a face, drawn faintly or not (`in_324`) */ ghost: (on: boolean) => void; /** what is drawn shows through the bodies while a sketch is open (`in_2146`) */ sketchThrough: (on: Plane3 | null, focus?: string | null) => void; /** the edges on the far side of the plane being sketched on drawn faintly, those on it and in front in full (`in_1045`); null puts them back */ behind: (plane: { n: readonly [number, number, number]; at: readonly [number, number, number] } | null, cuts?: readonly THREE.Plane[]) => void; split: (items: { tris: [number, number][]; box: { min: readonly number[]; max: readonly number[] } }[] | null) => void; mover: THREE.Group; /** the group of each body that moves on its own, in the order of the items last given to `split` */ movers: () => THREE.Group[]; /** the bodies that are hidden (`dec_hidden_bodies`): their triangles and outline lines are drawn very faintly in a group of their own and are left out of the body; null or none brings them back */ hide: (items: { tris: [number, number][] }[] | null) => void } | null {
  const tBuild = performance.now();
  clearGroup(content);
  pen.reset();
  const get = lookup(s);
  const used = consumed(s);
  const edge = new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge });
  let seenSetter: ((pl: Plane3 | null, focus?: string | null) => void) | null = null;
  let focusSetter: ((focus: string | null | undefined) => void) | null = null;
  sketchApply = (on, focus) => { sketchThroughNow = on; sketchFocusNow = focus; seenSetter?.(on, focus); focusSetter?.(focus); }; // (kept outside the result: with no body there is none, and the lines still are)
  const bySketch = linePairsBySketch(s, used);
  const pairs = [...bySketch.values()].flat();
  if (pairs.length) {
    // each sketch's lines are drawn in a group of their own, twice: as they are, and faded and dashed; while a sketch is open the sketches that are not it are shown the second way (`in_2151`)
    let extent = 1; for (let i = 0; i < pairs.length; i++) extent = Math.max(extent, Math.abs(pairs[i]!));
    // the dash of a measured arrow (`pen.dashed`: the note ink, dashes of `cam.distance * 0.012` with gaps of 0.7 of that), so there is one faded dashed line in the whole picture (`in_2179`); the size is set each picture (`setFadedDash`)
    const faded = new THREE.LineDashedMaterial({ color: settings.theme.sketch.note, dashSize: Math.max(0.6, extent / 16), gapSize: Math.max(0.6, extent / 16) * 0.7, depthWrite: false });
    fadedNow = faded;
    const groups: { key: string; solid: THREE.LineSegments; dim: THREE.LineSegments }[] = [];
    for (const [key, list] of bySketch) {
      if (!list.length) continue;
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
      const solid = new THREE.LineSegments(gg, edge);
      const dim = new THREE.LineSegments(gg, faded);
      gg.setAttribute("lineDistance", new THREE.Float32BufferAttribute(runLengths(list), 1)); // (three's own start each segment at 0: a circle is many short ones, so it would never show a gap)
      dim.visible = false;
      content.add(solid, dim);
      groups.push({ key, solid, dim });
    }
    focusSetter = (focus) => { for (const q of groups) { const dimmed = focus !== undefined && q.key !== "" && q.key !== focus; q.solid.visible = !dimmed; q.dim.visible = dimmed; } };
    focusSetter(sketchFocusNow);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pairs, 3));
    // the same lines again with no depth test, while a sketch is open: what is drawn shows through the bodies, in the same ink (`in_2146`)
    const sg = new THREE.BufferGeometry();
    const seen = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge, depthTest: false, depthWrite: false }));
    seen.renderOrder = 5;
    seen.frustumCulled = false; // (its lines are put in again as the sketch changes: a box worked out for the first ones would cull the rest)
    // only the open sketch's own lines are seen through (the other sketches are faded and dashed, and a solid copy of them over that would undo it, `in_2171`)
    const setSeen = (pl: Plane3 | null, focus?: string | null) => { const mine = focus === undefined ? pairs : focus === null ? [] : bySketch.get(focus) ?? []; sg.setAttribute("position", new THREE.Float32BufferAttribute(pl ? onlyOn(mine, pl) : [], 3)); seen.visible = !!pl; };
    setSeen(sketchThroughNow, sketchFocusNow);
    seenSetter = setSeen;
    content.add(seen);
  }
  for (const p of Object.values(s.parts)) {
    if (p.kind !== "face" || p.origin !== "drawn" || used.has(p.ref)) continue;
    const tris = surfaceTriangles(get, p);
    if (tris) {
      // a closed sketch has no thickness: it is not a grey surface like a body's face, only a faint see-through tint that lights up teal when the pointer is over it (`in_194`)
      const m = trisMesh(tris, new THREE.MeshBasicMaterial({ color: rgb(settings.theme.sheet), transparent: true, opacity: settings.theme.sketchFillOpacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      content.add(m);
    }
  }
  if (!mesh) return null;
  const body = new THREE.Group(); // (the body on its own, so a matrix can move it on the graphics card, `in_216`)
  body.matrixAutoUpdate = false;
  content.add(body);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(mesh.vertices, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(mesh.normals, 3));
  g.setIndex(new THREE.BufferAttribute(mesh.triangles, 1));
  const tCorners = performance.now();
  const corners = cornerEdgesOf(mesh, settings.extrude.edgeAngleDeg).edges;
  buildStats.cornersMs = performance.now() - tCorners;
  buildStats.triangles = mesh.triangles.length / 3; // where the surface turns by more than 30 degrees
  let edgePos: THREE.BufferAttribute | null = null; // (the outline of what is drawn in full: all of it, less the hidden bodies')
  let edgeLines: THREE.LineSegments | null = null;
  let ghostLines: THREE.LineSegments | null = null;
  let farLines: THREE.LineSegments | null = null;
  const edgeNear = new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge }); // (its own, so the plane being sketched on can clip it)
  const edgeFar = new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge, transparent: true, opacity: settings.theme.behindEdgeOpacity, depthWrite: false });
  const edgeOrig = Float32Array.from(corners);
  if (corners.length) {
    const eg = new THREE.BufferGeometry();
    edgePos = new THREE.Float32BufferAttribute(Float32Array.from(corners), 3);
    eg.setAttribute("position", edgePos);
    edgeLines = new THREE.LineSegments(eg, edgeNear);
    edgeLines.visible = settings.theme.outlines;
    body.add(edgeLines);
    // the same edges again, only where a face of the body is in front of them, faint: while a sketch is drawn they show where the edges are that cannot be pointed at (`in_324`)
    ghostLines = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge, transparent: true, opacity: settings.theme.hiddenEdgeOpacity, depthFunc: THREE.GreaterDepth, depthWrite: false }));
    ghostLines.visible = false;
    body.add(ghostLines);
    farLines = new THREE.LineSegments(eg, edgeFar);
    farLines.visible = false;
    body.add(farLines);
  }
  const material = new THREE.MeshPhysicalMaterial({ color: settings.theme.bodyColor, roughness: settings.light.roughness, metalness: 0, clearcoat: settings.light.sheen, clearcoatRoughness: settings.light.sheenRoughness, envMap, envMapIntensity: settings.light.reflect, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  body.add(new THREE.Mesh(g, material));
  const mover = new THREE.Group(); // (one body of several, being dragged: its triangles and outline in a group of its own, so a matrix can move it alone, `in_273`)
  mover.matrixAutoUpdate = false;
  content.add(mover);
  const orig = mesh.vertices;
  // Split the mesh: each item is one body that moves on its own (`in_273`, `in_341`): its triangles (ranges of the index list) and the outline segments inside `box` go to a group of its own under `mover`, so a matrix can move each; the rest stay
  // in `body`; null puts everything back.
  let splitSig = "";
  const fullIndex = mesh.triangles;
  let visibleIndex = fullIndex; // (the triangles drawn in full: all, less the hidden bodies')
  let hiddenTri: Uint8Array | null = null; // (a flag for each triangle of `fullIndex` that is a hidden body's)
  let edgeBase: Float32Array = edgeOrig; // (the outline lines of what is drawn in full)
  const faint = new THREE.Group();
  content.add(faint);
  let hideSig = "";
  let veils: THREE.Mesh[] = [];
  // a hidden body is not drawn at all (`in_2005`; it was a faint ghost): `alpha` is how much of it still shows while it fades out, or already shows while it fades back in; the view runs that
  const hide = (items: { tris: [number, number][]; alpha?: number }[] | null) => {
    const sig = items && items.length ? JSON.stringify(items.map((it) => it.tris)) : "";
    const look = () => { items?.forEach((it, k) => { const v = veils[k]; if (v) { v.visible = (it.alpha ?? 0) > 0.003; (v.material as THREE.MeshBasicMaterial).opacity = it.alpha ?? 0; } }); };
    if (sig === hideSig) { look(); return; }
    hideSig = sig;
    clearGroup(faint);
    veils = [];
    if (!sig) { visibleIndex = fullIndex; hiddenTri = null; edgeBase = edgeOrig; }
    else {
      const flags = new Uint8Array(Math.ceil(fullIndex.length / 3));
      const whose = new Int32Array(flags.length).fill(-1);
      items!.forEach((it, k) => { for (const [start, count] of it.tris) for (let t = Math.floor(start / 3); t < Math.ceil((start + count) / 3); t++) { flags[t] = 1; whose[t] = k; } });
      const shown: number[] = [];
      const gone: number[] = [];
      const each: number[][] = items!.map(() => []);
      for (let t = 0; t < flags.length; t++) { const tri = [fullIndex[3 * t]!, fullIndex[3 * t + 1]!, fullIndex[3 * t + 2]!] as const; (flags[t] ? gone : shown).push(...tri); if (flags[t]) each[whose[t]!]!.push(...tri); }
      hiddenTri = flags;
      visibleIndex = Uint32Array.from(shown);
      const { stay } = ownSegments(edgeOrig, orig, gone, shown);
      edgeBase = Float32Array.from(stay);
      for (const idx of each) {
        const gm = new THREE.BufferGeometry();
        gm.setAttribute("position", g.getAttribute("position")!);
        gm.setAttribute("normal", g.getAttribute("normal")!);
        gm.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
        const veil = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: settings.theme.bodyColor, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
        veil.renderOrder = 1;
        veil.raycast = () => {};
        faint.add(veil);
        veils.push(veil);
      }
      look();
    }
    edgePos = edgeLines ? new THREE.Float32BufferAttribute(edgeBase, 3) : null;
    if (edgeLines && edgePos) edgeLines.geometry.setAttribute("position", edgePos);
    splitSig = "\u0000"; // (the next `split` goes over the new base)
    split(null);
    splitSig = "";
  };
  const kids: THREE.Group[] = [];
  const split = (items: { tris: [number, number][]; box: { min: readonly number[]; max: readonly number[] } }[] | null) => {
    const sig = items && items.length ? JSON.stringify(items) : "";
    if (sig === splitSig) return;
    splitSig = sig;
    clearGroup(mover);
    kids.length = 0;
    if (edgeLines && edgePos) edgeLines.geometry.setAttribute("position", edgePos);
    if (!items || !items.length) { g.setIndex(new THREE.BufferAttribute(visibleIndex, 1)); return; }
    const owner = new Int16Array(Math.ceil(fullIndex.length / 3)).fill(-1);
    items.forEach((it, k) => { for (const [start, count] of it.tris) for (let t = Math.floor(start / 3); t < Math.ceil((start + count) / 3); t++) owner[t] = k; });
    const rest: number[] = [];
    const mine: number[][] = items.map(() => []);
    for (let t = 0; t < owner.length; t++) { if (hiddenTri && hiddenTri[t]) continue; (owner[t]! >= 0 ? mine[owner[t]!]! : rest).push(fullIndex[3 * t]!, fullIndex[3 * t + 1]!, fullIndex[3 * t + 2]!); }
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(rest), 1));
    let remaining: number[] | Float32Array = edgeBase;
    items.forEach((_, k) => {
      const kid = new THREE.Group();
      kid.matrixAutoUpdate = false;
      mover.add(kid);
      kids.push(kid);
      const gm = new THREE.BufferGeometry();
      gm.setAttribute("position", g.getAttribute("position")!);
      gm.setAttribute("normal", g.getAttribute("normal")!);
      gm.setIndex(new THREE.BufferAttribute(Uint32Array.from(mine[k]!), 1));
      kid.add(new THREE.Mesh(gm, material));
      if (edgeLines && edgePos) {
        const others = [...rest, ...mine.flatMap((m, q) => (q === k ? [] : m))];
        const { go, stay } = ownSegments(remaining, orig, mine[k]!, others);
        remaining = stay;
        const eg2 = new THREE.BufferGeometry();
        eg2.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(go), 3));
        kid.add(new THREE.LineSegments(eg2, edge));
      }
    });
    if (edgeLines && edgePos) edgeLines.geometry.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(remaining), 3));
  };
  buildStats.runs++; buildStats.totalMs = performance.now() - tBuild;
  // The body's own picture with some of its points moved (`dec_arrow_ghost` rule 7, `interaction/stretch.ts`): a work copy of the points, put back from the kernel's mesh each time, so the mesh itself is never changed; the outline lines
  // move the same way, found by the place they end at.
  let work: Float32Array | null = null;
  let stretchSig = "";
  let slideAt: Map<string, [number, number, number]> | null = null; // (a point's place -> where it goes for each unit of the pull)
  let slideFor: Float32Array | null = null;
  let faceCut = false; // (the picture's index has the stretched face's triangles taken out)
  let movedKeys: { indices: Int32Array; keys: Set<string> } | null = null;
  const stretch = (st: Stretch | null) => {
    const sig = !st || st.mesh !== mesh ? "" : st.mode === "shift" ? `${st.indices.length}|${st.by}|${st.through ? 1 : 0}${st.gone ? 1 : 0}` : `${st.indices.length}|${st.radius}`;
    if (sig === stretchSig) return;
    stretchSig = sig;
    const k = (x: number, y: number, z: number) => `${Math.round(x * 1e3)},${Math.round(y * 1e3)},${Math.round(z * 1e3)}`;
    const live = st && st.mesh === mesh ? st : null;
    // where each point goes (`Stretch.slide`): by its place, so the outline lines that end there go the same way
    if (!live || live.mode !== "shift" || !live.slide) slideAt = null;
    else if (!slideFor || slideFor !== live.slide) { slideFor = live.slide; slideAt = new Map(); live.indices.forEach((i, q) => slideAt!.set(k(mesh.vertices[3 * i]!, mesh.vertices[3 * i + 1]!, mesh.vertices[3 * i + 2]!), [live.slide![3 * q]!, live.slide![3 * q + 1]!, live.slide![3 * q + 2]!])); }
    const move = (x: number, y: number, z: number): [number, number, number] => {
      if (!live) return [x, y, z];
      if (live.mode === "shift") { const d = slideAt?.get(k(x, y, z)); return d ? [x + d[0] * live.by, y + d[1] * live.by, z + d[2] * live.by] : [x + live.n[0] * live.by, y + live.n[1] * live.by, z + live.n[2] * live.by]; }
      const p = [x, y, z], [u, w] = [0, 1, 2].filter((i) => i !== live.axis) as [number, number];
      const [du, dw] = [p[u]! - live.centre[u]!, p[w]! - live.centre[w]!];
      const r = Math.hypot(du, dw), f = r < 1e-9 ? 1 : live.radius / live.shown;
      p[u] = live.centre[u]! + du * f; p[w] = live.centre[w]! + dw * f;
      return [p[0]!, p[1]!, p[2]!];
    };
    // a face that has gone through the body is not drawn, and a body that has gone entirely is not drawn at all (`dec_arrow_ghost` rule 7)
    body.visible = !(live && live.mode === "shift" && live.gone);
    const cut = live && live.mode === "shift" && live.through && !live.gone ? live.face : null;
    if (cut || faceCut) {
      if (cut) { const out: number[] = [], own = new Set<number>(cut); for (let q = 0; q + 2 < visibleIndex.length; q += 3) if (!(own.has(visibleIndex[q]!) && own.has(visibleIndex[q + 1]!) && own.has(visibleIndex[q + 2]!))) out.push(visibleIndex[q]!, visibleIndex[q + 1]!, visibleIndex[q + 2]!); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(out), 1)); }
      else g.setIndex(new THREE.BufferAttribute(visibleIndex, 1));
      faceCut = !!cut;
    }
    if (!live && !work) return;
    if (!work) { work = Float32Array.from(mesh.vertices); g.setAttribute("position", new THREE.BufferAttribute(work, 3)); }
    work.set(mesh.vertices);
    if (live) {
      if (!movedKeys || movedKeys.indices !== live.indices) { const keys = new Set<string>(); for (const i of live.indices) keys.add(k(mesh.vertices[3 * i]!, mesh.vertices[3 * i + 1]!, mesh.vertices[3 * i + 2]!)); movedKeys = { indices: live.indices, keys }; }
      for (const i of live.indices) { const [x, y, z] = move(mesh.vertices[3 * i]!, mesh.vertices[3 * i + 1]!, mesh.vertices[3 * i + 2]!); work[3 * i] = x; work[3 * i + 1] = y; work[3 * i + 2] = z; }
    }
    (g.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    g.computeBoundingSphere();
    if (edgeLines && edgePos && edgeBase === edgeOrig && (edgePos.array as Float32Array).length === edgeOrig.length) { // (the outline of the whole body, not of a split or hidden one)
      const a = edgePos.array as Float32Array;
      a.set(edgeOrig);
      if (live && movedKeys) for (let i = 0; i + 2 < a.length; i += 3) if (movedKeys.keys.has(k(edgeOrig[i]!, edgeOrig[i + 1]!, edgeOrig[i + 2]!))) { const [x, y, z] = move(edgeOrig[i]!, edgeOrig[i + 1]!, edgeOrig[i + 2]!); a[i] = x; a[i + 1] = y; a[i + 2] = z; }
      edgePos.needsUpdate = true;
    }
  };
  return { material, body, stretch, split, hide, mover, movers: () => kids, ghost: (on: boolean) => { if (ghostLines) ghostLines.visible = on; }, sketchThrough: (on: Plane3 | null, focus?: string | null) => { sketchThroughNow = on; sketchFocusNow = focus; seenSetter?.(on, focus); focusSetter?.(focus); }, behind: (plane, cuts = []) => {
    if (!edgeLines) return;
    // the sheets that cut the view cut the edges too, with the plane being sketched on: an edge in the half that is cut away is not drawn, near or far (letting the plane's own planes go took the cut's with them, so those edges showed, `in_1374`)
    const cut = [...cuts];
    if (!plane) { edgeNear.clippingPlanes = cut.length ? cut : null; edgeFar.clippingPlanes = cut.length ? cut : null; if (farLines) farLines.visible = false; edgeNear.needsUpdate = true; edgeFar.needsUpdate = true; return; }
    const [n, c] = [new THREE.Vector3(...plane.n), plane.n[0] * plane.at[0] + plane.n[1] * plane.at[1] + plane.n[2] * plane.at[2]];
    // `n` points to the camera's side: what is on the plane or toward the camera stays in full (a hair of slack), what is past it is drawn again, faint
    edgeNear.clippingPlanes = [new THREE.Plane(n.clone(), -c + 1e-3), ...cut];
    edgeFar.clippingPlanes = [new THREE.Plane(n.clone().negate(), c - 1e-3), ...cut];
    if (farLines) farLines.visible = true;
    edgeNear.needsUpdate = true; edgeFar.needsUpdate = true;
  } };
}
