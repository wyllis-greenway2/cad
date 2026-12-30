// The page: the model in a view, the brush under the pointer.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { readStl, writeStl, normals, dab } from "./mesh.js";
import { NAMES } from "./fit.js";
import { ridge } from "./ridge.js";
import { pass } from "./form.js";
import { adaptive } from "./adaptive.js";
import { tension } from "./tension.js";
import { polish } from "./polish.js";
import { rebuild } from "./join.js";
import { remesh } from "./remesh.js";
import { magic } from "./magic.js";

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 1, 10000);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x303040, 1.6), camera);
const lamp = new THREE.DirectionalLight(0xffffff, 1.4);
lamp.position.set(-1, 1, 1);
camera.add(lamp);
const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0x18b8a8, side: THREE.DoubleSide, depthTest: false }));
ring.visible = false;
scene.add(ring);

let mesh = null, original = null, shown = null, facing = null, stroke = null;
const undone = [], material = new THREE.MeshStandardMaterial({ color: 0x9fb4c8, roughness: 0.45, metalness: 0.1 });
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener("resize", resize);
resize();

// all of the mesh as it is, to go back to or to look at
const whole = () => ({ points: [...mesh.points], tris: mesh.tris, next: mesh.next });
function fitGeometry(points, tris) {
  if (shown.geometry.getAttribute("position").count === points.length && shown.geometry.index.array === tris) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * points.length), 3));
  g.setIndex(new THREE.BufferAttribute(tris, 1));
  shown.geometry.dispose();
  shown.geometry = g;
}
function draw(points, tris = mesh.tris) {
  fitGeometry(points, tris);
  const at = shown.geometry.getAttribute("position");
  points.forEach((p, i) => at.setXYZ(i, p[0], p[1], p[2]));
  at.needsUpdate = true;
  shown.geometry.computeVertexNormals();
  shown.geometry.computeBoundingSphere();
  shown.geometry.computeBoundingBox();
}

$("open").addEventListener("change", async () => {
  const file = $("open").files[0];
  if (!file) return;
  try { mesh = readStl(await file.arrayBuffer()); } catch (e) { $("say").textContent = `Could not read it: ${e.message}`; return; }
  original = whole();
  undone.length = 0;
  if (shown) { scene.remove(shown); shown.geometry.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * mesh.points.length), 3));
  g.setIndex(new THREE.BufferAttribute(mesh.tris, 1));
  shown = new THREE.Mesh(g, material);
  if ($("zebra")?.checked) queueMicrotask(() => $("zebra").dispatchEvent(new Event("change")));
  scene.add(shown);
  draw(mesh.points);
  const { center, radius } = g.boundingSphere;
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(radius * 2.5, -radius * 3, radius * 2));
  controls.update();
  $("say").textContent = `${(mesh.tris.length / 3).toLocaleString()} triangles`;
});

