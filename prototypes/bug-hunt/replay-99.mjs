// model_99 (`in_2566`): a cylinder with two pockets and a fillet in each, its round wall pushed in; the wall is drawn see-through. Replays the steps and the wall's push at a row of depths: what the kernel makes each time.
// Run from app/:  node --experimental-strip-types ../prototypes/bug-hunt/replay-99.mjs
import { readFileSync } from "node:fs";
const APP = new URL("../../app/src/", import.meta.url).pathname;
const { kernel } = await import(APP + "compiler/kernel/index.ts");
await kernel.init();
const S = await import(APP + "interaction/session.ts");
const { graphOf } = await import(APP + "compiler/compile.ts");
const file = JSON.parse(readFileSync(new URL("./model_99.json", import.meta.url).pathname, "utf8"));
const run = (commands, label, faces = false) => {
  const o = S.openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length, state: undefined, project: undefined }));
  if (!o.ok) { console.log(label, "open failed:", o.error); return; }
  const r = kernel.evaluate(graphOf(S.scene(o.value)));
  // the mesh: is it closed (every side of a triangle shared by exactly one other, by position)?
  const v = r.mesh?.vertices ?? [], t = r.mesh?.triangles ?? [], at = (i) => `${Math.round(v[i * 3] * 1e3)},${Math.round(v[i * 3 + 1] * 1e3)},${Math.round(v[i * 3 + 2] * 1e3)}`;
  const sides = new Map();
  for (let k = 0; k + 2 < t.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const [p, q] = [at(t[k + a]), at(t[k + b])]; if (p === q) continue; const key = p < q ? p + "|" + q : q + "|" + p; sides.set(key, (sides.get(key) ?? 0) + 1); }
  const open = [...sides.values()].filter((n) => n !== 2).length;
  console.log(label.padEnd(24), "vol", r.volume?.toFixed(1), "faces", r.faces?.length, "edges", r.edges?.length, "tris", t.length / 3, "open sides", open, "errors", JSON.stringify(r.errors ?? {}), "|", r.ops.filter((x) => x.type !== "sketch").map((x) => `${x.type}${x.skipped ? "[skipped]" : ""}${x.error ? "[" + x.error + "]" : ""}${x.note ? "(" + x.note.slice(0, 60) + ")" : ""}`).join(" "));
  if (faces) for (const f of r.faces) console.log("   ", f.n ? `flat n ${f.n.map((x) => +x.toFixed(3))} d ${(+f.d).toFixed(3)}` : `${f.surface} r ${f.radius ?? ""} lo ${JSON.stringify(f.lo)} hi ${JSON.stringify(f.hi)}`, "tris", f.count / 3);
};
const n = file.commands.length, last = file.commands[n - 1];
for (let k = n - 3; k <= n; k++) run(file.commands.slice(0, k), `first ${k} commands`, k >= n - 1);
for (const d of [-0.5, -1, -2, -3, -3.3, -3.5, -3.811]) run([...file.commands.slice(0, n - 1), { ...last, step: { ...last.step, params: { ...last.step.params, depth: d } } }], `wall pushed ${d}`);
run([...file.commands.slice(0, n - 2), last], "no fillet, wall -3.811", true);
// how much of the round wall the mesh has, at the saved depth and at one that works (the wall should be about 2*pi*r*10 below the pockets + 2 strips of r*2*asin(8/r)*15 beside them)
for (const d of [-3.3, -3.811]) {
  const cmds = [...file.commands.slice(0, n - 1), { ...last, step: { ...last.step, params: { ...last.step.params, depth: d } } }];
  const o = S.openSession(kernel, JSON.stringify({ ...file, commands: cmds, cursor: cmds.length, state: undefined, project: undefined }));
  const r = kernel.evaluate(graphOf(S.scene(o.value)));
  const v = r.mesh.vertices, t = r.mesh.triangles, R = 16.311 + d;
  const f = r.faces.find((x) => !x.n && Math.abs((x.radius ?? 0) - R) < 0.01);
  let area = 0; const zs = [];
  for (let k = f.start; k < f.start + f.count; k += 3) { const [a, b, c] = [t[k], t[k + 1], t[k + 2]].map((i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; zs.push((a[2] + b[2] + c[2]) / 3); }
  const want = 2 * Math.PI * R * 10 + 2 * R * 2 * Math.asin(8 / R) * 15;
  console.log(`wall pushed ${d}: wall face tris ${f.count / 3}, area ${area.toFixed(0)} of about ${want.toFixed(0)}; triangles with their middle above the pockets' floor (z > 20.7): ${zs.filter((z) => z > 20.7).length}, below: ${zs.filter((z) => z <= 20.7).length}`);
}
