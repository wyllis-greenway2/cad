// The two gaps naming.mjs found: a raised wall beside the carved face, and the part splitter.   node gaps.mjs
import { kernel, bodyParts, Manifold, CARVE, FRONT, sketch, block, named, frameOf, solid, carvingFor, carve } from "./faces.mjs";

const tess = { tolerance: 0.01, angular: 0.1 };
const run = (ops) => kernel.evaluate({ params: {}, names: true, ops }, tess);
const carved = (ops) => {
  const result = run(ops), parts = bodyParts(result), faces = named(parts, FRONT, result), f = frameOf("neighbour", faces, parts, result), body = solid(result);
  const { tool, walls } = carvingFor(body, faces, f);
  return { result, body, tool, walls, out: body.subtract(tool) };
};
const state = (m) => `${m.status()}, ${m.decompose().length} piece(s), genus ${m.genus()}`;
const n = (v) => v.toFixed(1);

console.log("A. walls beside the carved face");
const outline = (pts) => [sketch(pts, ["l_front", "l_wall", "l_low", "l_right", "l_back", "l_left"].slice(0, pts.length)), block()[1]];
const wallCases = [
  ["a plain block (every edge open)", block(), null],
  ["a raised wall at one end", outline([[0, 0], [40, 0], [40, -10], [60, -10], [60, 30], [0, 30]]), Manifold.cube([19.9, 10, 40]).translate([40.05, -10, 0])],
  ["a raised part only half as tall", [...block(), { id: "s_b", type: "sketch", shape: "polygon", points: [[40, -10], [60, -10], [60, 0], [40, 0]], sides: ["b1", "b2", "b3", "b4"], plane: "XY", origin: 0 }, { id: "x_b", type: "extrude", profile: "s_b", target: "x_a", distance: 20, mode: "add" }], Manifold.cube([19.9, 10, 20]).translate([40.05, -10, 0])],
];
for (const [name, ops, beyond] of wallCases) {
  const c = carved(ops), errors = c.result.ops.filter((o) => o.error).map((o) => o.error);
  const lost = beyond ? c.body.intersect(beyond).volume() - c.out.intersect(beyond).volume() : 0;
  console.log(`  ${name}: ${errors.length ? "STEP ERROR " + errors : state(c.out)}, edges stopped at ${c.walls}, taken from beyond the wall ${n(lost)} mm3, carved away ${n(c.body.volume() - c.out.volume())} mm3`);
}

// ---- the part splitter, on a 12 mm plate, one cut across with dowels ----
const DOWEL = { dia: 5, depth: 8, clearance: 0.2, wall: 1.5 }, AT = 30, SPREAD = 10;
const plate = block({ y1: 12 });
const split = (dowel) => ({ id: "g", type: "split", target: "x_a", grid: { x: [AT], y: [], z: [] }, spread: SPREAD, ...(dowel ? { dowel } : {}) });

console.log("\nB1. the app's splitter cuts the plain plate, the carving is put on its pieces afterwards");
{
  const { tool } = carved(plate);
  const keyed = solid(run([...plate, split(DOWEL)])), unkeyed = solid(run([...plate, split()]));
  const moves = [0, 1].map((i) => [60 + 20 + i * SPREAD, 0, 0]); // (where `splitGrid` puts the two pieces: its own rule, written again here)
  let into = 0, all = 0;
  for (const [i, move] of moves.entries()) {
    const cell = Manifold.cube([AT, 60, 60]).translate([i * AT + move[0], -20, -10]);
    const holes = unkeyed.intersect(cell).subtract(keyed.intersect(cell));
    all += holes.volume();
    into += holes.intersect(tool.translate(move)).volume();
  }
  console.log(`  dowel holes ${n(all)} mm3, of which ${n(into)} mm3 is where the carving takes material: ${into > 0.5 ? "the holes break into the carving" : "clear"}`);
}

console.log("\nB2. the carved mesh is cut, and the dowels are placed in what is left");
{
  const { tool, out: whole } = carved(plate);
  const cells = [0, 1].map((i) => Manifold.cube([AT, 60, 60]).translate([i * AT, -20, -10]));
  let pieces = cells.map((c) => whole.intersect(c));
  // a pin or a hole lying along x through (AT, y, z)
  const along = (r, half, y, z) => Manifold.cylinder(2 * half, r, r, 64, true).rotate([0, 90, 0]).translate([AT, y, z]);
  const room = DOWEL.dia / 2 + DOWEL.wall;
  const fits = (y, z) => { const c = along(room, DOWEL.depth, y, z); return whole.intersect(c).volume() >= 0.98 * c.volume(); };
  const open = [];
  for (let y = 0.25; y < 12; y += 0.5) for (let z = 0.5; z < 40; z += 1) if (fits(y, z)) open.push([y, z]);
  const far = (from) => [...open].sort((a, b) => Math.hypot(b[0] - from[0], b[1] - from[1]) - Math.hypot(a[0] - from[0], a[1] - from[1]))[0];
  const spots = open.length ? [far([6, 20]), far(far([6, 20]))] : [];
  const holes = spots.map(([y, z]) => along((DOWEL.dia + DOWEL.clearance) / 2, DOWEL.depth + DOWEL.clearance, y, z));
  const before = pieces.map((p) => p.volume());
  for (const h of holes) pieces = pieces.map((p) => p.subtract(h));
  console.log(`  room for a dowel at ${open.length} places tried; used ${spots.map(([y, z]) => `(${y} in from the plain face, ${z} up)`).join(" ")}`);
  console.log(`  holes where the carving takes material: ${n(holes.reduce((s, h) => s + h.intersect(tool).volume(), 0))} mm3`);
  pieces.forEach((p, i) => console.log(`  piece ${i + 1}: ${state(p)}, holes took ${n(before[i] - p.volume())} mm3, ${p.numTri()} triangles`));
  console.log(`  the two pieces before holes add to ${n(before[0] + before[1])}, the carved plate is ${n(whole.volume())} mm3`);
}
