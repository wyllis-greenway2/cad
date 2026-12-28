// What the scene looks like: drawn lines, corners and circles in ink, translucent faces, and the body (a grey physical material with a thin outline where faces meet at a sharp angle).
import * as THREE from "three";
import { HEX } from "../../shared/style.ts";
import type { Scene } from "../../interaction/api.ts";
import { lookup, settings, consumed } from "../../interaction/api.ts";
import { plainNow } from "../../shared/settings.ts";
import { surfaceTriangles } from "../../interaction/surfaces.ts";
import { sketchKeyOf, linePairsBySketch } from "../../interaction/linepairs.ts";
import type { Pen } from "./pen.ts";
import { clearGroup, trisMesh, rgb } from "./pen.ts";
import { cornerEdgesOf } from "./edges.ts";
import { ownSegments, splitSegments } from "./split.ts";

export interface BodyMesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; /** the sharp edges found by the kernel (`dec_sharp_edges_once`) and the angle they were found for */ sharp?: Float32Array; sharpDeg?: number; /** the mesh bodies' triangles: a start and a count in `triangles` for each run */ skins?: Uint32Array }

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
/** the colour the open sketch's lines are drawn in, in the detailed display: by its state, under-defined or fully defined (`dec_detailed_display`, `in_2694`); null, the ink every line has */
let sketchInkNow: number | null = null;
let inkApply: ((colour: number | null) => void) | null = null;
/** Colour the lines of the open sketch (the copy of them that is seen through the bodies, which lies over the lines themselves), or with null give them their ink back. Only a colour: nothing that is picked changes. */
export const setSketchInk = (colour: number | null): void => { if (colour === sketchInkNow) return; sketchInkNow = colour; inkApply?.(colour); };
/** the material of the faded dashed sketches as last built */
let fadedNow: THREE.LineDashedMaterial | null = null;
/** The length of a dash of a measured arrow in the view as it is now: the faded sketches take it (`pen.dashed` has the dash and the gap of 0.7 of it). */
export const setFadedDash = (dash: number): void => {
  if (fadedNow && dash > 0 && Math.abs(fadedNow.dashSize - dash) > dash * 1e-3) { fadedNow.dashSize = dash; fadedNow.gapSize = dash * 0.7; }
  // the construction lines' dash goes with the view too: longer than the faded sketches', and in the ink of a drawn line, so the two dashed lines of the picture are told apart (`dec_feature_construction_geometry`)
  const long = dash * settings.theme.sketch.constructionDash;
  for (const m of constructionNow) if (dash > 0 && Math.abs(m.dashSize - long) > long * 1e-3) { m.dashSize = long; m.gapSize = long * 0.7; }
  const mid = dash * settings.theme.sketch.referenceDash; // (the lines of a reference projection likewise, `dec_feature_project_edges`)
  for (const m of referenceNow) if (dash > 0 && Math.abs(m.dashSize - mid) > mid * 1e-3) { m.dashSize = mid; m.gapSize = mid * 0.7; }
};
/** the materials of the reference projections' lines as last built */
let referenceNow: THREE.LineDashedMaterial[] = [];
/** the materials of the construction lines as last built (depth tested, and seen through the bodies while a sketch is open) */
let constructionNow: THREE.LineDashedMaterial[] = [];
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

/** The one hatch pattern, of a closed sketch and of a cross section's cut face. The lines lie on the plane, evenly spaced, and keep that spacing on the screen at any zoom: the spacing on the plane follows how long a
 * screen pixel is at one point of the figure (`HATCH_SCALE`, in the vertex shader: `hatchMm`), so zooming stretches it about that point and no line is faded out for another. `HATCH_LINE` sets `line` (0 to 1, how much of
 * this pixel a line covers) from `a`, the pixel's place across the lines (mm along the plane's two ways added), `gap`, the lines' distance apart in screen pixels, and `width`, each line's width in pixels. */
export const viewHeight = { value: 1 }; // (the canvas's height in pixels, set before each drawing)
export const HATCH_SCALE = (at: string): string => `{ vec4 c = projectionMatrix * viewMatrix * vec4(${at}, 1.0); hatchMm = 2.0 * max(abs(c.w), 1e-3) / (projectionMatrix[1][1] * hatchViewH); }`; // i18n:ok shader code, never shown
export const HATCH_LINE = "float px = max(fwidth(a), 1e-6); float p = 1.41421 * gap * hatchMm; float line = clamp(0.5 * width + 0.5 - abs(fract(a / p + 0.5) - 0.5) * p / px, 0.0, 1.0);";
/** What a closed sketch is filled with (`in_3205`): hatch lines at 45 degrees lying on the sketch's plane, worked out from each point's place on it as the cross section's are; the sketch that is open or picked has a plain
 * fill instead, no lines (`m.userData.hatched` at 0, `in_3460`), and a face pointed at or selected shows a whole teal fill in place of either. `at` is a point in the middle of the figure: the spacing is steady there. */
