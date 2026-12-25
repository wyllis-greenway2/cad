// A small renderer, so the cases can be looked at: flat shading, one view, the colour telling which face a triangle came from.
import { createRequire } from "node:module";
import { NAMES } from "./model.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");

export async function picture(shots, path, { centre = [30, 15, 20], scale = 8.4 } = {}) {
  const data = shots.map(([name, mesh]) => {
    const m = mesh.getMesh(), np = m.numProp, tris = [];
    for (let t = 0; t < m.triVerts.length / 3; t++) {
      const p = [];
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) p.push(m.vertProperties[m.triVerts[t * 3 + k] * np + a]);
      tris.push([NAMES[m.faceID[t]], ...p]);
    }
    return { name, tris };
  });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 2 });
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(3,400px);font:14px sans-serif;background:#fff}figure{margin:0}figcaption{text-align:center;height:20px}</style><body></body>`);
  await page.evaluate(({ data, centre, scale }) => {
    const W = 800, H = 620, S = scale;
    const colour = { carving: [40, 150, 140], hole: [220, 150, 40], fillet: [120, 140, 200] };
    // the view: from the front, a little right of it and above
    const norm = (v) => v.map((x) => x / Math.hypot(...v));
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const eye = norm([0.55, -1, 0.7]), right = norm(cross([0, 0, 1], eye)), up = cross(eye, right), light = norm([0.1, -0.6, 0.75]);
    for (const { name, tris } of data) {
      const fig = document.body.appendChild(document.createElement("figure"));
      fig.appendChild(document.createElement("figcaption")).textContent = name;
      const c = fig.appendChild(document.createElement("canvas"));
      c.width = W; c.height = H; c.style.width = "400px"; c.style.height = "310px";
      const ctx = c.getContext("2d"), img = ctx.createImageData(W, H), depth = new Float64Array(W * H).fill(-Infinity);
      for (const [face, ...p] of tris) {
        const v = [0, 3, 6].map((i) => [p[i] - centre[0], p[i + 1] - centre[1], p[i + 2] - centre[2]]);
        const n = norm(cross(v[1].map((x, i) => x - v[0][i]), v[2].map((x, i) => x - v[0][i])));
        if (!(dot(n, eye) > 0)) continue;
        const s = v.map((q) => [W / 2 + S * dot(q, right), H / 2 - S * dot(q, up), dot(q, eye)]);
        const lit = 0.3 + 0.7 * Math.max(0, dot(n, light)), rgb = (colour[face] || [170, 175, 182]).map((x) => x * lit);
        const [a, b, d] = s, area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(area) < 1e-9) continue;
        for (let y = Math.floor(Math.min(a[1], b[1], d[1])); y <= Math.max(a[1], b[1], d[1]); y++)
          for (let x = Math.floor(Math.min(a[0], b[0], d[0])); x <= Math.max(a[0], b[0], d[0]); x++) {
            const l1 = ((x - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y - a[1])) / area;
            const l2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
            if (l1 < -1e-6 || l2 < -1e-6 || l1 + l2 > 1 + 1e-6 || x < 0 || y < 0 || x >= W || y >= H) continue;
            const z = a[2] + l1 * (b[2] - a[2]) + l2 * (d[2] - a[2]), i = y * W + x;
            if (z <= depth[i]) continue;
            depth[i] = z;
            img.data.set([...rgb, 255], i * 4);
          }
      }
      ctx.putImageData(img, 0, 0);
    }
  }, { data, centre, scale });
  await page.screenshot({ path, fullPage: true });
  await browser.close();
}
