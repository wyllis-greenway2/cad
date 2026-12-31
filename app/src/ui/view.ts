// The three.js view (`dec_clean_engine_design` section 8): it reads the scene, the selection and the camera, and draws. It never changes them.
// The pieces are in `view/`: `content` (the scene), `highlight` (ring, teal, amber), `pen` (thick lines and shapes); the world dressing is `world.ts`.
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { putAway, inView } from "./view/sketchfade.ts";
import { ghostMaterial, ghostLine, setLook, solidCopy, seeThroughMaterial, seeThroughLine, markMaterial, MARK, RED } from "./looks.ts";
import * as THREE from "three";
import { studio } from "./view/studio.ts";
import type { Scene, Vec3, StandIn } from "../interaction/api.ts";
import { normalize, sub, add, scale, dot, cross } from "../interaction/api.ts";
import { settings } from "../interaction/api.ts";
import type { Camera } from "../interaction/camera.ts";
import { basis, position, projector, mixOf, eyeDistance, ORTHO_MIX, orthoSpanMm, reachAt } from "../interaction/camera.ts";
import type { Grid } from "../interaction/api.ts";
import { createWorld } from "./world.ts";
import { createPen, clearGroup, ringOf, sphereAt } from "./view/pen.ts";
import { buildContent, bodyMaterial, bodyLook, HATCH_LINE, HATCH_SCALE, viewHeight, setSketchSeen, setSketchInk, setFadedDash, type Plane3 } from "./view/content.ts";
import type { BodyMesh } from "./view/content.ts";
import { buildHighlight, highlightKey, discFollows, moveDisc, sizeDisc, sizedKey, TEAL } from "./view/highlight.ts";
import { sectionClip, makeOrb, orbMaterial } from "./orb.ts";
import { buildGizmo } from "./view/gizmo.ts";
import type { ToolpathView } from "../interaction/api.ts";
import type { GizmoView } from "./view/gizmo.ts";
import type { Highlight } from "./view/highlight.ts";
import { createToolPass } from "./view/toolpass.ts";
import type { ToolFrame } from "../interaction/toolpreview.ts";
import { HEX } from "../shared/style.ts";
import { createTrial } from "./view/trial.ts";
import { drawLight } from "./view/lighten.ts";
import { qualityNow, effectsNow, USUAL_LIGHT } from "../shared/settings.ts";

export type { Highlight };
type Preview = { segments: [Vec3, Vec3][]; faint?: number[]; construction?: true; guides?: [Vec3, Vec3][]; points?: Vec3[]; dots?: Vec3[]; dotNormal?: Vec3; dotCyl?: { center: Vec3; dir: Vec3; radius: number }; circle: { center: Vec3; radius: number; normal: Vec3 } | null; cursor: Vec3 | null; red?: true; orange?: true; marks?: [Vec3, Vec3][]; ghost?: { tris: number[]; rim: [Vec3, Vec3][]; look?: "body"; /** the surface that stays while `tris` moves (a hollow, `in_2816`): drawn in the same look, so the stable and the moving surface show together */ stable?: ArrayLike<number> } };

/** How long the view must be still before a large mesh is drawn in full again, ms. */
const SETTLE_MS = 180;

/** A picture thrown on to the painted body by the graphics card: a plane facing the body (`at`, `u`, `v`, `n`, `radius` mm to a unit), the bend that takes it to the picture, and the part of the picture put on. */
export interface Decal {
  picture: HTMLCanvasElement;
  at: [number, number, number]; u: [number, number, number]; v: [number, number, number]; n: [number, number, number];
  radius: number; wide: number; opacity: number; soft: number;
  /** the part's middle and radius, and half the picture's sides, the longer one 1 */
  part: [number, number, number]; half: [number, number];
  straight: [number, number, number, number]; bumps: [number, number, number, number][];
  /** what the picture meets first: a depth for each cell of a square `wide` mm each way from `at`, under which nothing is painted */
  front: { data: Float32Array; size: number; wide: number };
}
const DECAL_BUMPS = 16;

