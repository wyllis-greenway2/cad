// What a drag answer costs in the kernel, op by op (node, no page): model_97's wall pulled by 0.1 mm steps, asked as the page asks while dragging (draft, lite).
// Run from app/:  node --experimental-strip-types ../prototypes/kernel-drag/kernel-time.mjs
import { readFileSync } from "node:fs";
const APP = new URL("../../app/src/", import.meta.url).pathname;
const { kernel } = await import(APP + "compiler/kernel/index.ts");
await kernel.init();
const S = await import(APP + "interaction/session.ts");
const { startOp, opCommand } = await import(APP + "interaction/operations.ts");
const { graphOf } = await import(APP + "compiler/compile.ts");
const file = process.argv[2] ?? new URL("../bug-hunt/model_97.json", import.meta.url).pathname;
const o = S.openSession(kernel, readFileSync(file, "utf8"));
if (!o.ok) throw new Error(o.error);
const sc = S.scene(o.value);
const ref = process.argv[3] ?? "b/body/f@-1,0,0,-18.25";
const st = startOp(sc, [ref], "pushpull");
if (!st.ok) throw new Error("no op for " + ref);
const graphFor = (v) => { const cmd = opCommand(sc, { ...st.op, value: v }, { preview: true }); return graphOf({ ...sc, steps: [...sc.steps, cmd.step] }); };
for (const [draft, lite] of [[true, true], [false, false]]) {
  kernel.draft = draft; kernel.lite = lite;
  const rows = [];
  for (let i = 1; i <= 8; i++) {
    const g = graphFor(0.1 * i * (process.env.PUSH ? -1 : 1));
    const t = performance.now(); const r = kernel.evaluate(g); const ms = performance.now() - t;
    rows.push({ v: +(0.1 * i).toFixed(1), ms: Math.round(ms), totalMs: Math.round(r.totalMs ?? 0), meshMs: r.meshMs !== undefined ? Math.round(r.meshMs) : null, ops: r.ops.map((x) => `${x.type ?? ""}:${x.cached ? "c" : Math.round(x.ms ?? 0)}`).join(" "), tris: r.mesh ? r.mesh.triangles.length / 3 : 0, err: r.ops.find((x) => x.error)?.error?.slice(0, 60) ?? "" });
  }
  console.log(draft ? "draft+lite" : "full"); console.table(rows);
}
const r = kernel.evaluate(graphFor(0.35)); console.log("result keys:", Object.keys(r).join(","), "| op keys:", Object.keys(r.ops[r.ops.length - 1]).join(","));
for (const x of r.ops.slice(-2)) console.log(x.type, Math.round(x.ms), "checkMs", x.checkMs, "note", x.note ?? "", "\n  stages", JSON.stringify(x.stages, (k, v) => typeof v === "number" ? Math.round(v * 10) / 10 : v));
console.log("perf", JSON.stringify(r.perf, (k, v) => typeof v === "number" ? Math.round(v * 10) / 10 : v).slice(0, 1500));
