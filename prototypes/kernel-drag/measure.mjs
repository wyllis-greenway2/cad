// Where does the time go between the arrow and the kernel's picture of it? (`in_2543`, `in_2544`)
// Drags model_97's wall at a steady speed in the real app and samples, every frame, the arrow's value and the kernel answer the session holds. For each new answer: which value it is of (read from the mesh:
// the wall's plane), when the arrow was at that value, and the trip times the app records (`KernelResult.trip`). Run from app/:  node ../prototypes/kernel-drag/measure.mjs [model_97|model_90]
import { open, OUT } from "../bug-hunt/page-lib.mjs";
// every message to and from the app's threads is noted with its time (the kernel's thread is the one whose jobs carry a graph)
const h = await open(undefined, { init: () => {
  const W = window.Worker; window.__jobs = [];
  window.Worker = class extends W {
    constructor(...a) { super(...a); this.addEventListener("message", (e) => { const d = e.data; if (d && d.id !== undefined && d.result) window.__jobs.push({ id: d.id, got: performance.now(), kernelMs: d.result.totalMs ?? null, threadMs: d.at ? d.at.sent - d.at.started : null, backMs: d.at ? performance.timeOrigin + performance.now() - d.at.sent : null, tris: d.result.mesh ? d.result.mesh.triangles.length / 3 : 0, bytes: d.result.mesh ? d.result.mesh.vertices.byteLength + d.result.mesh.triangles.byteLength + (d.result.mesh.normals?.byteLength ?? 0) : 0, mesh: d.result.mesh ?? null }); }); }
    postMessage(m, ...r) { if (m && m.graph && m.id !== undefined && !m.export && !m.replay) window.__jobs.push({ id: m.id, posted: performance.now(), draft: !!m.draft, lite: !!m.lite, depth: (() => { const o = m.graph.ops[m.graph.ops.length - 1]; return o ? o.depth ?? o.distance ?? null : null; })() }); return super.postMessage(m, ...r); }
  };
} });
await h.load(new URL("../bug-hunt/model_97.json", import.meta.url).pathname);
await h.orbit(-271, 0);
const P = async (p) => { const r = await h.proj(p); return [r.x ?? r[0], r.y ?? r[1]]; };
const w = await P([18.25, 20.62, 19]);
await h.click(w[0], w[1]);
await h.wait(800);
if (process.env.KO) await h.ev((c) => { window.__cad.settings.preview.kernelOnly = true; window.__cad.settings.preview.carry = c; }, !!process.env.CARRY); // the kernel's answers alone
const mm = Number(process.env.MM ?? 3), ms = Number(process.env.MS ?? 1500);
const a = await P([12, 20.62, 19]), b = await P([12 - mm, 20.62, 19]);
await h.page.mouse.move(a[0], a[1]); await h.wait(200); await h.page.mouse.down();
await h.ev(() => {
  const S = (window.__samples = []); const ids = new WeakMap(); let n = 0;
  const wallX = (m) => { // the largest flat patch facing -x: the pulled wall
    const v = m.vertices, t = m.triangles; const by = new Map();
    for (let i = 0; i + 2 < t.length; i += 3) { const [A, B, C] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3]; const u = [v[B] - v[A], v[B + 1] - v[A + 1], v[B + 2] - v[A + 2]], q = [v[C] - v[A], v[C + 1] - v[A + 1], v[C + 2] - v[A + 2]]; const nx = u[1] * q[2] - u[2] * q[1], ny = u[2] * q[0] - u[0] * q[2], nz = u[0] * q[1] - u[1] * q[0]; const l = Math.hypot(nx, ny, nz); if (l < 1e-9 || nx / l > -0.999) continue; const k = Math.round(v[A] * 1000) / 1000; by.set(k, (by.get(k) ?? 0) + l / 2); }
    let best = null, area = 0; for (const [k, s] of by) if (s > area) { area = s; best = k; } return best;
  };
  const tick = () => {
    const st = window.__cad.state, f = window.__cad.lastFrame, k = f?.mesh ? { mesh: f.mesh, stale: !!f.refining, trip: f.mesh.__trip, totalMs: null } : null; // (what is drawn: with the kernel-only switch it is the kernel's answer for the operation)
    let id = null, x = null;
    if (k?.mesh) { id = ids.get(k.mesh); if (id === undefined) { id = ++n; ids.set(k.mesh, id); x = wallX(k.mesh); } }
    S.push({ t: performance.now(), v: st.op?.value ?? null, stale: !!k?.stale, id, x, trip: x !== null ? k.trip ?? null : null, total: x !== null ? k.totalMs ?? null : null, tris: x !== null ? k.mesh.triangles.length / 3 : null, tool: f?.pending ? (f.pending.clip ? "region" : f.pending.positions.length ? "sampled" : "face") : null });
    if (!window.__stop) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const steps = Math.round(ms / 16);
const t0 = Date.now();
for (let i = 1; i <= steps; i++) { if (process.env.SHOTS && i % Math.round(steps / 4) === 0) await h.shot(`${process.env.SHOTS}_${i}`); await h.page.mouse.move(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps); const due = t0 + i * 16 - Date.now(); if (due > 0) await h.wait(due); }
await h.wait(600);
const S = await h.ev(() => { window.__stop = true; return window.__samples; });
const J = await h.ev(() => window.__jobs.map(({ mesh, ...j }) => j));
await h.page.mouse.up(); await h.settle(400);
// the arrow's value over time; each answer's value from its wall; the lag is from when the arrow was there to the frame that first held the answer
const moving = S.filter((s) => s.v !== null);
const tAt = (v) => { for (let i = 1; i < moving.length; i++) { const [p, q] = [moving[i - 1], moving[i]]; if ((p.v - v) * (q.v - v) <= 0 && p.v !== q.v) return p.t + (q.t - p.t) * (v - p.v) / (q.v - p.v); } return null; };
const x0 = 18.25; const rows = [];
for (const s of S) if (s.x !== null && s.v !== null) { const val = x0 - s.x; const at = Math.abs(val) < 1e-6 ? null : tAt(val); rows.push({ t: Math.round(s.t - S[0].t), arrow: +s.v.toFixed(3), answer: +val.toFixed(3), behindMm: +(s.v - val).toFixed(3), lagMs: at === null ? null : Math.round(s.t - at), kernelMs: s.total && Math.round(s.total), waitMs: s.trip && Math.round(s.trip.waitMs), tripMs: s.trip && Math.round(s.trip.tripMs), toThread: s.trip?.toThreadMs !== undefined ? Math.round(s.trip.toThreadMs) : null, thread: s.trip?.threadMs !== undefined ? Math.round(s.trip.threadMs) : null, back: s.trip?.backMs !== undefined ? Math.round(s.trip.backMs) : null, tris: s.tris }); }
if (process.env.RAW) console.log(JSON.stringify(S.filter((s, i) => i % 12 === 0 || s.x !== null).slice(0, 40)));
if (process.env.ROWS) console.table(rows);
const lags = rows.map((r) => r.lagMs).filter((x) => x !== null && x > 0).sort((p, q) => p - q);
const dts = []; for (let i = 1; i < S.length; i++) dts.push(S[i].t - S[i - 1].t); dts.sort((p, q) => p - q);
const med = (l) => (l.length ? l[Math.floor(l.length / 2)] : null);
console.log(JSON.stringify({ frames: S.length, frameMs: { median: Math.round(med(dts)), p90: Math.round(dts[Math.floor(dts.length * 0.9)]) }, answers: rows.length, answersPerSecond: +(rows.length / (ms / 1000)).toFixed(1), lagMs: { median: med(lags), p90: lags[Math.floor(lags.length * 0.9)] ?? null }, tools: [...new Set(S.map((s) => s.tool))] }));
// the kernel's jobs during the drag: asked (posted to the thread), answered (message received), and what the thread says it took
{ const t00 = S[0].t, by = new Map(); for (const j of J) by.set(j.id, { ...(by.get(j.id) ?? {}), ...j });
  const jobs = [...by.values()].filter((j) => j.posted !== undefined && j.posted >= t00 && j.got !== undefined);
  const firstFrameAfter = (t) => S.find((s) => s.t >= t)?.t ?? null;
  const out = jobs.map((j) => ({ posted: Math.round(j.posted - t00), draft: j.draft, lite: j.lite, depth: j.depth, roundTripMs: Math.round(j.got - j.posted), kernelMs: j.kernelMs === null ? null : Math.round(j.kernelMs), threadMs: j.threadMs === null ? null : Math.round(j.threadMs), backMs: j.backMs === null ? null : Math.round(j.backMs), toNextFrameMs: firstFrameAfter(j.got) === null ? null : Math.round(firstFrameAfter(j.got) - j.got), tris: j.tris, kB: Math.round(j.bytes / 1024) }));
  console.table(out.slice(0, 40));
  const m = (k) => med(out.map((o) => o[k]).filter((x) => x !== null).sort((p, q) => p - q));
  console.log("jobs", JSON.stringify({ n: out.length, median: { roundTripMs: m("roundTripMs"), kernelMs: m("kernelMs"), threadMs: m("threadMs"), backMs: m("backMs"), toNextFrameMs: m("toNextFrameMs") }, full: out.filter((o) => !o.draft).length })); }
console.log(h.log.filter((l) => !/GPU stall/.test(l)).slice(0, 8).join("\n"));
await h.close();