const ray = new THREE.Raycaster();
function under(e) {
  if (!shown) return null;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  return ray.intersectObject(shown)[0] ?? null;
}
function place(hit) {
  ring.visible = !!hit;
  if (!hit) return;
  ring.position.copy(hit.point);
  ring.scale.setScalar(Number($("size").value));
  ring.lookAt(hit.point.clone().add(hit.face.normal));
}
// the drag of the ridge mode, drawn as it goes and worked when it ends
const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffc040, depthTest: false }));
trail.frustumCulled = false;
scene.add(trail);
const ridging = () => $("want").value === "ridge";
function follow(hit) {
  const last = stroke.path.at(-1);
  if (!last || hit.point.distanceTo(last) > 0.5) stroke.path.push(hit.point.clone());
  trail.geometry.dispose();
  trail.geometry = new THREE.BufferGeometry().setFromPoints(stroke.path);
}
function workRidge() {
  const done = ridge(mesh, facing, stroke.path.map((p) => p.toArray()), { radius: Number($("size").value), strength: Number($("strength").value), round: Number($("round").value) });
  if (done.why) { $("say").textContent = done.why; return; }
  for (const [i, from] of done.moved) stroke.before.set(i, from);
  draw(mesh.points);
  $("say").textContent = `${done.convex ? "ridge" : "groove"}; points moved up to ${done.most.toFixed(1)} mm`;
}
// Smooth form under the brush: the patch each point looks at is half the brush, between 3 and 8 mm
const reachOf = () => Math.max(3, Math.min(8, Number($("size").value) / 2));
function form(hit) {
  const centre = hit.point.toArray(), radius = Number($("size").value), far = (v) => Math.hypot(...mesh.points[v].map((x, i) => x - centre[i])) / radius;
  const verts = [...mesh.points.keys()].filter((v) => far(v) < 1);
  const done = pass(mesh, { reach: reachOf(), strength: Number($("strength").value), verts, share: (v) => Math.min(1, Math.max(0, (1 - far(v)) * 2)) });
  stroke.last = hit.point.clone();
  for (const [i, from] of done.moved) if (!stroke.before.has(i)) stroke.before.set(i, from);
  draw(mesh.points);
  $("say").textContent = `smooth form; moved up to ${done.most.toFixed(2)} mm`;
}
$("whole").addEventListener("click", () => {
  if (!mesh) return;
  $("say").textContent = "smoothing the whole model...";
  setTimeout(() => {
    const done = pass(mesh, { reach: 5, strength: Number($("strength").value) });
    undone.push(new Map(done.moved));
    draw(mesh.points);
    $("say").textContent = `one pass; moved up to ${done.most.toFixed(2)} mm. Press again for smoother.`;
  }, 30);
});
$("keep").addEventListener("input", () => { $("keepSays").textContent = `${$("keep").value} mm`; });
$("adaptive").addEventListener("click", () => {
  if (!mesh) return;
  $("say").textContent = "smoothing, this takes a while...";
  setTimeout(() => {
    const done = adaptive(mesh, { keep: Number($("keep").value) });
    undone.push(new Map(done.moved));
    draw(mesh.points);
    $("say").textContent = "adaptive smooth done";
  }, 30);
});
// Surface tension under the brush: the longer it is held over a place, the further it flows
function flow(hit) {
  const centre = hit.point.toArray(), radius = Number($("size").value), strength = Number($("strength").value);
  const done = tension(mesh, { rounds: 4, spread: 4, weight: (v) => strength * Math.min(1, Math.max(0, (1 - Math.hypot(...mesh.points[v].map((x, i) => x - centre[i])) / radius) * 2)) });
  stroke.last = hit.point.clone();
  for (const [i, from] of done.moved) if (!stroke.before.has(i)) stroke.before.set(i, from);
  draw(mesh.points);
  $("say").textContent = `surface tension; moved up to ${done.most.toFixed(2)} mm`;
}
// Polish under the brush
function shine(hit) {
  const centre = hit.point.toArray(), radius = Number($("size").value), strength = Number($("strength").value);
  const done = polish(mesh, { wave: Number($("wave").value), rounds: 1, weight: (v) => strength * Math.min(1, Math.max(0, (1 - Math.hypot(...mesh.points[v].map((x, i) => x - centre[i])) / radius) * 2)) });
  stroke.last = hit.point.clone();
  for (const [i, from] of done.moved) if (!stroke.before.has(i)) stroke.before.set(i, from);
  draw(mesh.points);
  $("say").textContent = `polish; moved up to ${done.most.toFixed(2)} mm`;
}
$("wave").addEventListener("input", () => { $("waveSays").textContent = `${$("wave").value} mm`; });
$("polishAll").addEventListener("click", () => {
  if (!mesh) return;
  $("say").textContent = "polishing...";
  setTimeout(() => {
    const done = polish(mesh, { wave: Number($("wave").value) });
    undone.push(new Map(done.moved));
    draw(mesh.points);
    $("say").textContent = `polished; moved up to ${done.most.toFixed(2)} mm`;
  }, 30);
});
$("magic").addEventListener("click", () => {
  if (!mesh) return;
  $("say").textContent = "working, this takes a while...";
  setTimeout(() => {
    const was = whole();
    magic(mesh, { clean: Number($("clean").value) });
    undone.push({ whole: was });
    draw(mesh.points);
    $("say").textContent = "done; Undo puts it back";
  }, 30);
});
// zebra stripes: the reflection of lamps standing in a ring round the eye
const stripes = new THREE.ShaderMaterial({
  vertexShader: "varying vec3 n; varying vec3 p; void main() { vec4 q = modelViewMatrix * vec4(position, 1.0); p = q.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * q; }",
  fragmentShader: "varying vec3 n; varying vec3 p; void main() { vec3 r = reflect(normalize(p), normalize(n)); float s = sin(atan(r.x, r.z) * 14.0); gl_FragColor = vec4(vec3(0.1 + 0.85 * smoothstep(-0.2, 0.2, s)), 1.0); }",
});
$("zebra").addEventListener("change", () => { if (shown) shown.material = $("zebra").checked ? stripes : material; });
// Rebuild: the drag paints an area (the line shows where), and letting go grows it again from what is round it
const rebuilding = () => $("want").value === "join";
function paint(hit) {
  const centre = hit.point.toArray(), radius = Number($("size").value);
  mesh.points.forEach((p, v) => { if (Math.hypot(...p.map((x, i) => x - centre[i])) < radius) stroke.painted.add(v); });
  follow(hit);
}
function workRebuild() {
  $("say").textContent = "rebuilding...";
  const was = whole(), done = rebuild(mesh, remesh(mesh, [...stroke.painted]), { order: 2 }); // (even triangles first, then the shape)
  undone.push({ whole: was });
  draw(mesh.points);
  $("say").textContent = done.moved.length ? `rebuilt; points moved up to ${done.most.toFixed(1)} mm` : "Paint a smaller area: something round it has to stay.";
}
const brushes = () => ({ form, tension: flow, polish: shine, join: paint })[$("want").value] ?? touch;
function touch(hit) {
  const centre = hit.point.toArray();
  const seed = [hit.face.a, hit.face.b, hit.face.c].sort((a, b) => Math.hypot(...mesh.points[a].map((x, i) => x - centre[i])) - Math.hypot(...mesh.points[b].map((x, i) => x - centre[i])))[0];
  const done = dab(mesh, facing, seed, centre, { radius: Number($("size").value), strength: Number($("strength").value), want: $("want").value, held: $("hold").checked ? stroke.held : null });
  stroke.last = hit.point.clone();
  if (!done) { $("say").textContent = "Too few points here: make the brush larger."; return; }
  stroke.held ??= done.shape;
  for (const [i, from] of done.moved) if (!stroke.before.has(i)) stroke.before.set(i, from);
  draw(mesh.points);
  const r = done.shape.radius ? `, radius ${done.shape.radius.toFixed(1)}` : "";
  $("say").textContent = `${NAMES[done.shape.kind]}${r}; ${done.shape.off.toFixed(2)} mm off before`;
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  const hit = e.button === 0 && e.isPrimary ? under(e) : null;
  controls.enabled = !hit; // (a press beside the model turns the view)
  if (!hit) return;
  renderer.domElement.setPointerCapture(e.pointerId);
  facing = normals(mesh);
  stroke = { before: new Map(), held: null, last: null, path: [], painted: new Set() };
  place(hit);
  if (ridging()) follow(hit); else brushes()(hit);
}, { capture: true });
renderer.domElement.addEventListener("pointermove", (e) => {
  const hit = under(e);
  place(hit);
  if (stroke && hit && ridging()) follow(hit);
  else if (stroke && hit && rebuilding()) paint(hit);
  else if (stroke && hit && (!stroke.last || hit.point.distanceTo(stroke.last) > Number($("size").value) * 0.25)) brushes()(hit);
});
const lift = () => { if (stroke?.path.length && ridging()) workRidge(); else if (stroke?.painted.size && rebuilding()) workRebuild(); trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry(); if (stroke?.before.size) undone.push(stroke.before); stroke = null; controls.enabled = true; };
renderer.domElement.addEventListener("pointerup", lift);
renderer.domElement.addEventListener("pointercancel", lift);

$("size").addEventListener("input", () => { $("sizeSays").textContent = `${$("size").value} mm`; });
$("size").dispatchEvent(new Event("input"));
$("round").addEventListener("input", () => { $("roundSays").textContent = Number($("round").value) ? `${$("round").value} mm` : "crisp"; });
$("undo").addEventListener("click", () => {
  const before = undone.pop();
  if (!before) return;
  if (before.whole) Object.assign(mesh, before.whole, { triangles: new Map(), around: undefined });
  else for (const [i, p] of before) mesh.points[i] = p;
  draw(mesh.points);
});
$("compare").addEventListener("pointerdown", () => { if (shown) draw(original.points, original.tris); });
for (const t of ["pointerup", "pointerleave", "pointercancel"]) $("compare").addEventListener(t, () => { if (shown) draw(mesh.points); });
$("save").addEventListener("click", () => {
  if (!mesh) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([writeStl(mesh)], { type: "model/stl" }));
  a.download = "fitted.stl";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
