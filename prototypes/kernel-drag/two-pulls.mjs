// A first pull of model_97's wall, made, then a second pull of the same face (an edit of the step): for each, where the drawn wall is against the arrow, what is lit, and pictures.
// Run from app/ with the dev server on 5210:  OUT=/some/dir/ node ../prototypes/kernel-drag/two-pulls.mjs
import { open } from "../bug-hunt/page-lib.mjs";
const h = await open();
await h.load(new URL("../bug-hunt/model_97.json", import.meta.url).pathname);
await h.orbit(-271, 0);
const P = async (p) => { const r = await h.proj(p); return [r.x ?? r[0], r.y ?? r[1]]; };
const sample = () => h.ev(() => {
  const st = window.__cad.state, f = window.__cad.lastFrame, m = f.mesh;
  let x = null;
  if (m) { const v = m.vertices, t = m.triangles, by = new Map(); for (let i = 0; i + 2 < t.length; i += 3) { const [A, B, C] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3]; const u = [v[B] - v[A], v[B + 1] - v[A + 1], v[B + 2] - v[A + 2]], q = [v[C] - v[A], v[C + 1] - v[A + 1], v[C + 2] - v[A + 2]]; const nx = u[1] * q[2] - u[2] * q[1], l = Math.hypot(nx, u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]); if (l < 1e-9 || nx / l > -0.999) continue; const k = Math.round(v[A] * 1000) / 1000; by.set(k, (by.get(k) ?? 0) + l / 2); } let a = 0; for (const [k, s] of by) if (s > a) { a = s; x = k; } }
  const p = f.pending; let lit = null;
  if (p) { const mv = p.moving; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < mv.length; i++) { lo[i % 3] = Math.min(lo[i % 3], mv[i]); hi[i % 3] = Math.max(hi[i % 3], mv[i]); } lit = { tris: mv.length / 9, lines: p.movingLines.length / 6, lo: lo.map((x) => +x.toFixed(2)), hi: hi.map((x) => +x.toFixed(2)), volume: p.positions.length / 9 }; }
  return { value: st.op?.value ?? null, edit: !!st.op?.edit, made: !!st.op?.made, wallX: x, lit, steps: window.__cad.snapshot().scene?.steps?.length };
});
async function pull(label, faceX, mm) {
  const w = await P([faceX, 20.62, 19]);
  await h.click(w[0], w[1]); await h.wait(600);
  const a = await P([faceX - 6.25, 20.62, 19]), b = await P([faceX - 6.25 - mm, 20.62, 19]);
  await h.page.mouse.move(a[0], a[1]); await h.wait(200); await h.page.mouse.down();
  for (let i = 1; i <= 10; i++) { await h.page.mouse.move(a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10); await h.wait(60); if (i % 3 === 0) console.log(label, i, JSON.stringify(await sample())); if (i === 6) await h.shot(`${label}_moving`); }
  await h.wait(500); console.log(label, "rest", JSON.stringify(await sample())); await h.shot(`${label}_rest`);
  await h.page.mouse.up(); await h.wait(300);
  await h.page.keyboard.press("Enter"); await h.settle(600);
  console.log(label, "made", JSON.stringify(await sample()));
}
await pull("first", 18.25, 1);
await pull("second", 17.25, 1);
console.log(h.log.filter((l) => !/GPU stall/.test(l)).slice(0, 10).join("\n"));
await h.close();
