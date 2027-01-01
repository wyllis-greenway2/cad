// The app's automatic cleanup on a scan's model, as the app runs it with its own settings: node clean.mjs in.stl out.stl <app>
import { readFileSync, writeFileSync } from "node:fs";
const [from, to, app] = process.argv.slice(2);
const { scanned, cleaned } = await import(`${app}/src/scanvideo/compiler/clean.ts`);
const data = readFileSync(from);
let soup;
if (data.subarray(0, 5).toString() === "solid" && data.subarray(0, 400).includes("facet")) soup = Float32Array.from(data.toString().split("\n").filter((l) => l.trim().startsWith("vertex")).flatMap((l) => l.trim().split(/\s+/).slice(1, 4).map(Number)));
else {
  const n = data.readUInt32LE(80);
  soup = new Float32Array(9 * n);
  for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) soup[9 * t + k] = data.readFloatLE(84 + 50 * t + 12 + 4 * k);
}
const s = scanned(soup), r = cleaned(s, { within: s.within, width: s.width, smooth: true, flat: true, round: true });
const out = Buffer.alloc(84 + 50 * (r.triangles.length / 3));
out.writeUInt32LE(r.triangles.length / 3, 80);
for (let t = 0; t < r.triangles.length / 3; t++) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) out.writeFloatLE(r.vertices[3 * r.triangles[3 * t + k] + a], 84 + 50 * t + 12 + 12 * k + 4 * a);
writeFileSync(to, out);
