// Random box documents (integer grid, few levels, so merges are common). node fuzz.mjs <rule> <seed> <docs> [novote]
import * as E from "./engine.mjs";
import { judge, boundary, stepBoxes } from "./oracle.mjs";
const [rule = "shadow", seed = 1, N = 300, nv, aimed] = process.argv.slice(2);
E.options.rule = rule; E.options.oriented = true; E.options.vote = nv !== "novote";
let a = +seed;
const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
const box = (id, x0, y0, x1, y1, z, h, mode) => ({ id, op: "extrude", sketch: rect(id + "l", x0, y0, x1, y1), at: z, h, mode, body: "s1" });
function doc() {
  const d = [box("s1", 0, 0, int(3, 6), int(2, 4), 0, int(1, 2), "new")];
  const n = int(2, 4);
  for (let i = 0; i < n; i++) {
    const id = "s" + (i + 2), cutting = rnd() < 0.4;
    const x = int(0, 6), y = int(0, 3), w = int(1, 4), h = int(1, 3);
    const z = cutting ? int(0, 1) : rnd() < 0.7 ? 0 : 1, t = cutting ? int(1, 3) : rnd() < 0.7 ? 2 - z : 1;
    d.push(box(id, x, y, x + w, y + h, z, t, cutting ? "cut" : "fuse"));
  }
  return d;
}
const tally = {}, ex = [];
let done = 0, merged = 0;
for (let n = 0; done < +N && n < +N * 3; n++) {
  const d = doc(), k = int(1, d.length - 1);
  const cells = [...boundary(d.slice(0, k).reduce(stepBoxes, []))].sort();
  const at = cells[int(0, cells.length - 1)];
  if (aimed === "aimed") { // one more cut aimed at what one source box contributed to the picked plane (all of it, or half)
    const [ax, sg, p, u, w] = at.split(",").map(Number), o = [0, 1, 2].filter((i) => i !== ax), inner = sg > 0 ? p - 1 : p;
    const v = [u, w]; v.splice(ax, 0, inner);
    const holding = d.slice(0, k).map((s) => stepBoxes([], s)[0]).filter((x) => x.add && [0, 1, 2].every((i) => v[i] >= x.b[i] && v[i] < x.b[i + 3]));
    if (holding.length) {
      const b = [...holding[int(0, holding.length - 1)].b];
      b[ax] = inner - (rnd() < 0.5 ? 1 : 0); b[ax + 3] = inner + 1 + (rnd() < 0.5 ? 1 : 0);
      if (rnd() < 0.3) { const i = o[int(0, 1)]; if (b[i + 3] - b[i] > 1) b[i + 3] = b[i] + Math.floor((b[i + 3] - b[i]) / 2); }
      d.push(box("z", b[0], b[1], b[3], b[4], b[2], b[5] - b[2], "cut"));
    }
  }
  let r;
  try { r = judge({ doc: d, k, at }); } catch (e) { r = { v: "BUILD-ERR", why: E.say(e) }; }
  if (r.v === "BUILD-ERR") { tally[r.v] = (tally[r.v] ?? 0) + 1; continue; }
  done++; tally[r.v] = (tally[r.v] ?? 0) + 1;
  if (!r.v.startsWith("ok") && ex.filter((x) => x.v === r.v).length < 4) ex.push({ v: r.v, why: r.why, k, at, boxes: d.map((s) => `${s.id}:${s.mode}:${stepBoxes([], s)[0].b}`) });
}
console.log(rule, nv ?? "", aimed ?? "", "seed", seed, "judged", done, JSON.stringify(tally));
for (const x of ex) console.log(JSON.stringify(x));
