// Opens model_90 in the running app (vite on :5199, the kernel's interpreter patched, see README), pulls the wall, then asks the kernel IN THE PAGE for:
//   before  the body before the pull, region  the kernel's own region at full reach H (the slab with the neighbour solids intersected, no fuse), exact  the real pull at the dragged value
// and writes region.json for slice.html. Usage: node dump.cjs <model.json> [H]
const { chromium } = require("playwright"); const fs = require("fs");
(async () => {
  const H = Number(process.argv[3] || 40);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 687 } });
  const logs = []; p.on("pageerror", (e) => logs.push("PAGEERROR " + String(e).slice(0, 300)));
  await p.goto("http://localhost:5199/"); await p.waitForFunction(() => !!window.__cad, null, { timeout: 90000 });
  const raw = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  await p.evaluate((t) => window.__cad.openText(t), JSON.stringify({ ...raw, state: undefined, intents: undefined }));
  await p.waitForFunction(() => { const k = window.__cad.state.session.outcome.kernel; return k && !k.stale; }, null, { timeout: 120000 });
  await p.waitForTimeout(800);
  const ref = await p.evaluate(() => Object.entries(window.__cad.lastFrame.scene.parts).filter(([r, q]) => q.kind === "plane" && q.origin === "body" && Math.abs(q.at[0] - 37.54) < 0.05).map(([r]) => r)[0]);
  await p.evaluate((r) => window.__cad.select([r]), ref); await p.waitForTimeout(600);
  const h = await p.evaluate(() => window.__cad.lastFrame.gizmo.handles[0].points);
  const proj = (pt) => p.evaluate((q) => window.__cad.project(q), pt);
  const a = await proj(h[0]), z = await proj(h[h.length - 1]); const dir = [z[0] - a[0], z[1] - a[1]], len = Math.hypot(...dir) || 1;
  const head = [a[0] + dir[0] * 0.85, a[1] + dir[1] * 0.85];
  await p.mouse.move(head[0] - dir[0] / len * 3, head[1] - dir[1] / len * 3); await p.waitForTimeout(200); await p.mouse.down(); await p.waitForTimeout(100);
  for (let k = 1; k <= 60; k++) { const d = k * 3; await p.mouse.move(head[0] + dir[0] / len * d, head[1] + dir[1] / len * d); await p.waitForTimeout(30); }
  await p.mouse.up(); await p.waitForTimeout(3000);
  const out = await p.evaluate(async (H) => {
    const gm = await import("/src/compiler/graph.ts"), km = await import("/src/compiler/kernel/index.ts");
    await km.kernel.init();
    const g = gm.buildGraph(window.__cad.state.session.history.scene).graph;
    let at = -1; g.ops.forEach((o, i) => { if (o.type === "faceExtend") at = i; });
    if (at < 0) return { error: "no faceExtend step" };
    const last = g.ops[at], before = g.ops.slice(0, at);
    const tess = { tolerance: 0.05, angular: 0.3 };
    const mesh = (r) => ({ v: Array.from(r.mesh.vertices), i: Array.from(r.mesh.triangles) });
    const time = async (graph) => { const t = performance.now(); const r = await km.kernel.evaluate(graph, tess); return [r, performance.now() - t]; };
    const [rb, tb] = await time({ ...g, ops: before });
    globalThis.__regionOnly = true;
    const [rr, tr] = await time({ ...g, ops: [...before, { ...last, distance: H }] });
    const [rr2, tr2] = await time({ ...g, ops: [...before, { ...last, distance: H + 0.01 }] }); // (a second time: the first one may have loaded things)
    globalThis.__regionOnly = false;
    const [re, te] = await time({ ...g, ops: [...before, last] });
    return { n: last.ref.n, c: last.ref.point, dist: last.distance, H, ms: { before: tb, region: tr, region2: tr2, exact: te }, errs: [rb, rr, re].map((r) => r.ops.filter((o) => o.error).map((o) => o.error)), before: mesh(rb), region: mesh(rr), exact: mesh(re) };
  }, H);
  if (out.error) console.log(out.error); else { fs.writeFileSync("region.json", JSON.stringify(out)); console.log("wrote region.json", JSON.stringify({ n: out.n, c: out.c, dist: out.dist, ms: out.ms, errs: out.errs, tris: [out.before.i.length / 3, out.region.i.length / 3, out.exact.i.length / 3] })); }
  console.log(logs.join("\n")); await b.close();
})();
