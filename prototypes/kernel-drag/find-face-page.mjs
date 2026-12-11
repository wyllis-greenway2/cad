// In a page: model_97's wall pulled outward slowly, then fast, past where the pocket closes (4.5 mm), and back:
// every drawn frame is sampled for the value, whether a sheet is lit (and how large) and whether the body has an answer.
// Run from app/ with the dev server on 5210:  OUT=/some/dir/ node ../prototypes/kernel-drag/find-face-page.mjs
import { open } from "../bug-hunt/page-lib.mjs";
const h = await open();
await h.load(new URL("../bug-hunt/model_97.json", import.meta.url).pathname);
await h.orbit(-271, 0);
const P = async (p) => { const r = await h.proj(p); return [r.x ?? r[0], r.y ?? r[1]]; };
await h.ev(() => {
  window.__ff = []; let last = null;
  const tick = () => {
    const f = window.__cad.lastFrame, st = window.__cad.state;
    if (f && f !== last) { last = f; const p = f.pending; let lo = 1e9, hi = -1e9; if (p) for (let i = 0; i < p.moving.length; i += 3) { lo = Math.min(lo, p.moving[i]); hi = Math.max(hi, p.moving[i]); }
      window.__ff.push({ t: Math.round(performance.now()), v: st.op?.value ?? null, drag: !!st.drag, lit: p ? p.moving.length / 9 : -1, x: p && p.moving.length ? [+lo.toFixed(2), +hi.toFixed(2)] : null, through: !!p?.through, noLines: !!p?.noLines, mesh: f.mesh ? f.mesh.triangles.length / 3 : 0 }); }
    requestAnimationFrame(tick);
  }; requestAnimationFrame(tick);
});
const take = async (label) => { const rows = await h.ev(() => window.__ff.splice(0)); console.log(`-- ${label}: ${rows.length} frames`); let prev = ""; for (const r of rows) { const k = `${r.lit > 0 ? "lit" : r.lit === 0 ? "empty" : "none"} mesh=${r.mesh}`; if (k !== prev) console.log(`   v=${r.v?.toFixed?.(2)} drag=${r.drag} ${k} tris=${r.lit} x=${JSON.stringify(r.x)} through=${r.through} noLines=${r.noLines}`); prev = k; } const d = rows.filter((r) => r.drag); console.log(`   dragging frames ${d.length}, lit ${d.filter((r) => r.lit > 0).length}, empty ${d.filter((r) => r.lit === 0).length}, none ${d.filter((r) => r.lit < 0).length}; values ${Math.min(...d.map((r) => r.v))} .. ${Math.max(...d.map((r) => r.v))}`); };
const faceX = 18.25, w = await P([faceX, 20.62, 19]);
await h.shot("rest_before");
await h.click(w[0], w[1]); await h.wait(600); await h.shot("picked");
const a = await P([faceX - 6.25, 20.62, 19]);
const at = async (mm) => P([faceX - 6.25 - mm, 20.62, 19]);
async function drag(label, stops, steps, pause, shotAt = {}) {
  await h.ev(() => window.__ff.splice(0));
  let from = await at(stops[0]); await h.page.mouse.move(from[0], from[1]); await h.wait(200); await h.page.mouse.down();
  for (let s = 1; s < stops.length; s++) { const to = await at(stops[s]); for (let i = 1; i <= steps; i++) { await h.page.mouse.move(from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps); await h.wait(pause); } from = to; await h.wait(500); if (shotAt[s]) await h.shot(shotAt[s]); }
  await h.page.mouse.up(); await h.wait(400); await take(label);
}
await drag("slow out to 6, back to 2", [0, 3, 6, 2], 60, 40, { 1: "slow_at3", 2: "slow_at6", 3: "slow_back2" });
await drag("second drag, fast out to 6 and back to 1", [2, 6, 1], 8, 16, { 1: "fast_at6", 2: "fast_back1" });
await drag("third drag, fast wiggle", [1, 4, 0.5, 5, 3], 5, 16, { 4: "wiggle_at3" });
console.log(JSON.stringify(await h.ev(() => ({ v: window.__cad.state.op?.value, made: !!window.__cad.state.op?.made, edit: !!window.__cad.state.op?.edit }))));
console.log(h.log.filter((l) => !/GPU stall/.test(l)).slice(0, 10).join("\n"));
await h.close();