export function createView(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
  /** How many dots are drawn to a pixel of the screen, by the quality chosen (`dec_look_controls`). */
  const sharpness = (): number => { const q = qualityNow(), ratio = q >= 3 ? Math.min(window.devicePixelRatio, 2) : q === 2 ? Math.min(window.devicePixelRatio, 1.25) : q === 1 ? 1 : 0.7; return settings.view.lightGraphics ? Math.min(ratio, 1) : ratio; };
  renderer.setPixelRatio(sharpness());
  renderer.setClearColor(settings.theme.background);
  host.appendChild(renderer.domElement);
  const scene3 = new THREE.Scene();
  const persp = new THREE.PerspectiveCamera(settings.view.fovDeg, 1, 0.1, 10000);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000);
  // lights ride with the camera (to one side and above it), so the sheen moves as you orbit
  const ambient = new THREE.AmbientLight(HEX.white, settings.light.ambient * Math.PI);
  scene3.add(ambient);
  const key = new THREE.DirectionalLight(HEX.white, settings.light.key);
  const fill = new THREE.DirectionalLight(HEX.white, settings.light.fill);
  scene3.add(key, key.target, fill);

  const content = new THREE.Group();
  const overlay = new THREE.Group();
  const marks = new THREE.Group(); // (the middle dots of circles and arcs: never moved by the matrix of a body being dragged)
  const preview = new THREE.Group();
  const fadeGroup = new THREE.Group(); // (the lines of a sketch a step just put away, going out, `in_1997`)
  let fadeAt: number | null = null;
  let fadeSketches: string[] = [];
  const gizmo = new THREE.Group();
  const notes = new THREE.Group();
  const undoGroup = new THREE.Group(); // (what an undo took away, drawn once more in red and fading, `in_2670`)
  let undoAt: number | null = null;
  const toolpath = new THREE.Group(); // (a manufacturing route's toolpath over the drawing, `in_570`)
  const standGroup = new THREE.Group(); // (the discs that stand for gear bodies the kernel has not made yet, `dec_gear_standin`)
  const thinGroup = new THREE.Group(); // (the places too thin to print, while the Measure tab is open: `in_626`)
  scene3.add(content, overlay, marks, preview, fadeGroup, gizmo, notes, undoGroup, toolpath, thinGroup, standGroup);
  const world = createWorld(scene3, host);
  const pen = createPen();
  const envMap = new THREE.PMREMGenerator(renderer).fromScene(studio(), 0.04).texture; // a soft studio, only reflected in the body
  const toolPass = createToolPass(renderer, scene3, () => ({ group: bodyGroup, material: bodyMat }), envMap);
  const trial = createTrial(scene3, envMap, () => [content, overlay, marks, preview, fadeGroup, gizmo, notes, undoGroup, toolpath, thinGroup, standGroup, toolPass.group]);
  let lastScene: Scene | null = null;
  let occluders: THREE.Object3D[] | null = null; // (the meshes of what is drawn, which the axis labels are hidden behind: found again when it is built again)
  const collectMeshes = (g: THREE.Object3D): THREE.Object3D[] => { const out: THREE.Object3D[] = []; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o); }); return out; };
  let sceneStamp = 0; // (counts the times what is drawn was built again: the highlight is built from it)
  let highlightWas: string | null = null; // (what the highlight on the screen was built from, or null if it moves)
  let stillWas: string | null = null; // (the same, the pointer's place left out: null when the highlight cannot just follow it)
  /** What is drawn is built again at the next frame (a look setting changed, `in_459`). */
  const rebuild = (): void => { lastScene = null; trial.refresh(); };
  let lastMesh: BodyMesh | null = null;
  let size = { w: 1, h: 1 };

  // The picture of the last kernel answer fades out over the new one while a face is pulled (`in_2554`, `in_2555`): the kernel answers a few times a second and each answer replaced the picture at once. While the lit face of
  // such a pull is up, the picture without the lit face and the arrow is kept as a texture after every frame; when the body changes, the picture kept last is drawn over the new one at an opacity that falls to nothing in
  // `settings.preview.fadeMs`, and the lit face and the arrow are drawn after it, so they stay sharp. The whole picture is faded, lines and all (fading the body's surfaces alone left its lines jumping, which is what the eye follows).
  const SHARP_LAYER = 2;
  scene3.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(SHARP_LAYER); });
  let snapLast: THREE.FramebufferTexture | null = null, snapOld: THREE.FramebufferTexture | null = null;
  let snapLastKey = "", snapOldKey = "";
  let fadeFrom: number | null = null, fadeK = 0, fadeOn = false;
  const quadMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 0 } }, vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "uniform sampler2D t; uniform float k; varying vec2 u; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, k); }", transparent: true, depthTest: false, depthWrite: false });
  const quadScene = new THREE.Scene();
  const quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bufferSize = new THREE.Vector2();
  /** The body is about to change while a lit face is up: the picture kept last is what fades out. */
  function startBodyFade(): void {
    if (!snapLast || !snapLastKey) return;
    [snapOld, snapLast] = [snapLast, snapOld];
    snapOldKey = snapLastKey; snapLastKey = "";
    fadeFrom = null; fadeK = 1; fadeOn = true;
  }
  /** True while a picture is fading (the page keeps drawing). */
  function pullFadeTick(nowMs: number): boolean {
    const lines = linesTick(nowMs);
    if (!fadeOn) return lines;
    fadeFrom ??= nowMs;
    const k = 1 - (nowMs - fadeFrom) / settings.preview.fadeMs;
    if (k <= 0 || !toolPass.through()) { fadeOn = false; return lines; }
    fadeK = k * k * k * (k * (k * 6 - 15) + 10); // (eased, slow at both ends: no step, and no sudden start)
    return true;
  }
  // the body's dark lines while the arrow of a pull is dragged (`in_2559`): they fade out, and come back when it is let go
  let linesK = 1, linesTo = 1, linesAt: number | null = null;
  function applyLines(): void {
    const e = linesK * linesK * (3 - 2 * linesK);
    const EDGE_HEX = new THREE.Color(settings.theme.bodyEdge).getHex();
    content.traverse((o) => {
      const m = (o as THREE.LineSegments).material as THREE.LineBasicMaterial | undefined;
      if (!(o as THREE.Line).isLine || !m || !m.color || m.color.getHex() !== EDGE_HEX) return;
      const u = m.userData as { op0?: number; tr0?: boolean };
      if (u.op0 === undefined) { if (linesK >= 1) return; u.op0 = m.opacity; u.tr0 = m.transparent; }
      m.opacity = u.op0 * e; m.transparent = linesK < 1 ? true : !!u.tr0; m.needsUpdate = true;
    });
  }
  function linesTick(nowMs: number): boolean {
    if (linesK === linesTo) { linesAt = null; return false; }
    const dt = linesAt === null ? 0 : nowMs - linesAt;
    linesAt = nowMs;
    const step = dt / Math.max(1, settings.preview.linesMs);
    linesK = linesTo > linesK ? Math.min(linesTo, linesK + step) : Math.max(linesTo, linesK - step);
    applyLines();
    return true;
  }
  /** Rebuild what is drawn from the scene (called when the scene changes). */
  function setScene(s: Scene, mesh: BodyMesh | null) {
    if (s === lastScene && !mesh === !lastMesh) return; // (the same scene with the body taken away, as under a hollow's ghost on the first drag, or given back, is built again)
    if (mesh !== lastMesh) for (const [ref, f] of hidFade) if (f.dir === "in") hidFade.delete(ref); // (the triangles of a body coming back were the old mesh's)
    const { pairs, sketches } = lastScene ? putAway(lastScene, s) : { pairs: [], sketches: [] };
    if (!pairs.length && fadeSketches.length && fadeSketches.some((k) => inView(s).has(k))) { clearGroup(fadeGroup); fadeSketches = []; } // (back in view: the pull was given up, or the step undone)
    if (pairs.length) {
      fadeSketches = sketches;
      clearGroup(fadeGroup);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pairs, 3));
      const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: settings.theme.sketchLine, transparent: true, depthTest: false }));
      lines.raycast = () => {};
      fadeGroup.add(lines);
      fadeAt = null;
    }
    lastScene = s;
    sceneStamp++;
    occluders = null;
    if (mesh && lastMesh && mesh !== lastMesh && toolPass.through() && settings.preview.fadeMs > 0 && effectsNow()) startBodyFade();
    lastMesh = mesh;
    const built = buildContent(content, s, mesh, pen, envMap);
    bodyMat = built ? built.material : null;
    bodyGroup = built ? built.body : null;
    if (clips.length) raiseLines();
    splitter = built ? built.split : null;
    hider = built ? built.hide : null;
    tinter = built ? built.tint : null;
    tinter?.(tintNow);
    edgeDropper = built ? built.dropEdges : null;
    if (linesK < 1) applyLines(); // (the new body's lines are as faded as the old one's were)
    hider?.(hiddenNow);
    moverGroup = built ? built.mover : null;
    moversOf = built ? built.movers : null;
    throughSetter = setSketchSeen; // (not from `built`: with no body there is none, and the sketches are still drawn)
    throughSetter?.(throughOn, throughFocus);
    splitNow = null;
    lastSplitKey = ""; // (the pieces that moved on their own are gone with the old picture)
    if (bodyGroup) { bodyGroup.matrix.fromArray(bodyMatrix ?? IDENTITY); bodyGroup.matrixWorldNeedsUpdate = true; }
    if (moverGroup) moverGroup.matrix.fromArray(IDENTITY);
    applyLook();
    if (clips.length) applyClip();
  }
  let edgeDropper: ((pred: ((x: number, y: number, z: number) => boolean) | null, sig: string) => void) | null = null;
  let throughSetter: ((on: Plane3 | null, focus?: string | null) => void) | null = null;
  let throughOn: Plane3 | null = null;
  let throughFocus: string | null | undefined;
  let bodyMat: import("three").MeshPhysicalMaterial | null = null;
  let bodyGroup: import("three").Group | null = null;
  let bodyMatrix: number[] | null = null;
  type Part = { tris: [number, number][]; box: { min: readonly number[]; max: readonly number[] } };
  let splitter: ((items: Part[] | null) => void) | null = null;
  let tinter: ((items: { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null) => void) | null = null;
  let tintNow: { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null = null; // (the bodies with a colour of their own, `dec_body_colours`: kept so a picture built again has them)
  let tintKey = "null";
  /** Painted only when the colours or the glass change: it is asked at every frame, and painting builds the hidden bodies' and the moved bodies' meshes again, which made turning an isolated or exploded model very slow (`in_3093`). A picture built again is painted by `setScene` itself. */
  function setBodyColors(items: { tris: [number, number][]; color: string | null; glass: "tint" | "clear" | null; gloss: number | null }[] | null) {
    tintNow = items && items.length ? items : null;
    const key = JSON.stringify(tintNow);
    if (key === tintKey) return;
    tintKey = key;
    tinter?.(tintNow);
  }
  let hider: ((items: { tris: [number, number][] }[] | null) => void) | null = null;
  let hiddenNow: { tris: [number, number][] }[] | null = null; // (the hidden bodies, `dec_hidden_bodies`: kept so a picture built again has them)
  /** The bodies that are hidden: not drawn, and out of the body. */
  // a body that is hidden or shown fades out or in, as a sketch that is put away does (`in_2005`). A body coming back stays out of the drawing while its veil comes up, and is drawn itself when that is done.
  let hidWant: { ref: string; tris: [number, number][] }[] = [];
  let hidSeen = false;
  const hidFade = new Map<string, { tris: [number, number][]; t0: number | null; dir: "out" | "in"; k: number }>();
  const BODY_VEIL = 0.8;
  function pushHidden() {
    const list: { tris: [number, number][]; alpha: number }[] = hidWant.map((it) => { const f = hidFade.get(it.ref); return { tris: it.tris, alpha: f && f.dir === "out" ? BODY_VEIL * (1 - f.k) : 0 }; });
    const wanted = new Set(hidWant.map((it) => it.ref));
    for (const [ref, f] of hidFade) if (f.dir === "in" && !wanted.has(ref)) list.push({ tris: f.tris, alpha: BODY_VEIL * f.k });
    hiddenNow = list.length ? list : null;
    hider?.(hiddenNow);
  }
  function setHiddenBodies(items: { ref: string; tris: [number, number][] }[] | null) {
    const now = items ?? [];
    if (hidSeen) {
      const had = new Set(hidWant.map((w) => w.ref)), has = new Set(now.map((w) => w.ref));
      for (const it of now) if (!had.has(it.ref)) hidFade.set(it.ref, { tris: it.tris, t0: null, dir: "out", k: 0 });
      for (const w of hidWant) if (!has.has(w.ref)) hidFade.set(w.ref, { tris: w.tris, t0: null, dir: "in", k: 0 });
    }
    hidSeen = true;
    hidWant = now;
    pushHidden();
  }
  /** Runs the fade of bodies just hidden or shown; true while one is going. */
  function bodyFadeTick(nowMs: number): boolean {
    if (!hidFade.size) return false;
    for (const [ref, f] of hidFade) { f.t0 ??= nowMs; f.k = Math.min(1, (nowMs - f.t0) / settings.sketch.hiddenFadeMs); if (f.k >= 1) hidFade.delete(ref); }
    pushHidden();
    return hidFade.size > 0;
  }
  let moversOf: (() => import("three").Group[]) | null = null;
  let moverGroup: import("three").Group | null = null;
  let splitNow: Part[] | null = null;
  const IDENTITY = new Array<number>(16).fill(0).map((_, i) => (i % 5 === 0 ? 1 : 0));
  overlay.matrixAutoUpdate = false;
  /** The body (and, when what is selected is the body, its highlight) drawn moved by a matrix: a body being dragged is not worked out again by the kernel for every move of the pointer (`in_216`). */
  function setBodyMatrix(m: number[] | null, withOverlay: boolean, only: Part | null = null, followers: { matrix: number[]; only: Part }[] = [], overlayMatrix: number[] | null = null) {
    bodyMatrix = m;
    // bodies of several that move on their own (the one dragged, and those that follow it, `in_341`): only their triangles and outline move, each by its own matrix; else the whole body does
    splitNow = m && only ? [only, ...followers.map((f) => f.only)] : null;
    splitter?.(splitNow);
    if (bodyGroup) { bodyGroup.matrix.fromArray(m && !splitNow ? m : IDENTITY); bodyGroup.matrixWorldNeedsUpdate = true; }
    if (moverGroup) { moverGroup.matrix.fromArray(IDENTITY); moverGroup.matrixWorldNeedsUpdate = true; }
    const matrices = [m, ...followers.map((f) => f.matrix)];
    (moversOf?.() ?? []).forEach((kid, k) => { kid.matrix.fromArray(matrices[k] ?? IDENTITY); kid.matrixWorldNeedsUpdate = true; });
    overlay.matrix.fromArray(overlayMatrix ?? (m && withOverlay ? m : IDENTITY)); // (a motion gives the matrix of the selected body itself, `in_984`)
    overlay.matrixWorldNeedsUpdate = true;
    // a cross section cuts what moves as it cuts what stands: when bodies begin or stop moving on their own their meshes are new (clipped and counted again), and each frame the passes that make the cut face follow the meshes (`in_1130`)
    const splitKey = splitNow ? JSON.stringify(splitNow.map((q) => q.tris)) : "";
    if (splitKey !== lastSplitKey) { lastSplitKey = splitKey; if (clips.length) applyClip(); }
    for (const { mesh, twin } of twins) { mesh.updateWorldMatrix(true, false); twin.matrix.copy(mesh.matrixWorld); }
  }
  let lastSplitKey = "";
  const twins: { mesh: THREE.Mesh; twin: THREE.Mesh }[] = [];
  let cutWire = false; // (an operation is open: the cut-away space shows the bodies as thin edges, `in_2250`)
  const ghostEdges = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
  let fade = false;
  let wire = false;
  let sectionKey = "";
  renderer.localClippingEnabled = true;
  let clips: THREE.Plane[] = []; // (every sheet that is cutting, `in_459`): the body is clipped by these, each a hair on the cut-away side so a face that lies exactly in the plane stays whole and the hatch is drawn over it, not flickering with it (`in_466`)
  let tight: THREE.Plane[] = []; // (the same, a hair the other way: the stencil count leaves out a face that lies in the plane)
  let secs: { at: Vec3; n: Vec3; corners: Vec3[]; skip?: [number, number][] }[] = [];
  const sectionGroup = new THREE.Group(); // (the stencil passes, the solid cut face with its hatching, and the faint plane, `in_394`)
  scene3.add(sectionGroup);
  /** The cross section (`in_392`, `in_394`): the part of the body and its lines on the normal's side of the plane is not drawn; both faces of what is cut are shown; where the plane cuts a solid the cut face is drawn
   * solid and hatched with parallel lines, as a cut part is in an engineering drawing (the stencil counts, along each pixel's line of sight, how many faces of the body lie behind the plane: odd is inside the solid). */
  /** The lines drawn on a face that lies in a cutting plane come after the cut and the face drawn again over it, or they would be covered by them (`in_1362`); built again with the scene, so this is done then too. */
  function raiseLines() {
    for (const group of [content, overlay, marks]) group.traverse((o) => { // (what is selected or pointed at is drawn by the overlay, not by the content: it too must come after the faces drawn again over the cut)
      const l = o as THREE.Object3D & { isLine?: boolean; isLine2?: boolean; isLineSegments2?: boolean };
      if (l.isLine || l.isLine2 || l.isLineSegments2) { l.userData.order ??= l.renderOrder; l.renderOrder = clips.length ? Math.max(l.userData.order as number, 2) : (l.userData.order as number); }
    });
  }
  /** The cut's planes for one thing drawn: a ball (a vertex's dot) is cut a radius further out, so one whose middle is on the plane, as every vertex of the sketch being drawn is, is whole and not half (on a face of a body the
   * other half is inside the body: nothing was left to see, `in_1945`); a ball well into the cut-away space is still not drawn. */
  const clipsOf = (o: THREE.Object3D): THREE.Plane[] => { const r = o.userData.ball as number | undefined; return r ? clips.map((q) => new THREE.Plane(q.normal.clone(), q.constant + r * 1.05)) : clips; };
  /** The vertices of the triangles in `ranges` (ranges of the mesh's index list, as the hidden bodies have them): a body's own, since the bodies of one mesh share none (`in_2816`). Null for none. */
  const leftOut = (ranges: [number, number][] | undefined): Set<number> | null => {
    if (!ranges?.length || !lastMesh) return null;
    const out = new Set<number>();
    for (const [start, count] of ranges) for (let t = start; t < start + count; t++) out.add(lastMesh.triangles[t]!);
    return out;
  };
  function applyClip() {
    raiseLines();
    content.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) { mat.clippingPlanes = clips.length ? clipsOf(o) : null; if (mat instanceof THREE.MeshBasicMaterial || mat instanceof THREE.MeshPhysicalMaterial || mat instanceof THREE.MeshStandardMaterial) { if (clips.length) { mat.userData.side ??= mat.side; mat.side = THREE.DoubleSide; } else if (mat.userData.side !== undefined) mat.side = mat.userData.side as THREE.Side; } mat.needsUpdate = true; }
    });
    clearGroup(sectionGroup);
    twins.length = 0;
    if (!clips.length || !bodyGroup) return;
    const body = bodyGroup;
    // while an operation is open, what its result puts into the cut-away space is not lost: the edges of the bodies there are drawn thin and pale, and the cut takes the rest when it is applied (`in_2250`)
    if (cutWire) clips.forEach((q, idx) => {
      const planes = [new THREE.Plane(q.normal.clone().negate(), -q.constant), ...clips.filter((_, j) => j !== idx)]; // (the side this sheet takes away, where the others still keep it)
      const mat = new THREE.LineBasicMaterial({ color: HEX.faded, transparent: true, opacity: 0.7, depthWrite: false, clippingPlanes: planes });
      for (const root of [body, moverGroup]) root?.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || !mesh.visible || !mesh.geometry.getAttribute("position") || mesh.userData.noGhost) return; // (an unseen mesh, the glass one, has no edges to show: its triangles are not a surface)
        let edges = ghostEdges.get(mesh.geometry);
        if (!edges) { edges = new THREE.EdgesGeometry(mesh.geometry, 25); ghostEdges.set(mesh.geometry, edges); }
        const twin = new THREE.LineSegments(edges, mat);
        twin.matrixAutoUpdate = false;
        mesh.updateWorldMatrix(true, false);
        twin.matrix.copy(mesh.matrixWorld);
        twin.renderOrder = 3;
        sectionGroup.add(twin);
        twins.push({ mesh, twin: twin as unknown as THREE.Mesh });
      });
    });
    secs.forEach((secNow, idx) => {
    const clip = clips[idx]!;
    const others = clips.filter((_, j) => j !== idx); // (the cut face of a sheet is cut by the others, `in_459`)
    const planes = [tight[idx]!];
    const stencil = (side: THREE.Side, op: THREE.StencilOp) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: planes, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
    const back = stencil(THREE.BackSide, THREE.IncrementWrapStencilOp);
    const front = stencil(THREE.FrontSide, THREE.DecrementWrapStencilOp);
    const left = leftOut(secNow.skip); // (the bodies this sheet does not cut, `in_2816`: their vertices; they count for nothing in its stencil and have no cut face from it)
    const counted = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
      const index = g.getIndex();
      if (!left || !index) return g;
      const keep: number[] = [];
      for (let t = 0; t + 2 < index.count; t += 3) if (!left.has(index.getX(t))) keep.push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
      const h = g.clone();
      h.setIndex(keep);
      h.clearGroups();
      return h;
    };
    for (const root of [body, moverGroup]) root?.traverse((o) => { // (the bodies that move on their own, a motion or a drag, are cut like the rest: they have their own meshes under `moverGroup`, `in_1130`)
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return; // (a mesh that is not drawn counts for nothing: the glass mesh of a body with no glass has no index list, and its vertices read three at a time were counted as triangles, so the stencil's odd and even went wrong along them and the cut face had holes)
      const counting = counted(mesh.geometry);
      for (const [mat, order] of [[back, 1 + idx * 0.2], [front, 1 + idx * 0.2]] as const) { // (each sheet's stencil pass and cut face come one after the other, the stencil put back to nothing by the cut face)
        const twin = new THREE.Mesh(counting, mat);
        twin.matrixAutoUpdate = false;
        mesh.updateWorldMatrix(true, false);
        twin.matrix.copy(mesh.matrixWorld);
        twin.renderOrder = order;
        sectionGroup.add(twin);
        twins.push({ mesh, twin });
      }
    });
    const n = new THREE.Vector3(...secNow.n).normalize();
    const u = new THREE.Vector3().crossVectors(Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), n).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const cutUniforms = { cl: { value: Array.from({ length: 8 }, (_, i) => { const q = others[i]; return q ? new THREE.Vector4(q.normal.x, q.normal.y, q.normal.z, q.constant) : new THREE.Vector4(); }) }, cc: { value: Math.min(8, others.length) }, u: { value: u }, v: { value: v }, at: { value: new THREE.Vector3(...secNow.at) }, };
    const hatchInk = new THREE.Color(), hatch = { color: { get value() { return hatchInk.setHex(settings.theme.bodyEdge); } }, width: { value: settings.theme.sketchHatchPx * (typeof devicePixelRatio === "number" ? devicePixelRatio : 1) }, gap: { value: settings.theme.sketchHatchGapPx * (typeof devicePixelRatio === "number" ? devicePixelRatio : 1) } }; // (the lines are the body edges' colour, read as drawn, so a change of theme is followed)
    const cutVertex = "varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }";
    // a face of the part like any other (`in_2067`), and lit like one (`in_2561`: the body's own material, with its sheen and the studio reflected in it; it was a flat grey), a little darker than the body, with fine slanting parallel lines
    // only a little darker than it, thin (45 degrees, as a cut part is hatched in a drawing, `in_680`; how far apart and how dark: `in_2147`, `in_2169`)
    const cutMat = bodyMaterial(envMap);
    Object.assign(cutMat, { side: THREE.DoubleSide, depthTest: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, // (what is in front of it hides it, `in_396`)
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp });
    cutMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { cutCl: cutUniforms.cl, cutCc: cutUniforms.cc, cutU: cutUniforms.u, cutV: cutUniforms.v, cutAt: cutUniforms.at, hatchViewH: viewHeight, cutStrength: { value: settings.theme.cutHatchStrength }, cutGap: hatch.gap, cutInk: hatch.color, cutWidth: hatch.width });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 cutW; varying float hatchMm; uniform float hatchViewH; uniform vec3 cutAt;").replace("#include <project_vertex>", `#include <project_vertex>\ncutW = (modelMatrix * vec4(transformed, 1.0)).xyz; ${HATCH_SCALE("cutAt")}`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 cutW; uniform vec4 cutCl[8]; uniform int cutCc; uniform vec3 cutU; uniform vec3 cutV; uniform vec3 cutAt; uniform float cutGap; varying float hatchMm; uniform float cutStrength; uniform vec3 cutInk; uniform float cutWidth;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nfor(int i=0;i<8;i++){ if(i>=cutCc) break; if(dot(cutCl[i].xyz, cutW) + cutCl[i].w < 0.0) discard; } diffuseColor.rgb *= 0.9;")
        .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n{ vec3 cutD = cutW - cutAt; float a = (dot(cutD, cutU) + dot(cutD, cutV)); float gap = cutGap; float width = cutWidth; ${HATCH_LINE} gl_FragColor.rgb = mix(gl_FragColor.rgb, cutInk, line * cutStrength); }`); // (after the light, so the lines are the edges' own colour)
    };
    cutMat.customProgramCacheKey = () => "cut-face";
    const cut = new THREE.Mesh(new THREE.PlaneGeometry(1e4, 1e4), cutMat);
    cut.position.copy(new THREE.Vector3(...secNow.at));
    cut.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, n));
    cut.renderOrder = 1.1 + idx * 0.2;
    sectionGroup.add(cut);
    // the cut face hides what is behind it, as any face does (`in_1964`: the edges of the part past the cut were seen through the hatching, since the cut face wrote no depth). Its depth is written by a pass of its own, before
    // its colour and where the stencil says the solid is, a little further from the eye than the plane, so that what lies in the plane (the cut's own edges, a sketch drawn on it, a face of the part there) is still drawn
    const wall = new THREE.Mesh(cut.geometry, new THREE.ShaderMaterial({
      uniforms: cutUniforms,
      vertexShader: cutVertex,
      fragmentShader: "uniform vec4 cl[8]; uniform int cc; varying vec3 w; void main(){ for(int i=0;i<8;i++){ if(i>=cc) break; if(dot(cl[i].xyz, w) + cl[i].w < 0.0) discard; } gl_FragColor = vec4(0.0); }",
      side: THREE.DoubleSide, colorWrite: false, depthTest: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp,
    }));
    wall.position.copy(cut.position);
    wall.quaternion.copy(cut.quaternion);
    wall.renderOrder = 1.05 + idx * 0.2;
    sectionGroup.add(wall);
    // where the plane lies exactly on a face of the part, that face looks as it does anywhere else: only what is really cut looks like the cut (`in_1351`). The triangles of the part that lie in the plane are drawn again, with their own material, over the cut face
    const planeAt = new THREE.Vector3(...secNow.at);
    const nrm = n.clone();
    const side = (p: THREE.Vector3) => (p.x - planeAt.x) * nrm.x + (p.y - planeAt.y) * nrm.y + (p.z - planeAt.z) * nrm.z;
    body.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.geometry.getAttribute("position") || !mesh.visible) return;
      const pos = mesh.geometry.getAttribute("position");
      const index = mesh.geometry.getIndex();
      const count = index ? index.count : pos.count;
      mesh.updateWorldMatrix(true, false);
      const w = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const keep: number[] = [];
      for (let t = 0; t + 2 < count; t += 3) {
        const ids = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k));
        ids.forEach((id, k) => w[k]!.fromBufferAttribute(pos, id).applyMatrix4(mesh.matrixWorld));
        if (w.every((p) => Math.abs(side(p)) < 2e-3) && !left?.has(ids[0]!)) keep.push(...ids);
      }
      if (!keep.length) return;
      const g = mesh.geometry.clone();
      g.setIndex(keep);
      g.clearGroups();
      const mat = mesh.material === bodyMat ? solidCopy(bodyMat!) : (mesh.material as THREE.Material).clone(); // (a face on the cut is solid, `in_1378`)
      mat.clippingPlanes = [clip];
      mat.polygonOffset = true; mat.polygonOffsetFactor = -12; mat.polygonOffsetUnits = -12;
      mat.depthWrite = false; mat.depthTest = true; mat.transparent = false; mat.stencilWrite = false; // (no depth written: the lines drawn on the face come after and must show over it, `in_1362`)
      mat.side = THREE.DoubleSide;
      const face = new THREE.Mesh(g, mat);
      face.matrixAutoUpdate = false;
      face.matrix.copy(mesh.matrixWorld);
      face.renderOrder = 1.15 + idx * 0.2;
      sectionGroup.add(face);
      twins.push({ mesh, twin: face }); // (it follows the body when the body is moved by the matrix: it stayed at the old place as a grey panel, `in_2149`)
    });
    });
  }
  const planesGroup = new THREE.Group(); // (the cross section planes in the part: faint when not selected, fainter still when they are cutting, `in_396`)
  scene3.add(planesGroup);
  let planesKey = "";
  const setSectionPlanes = (list: { guide?: true; picked?: boolean; off?: boolean; path?: boolean; selected: boolean; hover?: boolean; cutting: boolean; corners: Vec3[] }[]) => {
    const key = JSON.stringify(list);
    if (key === planesKey) return;
    planesKey = key;
    clearGroup(planesGroup);
    for (const p of list) {
      const c = p.corners;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(c.slice(2).flatMap((q, k) => [...c[0]!, ...c[k + 1]!, ...q]), 3)); // (a fan: four corners, or as many as a cut's seam has)
      // a cross section plane is only a frame (`in_2179`): no fill, nothing inside it to point at; a guide a tool draws (the mirror's plane) keeps its faint teal fill
      const colour = p.guide && !p.picked ? new THREE.Color(settings.theme.sketch.guide) : p.selected || p.picked ? new THREE.Color().setRGB(settings.orb.color[0], settings.orb.color[1], settings.orb.color[2], THREE.SRGBColorSpace) /* (the one selected colour, as a selected world plane has, `in_206`) */ : new THREE.Color().setRGB(settings.theme.pane[0], settings.theme.pane[1], settings.theme.pane[2], THREE.SRGBColorSpace);
      if (p.path) { // (a line of a cut over a surface: an open run, never behind the surface it lies on)
        const run = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.map((q) => new THREE.Vector3(...q))), new THREE.LineBasicMaterial({ color: colour, transparent: true, depthTest: false }));
        run.renderOrder = 4;
        planesGroup.add(run);
        continue;
      }
      if (p.guide && !p.off) { // (a cut plane left out is its edge alone, faint)
        const quad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: p.picked ? 0.2 : 0.07, side: THREE.DoubleSide, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
        quad.renderOrder = 3;
        planesGroup.add(quad);
      }
      const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c.map((q) => new THREE.Vector3(...q))), new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: p.picked || p.hover ? 1 : p.off ? 0.2 : p.guide ? 0.55 : p.selected ? 1 : 0.7, depthTest: true }));
      edge.renderOrder = 3;
      planesGroup.add(edge);
    }
  };
  const bodySize = () => { if (!lastMesh) return 40; const v = lastMesh.vertices; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i + 2 < v.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, v[i + k]!); hi[k] = Math.max(hi[k]!, v[i + k]!); } return Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!); };
  const setSection = (list: { at: Vec3; n: Vec3; corners: Vec3[]; skip?: [number, number][] }[]) => {
    const key = JSON.stringify(list);
    if (key === sectionKey) return;
    sectionKey = key;
    secs = list;
    const eps = Math.max(bodySize(), 1) * 2e-4;
    const exact = list.map((sec) => new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...sec.n).negate(), new THREE.Vector3(...sec.at)));
    clips = exact.map((q) => new THREE.Plane(q.normal.clone(), q.constant + eps));
    tight = exact.map((q) => new THREE.Plane(q.normal.clone(), q.constant - eps));
    sectionClip.clCount.value = Math.min(8, clips.length);
    clips.slice(0, 8).forEach((q, i) => sectionClip.clPlanes.value[i]!.set(q.normal.x, q.normal.y, q.normal.z, q.constant)); // (the teal and the ring of the pointer are cut where the part is, `in_680`)
    applyClip();
  };
  /** The body in the see-through look (a wireframe, a sketch plane looked at straight with the body between, a cut being made) or solid (`in_1379`). */
  function applyLook() { if (bodyMat) setLook(bodyMat, fade || wire ? "seeThrough" : "solid"); if (keptMat) setLook(keptMat as THREE.MeshPhysicalMaterial, fade || wire ? "seeThrough" : "solid"); }
  // the faces made since a sketch's cut began (`in_1385`): the cut is of the model as it was, so these are drawn whole, again, by a mesh of their own that no cut clips; where the part is not cut away it lies over the same faces
  const keptGroup = new THREE.Group();
  scene3.add(keptGroup);
  let keptMat: THREE.Material | null = null;
  let keptNow: Float32Array | null = null;
  function setUnclipped(pos: Float32Array | null) {
    if (pos === keptNow) return;
    keptNow = pos;
    clearGroup(keptGroup);
    keptMat = null;
    if (!pos || !bodyMat) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const mat = solidCopy(bodyMat);
    mat.vertexColors = false; mat.color.setHex(mat.userData.base as number ?? settings.theme.bodyColor); // (its own mesh has no colours: the usual grey)
    mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1; // (over the same faces of the part where it is not cut)
    mat.clippingPlanes = null;
    keptMat = mat;
    applyLook();
    keptGroup.add(new THREE.Mesh(g, mat));
  }
  const setCutWire = (on: boolean) => { if (on !== cutWire) { cutWire = on; if (clips.length) applyClip(); } };
  const setWireframe = (on: boolean) => { if (on !== wire) { wire = on; applyLook(); } };
  const setSketchThrough = (on: Plane3 | null, focus?: string | null) => { const same = focus === throughFocus && (on === throughOn || (!!on && !!throughOn && on.at.every((v: number, i: number) => v === throughOn!.at[i]) && on.n.every((v: number, i: number) => v === throughOn!.n[i]))); if (!same) { throughOn = on; throughFocus = focus; throughSetter?.(on, focus); } };
  const setBodyFade = (on: boolean) => { if (on !== fade) { fade = on; applyLook(); } };
  const setHighlight = (h: Highlight, cam: Camera, nowMs: number) => {
    // turning the view changes nothing the highlight is made from (only a zoom does, by the size of its balls): it is not built again while it is the same
    if (h.hoverPoint) sizeDisc(h.hoverPoint, cam); // (a number told to the shader: nothing is built for it)
    const key = highlightKey(h, nowMs, cam.distance, `${sceneStamp}|${sectionKey}|${sizedKey(cam)}`);
    if (key !== null && key === highlightWas) return;
    highlightWas = key;
    // the pointer moved on the same surface and nothing else changed: its disc is moved, not made again
    const still = discFollows(lastScene, h) ? highlightKey({ ...h, hoverPoint: [0, 0, 0] }, nowMs, cam.distance, `${sceneStamp}|${sectionKey}|${sizedKey(cam)}`) : null;
    if (still !== null && still === stillWas) return moveDisc(h.hoverPoint!);
    stillWas = still;
    // a closed sketch that is pointed at or selected shows the teal alone: its hatching is put out under it, so the whole teal is all that shows (the owner's ask after the tint went to half, `in_3201`)
    const tealed = new Set<string>([...(h.hover ? [h.hover] : []), ...h.selection, ...(h.listed ?? [])]);
    content.traverse((o) => { if (o.userData.sketchFace) o.visible = !tealed.has(o.userData.sketchFace as string); });
    buildHighlight(overlay, marks, lastScene, lastMesh, h, cam, pen, nowMs);
    // (what is sized by depth is known only once built: the key is taken again, so the next frame does not build it twice)
    if (key !== null) highlightWas = highlightKey(h, nowMs, cam.distance, `${sceneStamp}|${sectionKey}|${sizedKey(cam)}`);
    if (still !== null) stillWas = highlightKey({ ...h, hoverPoint: [0, 0, 0] }, nowMs, cam.distance, `${sceneStamp}|${sectionKey}|${sizedKey(cam)}`);
    if (clips.length) raiseLines();
    // what is selected or pointed at is cut where the part is: the teal of a face stops at the section plane, it does not go on into the cut-away space (`in_680`)
    if (clips.length) for (const g of [overlay, marks]) g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; for (const mat of Array.isArray(m) ? m : m ? [m] : []) if (!(mat instanceof THREE.ShaderMaterial) || mat.clipping) mat.clippingPlanes = clipsOf(o); });
  };
  /** The lines of a sketch that has just gone out of view, fading out (`in_1997`): begun by `setScene` when the lines leave the screen (`in_2001`), made fainter here on every frame. True while they fade. */
  function fadeTick(nowMs: number, hold: boolean): boolean {
    const lines = fadeGroup.children[0] as THREE.LineSegments | undefined;
    if (!lines) return false;
    if (hold) { fadeAt = null; (lines.material as THREE.LineBasicMaterial).opacity = 1; return false; } // (the pull is still held: the sketch stays as it was until it is let go, `in_2003`)
    fadeAt ??= nowMs;
    const k = 1 - (nowMs - fadeAt) / settings.sketch.hiddenFadeMs;
    if (k <= 0) { clearGroup(fadeGroup); fadeSketches = []; return false; }
    (lines.material as THREE.LineBasicMaterial).opacity = k;
    return true;
  }
  /** What an undo took away, as polylines, red, fading out over a moment (null: none); `undoGhostTick` fades it. */
  function setUndoGhost(lines: Vec3[][] | null, nowMs: number, bodies: ([number, number][] | null)[] | null = null) {
    clearGroup(undoGroup);
    undoAt = null;
    const solid = lastMesh && bodies?.length ? bodies : [];
    if (!lines?.length && !solid.length) return;
    if (lines?.length) pen.build("undo", () => { for (const l of lines) { const m = pen.line(l.flat(), RED, 3, false); m.renderOrder = 7; (m.material as THREE.Material).transparent = true; m.userData.o0 = 1; undoGroup.add(m); } });
    for (const ranges of solid) { // (the removed body itself, red, from the mesh drawn a moment ago, fading with the rest, `in_2855`)
      const tris = ranges ?? [[0, lastMesh!.triangles.length] as [number, number]];
      const idx = new Uint32Array(tris.reduce((n, [, c]) => n + c, 0));
      let at = 0;
      for (const [st, c] of tris) { idx.set(lastMesh!.triangles.subarray(st, st + c), at); at += c; }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(lastMesh!.vertices, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(lastMesh!.normals, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.Mesh(g, markMaterial(0.45, true));
      m.renderOrder = 6; m.frustumCulled = false; m.raycast = () => {}; m.userData.o0 = 0.45;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: RED, transparent: true }));
      e.renderOrder = 7; e.frustumCulled = false; e.raycast = () => {}; e.userData.o0 = 1;
      undoGroup.add(m, e);
    }
    undoAt = nowMs;
  }
  function undoGhostTick(nowMs: number): boolean {
    if (undoAt === null) return false;
    const k = 1 - (nowMs - undoAt) / 900;
    if (k <= 0) { clearGroup(undoGroup); undoAt = null; return false; }
    const e = k * k * (3 - 2 * k); // (a smooth fade out, not a flash)
    for (const c of undoGroup.children) ((c as THREE.Mesh).material as THREE.Material).opacity = ((c.userData.o0 as number | undefined) ?? 1) * e;
    return true;
  }
  /** The figure being drawn, or the prism an extrude would make (lines; not part of the scene). */
  function setPreview(p: Preview | null, cam: Camera) {
    clearGroup(preview);
    pen.build("preview", () => {
      if (!p) return;
      const colour = p.red ? RED : p.orange ? settings.theme.sketch.corrected : TEAL; // (a gear whose number was just put right flashes red, `in_690`)
      if (p.cursor) preview.add(sphereAt(p.cursor, reachAt(cam, p.cursor) * settings.pick.vertexScale, TEAL));
      for (const at of p.points ?? []) preview.add(sphereAt(at, reachAt(cam, at) * settings.pick.vertexScale, TEAL));
      const consDash = cam.distance * 0.012 * settings.theme.sketch.constructionDash; // (the dash of a construction line, as `content.ts` draws the ones that are made)
      for (const [a, b] of p.segments) preview.add(p.construction ? pen.dashed([...a, ...b], colour, 2, consDash) : pen.line([...a, ...b], colour, 2, false));
      if (p.ghost) { // (the face a pull is moving: a tint that shows through the body, so a pull inward is seen, and a thin outline, `in_1943`)
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p.ghost.tris, 3));
        if (p.ghost.look === "body") { // (what stands in for the kernel's picture of a body being changed: the look of that picture, the body's see-through faces and its edges, so nothing changes look when the answer comes, `dec_arrow_ghost`, `in_2368`)
          const faces = new THREE.Mesh(g, seeThroughMaterial());
          faces.renderOrder = 2; faces.frustumCulled = false;
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), seeThroughLine());
          edges.renderOrder = 2; edges.frustumCulled = false;
          preview.add(faces, edges);
          if (p.ghost.stable) { // (the surface that stays, drawn with the moving one: both are seen, `in_2816`)
            const sg = new THREE.BufferGeometry();
            sg.setAttribute("position", new THREE.Float32BufferAttribute(p.ghost.stable as ArrayLike<number> as number[], 3));
            const still = new THREE.Mesh(sg, seeThroughMaterial());
            still.renderOrder = 2; still.frustumCulled = false;
            const rim = new THREE.LineSegments(new THREE.EdgesGeometry(sg, 25), seeThroughLine());
            rim.renderOrder = 2; rim.frustumCulled = false;
            preview.add(still, rim);
          }
        } else {
        preview.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: settings.ghost.faceOpacity, side: THREE.DoubleSide, depthTest: false, depthWrite: false })));
        for (const [a, b] of p.ghost.rim) preview.add(pen.line([...a, ...b], TEAL, settings.ghost.rimPx, false));
        }
      }
      if (p.faint) { // (the ghost of a body the boolean tool takes away, under the pointer)
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(p.faint, 3));
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge, transparent: true, opacity: 0.3, depthTest: false }));
        lines.renderOrder = 2; lines.frustumCulled = false;
        preview.add(lines);
      }
      for (const [a, b] of p.guides ?? []) preview.add(pen.dashed([...a, ...b], settings.theme.sketch.guideLine, 1.5, cam.distance * 0.012)); // (alignment guides are dashed so they read differently from the figure, `in_381`)
      for (const d of p.dots ?? []) { // (the ends of the line a pull measures along, in the amber of what is on offer: a circle lying on the surface it measures from, as the pointer's ring does, and wrapped round it when that is round, `in_2063`, `in_2129`)
        const amber = new THREE.Color(settings.theme.sketch.bubbleOffer), n = p.dotNormal ?? [0, 0, 1], r = reachAt(cam, d) * 0.014, cyl = p.dotCyl;
        const mat = new THREE.MeshBasicMaterial({ color: amber, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
        if (cyl) {
          // a point of the wall at (a, b): a along the way round, b along the axis; a circle of radius r there is the points (r cos t, r sin t) mapped onto the wall
          const ax = normalize(cyl.dir), rad = sub(d, add(cyl.center, scale(ax, dot(sub(d, cyl.center), ax)))), R = Math.hypot(...rad) || cyl.radius, u = scale(rad, 1 / R), w = cross(ax, u);
          const on = (a: number, b: number): Vec3 => { const th = a / R, base = add(cyl.center, scale(ax, dot(sub(d, cyl.center), ax) + b)); return add(base, add(scale(u, R * Math.cos(th)), scale(w, R * Math.sin(th)))); };
          const rim: number[] = [], fan: number[] = [];
          const N = 32;
          for (let k = 0; k <= N; k++) { const t = (2 * Math.PI * k) / N; rim.push(...on(r * Math.cos(t), r * Math.sin(t))); }
          for (let k = 0; k < N; k++) { const t0 = (2 * Math.PI * k) / N, t1 = (2 * Math.PI * (k + 1)) / N; fan.push(...on(0, 0), ...on(r * Math.cos(t0), r * Math.sin(t0)), ...on(r * Math.cos(t1), r * Math.sin(t1))); }
          preview.add(pen.line(rim, amber.getHex(), 2.5, false));
          const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(fan, 3));
          preview.add(new THREE.Mesh(g, mat));
        } else {
          preview.add(pen.line(ringOf(d, r, n), amber.getHex(), 2.5, false));
          const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat);
          disc.position.set(...d); disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize());
          preview.add(disc);
        }
      }
      if (p.marks?.length) preview.add(pen.dashed([p.marks[0]![0], ...p.marks.map((m) => m[1])].flat(), TEAL, 1.2, cam.distance * 0.008)); // (the circle of the number being edited, `in_1380`: thin and dashed, so it does not read as part of the profile; one line, or the dashes start again at every piece)
      if (p.circle) { const ring = ringOf(p.circle.center, p.circle.radius, p.circle.normal); preview.add(p.construction ? pen.dashed(ring, TEAL, 2, consDash) : pen.line(ring, TEAL, 2, false)); }
      preview.traverse((o) => { o.renderOrder = 5; }); // (after the part, the cut and the faces drawn over its hatch: the guides and the figure lie in the surface being drawn on and must not go behind it, `in_1352`)
    });
  }

  /** The lines that go with constraints: the arc of an angle, the segment a distance measures. */
  function setNotes(lines: Vec3[][], dashed: Vec3[][] = [], dash = 1) {
    setFadedDash(dash); // (the faded sketches have the dash of the measured arrows, `in_2179`)
    clearGroup(notes);
    pen.build("notes", () => {
    for (const l of dashed) { const m = pen.dashed(l.flat(), settings.theme.sketch.note, 1.4, dash); m.renderOrder = 4; notes.add(m); } // (the lines from an arc's centre to its ends, `in_463`)
    for (const l of lines) {
      const m = pen.line(l.flat(), settings.theme.sketch.note, 1.6, false);
      m.renderOrder = 4;
      notes.add(m);
    }
    });
  }
  let opening: object | null = null;
  const openingGroup = new THREE.Group();
  scene3.add(openingGroup);
  /** The saved picture of a model being opened, in place of what is on the page until the model is made; null takes it away. */
  const triangleGroup = new THREE.Group();
  scene3.add(triangleGroup);
  const triangleLine = new THREE.LineBasicMaterial({ color: 0x1c2630, transparent: true, opacity: 0.45 });
  // (a hair nearer the eye than the faces they lie on, or half of each line is lost in them)
  triangleLine.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position.z -= 0.0002 * gl_Position.w;"); };
  triangleLine.customProgramCacheKey = () => "mesh-triangles";
  let trianglesOf = "";
  let trianglesMesh: BodyMesh | null = null;
  /** View, Mesh triangles: the edges of the triangles the bodies are drawn with. */
  function setTriangles(mesh: BodyMesh | null, hidden: { tris: [number, number][] }[] | null): void {
    const off = hidden?.flatMap((h) => h.tris) ?? [], key = JSON.stringify(off);
    if (mesh === trianglesMesh && key === trianglesOf) return;
    trianglesMesh = mesh; trianglesOf = key;
    clearGroup(triangleGroup);
    if (!mesh) return;
    const pairs = new Set<string>(), index: number[] = [];
    for (let i = 0; i + 2 < mesh.triangles.length; i += 3) {
      if (off.some(([start, count]) => i >= start && i < start + count)) continue;
      for (let k = 0; k < 3; k++) {
        const a = mesh.triangles[i + k]!, b = mesh.triangles[i + ((k + 1) % 3)]!, pair = a < b ? `${a},${b}` : `${b},${a}`;
        if (!pairs.has(pair)) { pairs.add(pair); index.push(a, b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(mesh.vertices), 3));
    g.setIndex(index);
    const lines = new THREE.LineSegments(g, triangleLine);
    lines.frustumCulled = false; lines.raycast = () => {};
    triangleGroup.add(lines);
  }
  let sculpting = false;
  const sculptGroup = new THREE.Group();
  scene3.add(sculptGroup);
  const brushOrbs = Array.from({ length: 8 }, () => makeOrb()); // (the brush's disc on the surface, and its mirror images: across one, two or three planes)
  let brushDiscs: THREE.Mesh[][] = []; // (the meshes each is drawn on: hidden while it has no place, so that they cost nothing)
  /** The brush's disc: the pointer's own teal disc, lying on what is brushed; `at` null takes one away. */
  function setBrush(discs: readonly ({ at: readonly [number, number, number]; radius: number } | null)[]): void {
    brushOrbs.forEach((orb, i) => {
      const d = discs[i] ?? null;
      orb.uOrbDisc.value = d ? settings.orb.hoverOpacity : 0;
      if (d) { orb.uOrbC.value.set(...d.at); orb.uOrbR.value = d.radius; }
      for (const mesh of brushDiscs[i] ?? []) mesh.visible = !!d;
    });
  }
  /**
   * Zebra stripes (`dec_sculpt`): the body as it would mirror lamps standing in a ring round the eye. A stripe that wobbles or breaks shows where the surface bends unevenly, which plain shading hides.
   * (One material, kept: made anew at every touch of a brush it would be compiled each time.)
   */
  const zebraMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: "varying vec3 n; varying vec3 p; void main() { vec4 q = modelViewMatrix * vec4(position, 1.0); p = q.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * q; }",
    fragmentShader: "varying vec3 n; varying vec3 p; void main() { vec3 eye = isOrthographic ? vec3(0.0, 0.0, -1.0) : normalize(p); vec3 r = reflect(eye, normalize(gl_FrontFacing ? n : -n)); float s = sin(atan(r.x, r.z) * 14.0); float w = 0.1 + fwidth(s); gl_FragColor = vec4(vec3(0.08 + 0.84 * smoothstep(-w, w, s)), 1.0); }",
  });
  /** While a face or a body is sculpted (`dec_sculpt`): the model is drawn as the faces that are not brushed and the mesh that is; null puts the model back. */
  function setSculpt(p: { still: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array } | null; live: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }; wire: boolean; net?: Float32Array | null; zebra?: boolean } | null): void {
    sculpting = !!p;
    triangleGroup.visible = !p;
    content.visible = overlay.visible = marks.visible = !p;
    for (const o of sculptGroup.children) if ((o as THREE.Mesh).material !== zebraMaterial) ((o as THREE.Mesh).material as THREE.Material).dispose(); // (made anew at every touch of a brush)
    clearGroup(sculptGroup);
    brushDiscs = brushOrbs.map(() => []);
    if (!p) return;
    for (const [shape, brushed] of [[p.still, false], [p.live, true]] as const) {
      if (!shape || !shape.triangles.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(shape.vertices, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(shape.normals, 3));
      g.setIndex(new THREE.BufferAttribute(shape.triangles, 1));
      const face = new THREE.Mesh(g, p.zebra ? zebraMaterial : bodyMaterial(envMap));
      face.frustumCulled = false;
      const lines = brushed && p.wire ? new THREE.WireframeGeometry(g) : brushed ? null : new THREE.EdgesGeometry(g, 25);
      sculptGroup.add(face);
      if (brushed) brushOrbs.forEach((orb, i) => { const disc = new THREE.Mesh(g, orbMaterial(settings.orb.color, settings.orb.color, orb, { offset: -2 })); disc.frustumCulled = false; disc.visible = Number(orb.uOrbDisc.value) > 0; brushDiscs[i]!.push(disc); sculptGroup.add(disc); });
      if (lines) { const edges = new THREE.LineSegments(lines, seeThroughLine()); edges.frustumCulled = false; sculptGroup.add(edges); }
    }
    if (p.net) { // (a smooth cage's net, `dec_smooth_cage`)
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.net, 3));
      const net = new THREE.LineSegments(g, seeThroughLine()); net.frustumCulled = false; sculptGroup.add(net);
    }
  }
  // The paint tool's surface (`dec_spray_paint`): one body drawn in place of the model, as a sculpted one is. Each triangle carries its own lattice of colour dots (`paint/compiler/texels.ts`),
  // laid out in the layers of one picture 2048 dots across, which the material reads between.
  type Painted = { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; colors: Uint8Array; at: Uint32Array; rows: number };
  const DOTS_WIDE = 2048;
  const paintedGroup = new THREE.Group();
  scene3.add(paintedGroup);
  let paintedDots: { texture: THREE.DataArrayTexture; rows: number; at: Uint32Array; where: THREE.BufferAttribute } | null = null;
  const toLight = (v: number): number => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  function setPainted(p: Painted | null): void {
    sculpting = !!p;
    triangleGroup.visible = !p;
    content.visible = overlay.visible = marks.visible = !p;
    for (const o of paintedGroup.children) dropPainted(o as THREE.Mesh);
    paintedGroup.clear();
    paintedDots = null;
    if (!p) return;
    const made = paintedMesh(p);
    renderer.initTexture(made.texture); // (all of it sent now: a later change sends only the layers it touched, and must not be the first)
    paintedDots = { texture: made.texture, rows: p.rows, at: p.at, where: made.where };
    paintedGroup.add(made.mesh);
  }
  function dropPainted(mesh: THREE.Mesh): void {
    const m = mesh.material as THREE.ShaderMaterial;
    (m.uniforms.dots!.value as THREE.Texture).dispose();
    mesh.geometry.dispose();
    m.dispose();
  }
  function paintedMesh(p: Painted): { mesh: THREE.Mesh; texture: THREE.DataArrayTexture; where: THREE.BufferAttribute } {
    // (each triangle has corners of its own, so that the material knows which triangle it is drawing, and where on it)
    const T = p.triangles, positions = new Float32Array(3 * T.length), normals = new Float32Array(3 * T.length);
    for (let i = 0; i < T.length; i++) {
      positions.set(p.vertices.subarray(3 * T[i]!, 3 * T[i]! + 3), 3 * i);
      normals.set(p.normals.subarray(3 * T[i]!, 3 * T[i]! + 3), 3 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    // (where each corner's triangle keeps its dots, and in how many steps)
    const dots = new Uint32Array(2 * T.length);
    for (let i = 0; i < T.length; i++) { const t = (i / 3) | 0; dots[2 * i] = p.at[2 * t]!; dots[2 * i + 1] = p.at[2 * t + 1]!; }
    const where = new THREE.BufferAttribute(dots, 2);
    g.setAttribute("dotsAt", where);
    const texture = dotsTexture(p.colors, p.rows);
    // (not the body's glossy, reflecting material, which washed the colours out: a face that looks at the eye shows the very colour painted, one turned away is a little darker)
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      defines: { ROWS: p.rows },
      uniforms: {
        dots: { value: texture }, picked: { value: 0 }, coat: { value: 0 }, see: { value: 0 }, bare: { value: new THREE.Vector3() },
        ringAt: { value: new THREE.Vector3() }, ringNormal: { value: new THREE.Vector3(0, 0, 1) }, ringRadius: { value: 0 }, ringWidth: { value: 0 }, ringFill: { value: new THREE.Vector3() }, ringFilled: { value: 0 }, ringSoft: { value: 0 },
        neon: { value: 0 }, decalFront: { value: null }, decalWide: { value: 1 }, decalOn: { value: 0 }, decalMap: { value: null }, decalAt: { value: new THREE.Vector3() }, decalU: { value: new THREE.Vector3() }, decalV: { value: new THREE.Vector3() }, decalN: { value: new THREE.Vector3() }, decalSize: { value: new THREE.Vector4() }, decalPart: { value: new THREE.Vector3() }, decalHalf: { value: new THREE.Vector2() }, decalStraight: { value: new THREE.Vector4() }, decalBumps: { value: Array.from({ length: DECAL_BUMPS }, () => new THREE.Vector4()) }, decalCount: { value: 0 },
      },
      vertexShader: `
