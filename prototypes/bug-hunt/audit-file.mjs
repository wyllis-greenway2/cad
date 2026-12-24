import { readFileSync } from "node:fs"; import { openText, auditScene, kernelStats, S } from "./nk.mjs";
const r = openText(readFileSync(process.argv[2], "utf8"));
if (r.error) { console.log("ERROR", r.error); process.exit(); }
const a = auditScene(r.scene);
console.log(JSON.stringify(a.bodies), "faces", a.nFaces, "slivers", JSON.stringify(a.slivers));
for (const f of a.faces) console.log(" ", f.area, JSON.stringify(f.size), f.ref);
console.log("stats", JSON.stringify(kernelStats).slice(0, 600));
console.log("session keys", Object.keys(r.session).join(","), "| scene keys", Object.keys(r.scene).join(","));
const steps = r.scene.steps; console.log(JSON.stringify(steps.map((s) => ({ id: s.id, type: s.type, error: s.error, note: s.note, warn: s.warning }))));
