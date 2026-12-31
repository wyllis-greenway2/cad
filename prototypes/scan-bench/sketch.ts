// every traced case made into a sketch by the app's own code: are the constraints taken?
import fs from "node:fs";
const A = new URL("../../app/src/", import.meta.url).pathname;
const { createSession, scene } = await import(A + "interaction/session.ts");
const { kernel } = await import(A + "compiler/kernel/index.ts");
const { makeScanSketch } = await import(A + "scan2d/interaction/scan.ts");
const { tracePhoto, cleanUp } = await import(A + "scan2d/compiler/scantrace.ts");
for (const base of process.argv.slice(2)) {
  const [w, h] = fs.readFileSync(base + ".dim", "utf8").split(" ").map(Number);
  const traced = tracePhoto({ data: new Uint8ClampedArray(fs.readFileSync(base + ".rgba")), w, h });
  const name = base.split("/").pop();
  if (!traced) { console.log(name, "nothing"); continue; }
  for (const level of (process.env.LEVELS ?? "1,3").split(",").map(Number)) {
    let t = performance.now();
    const r = cleanUp(traced, level);
    const tc = performance.now() - t; t = performance.now();
    const before = createSession(kernel);
    const out = makeScanSketch(before, r, 100);
    const rel = scene(out.session).relations;
    const by: Record<string, number> = {};
    for (const x of Array.isArray(rel) ? rel : Object.values(rel) as any[]) by[x.kind] = (by[x.kind] ?? 0) + 1;
    const plain = makeScanSketch(before, { ...r, level: 0 }, 100).session;
    const corners = (x: any) => Object.values(scene(x).parts).filter((p: any) => p.kind === "corner") as any[];
    const by0 = new Map(corners(plain).map((c) => [JSON.stringify(c.ref), c.at]));
    let moved = 0; for (const c of corners(out.session)) { const a = by0.get(JSON.stringify(c.ref)) as number[] | undefined; if (a) moved = Math.max(moved, Math.hypot(a[0]! - c.at[0], a[1]! - c.at[1], a[2]! - c.at[2])); }
    console.log(name, "moved", moved.toFixed(3), "mm; held", Object.values(by).reduce((a, b) => a + b, 0));
    console.log(name, "L" + level, out.made ? "made" : "NOT MADE", r.pieces.length, "pieces", JSON.stringify(by), "clean", (tc / 1000).toFixed(1), "sketch", ((performance.now() - t) / 1000).toFixed(1), out.session.message ?? "");
  }
}
