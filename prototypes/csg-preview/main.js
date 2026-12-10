// THROWAWAY prototype (see README.md): is "the body plus the tool, combined every frame" fast and exact enough to be the drag preview?
// The base body is a fixed mesh (the kernel's picture before the step); the tool is the swept face, a fixed prism scaled by the dragged value.
import * as THREE from "three";
import { Brush, Evaluator, ADDITION, SUBTRACTION } from "three-bvh-csg";
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from "three-mesh-bvh";
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const q = new URLSearchParams(location.search);
const kase = q.get("case") ?? "pull";        // pull: add a prism to the top face; push: take the top face's prism out; pocket: a circle pushed into the top; through: the same, deep enough to break through
const seg = Number(q.get("seg") ?? 8);        // segments per side of the base block (triangles = 12 * seg^2 for the faces, more for the hole)
const view = q.get("view") ?? "top";
const frames = Number(q.get("frames") ?? 90);

const strip = (g) => { for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k); return g; };
const W = 30, D = 24, H = 20;
// base: a block with a round hole through it along z (so a face with a hole in it is in the test too)
const blockGeom = strip(new THREE.BoxGeometry(W, D, H, seg, seg, seg));
let base = new Brush(blockGeom);
base.position.set(0, 0, H / 2);
base.updateMatrixWorld();
const ev = new Evaluator(); ev.attributes = ["position", "normal"]; ev.useGroups = false;
const holeGeom = strip(new THREE.CylinderGeometry(4, 4, H + 2, Math.max(16, seg * 4), 1)); holeGeom.rotateX(Math.PI / 2);
const hole = new Brush(holeGeom); hole.position.set(-8, 0, H / 2); hole.updateMatrixWorld();
const t0 = performance.now();
const baseBody = ev.evaluate(base, hole, SUBTRACTION);
baseBody.updateMatrixWorld();
baseBody.geometry = strip(baseBody.geometry);
baseBody.geometry.applyMatrix4(baseBody.matrixWorld); // (the boolean answers in the first brush's own frame: put it in the world, or it is drawn ten below the tool)
baseBody.position.set(0, 0, 0); baseBody.quaternion.identity(); baseBody.scale.set(1, 1, 1); baseBody.updateMatrixWorld();
baseBody.prepareGeometry();
const baseTris = baseBody.geometry.index ? baseBody.geometry.index.count / 3 : baseBody.geometry.attributes.position.count / 3;
const baseMs = performance.now() - t0;

// the tool: the face's outline extruded by 1 along +z, placed on the top face (z = H); its length is set by scaling (the geometry, and so its BVH, is made once)
const footprint = kase === "pull" || kase === "push" ? new THREE.BoxGeometry(W, D, 1) : new THREE.CylinderGeometry(5, 5, 1, 48).rotateX(Math.PI / 2);
strip(footprint); footprint.translate(0, 0, 0.5);
const tool = new Brush(footprint);
tool.position.set(kase === "pocket" || kase === "through" ? 6 : 0, 0, H);
tool.prepareGeometry();

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe8eaed);
scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(30, -40, 60); scene.add(sun);
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 1000);
if (view === "under") cam.position.set(50, -60, -45); else cam.position.set(55, -65, 55);
cam.up.set(0, 0, 1); cam.lookAt(0, 0, H / 2);

const bodyMat = new THREE.MeshStandardMaterial({ color: 0xb9bfc7, roughness: 0.7, metalness: 0.05 });
const resultMesh = new THREE.Mesh(new THREE.BufferGeometry(), bodyMat);
scene.add(resultMesh);
// the part of the tool behind the body: drawn only where something is in front of it (depth test reversed): the blue ghost, with no test for "hidden" at all
const xrayMat = new THREE.MeshBasicMaterial({ color: 0x1e88ff, transparent: true, opacity: 0.35, depthFunc: THREE.GreaterDepth, depthWrite: false, side: THREE.DoubleSide });
const toolMat = bodyMat.clone(); toolMat.transparent = true; toolMat.opacity = 1; // (drawn after the blue, so the blue stays only where the base is in front of the tool, and not behind the tool's own near faces)
const toolSolid = new THREE.Mesh(footprint, toolMat); toolSolid.renderOrder = 3; toolSolid.visible = false; scene.add(toolSolid); // (a pull: the tool is body, drawn beside the base: the depth buffer makes the union, no boolean is made)
const xray = new THREE.Mesh(footprint, xrayMat); xray.renderOrder = 2; scene.add(xray);
const xrayEdges = new THREE.LineSegments(new THREE.EdgesGeometry(footprint, 25), new THREE.LineBasicMaterial({ color: 0x1e88ff, depthFunc: THREE.GreaterDepth, depthWrite: false })); xrayEdges.renderOrder = 2; scene.add(xrayEdges);

