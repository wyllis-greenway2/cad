// Runs cleanup recipes on the scans in <dir>: node run.mjs <dir> <name> <recipe,recipe,…>
// A recipe is steps joined by "+": auto (the automatic cleanup), edges (the Clean edge brush dragged along the true sharp edges), or a Sculpt brush laid over the whole surface: fit, magic, form, polish, smooth.
import { readFileSync, writeFileSync } from "node:fs";
import { scanned, cleaned } from "../../app/src/scanvideo/compiler/clean.ts";
import { measure, thicknessOf } from "../../app/src/math/magic.ts";
import { sculptMesh, evenOut, beginStroke, dab, polish, endStroke, buffers, polishWhole, smoothWhole, keeping, MAX_SCULPT_TRIANGLES, PROTECT } from "../../app/src/math/sculptmesh.ts";

const [dir, name, recipes] = process.argv.slice(2);
const edges = JSON.parse(readFileSync(`${dir}/edges.json`))[name] ?? [];
const soupOf = (b) => { const out = new Float32Array(3 * b.triangles.length); b.triangles.forEach((v, i) => out.set(b.vertices.subarray(3 * v, 3 * v + 3), 3 * i)); return out; };
const sizeOf = (s) => { let most = 0; for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < s.length; i += 3) { lo = Math.min(lo, s[i]); hi = Math.max(hi, s[i]); } most = Math.max(most, hi - lo); } return most; };
const meshOf = (soup) => { const m = sculptMesh(soup, Uint32Array.from({ length: soup.length / 3 }, (_, i) => i)); evenOut(m, Math.max(0.5, sizeOf(soup) / 24)); return m; };
const choice = { shape: "auto", keep: false, round: 0, broad: 5, wave: 20 };

/** Points of the surface `gap` apart. */
function spread(m, gap) {
  const grid = new Map(), out = [];
  for (let v = 0; v < m.vt.length; v++) {
    if (!m.vt[v].length) continue;
    const p = [m.P[3 * v], m.P[3 * v + 1], m.P[3 * v + 2]], c = p.map((x) => Math.floor(x / gap));
    let near = false;
    for (let i = -1; i <= 1 && !near; i++) for (let j = -1; j <= 1 && !near; j++) for (let k = -1; k <= 1 && !near; k++) near = (grid.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []).some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < gap);
    if (near) continue;
    const key = c.join(), list = grid.get(key);
    if (list) list.push(p); else grid.set(key, [p]);
    out.push(p);
  }
  return out;
}

const steps = {
  auto(soup) {
    const s = scanned(soup);
    return soupOf(cleaned(s, { within: s.within, width: s.width, smooth: true, flat: true, round: true }));
  },
  edges(soup) {
    const m = meshOf(soup), failed = {};
    for (const path of edges) { beginStroke(m); for (let i = 0; i < path.length; i++) dab(m, "edge", path[i], 5, 0.4, 6, MAX_SCULPT_TRIANGLES, choice); polish(m); if (m.unridged) failed[m.unridged] = (failed[m.unridged] ?? 0) + 1; endStroke(m); }
    console.log("  edge drags", edges.length, "refused", JSON.stringify(failed));
    return soupOf(buffers(m));
  },
  form(soup) { const m = meshOf(soup); beginStroke(m); smoothWhole(m, choice.broad, 0.4, keeping(m, PROTECT)); polish(m); endStroke(m); return soupOf(buffers(m)); },
  polish(soup) { const m = meshOf(soup); beginStroke(m); polishWhole(m, choice.wave, keeping(m, PROTECT)); polish(m); endStroke(m); return soupOf(buffers(m)); },
};
for (const brush of ["fit", "magic", "smooth"]) steps[brush] = (soup) => {
  const m = meshOf(soup), radius = sizeOf(soup) / 10;
  beginStroke(m);
  for (const p of spread(m, radius * 0.7)) dab(m, brush, p, radius, 0.4, 6, MAX_SCULPT_TRIANGLES, choice);
  polish(m); endStroke(m);
  return soupOf(buffers(m));
};

// Magic smooth on the thin parts only (a handle), as a person would brush it: thickness read straight in from the surface
steps.thin = (soup) => {
  const m = meshOf(soup), radius = sizeOf(soup) / 10, u = measure(m.P), thick = thicknessOf(m.P, m.T, u);
  const facing = (p) => { let best = -1, far = Infinity; for (let v = 0; v < m.vt.length; v++) { if (!m.vt[v].length) continue; const d = Math.hypot(m.P[3 * v] - p[0], m.P[3 * v + 1] - p[1], m.P[3 * v + 2] - p[2]); if (d < far) { far = d; best = v; } } const n = [0, 0, 0]; for (const t of m.vt[best]) { const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((x) => m.P[3 * m.T[3 * t + k] + x])); const x = b.map((q, i) => q - a[i]), y = c.map((q, i) => q - a[i]); n[0] += x[1] * y[2] - x[2] * y[1]; n[1] += x[2] * y[0] - x[0] * y[2]; n[2] += x[0] * y[1] - x[1] * y[0]; } const l = Math.hypot(...n) || 1; return n.map((q) => q / l); };
  const thin = spread(m, radius * 0.7).filter((p) => thick(p, facing(p)) < 16 * u);
  console.log("  thin touches", thin.length);
  beginStroke(m);
  for (const p of thin) dab(m, "magic", p, radius, 0.4, 6, MAX_SCULPT_TRIANGLES, choice);
  polish(m); endStroke(m);
  return soupOf(buffers(m));
};

const start = new Float32Array(readFileSync(`${dir}/${name}.bin`).buffer.slice(0));
const done = new Map([["", start]]), times = {};
for (const recipe of recipes.split(",")) {
  let soup = start, so = "";
  try {
    for (const step of recipe === "scan" ? [] : recipe.split("+")) {
      so = so ? `${so}+${step}` : step;
      if (!done.has(so)) { const t = Date.now(); done.set(so, steps[step](soup)); times[so] = (Date.now() - t) / 1000; }
      soup = done.get(so);
    }
    writeFileSync(`${dir}/${name}__${recipe}.bin`, Buffer.from(soup.buffer, soup.byteOffset, soup.byteLength));
    console.log(name, recipe, times[so] ?? 0, "s");
  } catch (e) { console.log(name, recipe, "FAILED", e.message); }
}
