import { open } from "./page-lib.mjs";
const h = await open();
await h.load(new URL("./model_97.json", import.meta.url).pathname);
await h.orbit(-271, 0);
// the region never answers: what a slow first answer shows
await h.ev(async () => { const m = await import("/src/interaction/regions.ts"); m.useRegions(() => new Promise(() => {}), () => {}); });
const P = async (p) => { const r = await h.proj(p); return [r.x ?? r[0], r.y ?? r[1]]; };
const mm = 1.6;
const w = await P([18.25, 20.62, 19]);
await h.click(w[0], w[1]);
const a = await P([12, 20.62, 19]), b = await P([12 - mm, 20.62, 19]);
await h.page.mouse.move(a[0], a[1]); await h.wait(200); await h.page.mouse.down();
const n = 16;
for (let i = 1; i <= n; i++) {
  await h.page.mouse.move(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); await h.wait(150);
  const s = await h.ev(() => { const f = window.__cad.lastFrame, s = window.__cad.snapshot(); const t = f.tool; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], n = 0; const vs = t?.mesh?.vertices ?? t?.vertices; if (vs) { n = vs.length / 3; for (let i = 0; i < vs.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], vs[i + a]); hi[a] = Math.max(hi[a], vs[i + a]); } } return { v: s.op?.value, toolKeys: t ? Object.keys(t).join(",") : null, n, lo: lo.map((x) => +x.toFixed(2)), hi: hi.map((x) => +x.toFixed(2)) }; });
  console.log(i, JSON.stringify(s));
  if (i % 2 === 0) await h.shot(`slow_${String(i).padStart(2, "0")}`);
}
await h.page.mouse.up(); await h.settle(600); await h.shot(`slow_after`);
console.log(h.log.filter((l) => !/GPU stall/.test(l)).join("\n"));
await h.close();
