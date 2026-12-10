// The press-time region, sliced and capped on the graphics card (pull only: the tool and the body are two depth-tested draws, so the stencil is free for the cap).
// ?h=10.9 sets the pull, ?frames=N times N frames while the pull sweeps 0..H, ?ex=1 shows the kernel's real result instead (to compare pictures).
import * as THREE from "three";
const q = new URLSearchParams(location.search);
const D = await (await fetch("./region.json")).json();
const geo = (m) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(m.v, 3)); g.setIndex(m.i); g.computeVertexNormals(); return g; };
const cv = document.getElementById("c"); const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, stencil: true, preserveDrawingBuffer: true }); r.localClippingEnabled = true; r.setPixelRatio(1);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1c1f24);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1)); const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(1, -2, 3); scene.add(dl);
const n = new THREE.Vector3(...D.n), c = new THREE.Vector3(...D.c);
const body = new THREE.Mesh(geo(D.before), new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.6, metalness: 0.1 })); scene.add(body);
const exact = new THREE.Mesh(geo(D.exact), new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.6, metalness: 0.1 })); exact.visible = false; scene.add(exact);
// the clip keeps what is at most h along the normal from the face's plane
const plane = new THREE.Plane(n.clone().negate(), n.dot(c));
const teal = (extra) => new THREE.MeshStandardMaterial({ color: 0x20b2a0, roughness: 0.5, clippingPlanes: [plane], ...extra });
const rg = geo(D.region);
// side walls of the region (clipped) ...
const walls = new THREE.Mesh(rg, teal({ side: THREE.DoubleSide })); walls.renderOrder = 1; scene.add(walls);
// ... and the cap: back faces count up, front faces count down (clipped), then a quad on the clip plane is drawn where the count is not zero
const stencilMat = (face, op) => new THREE.MeshBasicMaterial({ side: face, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: [plane], stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
const back = new THREE.Mesh(rg, stencilMat(THREE.BackSide, THREE.IncrementWrapStencilOp)), front = new THREE.Mesh(rg, stencilMat(THREE.FrontSide, THREE.DecrementWrapStencilOp)); back.renderOrder = 2; front.renderOrder = 2; scene.add(back, front);
const cap = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x20b2a0, roughness: 0.5, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp }));
cap.renderOrder = 3; cap.onAfterRender = (rr) => rr.clearStencil(); scene.add(cap);
const bb = new THREE.Box3().setFromBufferAttribute(body.geometry.attributes.position), mid = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3()).length();
const cam = new THREE.PerspectiveCamera(35, 1, 1, 2000); const eye = mid.clone().add(new THREE.Vector3(size * 0.8, -size * 1.1, size * 0.7)); cam.position.copy(eye); cam.up.set(0, 0, 1); cam.lookAt(mid);
const fit = () => { r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; fit(); addEventListener("resize", fit);
const hs = document.getElementById("h"), hv = document.getElementById("hv"), ex = document.getElementById("ex"), st = document.getElementById("st");
const draw = (h) => {
  plane.constant = n.dot(c) + h; cap.position.copy(c).addScaledVector(n, h); cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  const e = ex.checked; exact.visible = e; body.visible = !e; for (const m of [walls, back, front, cap]) m.visible = !e && h > 1e-6;
  hv.textContent = h.toFixed(2); r.render(scene, cam);
};
hs.max = D.H; hs.oninput = () => draw(Number(hs.value)); ex.onchange = () => draw(Number(hs.value));
const h0 = Number(q.get("h") ?? D.dist); hs.value = h0; ex.checked = q.get("ex") === "1"; draw(h0);
st.textContent = `region ${D.region.i.length / 3} tris, kernel: region ${D.ms.region.toFixed(0)} ms at press (real pull ${D.ms.exact.toFixed(0)} ms)`;
const frames = Number(q.get("frames") ?? 0);
if (frames) { draw(0.5); const t0 = performance.now(); for (let k = 0; k < frames; k++) { draw(0.5 + (D.H - 0.5) * k / frames); r.getContext().finish(); } const ms = (performance.now() - t0) / frames; document.title = "frames " + ms.toFixed(2); st.textContent += ` | ${ms.toFixed(2)} ms a frame over ${frames} (software renderer)`; draw(h0); }
window.__done = true;
