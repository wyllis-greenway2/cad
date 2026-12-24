// The tool of a pending pull or push on the graphics card (`dec_tool_preview`, `in_2444`; the passes were tried in `prototypes/csg-preview/stencil.js`).
// A pull: the body as it was and the tool beside it, one depth buffer: no boolean. A push or a cut: A - B by a stencil count (A the body as it was, B the tool, both closed): no triangle is cut. Where the tool is behind the body it
// shows in teal (a second draw with the depth test turned round). Nothing is made of the drawn body: it is the body as it was before the step.
import * as THREE from "three";
import { settings } from "../../interaction/api.ts";
import type { ToolFrame } from "../../interaction/toolpreview.ts";
import { TEAL } from "./highlight.ts";
import { bodyMaterial } from "./content.ts";

type Armed = { side: THREE.Side; write: boolean; func: THREE.StencilFunc; ref: number; mask: number; wmask: number };

/** The tool is drawn in the usual grey, whatever colours the bodies have (its mesh has none). */
function plain(m: THREE.MeshPhysicalMaterial, from: THREE.Material | null): void {
  if (from && (from as THREE.MeshPhysicalMaterial).vertexColors) { m.vertexColors = false; m.color.setHex(settings.theme.bodyColor); m.userData.base = m.color.getHex(); m.needsUpdate = true; }
}
export function createToolPass(renderer: THREE.WebGLRenderer, scene3: THREE.Scene, body: () => { group: THREE.Object3D | null; material: THREE.Material | null }, envMap: THREE.Texture) {
  const S = THREE;
  const group = new THREE.Group(); // (in the picture: the tool's colour passes, its lines and its teal)
  scene3.add(group);
  const pre = new THREE.Scene(); // (the passes that make the stencil: no colour)
  const keep = { stencilFail: S.KeepStencilOp, stencilZFail: S.KeepStencilOp };
  const flip = (bit: number) => ({ stencilWrite: true, stencilFunc: S.AlwaysStencilFunc, stencilRef: 0, stencilFuncMask: 0xff, stencilWriteMask: bit, ...keep, stencilZPass: S.InvertStencilOp });
  const only = (ref: number, mask: number) => ({ stencilWrite: true, stencilFunc: S.EqualStencilFunc, stencilRef: ref, stencilFuncMask: mask, stencilWriteMask: 0, ...keep, stencilZPass: S.KeepStencilOp });
  const dark = (props: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ colorWrite: false, ...props });
  const empty = () => new THREE.BufferGeometry();
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, into: THREE.Object3D): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.raycast = () => {}; into.add(o); return o; };
  const aDepth = mk(empty(), dark({ side: S.FrontSide, depthWrite: true }), pre);
  const bParity = mk(empty(), dark({ side: S.DoubleSide, depthWrite: false, ...flip(1) }), pre);
  const bBackDepth = mk(empty(), dark({ side: S.BackSide, depthWrite: true }), pre);
  const aParity = mk(empty(), dark({ side: S.DoubleSide, depthWrite: false, ...flip(2) }), pre);
  const bodyLike = bodyMaterial(envMap); // (the body's own material, for when there is no body yet to copy it from: a first extrusion)
  bodyLike.side = S.FrontSide;
  const solidMat = bodyLike.clone(); // (the tool of a pull, as a body looks; drawn after the teal so that it covers it where it is seen, `transparent` only to be drawn in that order)
  const pocketMat = bodyLike.clone(); // (the walls of a pocket: the tool's back faces)
  const solid = mk(empty(), solidMat, group);
  const pocket = mk(empty(), pocketMat, group);
  const xrayMat = new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: settings.ghost.faceOpacity, depthFunc: S.GreaterDepth, depthWrite: false, side: S.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); // (a hair toward the eye, so the surface that is drawn in the picture itself is never teal)
  const xray = mk(empty(), xrayMat, group);
  const lineMat = new THREE.LineBasicMaterial({ color: settings.theme.bodyEdge, transparent: true });
  const xrayLineMat = new THREE.LineBasicMaterial({ color: TEAL, depthFunc: S.GreaterDepth, depthWrite: false, transparent: true });
  const mkLines = (m: THREE.Material): THREE.LineSegments => { const o = new THREE.LineSegments(empty(), m); o.frustumCulled = false; o.visible = false; o.raycast = () => {}; group.add(o); return o; };
  // the face being moved looks selected (teal fill and edges), where it is now: the selection of the original is not drawn while it is dragged, so nothing stays behind (`in_2463`)
  const selMat = new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: settings.orb.selectOpacity, side: S.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const sel = mk(empty(), selMat, group);
  const selLineMat = new THREE.LineBasicMaterial({ color: TEAL, transparent: true });
  const lines = mkLines(lineMat);
  const selLines = mkLines(selLineMat);
  sel.renderOrder = 5; selLines.renderOrder = 5;
  const xrayLines = mkLines(xrayLineMat);
  xray.renderOrder = 2; xrayLines.renderOrder = 2; solid.renderOrder = 3; lines.renderOrder = 4;

  // The region of a pull (`dec_tool_region`): the tool is cut at the dragged value by a clipping plane and the cut is capped with the stencil (a pull uses none of the boolean's bits): the clipped back faces count up, the clipped front
  // faces count down, and a quad on the plane is drawn where the count is not zero.
  const clipPlane = new THREE.Plane();
  const capCount = (side: THREE.Side, op: THREE.StencilOp) => dark({ side, depthWrite: false, depthTest: false, clippingPlanes: [clipPlane], stencilWrite: true, stencilFunc: S.AlwaysStencilFunc, stencilRef: 0, stencilFuncMask: 0xff, stencilWriteMask: 0xff, stencilFail: op, stencilZFail: op, stencilZPass: op });
  const capBack = mk(empty(), capCount(S.BackSide, S.IncrementWrapStencilOp), group);
  const capFront = mk(empty(), capCount(S.FrontSide, S.DecrementWrapStencilOp), group);
  const quad = new THREE.PlaneGeometry(1, 1);
  const where = { stencilWrite: true, stencilFunc: S.NotEqualStencilFunc, stencilRef: 0, stencilFuncMask: 0xff, stencilWriteMask: 0, stencilFail: S.KeepStencilOp, stencilZFail: S.KeepStencilOp, stencilZPass: S.KeepStencilOp };
  const capMat = bodyLike.clone();
  const capSelMat = new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: settings.orb.selectOpacity, side: S.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...where });
  const capBody = mk(quad, capMat, group);
  const capSel = mk(quad, capSelMat, group);
  for (const o of [capBack, capFront, capBody, capSel]) o.matrixAutoUpdate = false;
  capBack.renderOrder = 10; capFront.renderOrder = 11; capBody.renderOrder = 12; capSel.renderOrder = 13;
  capSel.onAfterRender = () => renderer.clearStencil(); // (the count is not left for what is drawn next)

  // Is any of the moving surface seen? An occlusion query asks the graphics card after the picture is drawn: the surface is drawn again (no colour, no depth written) against what the picture holds, and the card says whether any sample passed. The
  // answer comes a frame or so later. The teal shows only when none did (the surface as a whole is hidden); a closed surface's back half behind its own front half never makes it teal (`in_2456`).
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const canQuery = typeof gl.createQuery === "function";
  const qScene = new THREE.Scene();
  const qMesh = mk(empty(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: S.DoubleSide, depthFunc: S.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), qScene);
  let query: WebGLQuery | null = null;
  let seen = true;
  const dropQuery = () => { if (query) { gl.deleteQuery(query); query = null; } };
  let tool: ToolFrame | null = null;
  let toolGeo: THREE.BufferGeometry | null = null;
  let lineGeo: THREE.BufferGeometry | null = null;
  let movingGeo: THREE.BufferGeometry | null = null;
  let movingLineGeo: THREE.BufferGeometry | null = null;
  let baseGeo: THREE.BufferGeometry | null = null;
  let baseOf: object | null = null;
  const dispose = (g: THREE.BufferGeometry | null) => g?.dispose();
  const saved = new Map<THREE.Material, Armed>();

  function setGeometry(m: THREE.Mesh | THREE.LineSegments, g: THREE.BufferGeometry) { m.geometry = g; }
  /** The tool of this frame (null: none). Builds the geometry now; `prepare` draws it. */
  function set(t: ToolFrame | null): void {
    tool = t;
    if (!t) { for (const o of [solid, pocket, xray, lines, xrayLines, sel, selLines, aDepth, bParity, bBackDepth, aParity, capBack, capFront, capBody, capSel]) o.visible = false; dropQuery(); seen = true; return; }
    dispose(toolGeo); dispose(lineGeo); dispose(movingGeo); dispose(movingLineGeo);
    movingGeo = new THREE.BufferGeometry();
    movingGeo.setAttribute("position", new THREE.BufferAttribute(t.moving, 3));
    movingLineGeo = new THREE.BufferGeometry();
    movingLineGeo.setAttribute("position", new THREE.BufferAttribute(t.movingLines, 3));
    toolGeo = new THREE.BufferGeometry();
    toolGeo.setAttribute("position", new THREE.BufferAttribute(t.positions, 3));
    toolGeo.computeVertexNormals(); // (a soup of triangles: flat, one normal to a face)
    lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(t.lines, 3));
    for (const o of [solid, pocket, bParity, bBackDepth]) setGeometry(o, toolGeo);
    setGeometry(capBack, toolGeo); setGeometry(capFront, toolGeo);
    if (t.clip) { // (the plane keeps what lies at most `d` along `n`; the quad that caps the cut is made big enough for the region and set on the plane)
      const { n, d } = t.clip;
      clipPlane.set(new THREE.Vector3(-n[0], -n[1], -n[2]), d);
      const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      for (let i = 0; i + 2 < t.positions.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, t.positions[i + a]!); hi[a] = Math.max(hi[a]!, t.positions[i + a]!); }
      const mid = new THREE.Vector3((lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2);
      const nn = new THREE.Vector3(n[0], n[1], n[2]);
      const at = mid.clone().addScaledVector(nn, d - nn.dot(mid));
      const u = new THREE.Vector3().crossVectors(nn, Math.abs(n[0]) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
      const v = new THREE.Vector3().crossVectors(nn, u);
      const size = 2 * Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) + 1;
      capBody.matrix.makeBasis(u.multiplyScalar(size), v.multiplyScalar(size), nn).setPosition(at);
      capSel.matrix.copy(capBody.matrix);
    }
    setGeometry(qMesh, movingGeo); setGeometry(sel, movingGeo); setGeometry(selLines, movingLineGeo);
    setGeometry(xray, movingGeo); // (the teal is the moving surface alone: it shows when that surface is behind something)
    setGeometry(lines, lineGeo); setGeometry(xrayLines, movingLineGeo);
    if (t.base) {
      if (baseOf !== t.base) {
        dispose(baseGeo);
        baseOf = t.base;
        baseGeo = new THREE.BufferGeometry();
        baseGeo.setAttribute("position", new THREE.BufferAttribute(t.base.vertices, 3));
        baseGeo.setIndex(new THREE.BufferAttribute(t.base.triangles, 1));
      }
      setGeometry(aDepth, baseGeo!); setGeometry(aParity, baseGeo!);
    }
  }

  let armedNow = false;
  /** Draw what comes before the picture: for a cut, the four passes that make the stencil. Returns whether it did (the picture then must not clear). */
  function prepare(cam: THREE.Camera, on: boolean): void {
    armedNow = false;
    const t = on ? tool : null;
    for (const o of [solid, pocket, xray, lines, xrayLines, sel, selLines, capBack, capFront, capBody, capSel]) o.visible = false;
    lineMat.clippingPlanes = null;
    lineMat.color.setHex(settings.theme.bodyEdge); // (the theme may have changed since this was made)
    if (!t) return;
    sel.visible = true; selLines.visible = true;
    // the lit face of a pull drawn from the kernel's answers (`in_2554`): seen through the body, which is some way behind the arrow (a push takes the face under the old surface until the next answer), and only where it faces the eye
    const thr = !!t.through;
    if (selMat.depthTest === thr) { selMat.depthTest = !thr; selMat.side = thr ? S.FrontSide : S.DoubleSide; selMat.needsUpdate = true; } // (the lit face's outline is hidden by what is in front of it, as any line is: only the face itself shows through, `in_2565`)
    const b = body();
    const boolean = t.mode === "boolean";
    const xr = !seen && !thr && t.kind === "cut"; xray.visible = xr; xrayLines.visible = xr; // (the teal through what hides the moving face is for a cut, which goes into a body; a pull or an extrude tinted the body it overlapped, `in_2855`) // (teal only when none of the moving surface is seen)
    lines.visible = boolean;
    if (boolean && t.kind === "add") {
      solid.visible = true;
      solidMat.copy(b.material as THREE.MeshPhysicalMaterial ?? bodyLike); plain(solidMat, b.material); solidMat.side = S.FrontSide; solidMat.transparent = true; solidMat.opacity = 1; solidMat.polygonOffset = true; solidMat.polygonOffsetFactor = 1; solidMat.polygonOffsetUnits = 1; solidMat.clippingPlanes = null;
      if (t.clip) {
        solidMat.clippingPlanes = [clipPlane]; lineMat.clippingPlanes = [clipPlane];
        capMat.copy(b.material as THREE.MeshPhysicalMaterial ?? bodyLike); plain(capMat, b.material); capMat.side = S.DoubleSide; capMat.clippingPlanes = null; Object.assign(capMat, where);
        for (const o of [capBack, capFront, capBody, capSel]) o.visible = true;
      }
      return;
    }
    if (!boolean || t.kind !== "cut" || !t.base) return;
    // a cut: A - B in the stencil
    pocket.visible = true;
    pocketMat.copy(b.material as THREE.MeshPhysicalMaterial ?? bodyLike); plain(pocketMat, b.material);
    pocketMat.side = S.BackSide; pocketMat.clippingPlanes = null; Object.assign(pocketMat, only(3, 3));
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    const pass = (m: THREE.Mesh): void => { for (const o of [aDepth, bParity, bBackDepth, aParity]) o.visible = o === m; renderer.render(pre, cam); };
    pass(aDepth); // 1 A's nearest front face, depth only
    pass(bParity); // 2 stencil bit 1: the tool's surfaces nearer than it (odd: A's face is inside the tool)
    renderer.clearDepth();
    pass(bBackDepth); // 3 the tool's back faces, depth only
    pass(aParity); // 4 stencil bit 2: A's surfaces nearer than that (odd: the tool's back face is inside A)
    renderer.clearDepth();
    for (const o of [aDepth, bParity, bBackDepth, aParity]) o.visible = false;
    // the body is drawn where bit 1 is not set (not inside the tool), front faces only; the lines of the body with it
    const g = b.group;
    if (g) g.traverse((o) => {
      const mats = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        if (!saved.has(m)) saved.set(m, { side: m.side, write: m.stencilWrite, func: m.stencilFunc, ref: m.stencilRef, mask: m.stencilFuncMask, wmask: m.stencilWriteMask });
        if ((o as THREE.Mesh).isMesh) m.side = S.FrontSide;
        Object.assign(m, only(0, 1));
      }
    });
    armedNow = true;
  }
  /** After the picture is drawn: the body's materials as they were. */
  function finish(cam: THREE.Camera): void {
    if (tool && canQuery && tool.moving.length) {
      if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { seen = !!gl.getQueryParameter(query, gl.QUERY_RESULT); dropQuery(); }
      if (!query) {
        const ac = renderer.autoClear;
        renderer.autoClear = false;
        query = gl.createQuery();
        gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query!);
        qMesh.visible = true;
        renderer.render(qScene, cam);
        qMesh.visible = false;
        gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
        renderer.autoClear = ac;
      }
    }
    for (const [m, a] of saved) { m.side = a.side; m.stencilWrite = a.write; m.stencilFunc = a.func; m.stencilRef = a.ref; m.stencilFuncMask = a.mask; m.stencilWriteMask = a.wmask; }
    saved.clear();
    if (armedNow) renderer.autoClear = true;
    armedNow = false;
  }
  const clear = () => { set(null); dropQuery(); dispose(movingGeo); dispose(movingLineGeo); dispose(toolGeo); dispose(lineGeo); dispose(baseGeo); toolGeo = lineGeo = baseGeo = null; baseOf = null; };
  return { set, prepare, finish, clear, active: () => !!tool, through: () => !!tool?.through, group };
}
