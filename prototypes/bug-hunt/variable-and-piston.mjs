import { readFileSync } from "node:fs";
import { openText, auditScene, S } from "./nk.mjs"; import { ringProject } from "./ring.mjs";
const APP = new URL("../../app/", import.meta.url).pathname;
const { startOp } = await import(APP + "src/interaction/operations.ts"); const { runOp } = await import(APP + "src/interaction/runop.ts");
const R = 18.256, r = 11.949, h = 11.9, full = Math.PI * (R * R - r * r) * h;
const base = openText(ringProject({}));
const edges = (sc) => Object.values(sc.parts).filter((p) => p.kind === "line" && String(p.ref).startsWith("b/") && p.circle);
const rim = (sc, which) => edges(sc).find((e) => Math.abs(e.circle.radius - (which[0] === "o" ? R : r)) < 1e-3 && Math.abs(sc.parts[e.a].at[2] - (which[1] === "t" ? h : 0)) < 1e-6);
const line = (ok, s) => console.log((ok ? "ok   " : "BAD  ") + s.slice(0, 480));
// A. an oversize fillet: what does the person get told?
{ const sc = base.scene, st = startOp(sc, [rim(sc, "ot").ref], "edge"); const out = runOp(base.session, { ...st.op, value: 8 });
  console.log("oversize 8: message", JSON.stringify(out.session.message), "outcome", JSON.stringify(out.session.outcome)?.slice(0, 300), "caps", JSON.stringify(st.op.round, (k, v) => (Array.isArray(v) && v.length > 6 ? "…" : v)).slice(0, 500), "last step", JSON.stringify(S.scene(out.session).steps.at(-1).params)); }
// B. variable fillets round a rim: a start size and sizes at the cuts
for (const which of ["ot", "it"]) for (const [v, stops] of [[2, ["4"]], [1, ["5"]], [3, ["1", "3"]], [2, ["6"]], [2, ["6.5"]], [0.5, ["3", "0.5", "3"]], [4, ["0.2"]]]) {
  const tag = `variable on ${which}: ${v} with ${stops.join("|")}`;
  try {
    const sc = base.scene, st = startOp(sc, [rim(sc, which).ref], "edge"); if (!st.ok) { line(false, tag + " startOp " + st.error); continue; }
    const out = runOp(base.session, { ...st.op, variable: true, sections: stops.length + 1, stops, value: v });
    const s2 = S.scene(out.session), made = s2.steps.length > sc.steps.length, au = auditScene(s2), vol = au.bodies.reduce((a, b) => a + b.volume, 0), step = s2.steps.at(-1);
    const p = []; if (!made) p.push("not made: " + out.session.message); else { if (step.params.sizes === undefined) p.push("made, but as a constant round (no sizes): " + JSON.stringify(step.params).slice(0, 120)); if (!(vol < full - 1)) p.push("volume not less"); }
    if (out.session.message) p.push("msg: " + out.session.message); if (au.bodies.length !== 1) p.push(au.bodies.length + " bodies"); if (au.slivers.length) p.push("slivers " + JSON.stringify(au.slivers).slice(0, 200));
    line(!p.length, tag + " | vol " + vol.toFixed(1) + " faces " + au.nFaces + (p.length ? " | " + p.join("; ") : ""));
  } catch (e) { line(false, tag + " THROW " + String(e).slice(0, 200)); }
}
// C. the piston head (model_97's steps): cylinder, flat cut to half height, fillet at the floor, then the wall pulled and pushed
const j = JSON.parse(readFileSync(new URL("./model_97.json", import.meta.url), "utf8"));
for (const fil of [null, 1, 2, 4, 4.4, 5, 8]) {
  const cmds = j.commands.slice(0, 6); if (fil !== null) cmds.push({ type: "addStep", step: { ...j.commands[6].step, params: { ...j.commands[6].step.params, value: fil } } });
  const o = openText(JSON.stringify({ format: j.format, version: 1, base: j.base, commands: cmds, cursor: cmds.length })); if (o.error) { line(false, `piston fillet ${fil}: open ${o.error}`); continue; }
  const a0 = auditScene(o.scene), v0 = a0.bodies[0].volume; const errs0 = o.scene.steps.filter((s) => s.error).map((s) => s.id + ": " + s.error);
  line(!errs0.length && !a0.slivers.length, `piston fillet ${fil}: vol ${v0.toFixed(1)} faces ${a0.nFaces} msg ${JSON.stringify(o.session.message)} ${errs0.join(";")} ${a0.slivers.length ? "slivers " + JSON.stringify(a0.slivers).slice(0, 200) : ""}`);
  const wall = Object.values(o.scene.parts).find((p) => p.kind === "plane" && String(p.ref).startsWith("b/body/f@-1,0,0")); if (!wall) { line(false, "  no wall face"); continue; }
  let prev = null;
  for (const d of [-6, -3, -1, -0.2, 0.2, 0.5, 1, 2, 3, 4, 4.4, 4.5, 4.6, 6, 21]) {
    const tag = `  fillet ${fil} wall ${d > 0 ? "pulled" : "pushed"} ${Math.abs(d)}`;
    try {
      const st = startOp(o.scene, [wall.ref], "pushpull"); if (!st.ok) { line(false, tag + " startOp " + st.error); continue; }
      const out = runOp(o.session, { ...st.op, value: d }); const s2 = S.scene(out.session), made = s2.steps.length > o.scene.steps.length, au = auditScene(s2), vol = au.bodies.reduce((a, b) => a + b.volume, 0);
      const p = []; if (!made) p.push("not made: " + out.session.message); else if (out.session.message) p.push("msg: " + out.session.message);
      if (made && !(d > 0 ? vol > v0 - 1e-6 : vol < v0 + 1e-6)) p.push(`volume went the wrong way (${v0.toFixed(1)} -> ${vol.toFixed(1)})`);
      if (au.bodies.length !== 1) p.push(au.bodies.length + " bodies"); if (au.slivers.length) p.push("slivers " + JSON.stringify(au.slivers).slice(0, 220));
      const lost = s2.steps.filter((s) => s.error).map((s) => s.id + ": " + String(s.error).slice(0, 80)); if (lost.length) p.push("step errors " + lost.join(","));
      const b = au.bodies[0] ? Object.values(s2.parts).find((q) => q.kind === "body")?.bbox : null; if (b && (b.max[2] > 25.01 || b.min[0] < 13.74)) p.push("outside the cylinder: " + JSON.stringify(b));
      line(!p.length, tag + ` | vol ${vol.toFixed(1)} faces ${au.nFaces}` + (p.length ? " | " + p.join("; ") : ""));
    } catch (e) { line(false, tag + " THROW " + String(e).slice(0, 200)); }
  }
}
