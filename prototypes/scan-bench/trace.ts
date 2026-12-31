// reads <name>.rgba + <name>.dim, writes <name>.json: the app's own part trace at every cleanup level
import fs from "node:fs";
const root = process.env.SCAN ?? new URL("../../app/src/scan2d/compiler", import.meta.url).pathname;
const { tracePhoto, cleanUp } = await import(root + "/scantrace.ts");
for (const base of process.argv.slice(2)) {
  const [w, h] = fs.readFileSync(base + ".dim", "utf8").split(" ").map(Number);
  const data = new Uint8ClampedArray(fs.readFileSync(base + ".rgba"));
  const out: any = { w, h, levels: [] };
  try {
    let t0 = performance.now();
    const sheet = fs.existsSync(base + ".sheet") ? fs.readFileSync(base + ".sheet", "utf8") : null; // (the paper under the part)
    const traced = tracePhoto({ data, w, h }, true, sheet);
    out.traceMs = performance.now() - t0;
    if (traced && traced !== "nosheet") {
      out.loops = traced.loops.map((l: any) => l.filter((_: any, i: number) => i % 2 === 0));
      for (const level of (process.env.LEVELS ?? "0,1,2,3").split(",").map(Number)) {
        t0 = performance.now();
        const r = cleanUp(traced, level);
        out.levels.push({ level, ms: performance.now() - t0, pieces: r.pieces, lines: r.lines, length: r.length, sheet: r.sheet });
      }
    }
  } catch (e: any) { out.error = String(e.stack ?? e); }
  fs.writeFileSync(base + ".json", JSON.stringify(out));
}
