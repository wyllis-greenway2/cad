// ring + one line across its top face + extrude one side: sweep, audit against the exact answer
import { openText, auditScene, S, kernelStats } from "./nk.mjs";
const APP = new URL("../../app/", import.meta.url).pathname;
const { startOp } = await import(APP + "src/interaction/operations.ts"); const { runOp } = await import(APP + "src/interaction/runop.ts");
const base = { version: 1, counter: 0, parts: [], relations: [], steps: [] };
export function ringProject({ c = [33.48, 32.38], R = 18.256, r = 11.949, h = 11.9, line }) {
  const part = (o) => ({ type: "addPart", part: { origin: "drawn", movable: true, ...o } });
  const cmds = [
    { type: "batch", commands: [part({ plane: "w/XY", ref: "d/e_001.c", kind: "corner", at: [c[0], c[1], 0], sketch: "k_001" }), part({ plane: "w/XY", ref: "d/e_001.k", kind: "circle", center: "d/e_001.c", radius: R, sketch: "k_001" })] },
    ...(r ? [{ type: "batch", commands: [part({ plane: "w/XY", ref: "d/e_002.c", kind: "corner", at: [c[0], c[1], 0], sketch: "k_001" }), part({ plane: "w/XY", ref: "d/e_002.k", kind: "circle", center: "d/e_002.c", radius: r, sketch: "k_001" })] }] : []),
    { type: "addStep", step: { id: "s_003", type: "extrude", parts: ["d/e_001.k"], params: r ? { depth: h, holes: "d/e_002.k" } : { depth: h } } },
    { type: "addPart", part: { ref: "d/p_004", kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, h], u: [1, 0, 0], v: [0, 1, 0], onBody: true, body: "x_s_003", face: "x_s_003:end" } },
  ];
  if (line) cmds.push({ type: "batch", commands: [part({ plane: "d/p_004", ref: "d/e_005.p0", kind: "corner", at: [...line[0], h], sketch: "k_002" }), part({ plane: "d/p_004", ref: "d/e_005.p1", kind: "corner", at: [...line[1], h], sketch: "k_002" }), part({ plane: "d/p_004", ref: "d/e_005.s0", kind: "line", a: "d/e_005.p0", b: "d/e_005.p1", sketch: "k_002" })] });
  return JSON.stringify({ format: "cad-project", version: 1, base, commands: cmds, cursor: cmds.length });
}
// area of the part of the annulus on the left of the directed line at signed distance d from the centre (d>0: the centre is on the left)
const seg = (R, d) => (Math.abs(d) >= R ? (d > 0 ? Math.PI * R * R : 0) : R * R * Math.acos(-d / R) + d * Math.sqrt(R * R - d * d));
export const sideArea = (R, r, d) => seg(R, d) - (r ? seg(r, d) : 0);
if (process.argv[1].endsWith("ring.mjs")) {
  const R = 18.256, r = 11.949, h = 11.9, c = [33.48, 32.38]; const full = Math.PI * (R * R - r * r) * h;
  let bad = 0, n = 0;
  for (const off of [0, 0.41, 3, 8, 11.9, 11.949, 12.5, 15, 17.5]) for (const ang of [0, 30, 54.76, 90]) {
    const t = (ang * Math.PI) / 180, dir = [Math.cos(t), Math.sin(t)], nrm = [-dir[1], dir[0]];
    const m = [c[0] + nrm[0] * -off, c[1] + nrm[1] * -off]; // the centre is `off` to the left of the line
    const line = [[m[0] - dir[0] * 30, m[1] - dir[1] * 30], [m[0] + dir[0] * 30, m[1] + dir[1] * 30]];
    const o = openText(ringProject({ line })); if (o.error) { console.log("OPEN ERROR", off, ang, o.error); continue; }
    const regions = Object.values(o.scene.parts).filter((q) => q.kind === "face" && q.ref.startsWith("d/loop"));
    for (const [ri, reg] of regions.entries()) for (const depth of [6, -4]) {
      n++;
      const tag = `off ${off} ang ${ang} region ${ri}/${regions.length} depth ${depth}`;
      let line2 = "";
      try {
        const st = startOp(o.scene, [reg.ref], "extrude"); if (!st.ok) { console.log("BAD", tag, "startOp:", st.error); bad++; continue; }
        const out = runOp(o.session, { ...st.op, value: depth }); const sc = S.scene(out.session); const a = auditScene(sc);
        const vol = a.bodies.reduce((s, b) => s + b.volume, 0); const dv = vol - full; const areaGot = dv / depth;
        const cand = [sideArea(R, r, off), sideArea(R, r, -off)]; // either side; several regions on a side sum to it
        const stepMade = sc.steps.length > 1; const downs = a.faces.filter((f) => /f@0,0,-1,-11\.9/.test(f.ref) && depth > 0);
        const problems = [];
        if (!stepMade) problems.push(`no step: ${out.session.message}`);
        if (out.session.message) problems.push(`msg: ${out.session.message}`);
        if (a.bodies.length !== 1) problems.push(`${a.bodies.length} bodies`);
        if (a.slivers.length) problems.push(`slivers ${JSON.stringify(a.slivers)}`);
        if (downs.length) problems.push(`buried face ${downs[0].ref} area ${downs[0].area}`);
        if (stepMade && !(areaGot > 0.01 && areaGot <= Math.max(...cand) + 0.05)) problems.push(`area ${areaGot.toFixed(2)} not within a side (${cand.map((x) => x.toFixed(2))})`);
        line2 = problems.length ? "BAD " + tag + " | area " + areaGot.toFixed(2) + " faces " + a.nFaces + " | " + problems.join("; ") : "ok  " + tag + " area " + areaGot.toFixed(2) + " faces " + a.nFaces;
        if (problems.length) bad++;
      } catch (e) { line2 = "THROW " + tag + " " + String(e).slice(0, 200); bad++; }
      console.log(line2.slice(0, 600));
    }
  }
  console.log(`${bad} bad of ${n}`, JSON.stringify(kernelStats));
}