function hatchedFill(at: readonly number[], u: readonly number[], v: readonly number[]): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: rgb(settings.orb.color), transparent: true, opacity: settings.theme.sketchFillOpacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const ratio = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
  const hatched = { value: 1 };
  m.userData.hatched = hatched;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { hatched, hatchViewH: viewHeight, hatchAt: { value: new THREE.Vector3(at[0], at[1], at[2]) }, hatchDir: { value: new THREE.Vector3(u[0]! + v[0]!, u[1]! + v[1]!, u[2]! + v[2]!) }, hatchGap: { value: settings.theme.sketchHatchGapPx * ratio }, hatchWidth: { value: settings.theme.sketchHatchPx * ratio } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 hatchW; varying float hatchMm; uniform float hatchViewH; uniform vec3 hatchAt;").replace("#include <project_vertex>", `#include <project_vertex>\nhatchW = (modelMatrix * vec4(transformed, 1.0)).xyz; ${HATCH_SCALE("hatchAt")}`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 hatchW; varying float hatchMm; uniform vec3 hatchAt; uniform vec3 hatchDir; uniform float hatchGap; uniform float hatchWidth; uniform float hatched;")
      .replace("#include <color_fragment>", `#include <color_fragment>\n{ float a = dot(hatchW - hatchAt, hatchDir); float gap = hatchGap; float width = hatchWidth; ${HATCH_LINE} diffuseColor.a *= mix(1.0, line, hatched); }`);
  };
  return m;
}

/** What every body's material reads at each drawing (`dec_look_controls`): the finish of all of them (-1: each its own) and the strength of the soft light. */
export const bodyLook = { all: { value: -1 }, soft: { value: 1 } };
// A body's finish is on its corners as how far it is from usual: 0 (also what a mesh without it reads) is usual, -0.5 matte, 0.5 glossy.
function finished(shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }, _renderer?: unknown, all: { value: number } = bodyLook.all): void {
  Object.assign(shader.uniforms, { uAllGloss: all, uSoft: bodyLook.soft });
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aGloss; varying float vGloss;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGloss = aGloss;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGloss; uniform float uAllGloss; uniform float uSoft;")
    .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
{ float k = uAllGloss >= 0.0 ? uAllGloss * 2.0 - 1.0 : clamp(vGloss * 2.0, -1.0, 1.0);
  float matte = max(-k, 0.0), shine = max(k, 0.0);
  material.roughness = mix(mix(material.roughness, 1.0, matte), 0.1, shine);
  material.specularColor *= 1.0 - 0.85 * matte; material.specularColorBlended *= 1.0 - 0.85 * matte; material.specularF90 *= 1.0 - 0.85 * matte;
  #ifdef USE_CLEARCOAT
  material.clearcoat = mix(material.clearcoat * (1.0 - matte), 1.0, shine);
  material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.06, shine);
  #endif
}`)
    .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
iblIrradiance *= uSoft;
#endif`)
    .replace("#include <opaque_fragment>", `${GLOSS_LIMITS}
#include <opaque_fragment>`);
}

/**
 * The gloss on a body kept between two limits: bright reflections are pressed under a ceiling that leaves the body's own colour room, so a face looked at straight does not turn white; and every face keeps a faint sheen
 * that differs with the way it faces and grows where it turns from the eye, so a shape reads when no light lines up with it. It stands still in the world: nothing adjusts as time goes.
 */
const GLOSS_LIMITS = `{
  vec3 gloss = max(outgoingLight - totalDiffuse - totalEmissiveRadiance, vec3(0.0));
  float g = max(gloss.r, max(gloss.g, gloss.b));
  float top = clamp(0.8 - dot(totalDiffuse, vec3(0.2126, 0.7152, 0.0722)), 0.15, 0.5), knee = 0.6 * top;
  float held = g > knee ? knee + (top - knee) * (1.0 - exp(-(g - knee) / (top - knee))) : g;
  float matte = clamp(-(uAllGloss >= 0.0 ? uAllGloss * 2.0 - 1.0 : vGloss * 2.0), 0.0, 1.0);
  float faces = 0.5 + 0.5 * dot(inverseTransformDirection(normal, viewMatrix), vec3(0.48, -0.6, 0.64));
  float least = (0.012 + 0.018 * faces + 0.05 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0)) * (1.0 - 0.7 * matte);
  outgoingLight += gloss * (g > 0.0 ? held / g : 1.0) + vec3(max(least - held, 0.0)) - gloss;
}`;

