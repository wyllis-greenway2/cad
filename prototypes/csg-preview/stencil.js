// THROWAWAY prototype (see README.md): the push as A - B on the graphics card, with a stencil parity count, no triangle is cut.
// A = the base body (a closed mesh), B = the tool (a closed prism). For a pixel: A's nearest front face is drawn unless it is inside B; where it is inside B, B's back face is drawn instead if it is inside A.
// "inside" is the parity of the other body's surfaces that lie nearer along the ray (the stencil is flipped by each one).
import * as THREE from "three";
import { Brush, Evaluator, SUBTRACTION } from "three-bvh-csg";

const q = new URLSearchParams(location.search);
const kase = q.get("case") ?? "push";   // push | pocket | through
const seg = Number(q.get("seg") ?? 8);
const view = q.get("view") ?? "top";
const frames = Number(q.get("frames") ?? 60);
const E = Number(q.get("eps") ?? 0.03);

const strip = (g) => { for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k); return g; };
const W = 30, D = 24, H = 20;
const ev = new Evaluator(); ev.attributes = ["position", "normal"]; ev.useGroups = false;
const block = new Brush(strip(new THREE.BoxGeometry(W, D, H, seg, seg, seg))); block.position.set(0, 0, H / 2); block.updateMatrixWorld();
const holeG = strip(new THREE.CylinderGeometry(4, 4, H + 2, Math.max(16, seg * 4), 1)); holeG.rotateX(Math.PI / 2);
const hole = new Brush(holeG); hole.position.set(-8, 0, H / 2); hole.updateMatrixWorld();
const baseGeom = strip(ev.evaluate(block, hole, SUBTRACTION).geometry); baseGeom.translate(0, 0, H / 2); // (the boolean answers in the block's own frame, whose middle is at z = H/2)
baseGeom.computeBoundingBox(); window.__bb = baseGeom.boundingBox;
const baseTris = baseGeom.index ? baseGeom.index.count / 3 : baseGeom.attributes.position.count / 3;

const toolGeom = strip(kase === "push" ? new THREE.BoxGeometry(W, D, 1) : new THREE.CylinderGeometry(5, 5, 1, 48).rotateX(Math.PI / 2));
toolGeom.translate(0, 0, 0.5);

const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.autoClear = false; renderer.setClearColor(0xe8eaed);
document.body.appendChild(renderer.domElement);
const gl = renderer.getContext();
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(30, -40, 60); scene.add(sun);
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 10, 400);
if (view === "under") cam.position.set(50, -60, -45); else cam.position.set(55, -65, 55);
cam.up.set(0, 0, 1); cam.lookAt(0, 0, H / 2);

const bodyMat = new THREE.MeshStandardMaterial({ color: 0xb9bfc7, roughness: 0.7, metalness: 0.05 });
const mk = (geom, props) => { const m = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ colorWrite: false, ...props })); m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
const S = THREE;
const flip = (bit) => ({ stencilWrite: true, stencilFunc: S.AlwaysStencilFunc, stencilRef: 0, stencilFuncMask: 0xff, stencilWriteMask: bit, stencilFail: S.KeepStencilOp, stencilZFail: S.KeepStencilOp, stencilZPass: S.InvertStencilOp });
const only = (ref, mask) => ({ stencilWrite: true, stencilFunc: S.EqualStencilFunc, stencilRef: ref, stencilFuncMask: mask, stencilWriteMask: 0, stencilFail: S.KeepStencilOp, stencilZFail: S.KeepStencilOp, stencilZPass: S.KeepStencilOp });
const aDepth = mk(baseGeom, { side: S.FrontSide, depthWrite: true });
const bParity = mk(toolGeom, { side: S.DoubleSide, depthWrite: false, ...flip(1) });         // B's surfaces nearer than A's front face: odd = A's front face is inside B
const bBackDepth = mk(toolGeom, { side: S.BackSide, depthWrite: true });
const aParity = mk(baseGeom, { side: S.DoubleSide, depthWrite: false, ...flip(2) });         // A's surfaces nearer than B's back face: odd = B's back face is inside A
const aColor = new THREE.Mesh(baseGeom, bodyMat); aColor.frustumCulled = false; aColor.visible = false; scene.add(aColor);
Object.assign(aColor.material, { side: S.FrontSide, ...only(0, 1) });
const bColorMat = bodyMat.clone(); Object.assign(bColorMat, { side: S.BackSide, ...only(3, 3) });
const bColor = new THREE.Mesh(toolGeom, bColorMat); bColor.frustumCulled = false; bColor.visible = false; scene.add(bColor);
const xrayMat = new THREE.MeshBasicMaterial({ color: 0x1e88ff, transparent: true, opacity: 0.35, depthFunc: S.GreaterDepth, depthWrite: false, side: S.DoubleSide });
const xray = new THREE.Mesh(toolGeom, xrayMat); xray.renderOrder = 2; xray.visible = false; xray.frustumCulled = false; scene.add(xray);
const xrayEdges = new THREE.LineSegments(new THREE.EdgesGeometry(toolGeom, 25), new THREE.LineBasicMaterial({ color: 0x1e88ff, depthFunc: S.GreaterDepth, depthWrite: false })); xrayEdges.visible = false; xrayEdges.frustumCulled = false; scene.add(xrayEdges);

