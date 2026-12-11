// model_98 (`in_2563`): the body with a wedge and loose lines beside the wall's fillet. Replays the file's steps one more at a time, then the last pull (the floor, up) at a row of depths, and says what the kernel made each time.
// Run from app/:  node --experimental-strip-types ../prototypes/bug-hunt/replay-98.mjs
import { readFileSync } from "node:fs";
const APP = new URL("../../app/src/", import.meta.url).pathname;
const { kernel } = await import(APP + "compiler/kernel/index.ts");
await kernel.init();
const S = await import(APP + "interaction/session.ts");
const { graphOf } = await import(APP + "compiler/compile.ts");
const file = JSON.parse(readFileSync(new URL("./model_98.json", import.meta.url).pathname, "utf8"));
const run = (commands, label) => {
  const o = S.openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length, state: undefined }));
  if (!o.ok) { console.log(label, "open failed:", o.error); return; }
  const r = kernel.evaluate(graphOf(S.scene(o.value)));
  const last = r.ops[r.ops.length - 1];
  console.log(label.padEnd(26), "vol", r.volume?.toFixed(1), "faces", r.faces?.length, "edges", r.edges?.length, "errors", JSON.stringify(r.errors ?? {}), "| ops:", r.ops.map((x) => `${x.type}${x.note ? "(" + x.note + ")" : ""}`).join(" "), "| last keys:", Object.keys(last ?? {}).join(","));
  return r;
};
for (let k = 6; k <= file.commands.length; k++) run(file.commands.slice(0, k), `first ${k} commands`);
for (const d of [1, 3, 5, 6, 7, 8, 9, 10, 11, 11.8]) run([...file.commands.slice(0, 13), { ...file.commands[13], step: { ...file.commands[13].step, params: { ...file.commands[13].step.params, depth: d } } }], `floor pulled ${d}`);
// the same last pull without the chamfer step before it
run([...file.commands.slice(0, 11), file.commands[12], file.commands[13]], "no chamfer, floor 11.8");
// what the fillet's step says of itself with the floor pulled, in full
{
  const o = S.openSession(kernel, JSON.stringify({ ...file, state: undefined }));
  const r = kernel.evaluate(graphOf(S.scene(o.value)));
  for (const x of r.ops.slice(-3)) console.log(JSON.stringify(x, (k, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)).slice(0, 1500));
  console.log("faces:"); for (const f of r.faces) console.log(" ", JSON.stringify({ name: f.name ?? f.stable, type: f.type ?? f.kind, n: f.normal?.map((x) => +x.toFixed(2)), area: f.area && +f.area.toFixed(2), bbox: f.bbox && [f.bbox.min, f.bbox.max].map((p) => p.map((x) => +x.toFixed(2))) }).slice(0, 300), "| keys", Object.keys(f).join(","));
}
// the faces of the body at three states: before the floor's pull, with it by 1, with it by 11.8
for (const [label, cmds] of [["before the floor's pull", file.commands.slice(0, 13)], ["floor pulled 1", [...file.commands.slice(0, 13), { ...file.commands[13], step: { ...file.commands[13].step, params: { ...file.commands[13].step.params, depth: 1 } } }]], ["floor pulled 11.8", file.commands]]) {
  const o = S.openSession(kernel, JSON.stringify({ ...file, commands: cmds, cursor: cmds.length, state: undefined }));
  const r = kernel.evaluate(graphOf(S.scene(o.value)));
  console.log(label); for (const f of r.faces) console.log("   ", f.n ? `flat n ${f.n.map((x) => +x.toFixed(3))} d ${(+f.d).toFixed(3)}` : `${f.surface} r ${f.radius ?? ""} lo ${JSON.stringify(f.lo)} hi ${JSON.stringify(f.hi)}`, "tris", f.count / 3);
}
