// measurement for dec_render_ladder, Phase A step 1 (not a test, not a check): what does it cost to draw N triangles (lit, and see-through) against N segments of plain lines and of fat lines (Line2), and what does the first upload cost?
// The machine here has no GPU: the page is drawn by software (SwiftShader), so the numbers are CPU rasteriser numbers. Read the RATIOS, not the milliseconds.
//   node --experimental-strip-types dev/measure/render-cost.ts
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = new URL("../../", import.meta.url).pathname;
const page_html = `<!doctype html><meta charset=utf-8><body style="margin:0"><canvas id=c width=1100 height=720></canvas>
<script type=importmap>{"imports":{"three":"/n/three/build/three.module.js","three/addons/":"/n/three/examples/jsm/"}}</script>
<script type=module>
import * as T from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
const canvas = document.getElementById("c");
const r = new T.WebGLRenderer({ canvas, antialias: false });
r.setSize(1100, 720, false);
const gl = r.getContext();
const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1100 / 720, 0.1, 1000);
cam.position.set(0, 0, 3); scene.add(new T.DirectionalLight(0xffffff, 2), new T.AmbientLight(0xffffff, 0.5));
const px = new Uint8Array(4);
const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
/** a sphere-like mesh of about n triangles (a body of a width of ~1.6 on the screen) */
function tris(n) { const k = Math.max(3, Math.round(Math.sqrt(n / 2))); const g = new T.SphereGeometry(1, k * 2, k); return g; }
function lineSegs(n) { const g = tris(n * 1.0); const e = new T.WireframeGeometry(g); return e; }
async function time(make, label, n) {
  const obj = make(); const g = obj.geometry;
  const count = obj.isMesh ? (g.index ? g.index.count : g.attributes.position.count) / 3 : (g.attributes.instanceStart ? g.attributes.instanceStart.count : g.attributes.position.count / 2);
  scene.add(obj);
  const t0 = performance.now(); r.render(scene, cam); sync(); const first = performance.now() - t0;
  const N = 6; const t1 = performance.now(); for (let i = 0; i < N; i++) { obj.rotation.y += 0.01; r.render(scene, cam); sync(); }
  const per = (performance.now() - t1) / N; scene.remove(obj); g.dispose(); obj.material.dispose?.();
  return { label, n: Math.round(count), first: +first.toFixed(1), frame: +per.toFixed(1) };
}
const lineGeo = (n) => new T.WireframeGeometry(tris(n));
const out = [];
for (const n of [10000, 100000]) {
  const gm = tris(n), lg = lineGeo(n), fat = new LineSegmentsGeometry().fromWireframeGeometry(lg);
  const fm = new LineMaterial({ color: 0x222222, linewidth: 2 }); fm.resolution.set(1100, 720);
  out.push(await time(() => new T.Mesh(gm.clone(), new T.MeshStandardMaterial({ color: 0x888888 })), "solid lit (triangles)", n));
  out.push(await time(() => new T.Mesh(gm.clone(), new T.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.14, depthWrite: false })), "see-through (triangles)", n));
  out.push(await time(() => new T.LineSegments(lg.clone(), new T.LineBasicMaterial({ color: 0x222222 })), "plain lines (segments)", n));
  out.push(await time(() => new LineSegments2(fat.clone(), fm), "fat lines (segments)", n));
}
// overdraw: 20 spheres drawn on top of each other (a stack of bodies in view), 5000 triangles each
{
  const mk = (mat) => () => { const grp = new T.Group(); for (let i = 0; i < 20; i++) { const m = new T.Mesh(tris(5000), mat); m.position.z = -i * 0.05; grp.add(m); } grp.geometry = { attributes: { position: { count: 3 * 5000 * 20 } }, dispose() {} }; grp.isMesh = true; grp.material = { dispose() {} }; return grp; };
  out.push(await time(mk(new T.MeshStandardMaterial({ color: 0x888888 })), "20 stacked, solid lit", 100000));
  out.push(await time(mk(new T.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.14, depthWrite: false })), "20 stacked, see-through", 100000));
}
window.__out = out;
</script>`;
const srv = createServer((q, s) => {
  if (q.url === "/") { s.setHeader("content-type", "text/html"); s.end(page_html); return; }
  if (q.url!.startsWith("/n/")) { try { const f = root + "node_modules/" + q.url!.slice(3); s.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : "application/octet-stream"); s.end(readFileSync(f)); } catch { s.statusCode = 404; s.end(); } return; }
  s.statusCode = 404; s.end();
}).listen(5290);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const p = await b.newPage(); p.on("pageerror", (e: any) => console.log("page error", e.message));
await p.goto("http://localhost:5290/", { waitUntil: "commit" });
await p.waitForFunction(() => (window as any).__out, null, { timeout: 280000 });
const out = await p.evaluate(() => (window as any).__out);
console.log("kind | n | first frame ms (build+upload) | frame ms");
for (const o of out) console.log(`${o.label} | ${o.n} | ${o.first} | ${o.frame}`);
await b.close(); srv.close();