const all = [aDepth, bParity, bBackDepth, aParity, aColor, bColor, xray, xrayEdges];
const pass = (list) => { for (const m of all) m.visible = list.includes(m); renderer.render(scene, cam); };
const tools = [bParity, bBackDepth, bColor, xray, xrayEdges];
function drawFrame(value) {
  window.__dbg = { value, frames, kase };
  const len = Math.abs(value);
  const grow = kase === "push" ? 1 + (2 * E) / W : 1, growY = kase === "push" ? 1 + (2 * E) / D : 1;
  for (const m of tools) { m.scale.set(grow, growY, len + E); m.position.set(kase === "push" ? 0 : 6, 0, H - len); m.updateMatrixWorld(); }
  renderer.clear(true, true, true);
  if (q.get("plain")) { aColor.material.stencilWrite = false; pass([aColor]); return; } // (the cost of drawing the body once, for comparison)
  if (q.get("dbg") && q.get("dbg") !== "m1") { // (a pass on its own, with the stencil test off)
    const m = { a: aColor, b: bColor }[q.get("dbg")]; m.material.stencilWrite = false; renderer.clearDepth(); pass([m]); return;
  }
  if (q.get("dbg") === "m1") { pass([aDepth]); pass([bParity]); renderer.clearDepth(); aColor.material.stencilRef = 1; pass([aColor]); return; }
  pass([aDepth]);                 // 1 A's nearest front face, depth only
  pass([bParity]);                // 2 stencil bit 1: B's surfaces nearer than that
  renderer.clearDepth();
  pass([bBackDepth]);             // 3 B's back faces, depth only
  pass([aParity]);                // 4 stencil bit 2: A's surfaces nearer than B's back face
  renderer.clearDepth();
  pass([aColor]);                 // 5 A's front faces, where not inside B
  pass([bColor]);                 // 6 B's back faces (the pocket), where A's face was inside B and B's back face is inside A
  gl.disable(gl.STENCIL_TEST);
  pass([xray, xrayEdges]);        // 7 the tool where something is in front of it
}
const times = [];
const valueAt = (k) => { const u = Math.abs(Math.sin((k / frames) * Math.PI * 2)); return kase === "push" ? -(H - 1) * u - 0.5 : kase === "pocket" ? -(H - 4) * u - 0.5 : -(H + 6) * u - 0.5; };
let k = 0;
function loop() {
  const t = performance.now();
  drawFrame(valueAt(k)); gl.finish();
  times.push(performance.now() - t);
  k++;
  document.getElementById("t").textContent = `stencil ${kase} seg=${seg} ${baseTris} tris  ${times.at(-1).toFixed(1)} ms  ${k}/${frames}`;
  if (k < frames) requestAnimationFrame(loop);
  else { const s = [...times].sort((a, b) => a - b); window.__done = { kase, seg, baseTris, frames, drawMs: { avg: times.reduce((a, b) => a + b) / times.length, p50: s[Math.floor(s.length / 2)], max: s.at(-1) } }; }
}
if (q.get("stop")) { drawFrame(valueAt(Number(q.get("stop")))); gl.finish(); window.__done = { still: true }; } else requestAnimationFrame(loop);