const times = [], renderTimes = [];
let result = null;
function frame(k) {
  // the dragged value: out and back
  const u = Math.sin((k / frames) * Math.PI * 2);
  let value;
  if (kase === "pull") value = 12 * Math.abs(u) + 0.5;
  else if (kase === "push") value = -(H - 1) * Math.abs(u) - 0.5;
  else if (kase === "pocket") value = -(H - 4) * Math.abs(u) - 0.5;
  else value = -(H + 6) * Math.abs(u) - 0.5; // through: goes past the bottom
  const len = Math.abs(value);
  // pull: the prism stands on the face and points out; push: its far end is the face and it points in
  // a pushed face's tool has its sides on the body's walls and its top on the face: a boolean of faces that lie on each other is very slow. The tool is made a hair bigger there (outward in the face's plane, and past the face), where there is nothing to cut but air, so the answer is the same
  const E = Number(q.get("eps") ?? 0.03);
  const grow = kase === "push" ? 1 + (2 * E) / W : 1, growY = kase === "push" ? 1 + (2 * E) / D : 1;
  tool.scale.set(grow, growY, len + (value > 0 ? 0 : E));
  tool.position.z = value > 0 ? H : H - len;
  tool.updateMatrixWorld();
  const t = performance.now();
  if (value > 0) {
    // adding material: the base as it is and the tool as it is; nothing to compute (a union with faces that lie on each other is the slow, fragile case for a boolean, and it is not needed to draw)
    resultMesh.geometry = baseBody.geometry;
    toolSolid.visible = true; toolSolid.scale.copy(tool.scale); toolSolid.position.copy(tool.position); toolSolid.updateMatrixWorld();
    result = baseBody;
  } else {
    toolSolid.visible = false;
    result = ev.evaluate(baseBody, tool, SUBTRACTION, result && result !== baseBody ? result : undefined);
    resultMesh.geometry = result.geometry;
  }
  times.push(performance.now() - t);
  xray.scale.copy(tool.scale); xray.position.copy(tool.position); xray.updateMatrixWorld();
  xrayEdges.scale.copy(tool.scale); xrayEdges.position.copy(tool.position); xrayEdges.updateMatrixWorld();
  const r = performance.now(); renderer.render(scene, cam); renderTimes.push(performance.now() - r);
}
let k = 0;
function loop() {
  frame(k++);
  document.getElementById("t").textContent = `${kase} seg=${seg} base ${baseTris} tris  csg ${times.at(-1).toFixed(1)} ms  frame ${k}/${frames}`;
  if (k < frames) requestAnimationFrame(loop);
  else {
    // leave the picture at the deepest/most visible value for the screenshot
    const s = [...times].sort((a, b) => a - b);
    window.__done = { kase, seg, baseTris, baseBuildMs: baseMs, frames, csgMs: { avg: times.reduce((a, b) => a + b) / times.length, p50: s[Math.floor(s.length / 2)], p95: s[Math.floor(s.length * 0.95)], max: s.at(-1) }, renderMs: renderTimes.reduce((a, b) => a + b) / renderTimes.length, resultTris: result.geometry.index ? result.geometry.index.count / 3 : result.geometry.attributes.position.count / 3 };
  }
}
// stop at a chosen frame for the picture: ?stop=NN draws that frame and holds
if (q.get("stop")) { frame(Number(q.get("stop"))); window.__done = { still: true }; } else requestAnimationFrame(loop);
