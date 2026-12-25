// Runs the cases and prints what happened; writes out/*.stl and out/cases.png.   node run.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { build, report, depthAt, layout, NAMES } from "./model.mjs";
import { picture } from "./picture.mjs";

const BOX = { x0: 0, x1: 60, y0: 0, y1: 30, z0: 0, z1: 40 };
const CARVE = { pitch: 10, width: 7, depth: 3, ripple: 0.6, follow: "edge" };
const base = { box: BOX, carve: CARVE };
const withBox = (change, r = base) => ({ ...r, box: { ...r.box, ...change } });
const f = (v, n = 2) => v.toFixed(n);

/** What the recipe should weigh, worked out apart from the mesh cut: the box less the depth summed over the carved face. */
function carvedAway(recipe) {
  const b = recipe.box, lay = layout(recipe.carve, b), s = 0.05;
  const nx = Math.round((b.x1 - b.x0) / s), nz = Math.round((b.z1 - b.z0) / s);
  let sum = 0;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) sum += depthAt(recipe.carve, lay, b.x0 + (i + 0.5) * s, b.z0 + (k + 0.5) * s);
  return sum * s * s;
}
const boxVolume = (b) => (b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0);

const cases = [
  ["1 as made", base],
  ["2 pull the right side in 14", withBox({ x1: 46 })],
  ["3a pull the left side in 14, pattern on the edge", withBox({ x0: 14 })],
  ["3b pull the left side in 14, pattern fixed in space", withBox({ x0: 14 }, { ...base, carve: { ...CARVE, follow: "model" } })],
  ["3c pull the right side in 14, flutes respaced", withBox({ x1: 46 }, { ...base, carve: { ...CARVE, follow: "refit" } })],
  ["4 pull the carved side in 8", withBox({ y0: 8 })],
  ["5 hole 8 wide, 12 deep, into the carving", { ...base, holes: [{ x: 30, z: 20, r: 4, deep: 12 }] }],
  ["6 the same hole after the pull of 4", { ...withBox({ y0: 8 }), holes: [{ x: 30, z: 20, r: 4, deep: 12 }] }],
  ["7 top front edge rounded 5, then carved", { ...base, fillet: 5 }],
  ["8 face narrower than one flute", withBox({ x1: 8 })],
];

mkdirSync("out", { recursive: true });
const shots = [];
for (const [name, recipe] of cases) {
  const r = build(recipe), q = report(r.mesh);
  console.log(`\n${name}\n  ${q.status}, pieces ${q.pieces}, genus ${q.genus}, ${q.triangles} triangles, ${f(r.ms, 0)} ms (kernel ${f(r.kernelMs, 0)})`);
  r.notes.forEach((n) => console.log("  " + n));
  if (!r.notes.length && !recipe.holes && !recipe.fillet) {
    const want = boxVolume(recipe.box) - carvedAway(recipe);
    console.log(`  volume ${f(q.volume)}, worked out apart ${f(want)}, difference ${f(q.volume - want, 3)} mm3`);
  } else console.log(`  volume ${f(q.volume)}`);
  console.log("  area by the face it came from: " + NAMES.filter((n) => q.area[n] > 0.01).map((n) => `${n} ${f(q.area[n], 1)}`).join(", "));
  const b = recipe.box;
  console.log(`  (plain: front ${f((b.x1 - b.x0) * (b.z1 - b.z0), 0)}, top ${f((b.x1 - b.x0) * (b.y1 - b.y0), 0)})`);
  writeStl(`out/case-${name.split(" ")[0]}.stl`, r.mesh);
  shots.push([name, r.mesh]);
}

console.log("\nflush against lifted tool (case 1, no ripple so there are plain strips between the flutes)");
for (const lift of [0, 0.001]) {
  const q = report(build({ box: BOX, carve: { ...CARVE, ripple: 0 } }, { lift }).mesh);
  console.log(`  lift ${lift}: ${q.status}, pieces ${q.pieces}, genus ${q.genus}, smallest piece ${q.smallest.toExponential(2)} mm3, volume ${f(q.volume, 3)}, front left ${f(q.area.front, 1)}, carving ${f(q.area.carving, 1)}`);
}

console.log("\nhow fine the carving is against triangles and time (case 1)");
for (const step of [1, 0.5, 0.3, 0.2, 0.1]) {
  const r = build(base, { step }), q = report(r.mesh);
  writeStl("out/sweep.stl", r.mesh);
  console.log(`  grid ${step} mm: ${q.triangles} triangles, ${f(r.ms, 0)} ms, volume off by ${f(q.volume - (boxVolume(BOX) - carvedAway(base)), 2)} mm3`);
}

await picture(shots, "out/cases.png");

function writeStl(path, mesh) {
  const m = mesh.getMesh(), np = m.numProp, n = m.triVerts.length / 3, buf = Buffer.alloc(84 + n * 50);
  buf.writeUInt32LE(n, 80);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) buf.writeFloatLE(m.vertProperties[m.triVerts[t * 3 + k] * np + a], 84 + t * 50 + 12 + k * 12 + a * 4);
  writeFileSync(path, buf);
}