attribute uvec2 dotsAt;
varying vec3 n; varying vec3 place; varying vec3 faces; varying vec2 on; flat varying uvec2 mine;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  mine = dotsAt;
  int corner = gl_VertexID % 3;
  on = vec2(corner == 1 ? 1.0 : 0.0, corner == 2 ? 1.0 : 0.0);
  n = normalMatrix * normal; place = position; faces = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `
precision highp sampler2DArray;
uniform sampler2DArray dots;
uniform float picked, ringRadius, ringWidth, ringFilled, ringSoft, coat, see;
uniform vec3 ringAt, ringNormal, ringFill, bare;
uniform float decalOn, decalWide, neon;
uniform sampler2D decalFront;
uniform sampler2D decalMap;
uniform vec3 decalAt, decalU, decalV, decalN, decalPart; // (a spot, the across, up and face of the plane; the middle and radius of the part of the picture)
uniform vec4 decalSize, decalStraight, decalBumps[${DECAL_BUMPS}]; // (mm to a unit, how far a bump reaches, opacity, soft edge)
uniform vec2 decalHalf;
uniform int decalCount;
varying vec3 n; varying vec3 place; varying vec3 faces; varying vec2 on; flat varying uvec2 mine;
#include <logdepthbuf_pars_fragment>
// the dot \`i\` steps to the second corner and \`j\` to the third
vec4 dotAt(int i, int j) {
  int steps = int(mine.y), k = int(mine.x) + j * (steps + 1) - j * (j - 1) / 2 + i;
  return texelFetch(dots, ivec3(k % 2048, (k / 2048) % ROWS, k / (2048 * ROWS)), 0);
}
// (a colour as it is stored, which is how paint is mixed)
vec3 stored(vec3 v) { return mix(v * 12.92, 1.055 * pow(v, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), v)); }
vec3 lit(vec3 v) { return mix(v / 12.92, pow((v + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), v)); }
void main() {
  #include <logdepthbuf_fragment>
  int steps = int(mine.y);
  vec2 at = max(on, 0.0) * float(steps);
  int i = min(steps - 1, int(at.x)), j = min(steps - 1, int(at.y));
  if (i + j > steps - 1) { if (i > j) i = steps - 1 - j; else j = steps - 1 - i; }
  float a = min(1.0, at.x - float(i)), b = min(1.0, at.y - float(j));
  vec4 dot4 = a + b > 1.0 && i + j < steps - 1
    ? dotAt(i + 1, j + 1) * (a + b - 1.0) + dotAt(i + 1, j) * (1.0 - b) + dotAt(i, j + 1) * (1.0 - a)
    : dotAt(i, j) * (1.0 - a - b) + dotAt(i + 1, j) * a + dotAt(i, j + 1) * b;
  vec3 c = dot4.rgb; // (the paint mixed with the plain colour of the paint mode, as far as it is paint: \`dot4.a\`)
  // (a light from the side shows every rise and hollow; to see the shape through the paint, the paint is faded towards the unpainted colour)
  vec3 facing = normalize(n) * (gl_FrontFacing ? 1.0 : -1.0);
  float sideways = 0.2 + 0.85 * max(0.0, dot(facing, normalize(vec3(-0.6, 0.55, 0.58))));
  // (a picture being pinned: thrown straight on to the body and bent to its pins here, so a pin can move with no paint worked)
  if (decalOn > 0.0) {
    vec3 e = place - decalAt;
    vec2 q = vec2(dot(e, decalU), dot(e, decalV)) / decalSize.x;
    // (only on what the picture meets first: not through the part on to what is behind)
    if (dot(faces, decalN) > -0.4 && dot(e, decalN) >= textureLod(decalFront, q * decalSize.x / (2.0 * decalWide) + 0.5, 0.0).r) {
      vec2 f = vec2(decalStraight.x * q.x - decalStraight.y * q.y, decalStraight.y * q.x + decalStraight.x * q.y) + decalStraight.zw;
      for (int i = 0; i < decalCount; i++) { vec2 d = q - decalBumps[i].xy; float r = min(1.0, length(d) / decalSize.y), k = (1.0 - r) * (1.0 - r); f += k * k * (4.0 * r + 1.0) * decalBumps[i].zw; }
      float far = length(f);
      if (far < 1.0) {
        vec2 on2 = decalPart.xy + f * decalPart.z;
        if (abs(on2.x) <= decalHalf.x && abs(on2.y) <= decalHalf.y) {
          vec4 t = textureLod(decalMap, on2 / (2.0 * decalHalf) + 0.5, 0.0);
          c = mix(c, t.rgb, t.a * decalSize.z * (1.0 - smoothstep(1.0 - max(0.02, decalSize.w), 1.0, far)));
        }
      }
    }
  }
  vec3 colour = mix(c, bare, see) * sideways;
  // (neon shadows: what a low light leaves dark, and what turns away at a rim, glows through the paint, so the shape is read while a picture is placed)
  if (neon > 0.0 && coat == 0.0) {
    // (against a face turned to the looker, which is left alone: pink where the shape turns from a low light, teal where it turns to it)
    vec3 low = normalize(vec3(-0.75, 0.6, 0.28));
    float turned = dot(facing, low) - low.z;
    colour = mix(colour, vec3(1.0, 0.0, 0.8), 0.85 * smoothstep(0.38, 0.8, -turned));
    colour = mix(colour, vec3(0.0, 1.0, 0.75), 0.85 * smoothstep(0.38, 0.65, turned));
  }
  if (ringRadius > 0.0) {
    vec3 from = place - ringAt;
    float d = length(from);
    if (d < ringRadius && dot(faces, ringNormal) > -0.3 && abs(dot(from, ringNormal)) < 0.75 * ringRadius) {
      if (d > ringRadius - ringWidth) colour = vec3(0.0, 0.52, 0.46);
      else colour = mix(colour, ringFill, ringFilled * (1.0 - smoothstep(1.0 - max(0.02, ringSoft), 1.0, d / ringRadius)));
    }
  }
  // (a coat shows the paint alone, over the body in its own look: the plain colour mixed in while working is taken out again, so white paint on a black body is white)
  float shown = 1.0;
  if (coat > 0.0) {
    float paint = dot4.a;
    if (paint < 0.004 && picked <= 0.0) discard;
    vec3 own = lit(clamp((stored(c) - stored(bare) * (1.0 - paint)) / max(paint, 0.004), 0.0, 1.0));
    colour = own * (0.45 + 0.55 * abs(facing.z));
    shown = max(paint, picked);
  }
  gl_FragColor = vec4(mix(colour, vec3(0.0, 0.5, 0.45), picked), shown);
  #include <colorspace_fragment>
}`,
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    return { mesh, texture, where };
  }
  function dotsTexture(colors: Uint8Array, rows: number): THREE.DataArrayTexture {
    const texture = new THREE.DataArrayTexture(colors, DOTS_WIDE, rows, colors.length / (4 * DOTS_WIDE * rows));
    Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, needsUpdate: true });
    return texture;
  }
  // the coats: painted bodies as they are seen when the paint tool is not in hand, each drawn over its body
  const coatGroup = new THREE.Group();
  scene3.add(coatGroup);
  const coats = new Map<Uint8Array, THREE.Mesh>();
  function setCoats(list: readonly (Painted & { picked: boolean })[], unpainted: readonly number[]): void {
    const wanted = new Set(list.map((c) => c.colors));
    for (const [key, mesh] of coats) if (!wanted.has(key)) { coatGroup.remove(mesh); dropPainted(mesh); coats.delete(key); }
    for (const c of list) {
      let mesh = coats.get(c.colors);
      if (!mesh) {
        mesh = paintedMesh(c).mesh;
        const m = mesh.material as THREE.ShaderMaterial;
        Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // (on the body's own faces, and in front of them)
        m.uniforms.coat!.value = 1;
        m.uniforms.bare!.value.set(...unpainted.map(toLight));
        coats.set(c.colors, mesh); coatGroup.add(mesh);
      }
      (mesh.material as THREE.ShaderMaterial).uniforms.picked!.value = c.picked ? 0.35 : 0;
    }
  }
  /** These triangles' dots have changed: the layers that hold them are sent to the graphics card again. `colors` is another, longer array when more room was wanted. */
  function recolourPainted(triangles: Iterable<number>, colors: Uint8Array): void {
    if (!paintedDots) return;
    const { rows, at, where } = paintedDots, layer = DOTS_WIDE * rows, dots = where.array as Uint32Array;
    const grown = paintedDots.texture.image.data !== colors;
    let any = false, moved = false;
    for (const t of triangles) {
      const from = at[2 * t]!, n = at[2 * t + 1]!;
      if (dots[6 * t] !== from || dots[6 * t + 1] !== n) {
        for (let k = 0; k < 3; k++) { dots[6 * t + 2 * k] = from; dots[6 * t + 2 * k + 1] = n; }
        moved = true;
      }
      if (grown) continue;
      for (let l = Math.floor(from / layer), last = Math.floor((from + ((n + 1) * (n + 2)) / 2 - 1) / layer); l <= last; l++) { paintedDots.texture.addLayerUpdate(l); any = true; }
    }
    if (moved) where.needsUpdate = true;
    if (grown) {
      const u = paintedUniforms()!;
      paintedDots.texture.dispose();
      paintedDots.texture = u.dots!.value = dotsTexture(colors, rows);
      renderer.initTexture(paintedDots.texture);
    } else if (any) paintedDots.texture.needsUpdate = true;
  }
  const paintedUniforms = (): Record<string, THREE.IUniform> | null => {
    const mesh = paintedGroup.children[0] as THREE.Mesh | undefined;
    return mesh ? (mesh.material as THREE.ShaderMaterial).uniforms : null;
  };
  let decalOf: HTMLCanvasElement | null = null, decalTexture: THREE.Texture | null = null;
  let frontData: Float32Array | null = null, frontTexture: THREE.DataTexture | null = null;
  function neonPainted(on: boolean): void { const u = paintedUniforms(); if (u) u.neon!.value = on ? 1 : 0; }
  /** A picture laid on the paint by the graphics card (`null`: none): nothing of the paint is changed. */
  function decalPainted(d: Decal | null): void {
    const u = paintedUniforms();
    if (!u) return;
    u.decalOn!.value = d ? 1 : 0;
    if (!d) return;
    if (decalOf !== d.picture) {
      decalTexture?.dispose();
      decalOf = d.picture; decalTexture = new THREE.CanvasTexture(d.picture);
      decalTexture.generateMipmaps = false; decalTexture.minFilter = THREE.LinearFilter; decalTexture.colorSpace = THREE.SRGBColorSpace; // (as the dots are read)
    }
    u.decalMap!.value = decalTexture;
    if (frontData !== d.front.data) {
      frontTexture?.dispose();
      frontData = d.front.data;
      frontTexture = new THREE.DataTexture(frontData, d.front.size, d.front.size, THREE.RedFormat, THREE.FloatType);
      frontTexture.needsUpdate = true;
    }
    u.decalFront!.value = frontTexture; u.decalWide!.value = d.front.wide;
    u.decalAt!.value.set(...d.at); u.decalU!.value.set(...d.u); u.decalV!.value.set(...d.v); u.decalN!.value.set(...d.n);
    u.decalSize!.value.set(d.radius, d.wide, d.opacity, d.soft); u.decalPart!.value.set(...d.part); u.decalHalf!.value.set(...d.half); u.decalStraight!.value.set(...d.straight);
    u.decalCount!.value = Math.min(DECAL_BUMPS, d.bumps.length);
    d.bumps.slice(0, DECAL_BUMPS).forEach((b, k) => u.decalBumps!.value[k].set(...b));
  }
  /** How far the paint is faded so the body's shape shows (0: not at all); `unpainted` is the colour it fades towards. */
  function ghostPainted(amount: number, unpainted: readonly number[]): void {
    const u = paintedUniforms();
    if (!u) return;
    u.see!.value = amount;
    u.bare!.value.set(...unpainted.map(toLight));
  }
  /** The brush's circle, drawn by the material itself. */
  function ringPainted(ring: { at: readonly number[]; normal: readonly number[]; radius: number; width: number; fill: readonly number[]; filled: number; soft: number } | null): void {
    const u = paintedUniforms();
    if (!u) return;
    u.ringRadius!.value = ring?.radius ?? 0;
    if (!ring) return;
    u.ringAt!.value.set(...ring.at); u.ringNormal!.value.set(...ring.normal); u.ringWidth!.value = ring.width;
    u.ringFill!.value.set(...ring.fill.map(toLight)); u.ringFilled!.value = ring.filled; u.ringSoft!.value = ring.soft;
  }
  function setOpening(p: { vertices: Float32Array; triangles: Uint32Array; lines: Float32Array } | null): void {
    content.visible = overlay.visible = marks.visible = !p && !sculpting;
    if (p === opening) return;
    opening = p;
    clearGroup(openingGroup);
    if (!p) return;
    const faces = new THREE.BufferGeometry();
    faces.setAttribute("position", new THREE.BufferAttribute(p.vertices, 3));
    faces.setIndex(new THREE.BufferAttribute(p.triangles, 1));
    faces.computeVertexNormals();
    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.BufferAttribute(p.lines, 3));
    const body = new THREE.Mesh(faces, bodyMaterial(envMap));
    const rim = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge }));
    for (const o of [body, rim]) { o.frustumCulled = false; openingGroup.add(o); }
  }
  let thinShown: number[] | null = null;
  /** Mark the triangles (nine numbers each) that are too thin to print, in the colour of `settings.measure`; none to put the marks away. The same list is not built again. */
  let standKey = "";
  /** The discs for gear bodies still being made, drawn translucent and ghosted so they read as place holders (`dec_gear_standin`); `show` is false until the wait has lasted a little. */
  function setStandIns(list: StandIn[], show: boolean): void {
    const boxed = list.filter((d) => d.box); // (the parts of a model made in pieces that are not made yet: hundreds, so they are one mesh, `dec_progressive_open`)
    const key = show ? JSON.stringify(list.filter((d) => !d.box)) + `|${boxed.length}:${boxed[0]?.step ?? ""}:${boxed.at(-1)?.step ?? ""}` : "";
    if (key === standKey) return;
    standKey = key;
    clearGroup(standGroup);
    if (!show) return;
    if (boxed.length) {
      const pos = new Float32Array(boxed.length * 24), tri: number[] = [], line: number[] = [];
      const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; // (corners by bits x, y, z: 0..7)
      boxed.forEach((d, bi) => {
        const { min, max } = d.box!;
        for (let c = 0; c < 8; c++) pos.set([c & 1 ? max[0] : min[0], c & 2 ? max[1] : min[1], c & 4 ? max[2] : min[2]], bi * 24 + c * 3);
        const o = bi * 8;
        for (const [a, b, c2, e] of FACES) tri.push(o + a!, o + b!, o + c2!, o + a!, o + c2!, o + e!);
        for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) line.push(o + a!, o + b!);
      });
      const attr = new THREE.BufferAttribute(pos, 3);
      const faces = new THREE.BufferGeometry(); faces.setAttribute("position", attr); faces.setIndex(tri);
      const edges = new THREE.BufferGeometry(); edges.setAttribute("position", attr); edges.setIndex(line);
      const body = new THREE.Mesh(faces, seeThroughMaterial());
      const rim = new THREE.LineSegments(edges, seeThroughLine());
      for (const o of [body, rim]) { o.renderOrder = 2; o.frustumCulled = false; standGroup.add(o); }
    }
    for (const d of list) {
      if (d.box) continue;
      if (d.path) { // a swept body: a tube along its path (`in_850`)
        const curve = new THREE.CatmullRomCurve3(d.path.map((q) => new THREE.Vector3(...q)), false, "centripetal");
        const geo = new THREE.TubeGeometry(curve, Math.min(400, d.path.length * 6), d.radius, 16, false);
        const body = new THREE.Mesh(geo, seeThroughMaterial());
        body.renderOrder = 2;
        standGroup.add(body);
        continue;
      }
      const shape = new THREE.Shape();
      shape.absarc(0, 0, d.radius, 0, Math.PI * 2, false);
      if (d.hole > 0) { const h = new THREE.Path(); h.absarc(0, 0, d.hole, 0, Math.PI * 2, true); shape.holes.push(h); }
      const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.abs(d.depth), bevelEnabled: false, curveSegments: 64 });
      if (d.depth < 0) geo.translate(0, 0, d.depth);
      const body = new THREE.Mesh(geo, seeThroughMaterial());
      const rim = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), seeThroughLine());
      for (const o of [body, rim]) { o.position.set(...d.centre); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...d.normal)); o.renderOrder = 2; standGroup.add(o); }
    }
  }
  function setThin(tris: number[] | null): void {
    if (tris === thinShown) return;
    thinShown = tris;
    clearGroup(thinGroup);
    if (!tris || !tris.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris), 3));
    const mat = markMaterial(MARK.thin, false, true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    thinGroup.add(mesh);
    // the outline of each in full red, seen through what is in front of it: the places are small slivers, and a sliver behind a face is not seen
    const outline = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: RED, depthTest: false, transparent: true, opacity: 0.95 }));
    outline.renderOrder = 4;
    thinGroup.add(outline);
  }
  /** The two bodies of a jam: shaded red all over, at the place where they met, with no lines (`in_1191`). */
  let clashShown: number[] | null = null;
  const clashGroup = new THREE.Group();
  scene3.add(clashGroup);
  const ghostGroup = new THREE.Group();
  scene3.add(ghostGroup);
  function setClash(tris: number[] | null): void {
    if (tris === clashShown) return;
    clashShown = tris;
    clearGroup(clashGroup);
    if (!tris || !tris.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris), 3));
    geo.computeVertexNormals();
    const mat = markMaterial(MARK.strong, true, true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    clashGroup.add(mesh);
  }
  /** The ghosts of the surface clearances (`dec_clearance_tool`): depth tested, so none shows through a solid body, and never pointed at. */
  let fitShown: readonly { triangles: Float32Array; lines: Float32Array; strong: boolean }[] | null = null;
  const fitGroup = new THREE.Group();
  scene3.add(fitGroup);
  function setFitGhosts(list: typeof fitShown): void {
    if (list === fitShown) return;
    fitShown = list;
    clearGroup(fitGroup);
    for (const g of list ?? []) {
      const soup = new THREE.BufferGeometry();
      soup.setAttribute("position", new THREE.BufferAttribute(g.triangles, 3));
      const geo = toCreasedNormals(soup, Math.PI / 6); // (round walls shine smoothly, edges stay sharp)
      const edge = new THREE.BufferGeometry();
      edge.setAttribute("position", new THREE.BufferAttribute(g.lines, 3));
      for (const o of [new THREE.Mesh(geo, ghostMaterial(bodyMaterial(envMap), g.strong)), new THREE.LineSegments(edge, ghostLine())]) { o.renderOrder = 4; /* (after the faces and their tints) */ o.raycast = () => {}; fitGroup.add(o); }
    }
  }
  /** The tools of the cuts as translucent ghosts (`dec_cut_tools`, `in_1348`): one triangle soup, drawn over the model, not written to the depth buffer. */
  let ghostShown: number[] | null = null;
  function setCutGhosts(tris: number[] | null): void {
    if (tris === ghostShown) return;
    ghostShown = tris;
    clearGroup(ghostGroup);
    if (!tris || !tris.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris), 3));
    geo.computeVertexNormals();
    const mat = markMaterial(MARK.fill, true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    ghostGroup.add(mesh);
  }
  const setWorldHidden = (on: boolean): void => world.setOff(on);
  /** Is the junction of the world axes (where its orb is) behind the model from this eye? The orb is a dot of the page, so it asks (`in_1194`). */
  const originHidden = (cam: Camera): boolean => !!occluders?.length && world.hiddenAt(cam, [0, 0, 0], occluders);
  const setPanes = (p: Parameters<typeof world.setPanes>[0]): boolean => world.setPanes(p);
  const setGizmo = (g: GizmoView | null, cam: Camera) => buildGizmo(gizmo, g, g?.handles[0] ? reachAt(cam, g.handles[0].points[0]!) : cam.distance, pen);
  /** The toolpath preview (`in_570`): what is done in full colour, what is still to come faint, travel pale grey, the head a dot. Drawn again only when the view of it changes. */
  let lastToolpath: ToolpathView | null = null;
  let lastToolpathDistance = 0;
  const setToolpath = (v: ToolpathView | null, cam: Camera) => {
    if (v === lastToolpath && (v === null || cam.distance === lastToolpathDistance)) return; // (the head's dot is sized by the zoom, so a zoom draws it again)
    lastToolpath = v;
    lastToolpathDistance = cam.distance;
    clearGroup(toolpath);
    pen.build("toolpath", () => {
    if (!v) return;
    const colourOf = (layer: string): number => (layer === "travel" ? settings.theme.previewTravel : layer === "wire" ? settings.theme.previewWire : layer === "score" ? settings.theme.markScore : layer === "engrave" ? settings.theme.markEngrave : settings.theme.previewCut);
    for (const [lines, faint] of [[v.rest, true], [v.done, false]] as const) {
      for (const [layer, pairs] of Object.entries(lines)) {
        if (!pairs.length) continue;
        const m = pen.segments(pairs, colourOf(layer), layer === "travel" ? 1 : layer === "wire" ? 1.3 : 2.2, false);
        m.renderOrder = faint ? 3 : 4;
        m.raycast = () => {}; // (not something the axis labels hide behind)
        if (faint) { const mat = m.material as import("three/addons/lines/LineMaterial.js").LineMaterial; mat.transparent = true; mat.opacity = layer === "travel" ? 0.35 : 0.28; }
        toolpath.add(m);
      }
    }
    if (v.surfaces?.length) { // (as a part looks in wireframe: nearly clear and dark, `in_383`)
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(v.surfaces, 3));
      const m = new THREE.Mesh(g, seeThroughMaterial());
      m.renderOrder = 2;
      m.raycast = () => {};
      toolpath.add(m);
    }
    if (v.stock.length) { const m = pen.segments(v.stock, settings.theme.previewSheet, 1.4, false); m.renderOrder = 2; m.raycast = () => {}; toolpath.add(m); } // (the sheet's edge, so a layout can be seen against it)
    if (v.head) { const dot = sphereAt(v.head, cam.distance * 0.006, settings.theme.previewCut, false); dot.raycast = () => {}; toolpath.add(dot); }
    });
  };

  function resize() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    size = { w, h };
    renderer.setSize(w, h);
    pen.setSize(w, h);
  }
  /** The browser's own name for what draws the picture (empty when it gives none): read only when drawing is found slow (`dec_speed_check`). */
  function graphicsName(): string {
    const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
  }
  /** The look that follows Settings (`in_3034`): the picture's sharpness (light graphics draw one pixel to a screen pixel) and the colour behind the model (the theme's). */
  function applyDisplay(): void {
    renderer.setPixelRatio(sharpness());
    renderer.setClearColor(settings.theme.background);
    resize();
  }
  // While the view moves a large mesh is drawn lighter (`view/lighten.ts`), and in full again a moment after it stops. Not under a cross section or a pending pull, whose passes count the full body.
  let viewWas = "", settle = 0;
  /** Draw the frame. */
  function render(cam: Camera, grid: Grid | null) {
    trial.hold();
    const view = `${cam.target.join(",")}|${cam.distance}|${cam.azimuth}|${cam.elevation}|${cam.straight}|${cam.mix}`;
    const moving = viewWas !== "" && view !== viewWas && !clips.length && !toolPass.through();
    viewWas = view;
    window.clearTimeout(settle);
    if (!moving) return draw(cam, grid);
    drawLight([content, overlay], () => draw(cam, grid));
    settle = window.setTimeout(() => draw(cam, grid), SETTLE_MS);
  }
  function draw(cam: Camera, grid: Grid | null) {
    world.setGrid(grid);
    occluders ??= content.children.length ? collectMeshes(content) : [];
    world.update(cam, size, occluders, `${sceneStamp}|${bodyMatrix?.join(",") ?? ""}|${hiddenNow ? 1 : 0}|${sectionKey}`);
    const b = basis(cam);
    const eye = position(cam);
    const m = mixOf(cam);
    const flat = m <= ORTHO_MIX;
    const active = flat ? ortho : persp;
    doctorCam = active;
    if (flat) {
      const hh = projector(cam, size.w, size.h).halfH;
      ortho.left = -hh * (size.w / size.h);
      ortho.right = hh * (size.w / size.h);
      ortho.top = hh;
      ortho.bottom = -hh;
    } else {
      persp.aspect = size.w / size.h;
      persp.fov = (2 * Math.atan(Math.tan((settings.view.fovDeg * Math.PI) / 360) * m) * 180) / Math.PI; // (while the view goes between flat and perspective the lens is narrowed and the eye is back: the target keeps its size)
    }
    const away = eyeDistance(cam);
    active.near = flat ? away - orthoSpanMm : away * settings.view.nearFactor;
    active.far = flat ? away + orthoSpanMm : Math.max(away * settings.view.farFactor + (away - cam.distance), Math.hypot(...eye) * 1.5 + settings.world.axisLengthMm * 2); // (and far enough to reach the origin and its axes, so the world is not cut off after a long way from it, `in_413`)
    active.position.set(...eye);
    active.up.set(...b.up);
    active.lookAt(...cam.target);
    active.updateProjectionMatrix();
    // (where the key light stands round the view and how high: the usual place, or where a person has put it, `dec_look_controls`)
    const { lightTurnDeg: turn, lightUpDeg: up, lightBright, lightSoft, allGloss } = settings.view;
    const rad = Math.PI / 180, az = (turn ?? USUAL_LIGHT.turn) * rad, el = (up ?? USUAL_LIGHT.up) * rad;
    const back = [0, 1, 2].map((i) => eye[i]! - cam.target[i]!), long = Math.hypot(...back) || 1;
    key.position.set(...([0, 1, 2].map((i) => cam.target[i]! + cam.distance * ((back[i]! / long) * Math.sin(el) + (b.right[i]! * Math.cos(az) + b.up[i]! * Math.sin(az)) * Math.cos(el))) as unknown as Vec3));
    key.intensity = settings.light.key * lightBright;
    ambient.intensity = settings.light.ambient * Math.PI * lightSoft;
    fill.intensity = settings.light.fill * lightSoft;
    bodyLook.soft.value = lightSoft;
    bodyLook.all.value = allGloss ?? -1;
    key.target.position.set(...cam.target);
    fill.position.set(...eye);
    viewHeight.value = renderer.domElement.height; // (the hatch lines are spaced by it)
    pen.setSize(size.w, size.h);
    toolPass.prepare(active, !clips.length && !bodyMatrix);
    const sheet = toolPass.through();
    if (!sheet) { renderer.render(scene3, active); toolPass.finish(active); snapLastKey = ""; fadeOn = false; return; }
    // the picture without the lit face and the arrow; the picture kept from before the body changed over it, fading; that picture kept for the next change; then the lit face and the arrow
    toolPass.group.visible = false; gizmo.visible = false;
    renderer.render(scene3, active);
    toolPass.group.visible = true; gizmo.visible = true;
    toolPass.finish(active);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.getDrawingBufferSize(bufferSize);
    const camKey = `${bufferSize.x}x${bufferSize.y}|${active.matrixWorld.elements.join(",")}|${active.projectionMatrix.elements.join(",")}`;
    if (fadeOn && snapOld && snapOldKey === camKey && fadeK > 0) { quadMat.uniforms.t!.value = snapOld; quadMat.uniforms.k!.value = fadeK; renderer.render(quadScene, quadCam); }
    else if (fadeOn && snapOldKey !== camKey) fadeOn = false; // (the eye moved: the old picture is of another view)
    if (!snapLast || snapLast.image.width !== bufferSize.x || snapLast.image.height !== bufferSize.y) { snapLast?.dispose(); snapLast = new THREE.FramebufferTexture(bufferSize.x, bufferSize.y); snapLast.minFilter = THREE.NearestFilter; snapLast.magFilter = THREE.NearestFilter; }
    renderer.copyFramebufferToTexture(snapLast);
    snapLastKey = camKey;
    toolPass.group.traverse((o) => o.layers.enable(SHARP_LAYER)); gizmo.traverse((o) => o.layers.enable(SHARP_LAYER));
    active.layers.set(SHARP_LAYER);
    renderer.render(scene3, active);
    active.layers.set(0);
    renderer.autoClear = ac;
  }
  resize();
  /** The tool of a pending pull or push (`dec_tool_preview`): drawn with the body as it was; null clears it. */
  function setTool(t: ToolFrame | null) { toolPass.set(t); linesTo = t?.noLines ? 0 : 1; edgeDropper?.(t ? t.drop : null, t ? t.dropKey : ""); }
  // the file doctor's restored shape (`dec_mesh_restore`): grey where nothing was done, teal where a curve was restored, amber where the shape was not made out and was left
  const doctorGroup = new THREE.Group();
  scene3.add(doctorGroup);
  let doctorCam: import("three").Camera | null = null;
  function setDoctor(shape: { vertices: ArrayLike<number>; triangles: ArrayLike<number>; tags: ArrayLike<number> } | null): void {
    clearGroup(doctorGroup);
    if (!shape) return;
    const n = shape.triangles.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const tints = [new THREE.Color(HEX.doctorPlain), new THREE.Color(TEAL), new THREE.Color(HEX.doctorLeft)];
    for (let i = 0; i < n; i++) {
      const v = shape.triangles[i]!, tag = shape.tags[(i / 3) | 0]!, c = tints[tag >= 0 ? 1 : tag === -2 ? 2 : 0]!;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = shape.vertices[v * 3 + k]!;
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const faces = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: HEX.doctorEdge }));
    edges.raycast = () => {};
    doctorGroup.add(faces, edges);
  }
  /** The triangle of the restored shape at a point of the view (canvas pixels), or null. */
  function doctorPick(x: number, y: number): number | null {
    const faces = doctorGroup.children[0];
    if (!faces || !doctorCam) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / size.w) * 2 - 1, 1 - (y / size.h) * 2), doctorCam as import("three").PerspectiveCamera);
    return ray.intersectObject(faces)[0]?.faceIndex ?? null;
  }

  return { setTrial: trial.set, trialMove: trial.move, trialLook: trial.look, setDoctor, doctorPick, graphicsName, applyDisplay, setUndoGhost, undoGhostTick, pullFadeTick, rebuild, setTool, setCutWire, setWorldHidden, originHidden, setScene, setHiddenBodies, setBodyColors, setThin, setClash, setCutGhosts, setFitGhosts, setStandIns, setOpening, setSculpt, setPainted, recolourPainted, setCoats, ghostPainted, ringPainted, decalPainted, neonPainted, setBrush, setTriangles, setSketchThrough, setSketchInk, setUnclipped, setBodyMatrix, setHighlight, fadeTick, bodyFadeTick, setPreview, setGizmo, setToolpath, setPanes, setBodyFade, setWireframe, setSection, setSectionPlanes, setNotes, render, resize, size: () => size, canvas: renderer.domElement };
}
