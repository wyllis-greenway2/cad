// Can a carving keep hold of its face with the app's own lasting names while the model changes?   node naming.mjs
// The exact body comes from the app's kernel and the faces from the app's `bodyParts`, as the page sees them.
import { kernel, bodyParts, FRONT, LEFT, sketch, block, turn, slot, add, sub, dot, rot, points, named, FRAMES, frameOf, solid, carve } from "./faces.mjs";

// [name, ops, how the same place on the body is carried to where it now is]
const same = (p) => p;
const cases = [
  ["as made", block(), same],
  ["made taller", block({ h: 55 }), same],
  ["right side pulled in (sketch)", block({ x1: 46 }), same],
  ["left side pulled in (sketch)", block({ x0: 14 }), (p) => add(p, [14, 0, 0])],
  ["front pushed in 8 by its name", [...block(), { id: "p", type: "faceExtrude", target: "x_a", ref: { name: FRONT, n: [0, -1, 0], d: 0, point: [30, 0, 20] }, distance: -8 }], (p) => add(p, [0, 8, 0])],
  ["a back corner cut off (new sketch line)", [sketch([[0, 0], [60, 0], [60, 20], [50, 30], [0, 30]], ["l_front", "l_right", "l_new", "l_back", "l_left"]), block()[1]], same],
  ["moved", [...block(), { id: "t", type: "transform", mode: "move", target: "x_a", vec: [25, -10, 5], axis: 0, value: 0 }], (p) => add(p, [25, -10, 5])],
  ["turned 90 about upright", [...block(), turn(2, 90)], rot(2, 90)],
  ["turned 30 about upright", [...block(), turn(2, 30)], rot(2, 30)],
  ["turned 180 about upright", [...block(), turn(2, 180)], rot(2, 180)],
  ["tipped over 90", [...block(), turn(0, 90)], rot(0, 90)],
  ["turned 90 about the face's own direction", [...block(), turn(1, 90)], rot(1, 90)],
  ["front left edge rounded 5", [...block(), { id: "f", type: "edgeMod", target: "x_a", mode: "fillet", value: 5, ref: [{ name: [FRONT, LEFT].sort().join("|"), a: [0, 0, 0], b: [0, 0, 40], mid: [0, 0, 20] }] }], same],
  ["slot down through the front", [...block(), ...slot("cut", "x_a", [[25, -5], [35, -5], [35, 12], [25, 12]], 40)], same],
  ["notch in the front, from the bottom", [...block(), ...slot("cut", "x_a", [[25, -5], [35, -5], [35, 12], [25, 12]], 15)], same],
  ["split in two by the part splitter", [...block(), { id: "g", type: "split", target: "x_a", grid: { x: [30], y: [], z: [] }, spread: 10 }], null],
  ["front line drawn again (new id)", [sketch([[0, 0], [60, 0], [60, 30], [0, 30]], ["l_again", "l_right", "l_back", "l_left"]), block()[1]], same],
];

let base = null;
for (const [name, ops, carried] of cases) {
  const result = kernel.evaluate({ params: {}, names: true, ops }, { tolerance: 0.01, angular: 0.1 });
  const failed = result.ops.filter((o) => o.error);
  console.log(`\n${name}${failed.length ? "  STEP ERROR: " + failed.map((o) => o.error).join("; ") : ""}`);
  const parts = bodyParts(result), faces = named(parts, FRONT, result);
  if (!faces.length) { console.log(`  face NOT FOUND: the step would be marked broken. Flat faces now: ${parts.filter((p) => p.kind === "plane" && p.stable).map((p) => p.stable).join(", ")}`); continue; }
  console.log(`  face found: ${faces.length} piece(s): ${faces.map((p) => p.stable).join(", ")}${result.bodies?.length > 1 ? ` on ${new Set(faces.map((p) => p.of)).size} of ${result.bodies.length} bodies` : ""}`);
  // every flat face that looks the way the carved face does, to see what the pieces of a divided face are called
  if (/slot down|splitter/.test(name)) for (const p of parts.filter((p) => p.kind === "plane" && p.stable && dot(p.kernelPlane.n, faces[0].kernelPlane.n) > 0.999)) { const xs = points(p).map((q) => q[0]); console.log(`    facing the same way: ${p.stable}  x ${Math.min(...xs).toFixed(0)}..${Math.max(...xs).toFixed(0)}${p.of ? "  body " + p.of : ""}`); }
  base ??= Object.fromEntries(Object.keys(FRAMES).map((k) => [k, frameOf(k, faces, parts, result)]));
  for (const kind of Object.keys(FRAMES)) {
    const f = frameOf(kind, faces, parts, result);
    if (typeof f === "string") { console.log(`  ${kind.padEnd(9)} LOST: ${f}`); continue; }
    if (!carried) { console.log(`  ${kind.padEnd(9)} one pattern ${f.width.toFixed(1)} wide from x ${f.o[0].toFixed(1)}`); continue; }
    // where the pattern should be: the first one, carried as the body was
    const was = base[kind], u = sub(carried(add(was.o, was.u)), carried(was.o));
    const angle = (Math.acos(Math.max(-1, Math.min(1, dot(u, f.u)))) * 180) / Math.PI, slid = dot(sub(f.o, carried(was.o)), u);
    console.log(`  ${kind.padEnd(9)} ${angle < 0.01 && Math.abs(slid) < 0.01 ? "stays put" : `WRONG: turned ${angle.toFixed(0)} deg, slid ${slid.toFixed(1)} mm`}`);
  }
  const f = frameOf("neighbour", faces, parts, result);
  if (typeof f !== "string") {
    try {
      const out = carve(solid(result), faces, f);
      console.log(`  carved: ${out.status()}, ${out.decompose().length} piece(s)`);
    } catch (e) { console.log(`  carve failed: ${e.message}`); }
  }
}

