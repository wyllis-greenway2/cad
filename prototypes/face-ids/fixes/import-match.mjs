import { writeFileSync } from "node:fs";
import * as E from "./engine.mjs";
import { box, cyl, buildOk } from "./harness.mjs";
const oc = E.oc, S = oc.TopAbs_ShapeEnum;
let n = 0;
function stepRound(shape) {
  const w = new oc.STEPControl_Writer();
  w.Transfer(shape, oc.STEPControl_StepModelType.STEPControl_AsIs, true, new oc.Message_ProgressRange());
  const f = `/m${n++}.step`; w.Write(f);
  const r = new oc.STEPControl_Reader(); r.ReadFile(f); r.TransferRoots(new oc.Message_ProgressRange());
  const out = r.OneShape(); oc.FS.unlink(f); w.delete(); r.delete(); return out;
}
const xyz = (p) => [p.X(), p.Y(), p.Z()];
function info(f) {
  const g = new oc.GProp_GProps(); oc.BRepGProp.SurfaceProperties(f, g, false, false);
  const a = new oc.BRepAdaptor_Surface(f, true);
  const t = a.GetType(), T = oc.GeomAbs_SurfaceType;
  const bb = new oc.Bnd_Box(); oc.BRepBndLib.Add(f, bb, false);
  const lo = xyz(bb.CornerMin()), hi = xyz(bb.CornerMax());
  const rev = f.Orientation_1 ? 0 : (f.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED ? -1 : 1);
  let kind = "other", nrm = [0, 0, 0], off = 0, rad = 0, axis = [0, 0, 0];
  if (t === T.GeomAbs_Plane) { kind = "plane"; const pl = a.Plane(); nrm = xyz(pl.Axis().Direction()).map((v) => v * rev); const o = xyz(pl.Location()); off = nrm.reduce((s, v, i) => s + v * o[i], 0); }
  else if (t === T.GeomAbs_Cylinder) { kind = "cyl"; const c = a.Cylinder(); rad = c.Radius(); nrm = xyz(c.Axis().Direction()).map(Math.abs); const o = xyz(c.Location()); const d = nrm.reduce((s, v, i) => s + v * o[i], 0); axis = o.map((v, i) => v - d * nrm[i]); off = rev; }
  return { f, kind, nrm, off, rad, axis, area: g.Mass(), c: xyz(g.CentreOfMass()), lo, hi };
}
function analyse(shape) {
  const faces = E.subs(shape, "FACE").map(info);
  const em = new E.ShapeMap(); faces.forEach((x, i) => { x.adj = new Set(); });
  faces.forEach((x, i) => { for (const e of E.subs(x.f, "EDGE")) { let l = em.get(e); if (!l) em.set(e, (l = [])); for (const j of l) if (j !== i) { x.adj.add(j); faces[j].adj.add(i); } l.push(i); } });
  return faces;
}
const d = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
const sameSurf = (a, b) => a.kind === b.kind && d(a.nrm, b.nrm) < 1e-6 && (a.kind === "plane" ? Math.abs(a.off - b.off) < 1e-6 : a.kind === "cyl" ? Math.abs(a.rad - b.rad) < 1e-6 && d(a.axis, b.axis) < 1e-6 && a.off === b.off : false);
const sameExtent = (a, b) => d(a.lo, b.lo) < 1e-5 && d(a.hi, b.hi) < 1e-5 && Math.abs(a.area - b.area) < 1e-4 && d(a.c, b.c) < 1e-5;
const overlap = (a, b) => [0, 1, 2].every((i) => Math.min(a.hi[i], b.hi[i]) - Math.max(a.lo[i], b.lo[i]) > -1e-6);
const compat = (a, b) => a.kind === b.kind && (a.kind === "plane" ? d(a.nrm, b.nrm) < 1e-6 : a.kind === "cyl" ? d(a.nrm, b.nrm) < 1e-6 && a.off === b.off : false);
// returns for every old face {to, how: "exact"|"same surface"|"guess"|"doubt"|"gone", cands}
function match(A, B, policy) {
  const res = A.map(() => null), used = new Set();
  const set = (i, j, how) => { res[i] = { to: j, how }; used.add(j); };
  // 1 identical
  A.forEach((a, i) => { const m = B.map((b, j) => j).filter((j) => !used.has(j) && sameSurf(a, B[j]) && sameExtent(a, B[j])); if (m.length === 1) set(i, m[0], "exact"); });
  const agree = (i, j) => { let yes = 0, tot = 0; for (const k of A[i].adj) { if (!res[k] || res[k].to === undefined) continue; tot++; if (B[j].adj.has(res[k].to)) yes++; } return tot ? yes / tot : 0; };
  // 2 same unbounded surface, trimmed differently: mutual single candidate
  A.forEach((a, i) => { if (res[i]) return; const m = B.map((b, j) => j).filter((j) => !used.has(j) && sameSurf(a, B[j]) && overlap(a, B[j]));
    if (m.length === 1 && A.filter((x, k) => !res[k] && sameSurf(x, B[m[0]]) && overlap(x, B[m[0]])).length === 1) set(i, m[0], "same surface"); });
  // 3 moved or resized: same kind and direction, judged by the neighbours; repeated until nothing changes
  for (let changed = true; changed; ) {
    changed = false;
    const prop = [];
    A.forEach((a, i) => { if (res[i]) return;
      const sc = B.map((b, j) => j).filter((j) => !used.has(j) && compat(a, B[j])).map((j) => ({ j, s: agree(i, j), near: d(a.c, B[j].c) + Math.abs(a.rad - B[j].rad) })).filter((x) => x.s >= policy.minAgree).sort((x, y) => y.s - x.s || x.near - y.near);
      if (!sc.length) return;
      const clear = sc.length === 1 || sc[0].s - sc[1].s > 0.24 || (policy.useDistance && sc[0].s >= sc[1].s && sc[0].near * 3 < sc[1].near);
      if (clear) prop.push({ i, ...sc[0] });
    });
    prop.sort((x, y) => y.s - x.s || x.near - y.near);
    for (const p of prop) { if (used.has(p.j) || res[p.i]) continue; if (prop.some((q) => q !== p && q.j === p.j && q.s >= p.s - 1e-9 && !res[q.i])) continue; set(p.i, p.j, "guess"); changed = true; }
  }
  // 4 check every non-identical match against the neighbours; demote the ones the neighbours disagree with
  if (policy.verify) { const bad = res.map((r, i) => r && r.to !== undefined && r.how !== "exact" && agree(i, r.to) < policy.verify).map((x, i) => x ? i : -1).filter((i) => i >= 0); for (const i of bad) res[i] = { how: "doubt", cands: 1, suggested: res[i].to }; }
  A.forEach((a, i) => { if (res[i]) return; const c = B.map((b, j) => j).filter((j) => compat(a, B[j]) && (overlap(a, B[j]) || agree(i, j) > 0)); res[i] = { how: c.length ? "doubt" : "gone", cands: c.length }; });
  return res;
}
// ---- truth: names born in the history engine, moved onto the faces read back from STEP
function version(doc) {
  const m = buildOk(doc), body = m.bodies.s1;
  const built = body.faces.map(info);
  const faces = analyse(stepRound(body.shape));
  if (faces.length !== built.length) throw new Error("face count changed in STEP");
  faces.forEach((x) => { const k = built.findIndex((b) => d(b.c, x.c) < 1e-5 && Math.abs(b.area - x.area) < 1e-4 && d(b.lo, x.lo) < 1e-4); if (k < 0) throw new Error("no truth"); x.label = [...body.rec[k].ids].sort().join("+"); });
  return faces;
}
// ---- random plates
let seed = 1; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647); const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
function plate() {
  const p = { W: ri(80, 120), D: ri(50, 70), H: ri(8, 14), f: [] };
  const cols = Math.floor((p.W - 10) / 18), cells = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < 2; j++) cells.push([14 + i * 18, 14 + j * 22]);
  const k = ri(3, Math.min(6, cells.length));
  for (let q = 0; q < k; q++) { const [x, y] = cells.splice(ri(0, cells.length - 1), 1)[0]; const t = ["hole", "hole", "boss", "pocket", "stud"][ri(0, 4)]; p.f.push({ id: "f" + q, t, x, y, r: ri(3, 5), h: ri(3, 6) }); }
  p.free = cells; return p;
}
function doc(p) {
  const out = [box("s1", p.dx ?? 0, 0, p.W + (p.dx ?? 0), p.D, 0, p.H)];
  for (const f of p.f) { const x = f.x + (p.dx ?? 0);
    if (f.t === "hole") out.push(cyl(f.id, [x, f.y], f.r, -1, p.H + 2, "cut"));
    if (f.t === "boss") out.push(box(f.id, x - f.r, f.y - f.r, x + f.r, f.y + f.r, p.H, f.h, "fuse"));
    if (f.t === "stud") out.push(cyl(f.id, [x, f.y], f.r, p.H, f.h, "fuse"));
    if (f.t === "pocket") out.push(box(f.id, x - f.r, f.y - f.r, x + f.r, f.y + f.r, p.H - f.h, f.h + 1, "cut")); }
  return out;
}
const MUT = {
  moveFeature: (p) => { const f = p.f[ri(0, p.f.length - 1)]; f.x += ri(-3, 3) || 2; f.y += ri(-3, 3) || 2; },
  resize: (p) => { const f = p.f[ri(0, p.f.length - 1)]; f.r += rnd() < 0.5 ? -1 : 1; },
  featureHeight: (p) => { p.f[ri(0, p.f.length - 1)].h += 1; },
  thickness: (p) => { p.H += ri(1, 3); },
  width: (p) => { p.W += ri(3, 10); },
  add: (p) => { const c = p.free.shift(); if (c) p.f.push({ id: "n" + p.f.length, t: ["hole", "boss", "stud", "pocket"][ri(0, 3)], x: c[0], y: c[1], r: 4, h: 4 }); else p.H += 1; },
  remove: (p) => { if (p.f.length > 1) p.f.splice(ri(0, p.f.length - 1), 1); },
  moveToFreeCell: (p) => { const c = p.free.shift(), f = p.f[ri(0, p.f.length - 1)]; if (c) { f.x = c[0]; f.y = c[1]; } else f.x += 3; },
};
function row(k, x0) { return { W: 130, D: 30, H: 10, free: [], f: Array.from({ length: k }, (_, i) => ({ id: "h" + i, t: "hole", x: x0 + 18 * i, y: 15, r: 4, h: 4 })) }; }
function score(A, B, res, tally) {
  res.forEach((r, i) => {
    const truth = B.map((b, j) => j).filter((j) => B[j].label === A[i].label);
    const t = (tally[r.how] ??= { right: 0, wrong: 0 });
    if (r.to !== undefined) truth.includes(r.to) && truth.length === 1 ? t.right++ : t.wrong++;
    else truth.length ? t.wrong++ /* asked although it is there */ : t.right++;
  });
}
const show = (name, t) => console.log(name.padEnd(34), Object.entries(t).map(([k, v]) => `${k}: ${v.right} right/${v.wrong} wrong`).join(" | "));
for (const verify of [0.6, 0.99]) { const useDistance = false;
  console.log(`\n=== verify=${verify}  (for doubt/gone, "wrong" = the face was really still there)`);
  const policy = { minAgree: 0.5, useDistance, verify };
  const all = {}; seed = 12345;
  const per = {};
  let pairs = 0, skipped = 0;
  for (let trial = 0; trial < 250; trial++) {
    const p = plate(); const q = structuredClone(p);
    const names = Object.keys(MUT); const picks = Array.from({ length: ri(1, 2) }, () => names[ri(0, names.length - 1)]);
    for (const m of picks) MUT[m](q);
    try { const A = version(doc(p)), B = version(doc(q)); const r = match(A, B, policy); score(A, B, r, all); if (picks.length === 1) score(A, B, r, (per[picks[0]] ??= {})); pairs++; }
    catch (e) { skipped++; }
  }
  show(`ALL random (${pairs} pairs, ${skipped} skip)`, all);
  for (const [k, t] of Object.entries(per)) show("  only " + k, t);
  const trap = (name, p, q) => { const A = version(doc(p)), B = version(doc(q)), t = {}; score(A, B, match(A, B, policy), t); show(name, t); };
  trap("trap: row of 5, shifted one pitch", row(5, 14), row(5, 32));
  trap("trap: row of 5, shifted half pitch", row(5, 14), row(5, 23));
  trap("trap: row 5 -> first removed", row(5, 14), row(4, 32));
  trap("trap: row, every id shifts (renumber)", row(5, 14), (() => { const r = row(5, 14); r.f.forEach((f, i) => (f.x = 14 + 18 * i + 8)); return r; })());
  const p = plate(); trap("trap: whole part moved 20 mm in x", p, { ...structuredClone(p), dx: 20 });
  trap("control: identical re-export", p, structuredClone(p));
}