/** A material wearing a picture that can fade into the body's own grey (`photo` 1 the picture, 0 the grey), with a finish of its own in place of the bodies'. */
export function worn(m: THREE.Material, own: { photo: { value: number }; plain: { value: THREE.Color }; finish: { value: number } }): void {
  m.onBeforeCompile = (shader, renderer) => {
    finished(shader, renderer, own.finish);
    Object.assign(shader.uniforms, { uPhoto: own.photo, uPlain: own.plain });
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPhoto; uniform vec3 uPlain;")
      .replace("#include <map_fragment>", "#ifdef USE_MAP\ndiffuseColor.rgb *= mix(uPlain, texture2D(map, vMapUv).rgb, uPhoto);\n#endif"); // i18n:ok shader code, never shown
  };
}

/** The material every body is drawn in: the one place its look is made (the tool of a pending pull or push is drawn in it too, `toolpass.ts`). */
export function bodyMaterial(envMap: THREE.Texture): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: settings.theme.bodyColor, roughness: settings.light.roughness, metalness: 0, clearcoat: plainNow() ? 0 : settings.light.sheen, clearcoatRoughness: settings.light.sheenRoughness, envMap, envMapIntensity: settings.view.plainSurfaces ? 0 : settings.light.reflect, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  m.onBeforeCompile = finished;
  return m;
}
/** A sketch's line is drawn over a body's edge that lies where it does, and not through it (`in_3210`): after the edges, and a hair nearer the eye than it is. */
function onTop<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position.z -= 0.0002 * gl_Position.w;"); };
  m.customProgramCacheKey = () => "sketch-line";
  return m;
}
const exactTriangles = new WeakMap<Uint32Array, { mine: Uint8Array; exact: Uint32Array }>(); // (made once for each mesh, so its edges are remembered too)
/** The body's outline. Mesh bodies have none of their own unless asked for: a mesh's triangles turn sharply all over, and the lines cover its shape (`dec_mesh_edge_lines`). Their triangles are not searched for any. */
function outlineOf(mesh: BodyMesh, deg: number): number[] {
  const { vertices, normals, triangles, skins } = mesh;
  if (settings.theme.meshOutlines || !skins?.length) return cornerEdgesOf(mesh, deg).edges;
  let split = exactTriangles.get(triangles);
  if (!split) {
    const mine = new Uint8Array(triangles.length);
    for (let i = 0; i < skins.length; i += 2) mine.fill(1, skins[i]!, skins[i]! + skins[i + 1]!);
    exactTriangles.set(triangles, (split = { mine, exact: triangles.filter((_, i) => mine[i] === 0) }));
  }
  const { mine, exact } = split;
  if (!exact.length) return [];
  // (lines the kernel already found cost no search: the mesh bodies' are taken out of them)
  if (mesh.sharp && mesh.sharpDeg === deg) return ownSegments(mesh.sharp, vertices, triangles.filter((_, i) => mine[i] === 1), exact).stay;
  return cornerEdgesOf({ vertices, normals, triangles: exact }, deg).edges;
}

