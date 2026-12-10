// fillets and chamfers on a ring's four rims, alone and stacked, constant and variable; audit against the exact volume
import { openText, auditScene, S } from "./nk.mjs"; import { ringProject } from "./ring.mjs";
const APP = new URL("../../app/", import.meta.url).pathname;
const { startOp } = await import(APP + "src/interaction/operations.ts"); const { runOp } = await import(APP + "src/interaction/runop.ts");
const R = 18.256, r = 11.949, h = 11.9, wall = R - r, full = Math.PI * (R * R - r * r) * h;
const base = openText(ringProject({}));
const edges = (sc) => Object.values(sc.parts).filter((p) => p.kind === "line" && String(p.ref).startsWith("b/") && p.circle);
// the four rims by name: outer/inner, top/bottom
const rim = (sc, which) => { const [o, t] = which; return edges(sc).find((e) => { const c = e.circle; const rad = c.radius ?? c.r; const z = sc.parts[e.a]?.at?.[2]; return Math.abs(rad - (o === "o" ? R : r)) < 1e-3 && Math.abs(z - (t === "t" ? h : 0)) < 1e-6; }); };
// exact volume a round or chamfer of size a takes from a convex rim of radius rho (outer: the corner is outside; inner: the material is outside the hole)
const lossFillet = (rho, a, outer) => (1 - Math.PI / 4) * a * a * 2 * Math.PI * (outer ? rho - a * 0.2234 : rho + a * 0.2234);
const lossChamfer = (rho, a, outer) => 0.5 * a * a * 2 * Math.PI * (outer ? rho - a / 3 : rho + a / 3);
let bad = 0, n = 0; const say = (ok, tag, extra) => { n++; if (!ok) bad++; console.log(`${ok ? "ok  " : "BAD "}${tag} | ${extra}`.slice(0, 520)); };
function apply(session, which, value, opts = {}) {
  const sc = S.scene(session); const e = rim(sc, which); if (!e) return { fail: `rim ${which} not found (edges: ${edges(sc).length})` };
  const st = startOp(sc, [e.ref], "edge"); if (!st.ok) return { fail: "startOp: " + st.error };
  const out = runOp(session, { ...st.op, ...opts, value }); if (!out) return { fail: "runOp gave nothing" };
  return { out, caps: st.op.round, made: S.scene(out.session).steps.length > sc.steps.length };
}
const e0 = edges(base.scene)[0]; console.log("edge sample", JSON.stringify(e0, (k, v) => (Array.isArray(v) && v.length > 9 ? "…" : v)).slice(0, 400));
// 1. one rim, one size
for (const which of ["ot", "it", "ob", "ib"]) for (const a of [0.5, 2, 4, 6, 6.3, 6.31, 8, 11.9, 13]) for (const mode of ["fillet", "chamfer"]) {
  const tag = `${mode} ${a} on ${which}`;
  try {
    const res = apply(base.session, which, mode === "fillet" ? a : -a); if (res.fail) { say(false, tag, res.fail); continue; }
    const sc = S.scene(res.out.session), au = auditScene(sc), vol = au.bodies.reduce((s, b) => s + b.volume, 0), msg = res.out.session.message;
    const fits = a < wall - 1e-9 && a < h - 1e-9; const want = full - (mode === "fillet" ? lossFillet : lossChamfer)(which[0] === "o" ? R : r, a, which[0] === "o");
    const p = [];
    if (fits) { if (!res.made) p.push("not made: " + msg); else { if (Math.abs(vol - want) > Math.max(0.02 * (full - want), 0.5)) p.push(`volume ${vol.toFixed(1)} want ${want.toFixed(1)}`); if (msg) p.push("msg: " + msg); } }
    else { if (res.made && Math.abs(vol - full) < 1e-6) p.push("a step that changes nothing"); if (res.made && !msg) p.push(`too large (wall ${wall.toFixed(2)}) but made silently, volume ${vol.toFixed(1)} of ${full.toFixed(1)}`); if (!res.made && !msg) p.push("refused with no message"); }
    if (au.bodies.length !== 1) p.push(`${au.bodies.length} bodies`); if (au.slivers.length) p.push("slivers " + JSON.stringify(au.slivers).slice(0, 200));
    say(!p.length, tag, p.length ? p.join("; ") : `vol ${vol.toFixed(1)}${res.made ? "" : " (refused: " + msg + ")"}`);
  } catch (err) { say(false, tag, "THROW " + String(err).slice(0, 200)); }
}
// 2. two rims one after the other
const pairs = [["ot", "it"], ["ot", "ob"], ["it", "ib"], ["ot", "ib"]];
for (const [w1, w2] of pairs) for (const [a, b] of [[2, 2], [3, 3], [3.15, 3.15], [4, 2.3], [5, 1], [5.9, 5.9]]) for (const modes of ["ff", "cc", "fc", "cf"]) {
  const tag = `${modes} ${a} on ${w1} then ${b} on ${w2}`;
  try {
    const r1 = apply(base.session, w1, modes[0] === "f" ? a : -a); if (r1.fail || !r1.made) { say(false, tag, "first: " + (r1.fail ?? r1.out.session.message)); continue; }
    const r2 = apply(r1.out.session, w2, modes[1] === "f" ? b : -b); if (r2.fail) { say(false, tag, "second: " + r2.fail); continue; }
    const sc = S.scene(r2.out.session), au = auditScene(sc), vol = au.bodies.reduce((s, x) => s + x.volume, 0), msg = r2.out.session.message;
    const sameWall = w1[1] === w2[1] ? a + b < wall - 1e-9 : w1[0] === w2[0] ? a + b < h - 1e-9 : true; // (top two share the top face's width; a top and bottom of one wall share its height)
    const loss = (m, w, s) => (m === "f" ? lossFillet : lossChamfer)(w[0] === "o" ? R : r, s, w[0] === "o"); const want = full - loss(modes[0], w1, a) - loss(modes[1], w2, b);
    const p = [];
    if (sameWall) { if (!r2.made) p.push("second not made: " + msg); else if (Math.abs(vol - want) > Math.max(0.02 * (full - want), 0.5)) p.push(`volume ${vol.toFixed(1)} want ${want.toFixed(1)}`); if (r2.made && msg) p.push("msg: " + msg); }
    else if (!r2.made && !msg) p.push("refused with no message"); else if (r2.made && !msg) p.push(`no room (${a}+${b}) but made silently, volume ${vol.toFixed(1)} want about ${want.toFixed(1)}`);
    if (au.bodies.length !== 1) p.push(`${au.bodies.length} bodies`); if (au.slivers.length) p.push("slivers " + JSON.stringify(au.slivers).slice(0, 240));
    const errs = sc.steps.filter((s) => s.error).map((s) => s.id + ":" + s.error); if (errs.length) p.push("step errors " + errs.join(","));
    say(!p.length, tag, p.length ? p.join("; ") : `vol ${vol.toFixed(1)}${r2.made ? "" : " (refused: " + msg + ")"}`);
  } catch (err) { say(false, tag, "THROW " + String(err).slice(0, 200)); }
}
console.log(`${bad} bad of ${n}`);
