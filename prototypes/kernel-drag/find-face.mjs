// The search `carried` (frame.ts) makes for the pulled face in each kernel answer, done here in node on model_97's wall pulled out by 0.1 mm steps until the pocket is gone (`in_2569`, `in_2571`):
// at which values is no flat patch facing along the pull found over the face's footprint, and what does the answer hold there?
// Run from app/:  node --experimental-strip-types ../prototypes/kernel-drag/find-face.mjs
import { readFileSync } from "node:fs";
const APP = new URL("../../app/src/", import.meta.url).pathname;
const { kernel } = await import(APP + "compiler/kernel/index.ts");
await kernel.init();
const S = await import(APP + "interaction/session.ts");
const { startOp, opCommand } = await import(APP + "interaction/operations.ts");
const { graphOf } = await import(APP + "compiler/compile.ts");
const o = S.openSession(kernel, readFileSync(new URL("../bug-hunt/model_97.json", import.meta.url).pathname, "utf8"));
const sc = S.scene(o.value);
const ref = "b/body/f@-1,0,0,-18.25";
const st = startOp(sc, [ref], "pushpull");
const n = st.op.normal, fm = sc.parts[ref].mesh;
console.log("op: kind", st.op.kind, "edit", JSON.stringify(st.op.edit ?? null).slice(0, 120), "normal", n, "face mesh numbers", fm.length, "dim", JSON.stringify(st.op.dim ?? null));
const d0 = n[0] * fm[0] + n[1] * fm[1] + n[2] * fm[2];
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i + 2 < fm.length; i += 3) { const h = n[0] * fm[i] + n[1] * fm[i + 1] + n[2] * fm[i + 2]; for (let a = 0; a < 3; a++) { const x = fm[i + a] - h * n[a]; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); } }
console.log("d0", d0, "footprint", lo.map((x) => +x.toFixed(2)), hi.map((x) => +x.toFixed(2)));
kernel.draft = true; kernel.lite = true;
const rows = [];
// SEQ="3.5,5,3.7,3.6" asks for those values in that order instead (does an answer depend on what was asked before it?)
const values = process.env.SEQ ? process.env.SEQ.split(",").map(Number) : Array.from({ length: 50 }, (_, i) => +(0.1 * (i + 1)).toFixed(1));
for (const value of values) {
  const cmd = opCommand(sc, { ...st.op, value }, { preview: true });
  if (!cmd) { rows.push({ value, note: "no command" }); continue; }
  const r = kernel.evaluate(graphOf({ ...sc, steps: cmd.step ? [...sc.steps, cmd.step] : sc.steps.map((s) => (s.id === cmd.id ? { ...s, params: { ...s.params, ...cmd.params } } : s)) }));
  const v = r.mesh?.vertices, t = r.mesh?.triangles;
  if (!v) { rows.push({ value, note: "no mesh", err: JSON.stringify(r.ops.filter((x) => x.error).map((x) => x.error)).slice(0, 80) }); continue; }
  const by = new Map();
  for (let k = 0; k + 2 < t.length; k += 3) {
    const [A, B, C] = [t[k] * 3, t[k + 1] * 3, t[k + 2] * 3];
    const u = [v[B] - v[A], v[B + 1] - v[A + 1], v[B + 2] - v[A + 2]], w = [v[C] - v[A], v[C + 1] - v[A + 1], v[C + 2] - v[A + 2]];
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...c);
    if (l < 1e-12 || (c[0] * n[0] + c[1] * n[1] + c[2] * n[2]) / l < 0.99999) continue;
    const g = [(v[A] + v[B] + v[C]) / 3, (v[A + 1] + v[B + 1] + v[C + 1]) / 3, (v[A + 2] + v[B + 2] + v[C + 2]) / 3], h = n[0] * g[0] + n[1] * g[1] + n[2] * g[2];
    if ([0, 1, 2].some((a) => g[a] - h * n[a] < lo[a] - 1e-3 || g[a] - h * n[a] > hi[a] + 1e-3)) continue;
    const q = Math.round(h * 1e4) / 1e4, e = by.get(q) ?? { area: 0, tris: 0 }; e.area += l / 2; e.tris++; by.set(q, e);
  }
  rows.push({ value, want: +(d0 + value).toFixed(2), found: [...by.entries()].map(([q, e]) => `${q}:${e.tris}t/${e.area.toFixed(0)}`).join(" ") || "NONE", tris: t.length / 3, vol: +r.volume?.toFixed(0), ops: r.ops.filter((x) => x.type !== "sketch").map((x) => x.type + (x.skipped ? "[skipped]" : "") + (x.error ? "[err]" : "") + (x.note ? "(note)" : "")).join(" ") });
}
console.table(rows);