export function buildContent(content: THREE.Group, s: Scene, mesh: BodyMesh | null, pen: Pen, envMap: THREE.Texture): { material: THREE.MeshPhysicalMaterial; body: THREE.Group; /** the old face's outline left out under a pull's tool */ dropEdges: (pred: ((x: number, y: number, z: number) => boolean) | null, sig: string) => void; /** what is drawn shows through the bodies while a sketch is open (`in_2146`) */ sketchThrough: (on: Plane3 | null, focus?: string | null) => void; split: (items: { tris: [number, number][]; box: { min: readonly number[]; max: readonly number[] } }[] | null) => void; mover: THREE.Group; /** the group of each body that moves on its own, in the order of the items last given to `split` */ movers: () => THREE.Group[]; /** the bodies that are hidden (`dec_hidden_bodies`): their triangles and outline lines are left out of the body (a body fading out or back in is drawn faintly in a group of its own); null or none brings them back */ tint: (items: { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null) => void; hide: (items: { tris: [number, number][] }[] | null) => void } | null {
  const tBuild = performance.now();
  clearGroup(content);
  pen.reset();
  const get = lookup(s);
  const used = consumed(s);
  const edge = onTop(new THREE.LineBasicMaterial({ color: settings.theme.sketch.note })); // (a sketch that is neither open nor picked is grey; the teal is for the one that is)
  let seenSetter: ((pl: Plane3 | null, focus?: string | null) => void) | null = null;
  let focusSetter: ((focus: string | null | undefined) => void) | null = null;
  inkApply = null;
  // the fill of each closed figure, with its sketch
  const fills: { key: string; m: THREE.MeshBasicMaterial }[] = [];
  // (the open or picked sketch's figures are a plain teal fill; every other is hatched in grey, and fainter while another is, as the lines are, `in_3460`)
  const stillFills = (focus?: string | null): void => { for (const f of fills) { const mine = !!focus && f.key === focus; if (mine) f.m.color.copy(rgb(settings.orb.color)); else f.m.color.set(settings.theme.sketch.note); (f.m.userData.hatched as { value: number }).value = mine ? 0 : 1; f.m.opacity = mine ? settings.theme.sketchFocusOpacity : settings.theme.sketchFillOpacity * (focus ? 0.5 : 1); } };
  sketchApply = (on, focus) => { sketchThroughNow = on; sketchFocusNow = focus; seenSetter?.(on, focus); focusSetter?.(focus); }; // (kept outside the result: with no body there is none, and the lines still are)
  const bySketch = linePairsBySketch(s, used);
  const pairs = [...bySketch.values()].flat();
  // construction geometry (`dec_feature_construction_geometry`, `in_2704`): drawn dashed in the ink of a line, apart from the ordinary lines; a scene with none is drawn from the one list, as before
  const consBy = linePairsBySketch(s, used, "construction");
  const anyCons = [...consBy.values()].some((l) => l.length > 0);
  // the lines of a reference projection (`dec_feature_project_edges`): dashed in their own colour, apart from both
  const refBy = linePairsBySketch(s, used, "reference");
  const anyRef = [...refBy.values()].some((l) => l.length > 0);
  const plainBy = anyCons || anyRef ? linePairsBySketch(s, used, "ordinary") : bySketch;
  constructionNow = [];
  referenceNow = [];
  if (pairs.length) {
    // each sketch's lines are drawn in a group of their own, twice: as they are, and faded and dashed; while a sketch is open the sketches that are not it are shown the second way (`in_2151`)
    let extent = 1; for (let i = 0; i < pairs.length; i++) extent = Math.max(extent, Math.abs(pairs[i]!));
    // the dash of a measured arrow (`pen.dashed`: the note ink, dashes of `cam.distance * 0.012` with gaps of 0.7 of that), so there is one faded dashed line in the whole picture (`in_2179`); the size is set each picture (`setFadedDash`)
    const faded = new THREE.LineDashedMaterial({ color: settings.theme.sketch.note, transparent: true, opacity: 0.6, dashSize: Math.max(0.6, extent / 16), gapSize: Math.max(0.6, extent / 16) * 0.7, depthWrite: false });
    fadedNow = faded;
    const longDash = faded.dashSize * settings.theme.sketch.constructionDash;
    const dashedInk = (seenThrough: boolean): THREE.LineDashedMaterial => { const m = onTop(new THREE.LineDashedMaterial({ color: settings.theme.sketch.construction, dashSize: longDash, gapSize: longDash * 0.7, depthWrite: false, ...(seenThrough ? { depthTest: false } : {}) })); constructionNow.push(m); return m; };
    const dashedGeometry = (list: readonly number[]): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(list, 3)); g.setAttribute("lineDistance", new THREE.Float32BufferAttribute(runLengths(list), 1)); return g; };
    const consInk = anyCons ? dashedInk(false) : null;
    const midDash = faded.dashSize * settings.theme.sketch.referenceDash;
    const referenceInk = (seenThrough: boolean): THREE.LineDashedMaterial => { const m = onTop(new THREE.LineDashedMaterial({ color: settings.theme.sketch.reference, dashSize: midDash, gapSize: midDash * 0.7, depthWrite: false, ...(seenThrough ? { depthTest: false } : {}) })); referenceNow.push(m); return m; };
    const refInk = anyRef ? referenceInk(false) : null;
    let seen: THREE.LineSegments | null = null;
    const groups: { key: string; solid: THREE.LineSegments; dim: THREE.LineSegments; cons: THREE.LineSegments | null; refs: THREE.LineSegments | null }[] = [];
    for (const [key, list] of bySketch) {
      if (!list.length) continue;
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
      const plain = plainBy.get(key) ?? [];
      const sg0 = plain === list ? gg : new THREE.BufferGeometry();
      if (sg0 !== gg) sg0.setAttribute("position", new THREE.Float32BufferAttribute(plain, 3));
      const solid = new THREE.LineSegments(sg0, edge);
      const dim = new THREE.LineSegments(gg, faded); // (a sketch that is not the open one is faded and dashed whole, its construction lines with it)
      gg.setAttribute("lineDistance", new THREE.Float32BufferAttribute(runLengths(list), 1)); // (three's own start each segment at 0: a circle is many short ones, so it would never show a gap)
      dim.visible = false;
      const mine = consBy.get(key) ?? [];
      const cons = consInk && mine.length ? new THREE.LineSegments(dashedGeometry(mine), consInk) : null;
      solid.renderOrder = 0.5;
      content.add(solid, dim);
      if (cons) { cons.renderOrder = 0.5; content.add(cons); }
      const theirs = refBy.get(key) ?? [];
      const refs = refInk && theirs.length ? new THREE.LineSegments(dashedGeometry(theirs), refInk) : null;
      if (refs) { refs.renderOrder = 0.5; content.add(refs); }
      groups.push({ key, solid, dim, cons, refs });
    }
    const openInk = onTop(new THREE.LineBasicMaterial({ color: settings.theme.sketchLine })); // (the open or picked sketch's own, so its colour is set and no other line's)
    focusSetter = (focus) => { for (const q of groups) { q.solid.material = focus && q.key === focus ? openInk : edge; const dimmed = focus !== undefined && q.key !== "" && q.key !== focus; q.solid.visible = !dimmed; q.dim.visible = dimmed; if (q.cons) q.cons.visible = !dimmed; if (q.refs) q.refs.visible = !dimmed; } consInk?.color.setHex(focus ? settings.theme.sketch.construction : settings.theme.sketch.note); refInk?.color.setHex(focus ? settings.theme.sketch.reference : settings.theme.sketch.note); if (!focus) { (seen?.material as THREE.LineBasicMaterial | undefined)?.color.setHex(sketchInkNow ?? settings.theme.bodyEdge); } };
    { const show = focusSetter; focusSetter = (focus) => { stillFills(focus); show(focus); }; }
    focusSetter(sketchFocusNow);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pairs, 3));
    // the same lines again with no depth test, while a sketch is open: what is drawn shows through the bodies, in the same ink (`in_2146`)
    const sg = new THREE.BufferGeometry();
    seen = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: settings.theme.sketchLine, depthTest: false, depthWrite: false }));
    seen.renderOrder = 5;
    seen.frustumCulled = false; // (its lines are put in again as the sketch changes: a box worked out for the first ones would cull the rest)
    // only the open sketch's own lines are seen through (the other sketches are faded and dashed, and a solid copy of them over that would undo it, `in_2171`)
    // (the construction lines of the open sketch are seen through too, dashed as they are; the solid copy is of the ordinary lines only, or it would draw them in full)
    const seenConsInk = anyCons ? dashedInk(true) : null;
    const seenCons = seenConsInk ? new THREE.LineSegments(new THREE.BufferGeometry(), seenConsInk) : null;
    if (seenCons) { seenCons.renderOrder = 5; seenCons.frustumCulled = false; seenCons.visible = false; content.add(seenCons); }
    // (and the open sketch's reference lines, in their own colour whatever the sketch's state colours its own lines)
    const seenRefs = anyRef ? new THREE.LineSegments(new THREE.BufferGeometry(), referenceInk(true)) : null;
    if (seenRefs) { seenRefs.renderOrder = 5; seenRefs.frustumCulled = false; seenRefs.visible = false; content.add(seenRefs); }
    const of = (by: Map<string, number[]>, focus: string | null | undefined): number[] => (focus === undefined ? [...by.values()].flat() : focus === null ? [] : by.get(focus) ?? []);
    const setSeen = (pl: Plane3 | null, focus?: string | null) => {
      sg.setAttribute("position", new THREE.Float32BufferAttribute(pl ? onlyOn(of(plainBy, focus), pl) : [], 3)); seen.visible = !!pl;
      if (seenCons) { const old = seenCons.geometry; seenCons.geometry = dashedGeometry(pl ? onlyOn(of(consBy, focus), pl) : []); old.dispose(); seenCons.visible = !!pl; }
      if (seenRefs) { const old = seenRefs.geometry; seenRefs.geometry = dashedGeometry(pl ? onlyOn(of(refBy, focus), pl) : []); old.dispose(); seenRefs.visible = !!pl; }
    };
    setSeen(sketchThroughNow, sketchFocusNow);
    inkApply = (colour) => { openInk.color.setHex(colour ?? settings.theme.sketchLine); (seen.material as THREE.LineBasicMaterial).color.setHex(colour ?? settings.theme.sketchLine); seenConsInk?.color.setHex(colour ?? settings.theme.sketch.construction); }; // (the detailed display: the open sketch in the colour of its state, `dec_detailed_display`)
    inkApply(sketchInkNow);
    seenSetter = setSeen;
    content.add(seen);
  }
  for (const p of Object.values(s.parts)) {
    if (p.kind !== "face" || p.origin !== "drawn" || used.has(p.ref)) continue;
    const tris = surfaceTriangles(get, p);
    if (tris) {
      // a closed sketch has no thickness: it is not a grey surface like a body's face, only teal hatch lines (`in_3204`) that give way to a whole teal fill when the pointer is over it (`in_194`)
      const pl = p.plane ? get(p.plane) : undefined;
      if (!pl || pl.kind !== "plane") continue;
      const middle = [0, 1, 2].map((k) => { let sum = 0, n = 0; for (let i = k; i < tris.length; i += 3) { sum += tris[i]!; n++; } return n ? sum / n : pl.at[k]!; });
      const ink = hatchedFill(middle, pl.u, pl.v);
      // (a ring whose outer side is the body's edge is of the sketch of the figure inside it)
      const sides = [p, ...(p.holes ?? []).map((h) => s.parts[h])].flatMap((f) => (f?.kind === "face" ? (f.disk ? [f.disk] : f.loop) : []));
      fills.push({ key: sides.map((r) => sketchKeyOf(s, r)).find((k) => !!k) ?? "", m: ink });
      const m = trisMesh(tris, ink);
      m.userData.sketchFace = p.ref; // (put out while the face is teal, `ui/view.ts`)
      content.add(m);
    }
  }
  stillFills(sketchFocusNow);
  if (!mesh) return null;
  const body = new THREE.Group(); // (the body on its own, so a matrix can move it on the graphics card, `in_216`)
  body.matrixAutoUpdate = false;
  content.add(body);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(mesh.vertices, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(mesh.normals, 3));
  g.setIndex(new THREE.BufferAttribute(mesh.triangles, 1));
  const tCorners = performance.now();
  const corners = outlineOf(mesh, settings.extrude.edgeAngleDeg);
  buildStats.cornersMs = performance.now() - tCorners;
  buildStats.triangles = mesh.triangles.length / 3; // where the surface turns by more than 30 degrees
  let edgePos: THREE.BufferAttribute | null = null; // (the outline of what is drawn in full: all of it, less the hidden bodies')
  let edgeLines: THREE.LineSegments | null = null;
  const edgeNear = new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge }); // (its own: a pale body's edges are painted on it, and a cross section clips it)
  const edgeOrig = Float32Array.from(corners);
  // the dark theme's edges are light grey, to be seen on the black body; round a body given a light colour they stay the dark ink, which is what is seen there (`in_3176`): a factor on the colour of each end of such a segment
  const moverInk = new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge });
  let lightAt: Set<string> | null = null; // (where the corners of the light bodies are; null: every edge the one ink)
  const paintEdges = (geo: THREE.BufferGeometry): void => {
    const at = geo.getAttribute("position");
    if (!lightAt || !at) { geo.deleteAttribute("color"); return; }
    const ink = new THREE.Color(settings.theme.bodyEdge), dark = new THREE.Color(HEX.onBright), k = [dark.r / ink.r, dark.g / ink.g, dark.b / ink.b];
    const col = new Float32Array(at.count * 3).fill(1);
    for (let i = 0; i < at.count; i++) if (lightAt.has(`${at.getX(i).toFixed(3)},${at.getY(i).toFixed(3)},${at.getZ(i).toFixed(3)}`)) col.set(k, i * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  };
  if (corners.length) {
    const eg = new THREE.BufferGeometry();
    edgePos = new THREE.Float32BufferAttribute(Float32Array.from(corners), 3);
    eg.setAttribute("position", edgePos);
    edgeLines = new THREE.LineSegments(eg, edgeNear);
    edgeLines.visible = settings.theme.outlines;
    body.add(edgeLines);
  }
  const material = bodyMaterial(envMap);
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
  const solidOf = (idx: Uint32Array): Uint32Array => { const out: number[] = []; for (let t = 0; t < idx.length / 3; t++) if (!(glassTri && glassTri[t])) out.push(idx[3 * t]!, idx[3 * t + 1]!, idx[3 * t + 2]!); return Uint32Array.from(out); };
  const faint = new THREE.Group();
  content.add(faint);
  let hideSig = "";
  let veils: THREE.Mesh[] = [];
  // a hidden body is not drawn at all (`in_2005`; it was a faint ghost): `alpha` is how much of it still shows while it fades out, or already shows while it fades back in; the view runs that
  const hide = (items: { tris: [number, number][]; alpha?: number }[] | null) => {
    lastHide = items;
    const sig = items && items.length ? JSON.stringify(items.map((it) => it.tris)) : "";
    const look = () => { items?.forEach((it, k) => { const v = veils[k]; if (v) { v.visible = (it.alpha ?? 0) > 0.003; (v.material as THREE.MeshBasicMaterial).opacity = it.alpha ?? 0; } }); };
    if (sig === hideSig) { look(); return; }
    hideSig = sig;
    clearGroup(faint);
    veils = [];
    if (!sig) { hiddenTri = null; edgeBase = edgeOrig; visibleIndex = glassTri ? solidOf(fullIndex) : fullIndex; }
    else {
      const flags = new Uint8Array(Math.ceil(fullIndex.length / 3));
      const whose = new Int32Array(flags.length).fill(-1);
      items!.forEach((it, k) => { for (const [start, count] of it.tris) for (let t = Math.floor(start / 3); t < Math.ceil((start + count) / 3); t++) { flags[t] = 1; whose[t] = k; } });
      const shown: number[] = [];
      const gone: number[] = [];
      const each: number[][] = items!.map(() => []);
      for (let t = 0; t < flags.length; t++) { const tri = [fullIndex[3 * t]!, fullIndex[3 * t + 1]!, fullIndex[3 * t + 2]!] as const; (flags[t] ? gone : glassTri && glassTri[t] ? [] : shown).push(...tri); if (flags[t]) each[whose[t]!]!.push(...tri); }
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
    if (edgeLines && edgePos) { edgeLines.geometry.setAttribute("position", edgePos); paintEdges(edgeLines.geometry); }
    splitSig = "\u0000"; // (the next `split` goes over the new base)
    split(null);
    splitSig = "";
    setGlassIndex(null);
  };
  const kids: THREE.Group[] = [];
  const split = (items: { tris: [number, number][]; box: { min: readonly number[]; max: readonly number[] } }[] | null) => {
    const sig = items && items.length ? JSON.stringify(items) : "";
    if (sig === splitSig) return;
    splitSig = sig;
    clearGroup(mover);
    kids.length = 0;
    if (edgeLines && edgePos) { edgeLines.geometry.setAttribute("position", edgePos); paintEdges(edgeLines.geometry); }
    if (!items || !items.length) { g.setIndex(new THREE.BufferAttribute(visibleIndex, 1)); setGlassIndex(null); return; }
    const owner = new Int16Array(Math.ceil(fullIndex.length / 3)).fill(-1);
    items.forEach((it, k) => { for (const [start, count] of it.tris) for (let t = Math.floor(start / 3); t < Math.ceil((start + count) / 3); t++) owner[t] = k; });
    const rest: number[] = [];
    const mine: number[][] = items.map(() => []);
    setGlassIndex(owner);
    for (let t = 0; t < owner.length; t++) { if (hiddenTri && hiddenTri[t]) continue; if (glassTri && glassTri[t] && owner[t]! < 0) continue; (owner[t]! >= 0 ? mine[owner[t]!]! : rest).push(fullIndex[3 * t]!, fullIndex[3 * t + 1]!, fullIndex[3 * t + 2]!); }
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(rest), 1));
    const lines = edgeLines && edgePos ? splitSegments(edgeBase, orig, mine, rest) : null;
    items.forEach((_, k) => {
      const kid = new THREE.Group();
      kid.matrixAutoUpdate = false;
      mover.add(kid);
      kids.push(kid);
      const gm = new THREE.BufferGeometry();
      gm.setAttribute("position", g.getAttribute("position")!);
      gm.setAttribute("normal", g.getAttribute("normal")!);
      for (const name of ["color", "aGloss"]) if (g.getAttribute(name)) gm.setAttribute(name, g.getAttribute(name)!);
      gm.setIndex(new THREE.BufferAttribute(Uint32Array.from(mine[k]!), 1));
      kid.add(new THREE.Mesh(gm, material));
      if (lines) {
        const eg2 = new THREE.BufferGeometry();
        eg2.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(lines.each[k]!), 3));
        paintEdges(eg2);
        kid.add(new THREE.LineSegments(eg2, moverInk));
      }
    });
    if (lines) { edgeLines!.geometry.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(lines.stay), 3)); paintEdges(edgeLines!.geometry); }
  };
  // a body with a colour of its own, or glass (`dec_body_colours`): a colour is on the vertices of the body's triangles and the material takes colours only while some body has one, so with none the picture is what it always was.
  // A glass body's triangles are left out of the solid mesh and drawn by a mesh of their own that lets the light through (a colour with some alpha, or clear), with the same gloss and reflection.
  const glassMat = bodyMaterial(envMap);
  // glass is drawn as real glass: the light goes through it (`transmission`) and its gloss and the studio's reflection stay as on any body; only a computer set to Light graphics gets the cheaper see-through by alpha
  const byLight = settings.view.lightGraphics;
  Object.assign(glassMat, { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: Math.min(2, glassMat.envMapIntensity * 1.6) },
    byLight ? { transparent: true, depthWrite: false } : { transmission: 0.92, ior: 1.45, thickness: 0.6, roughness: 0.08, transparent: false, depthWrite: true });
  glassMat.color.setHex(HEX.paper); glassMat.userData.base = HEX.paper;
  const gGlass = new THREE.BufferGeometry();
  gGlass.setAttribute("position", g.getAttribute("position")!);
  gGlass.setAttribute("normal", g.getAttribute("normal")!);
  const glassMesh = new THREE.Mesh(gGlass, glassMat);
  glassMesh.renderOrder = 2; glassMesh.visible = false;
  body.add(glassMesh);
  let glassTri: Uint8Array | null = null; // (a flag for each triangle of `fullIndex` that is a glass body's)
  const setGlassIndex = (owner: Int16Array | null): void => {
    glassMesh.visible = !!glassTri;
    if (!glassTri) return;
    const idx: number[] = [];
    for (let t = 0; t < glassTri.length; t++) if (glassTri[t] && !(hiddenTri && hiddenTri[t]) && !(owner && owner[t]! >= 0)) idx.push(fullIndex[3 * t]!, fullIndex[3 * t + 1]!, fullIndex[3 * t + 2]!);
    gGlass.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
  };
  let lastHide: { tris: [number, number][]; alpha?: number }[] | null = null;
  const tint = (items: { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null): void => {
    const solid = (items ?? []).filter((it) => !it.glass && it.color), glassy = (items ?? []).filter((it) => it.glass);
    const n = mesh.vertices.length / 3, c = new THREE.Color();
    const each = (list: typeof solid, fn: (v: number, it: (typeof solid)[number]) => void): void => { for (const it of list) for (const [start, count] of it.tris) for (let t = Math.floor(start / 3); t < Math.ceil((start + count) / 3); t++) for (let q = 0; q < 3; q++) { const v = mesh.triangles[3 * t + q]; if (v !== undefined) fn(v, it); } };
    if (solid.length) {
      const col = new Float32Array(n * 3);
      c.setHex(settings.theme.bodyColor); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      each(solid, (v, it) => { c.set(it.color!); col.set([c.r, c.g, c.b], v * 3); });
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    } else g.deleteAttribute("color");
    material.vertexColors = solid.length > 0;
    material.color.setHex(solid.length ? HEX.paper : settings.theme.bodyColor);
    material.userData.base = material.color.getHex();
    material.needsUpdate = true;
    const finishes = (items ?? []).filter((it) => it.gloss !== null);
    if (finishes.length) {
      const col = new Float32Array(n);
      each(finishes as typeof solid, (v, it) => { col[v] = (it as (typeof finishes)[number]).gloss! - 0.5; });
      g.setAttribute("aGloss", new THREE.BufferAttribute(col, 1));
      gGlass.setAttribute("aGloss", g.getAttribute("aGloss")!);
    } else { g.deleteAttribute("aGloss"); gGlass.deleteAttribute("aGloss"); }
    mover.traverse((o) => { if (o instanceof THREE.Mesh && o.material === material) for (const name of ["color", "aGloss"]) { const at = g.getAttribute(name); if (at) o.geometry.setAttribute(name, at); else o.geometry.deleteAttribute(name); } });
    if (glassy.length) {
      const col = new Float32Array(n * 4);
      glassTri = new Uint8Array(Math.ceil(fullIndex.length / 3));
      for (const it of glassy) {
        if (it.glass === "tint") { c.set(it.color ?? "#" + settings.theme.bodyColor.toString(16).padStart(6, "0")); c.lerp(new THREE.Color(1, 1, 1), 0.3); } else c.setRGB(0.93, 0.94, 0.95); // (clear glass is very slightly grey)
        const a = byLight ? (it.glass === "tint" ? 0.42 : 0.16) : 1;
        for (const [start, count] of it.tris) for (let t = Math.floor(start / 3); t < Math.ceil((start + count) / 3); t++) { glassTri[t] = 1; for (let q = 0; q < 3; q++) { const v = mesh.triangles[3 * t + q]; if (v !== undefined) col.set([c.r, c.g, c.b, a], v * 4); } }
      }
      gGlass.setAttribute("color", new THREE.BufferAttribute(col, 4));
    } else { glassTri = null; gGlass.deleteAttribute("color"); }
    glassMat.needsUpdate = true;
    lightAt = null;
    if (settings.theme.background !== HEX.paper) each(solid.filter((it) => { c.set(it.color!); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.15; }), (v) => { (lightAt ??= new Set()).add(`${mesh.vertices[3 * v]!.toFixed(3)},${mesh.vertices[3 * v + 1]!.toFixed(3)},${mesh.vertices[3 * v + 2]!.toFixed(3)}`); });
    for (const m of [edgeNear, moverInk]) { m.vertexColors = lightAt !== null; m.needsUpdate = true; }
    hideSig = "\u0001"; hide(lastHide); // (the solid mesh is drawn again without the glass bodies' triangles)
  };
  buildStats.runs++; buildStats.totalMs = performance.now() - tBuild;
  // a pull's tool stands on the old face: the old face's outline is not an edge of the result, so the lines that satisfy `pred` at both ends are left out while it is drawn (`dec_tool_preview`); null puts them back
  let dropSig = "";
  const dropEdges = (pred: ((x: number, y: number, z: number) => boolean) | null, sig: string) => {
    if (sig === dropSig || !edgeLines) { dropSig = sig; return; }
    dropSig = sig;
    const src = edgeBase;
    let out: ArrayLike<number> = src;
    if (pred) { const keep: number[] = []; for (let i = 0; i + 5 < src.length; i += 6) if (!(pred(src[i]!, src[i + 1]!, src[i + 2]!) && pred(src[i + 3]!, src[i + 4]!, src[i + 5]!))) keep.push(src[i]!, src[i + 1]!, src[i + 2]!, src[i + 3]!, src[i + 4]!, src[i + 5]!); out = keep; }
    edgeLines.geometry.setAttribute("position", new THREE.Float32BufferAttribute(Array.from(out), 3));
    paintEdges(edgeLines.geometry);
  };
  return { material, body, dropEdges, split, hide, tint, mover, movers: () => kids, sketchThrough: (on: Plane3 | null, focus?: string | null) => { sketchThroughNow = on; sketchFocusNow = focus; seenSetter?.(on, focus); focusSetter?.(focus); } };
}
