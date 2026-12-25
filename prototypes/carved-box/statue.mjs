// A statue as a mesh body: read it, cut it, stand it on a base made by the kernel, split it and key it, and time each.
//   node statue.mjs                 a generated stand-in (not a scan)
//   node statue.mjs model.stl|.obj  a file, scaled to 120 mm tall (add `yup` if the file has Y upward)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseStl, parseObj, weld, MAX_READ_TRIANGLES, MAX_MESH_TRIANGLES } from "../../app/src/compiler/meshfile.ts";
import { fillHoles, decimate, meshVolume } from "../../app/src/compiler/meshrepair.ts";
import { Manifold, Mesh, toMesh, NAMES } from "./model.mjs";
import { picture } from "./picture.mjs";

const { makeCylinder, draw } = await import("../../app/node_modules/replicad/dist/replicad.js");
mkdirSync("out", { recursive: true });
const HEIGHT = 120;
const id = (name) => NAMES.indexOf(name);
const say = (label, t0, m) => console.log(`  ${label.padEnd(44)} ${(performance.now() - t0).toFixed(0).padStart(6)} ms${m ? `   ${m.status()}, ${m.decompose().length} piece(s), genus ${m.genus()}, ${m.numTri()} triangles, ${(m.volume() / 1000).toFixed(1)} cm3` : ""}`);
const timed = (label, f) => { const t0 = performance.now(), m = f(); m.numTri(); say(label, t0, m); return m; }; // (Manifold works when asked: asking for a count makes it work now)

/** A head and shoulders with hair and drapery, from a distance field: detail enough to lose, and no one's work. */
function standIn(edge) {
  const ell = (p, c, r) => { const k = Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]); return (1 - k) * Math.min(...r); }; // (about the distance inside)
  const join = (a, b, s = 4) => { const h = Math.max(s - Math.abs(a - b), 0) / s; return Math.max(a, b) + (h * h * s) / 4; };
  const sdf = (p) => {
    const [x, y, z] = p;
    let d = ell(p, [0, 0, 24], [42, 24, 30]);                            // shoulders
    d = join(d, ell(p, [0, 0, 62], [13, 13, 22]));                       // neck
    d = join(d, ell(p, [0, -2, 91], [22, 25, 29]));                      // head
    d = join(d, ell(p, [0, -27, 87], [4, 7, 8]), 3);                     // nose
    for (const s of [-1, 1]) d = Math.min(d, -ell(p, [s * 9, -26, 95], [5, 5, 3.5])); // eye hollows
    if (z > 88 && y > -16) d += 1.4 * Math.sin(0.9 * x + 2 * Math.sin(0.22 * z)) * Math.sin(0.8 * y + 1.5 * Math.sin(0.2 * x)); // hair
    if (z < 48) d += 1.6 * Math.sin(0.55 * x + 3 * Math.sin(0.09 * z + 0.05 * x));                                              // folds
    return Math.min(d, z);                                               // flat underneath
  };
  const all = Manifold.levelSet(sdf, { min: [-50, -40, -2], max: [50, 34, 124] }, edge, 0).decompose();
  return all.reduce((a, b) => (b.volume() > a.volume() ? b : a)); // (the noise leaves specks and bubbles of its own)
}
function writeStl(path, m) {
  const g = m.getMesh(), np = g.numProp, n = g.triVerts.length / 3, buf = Buffer.alloc(84 + n * 50);
  buf.writeUInt32LE(n, 80);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) buf.writeFloatLE(g.vertProperties[g.triVerts[t * 3 + k] * np + a], 84 + t * 50 + 12 + k * 12 + a * 4);
  writeFileSync(path, buf);
}

/** The file read and welded with the app's own code, stood 120 mm tall on z = 0, holes filled, as a Manifold. */
function read(path) {
  let t0 = performance.now();
  const bytes = readFileSync(path);
  const got = path.toLowerCase().endsWith(".obj") ? parseObj(bytes.toString()) : parseStl(bytes);
  if (!got.ok) throw new Error(got.error);
  let { mesh, dropped } = weld(got.value);
  say(`read and weld ${(bytes.length / 1e6).toFixed(1)} MB (${dropped} flat triangles dropped)`, t0);
  if (process.argv[3] === "yup") { const v = mesh.vertices; for (let i = 0; i < v.length; i += 3) [v[i + 1], v[i + 2]] = [-v[i + 2], v[i + 1]]; }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.vertices.length; i++) { lo[i % 3] = Math.min(lo[i % 3], mesh.vertices[i]); hi[i % 3] = Math.max(hi[i % 3], mesh.vertices[i]); }
  const s = HEIGHT / (hi[2] - lo[2]);
  mesh.vertices = mesh.vertices.map((v, i) => (v - (i % 3 === 2 ? lo[2] : (lo[i % 3] + hi[i % 3]) / 2)) * s);
  const make = () => Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: mesh.vertices, triVerts: mesh.triangles, faceID: new Uint32Array(mesh.triangles.length / 3).fill(id("front")) }));
  t0 = performance.now();
  try { const m = make(); say("made a mesh body as it came", t0, m); return { m, mesh }; }
  catch (e) { console.log(`  as it came it is not a closed solid (${e.message})`); }
  const filled = fillHoles(mesh, 2000);
  mesh = filled.mesh;
  console.log(`  holes filled: ${filled.filled}, left open: ${filled.left}`);
  const m = make(); say("made a mesh body after filling", t0, m); return { m, mesh };
}

function work(path, shots) {
  const { m: statue, mesh } = read(path);
  console.log(`  as the app imports it today: ${mesh.triangles.length / 3 > MAX_MESH_TRIANGLES ? "reduced first" : "kept"}`);
  if (mesh.triangles.length / 3 > MAX_MESH_TRIANGLES) {
    const t0 = performance.now(), small = decimate(mesh, 5400);
    say(`the app's reduction to ${small.triangles.length / 3} triangles (volume ${(((meshVolume(small) - meshVolume(mesh)) / meshVolume(mesh)) * 100).toFixed(2)} %)`, t0);
  }

  console.log("  -- as a mesh body, every triangle kept");
  timed("turn 30 degrees and scale 1.1", () => statue.rotate([0, 0, 30]).scale(1.1));
  const hole = toMesh(makeCylinder(5, 80, [0, -40, 34], [0, 1, 0]), () => "hole", 0.01);
  timed("drill a 10 mm hole (kernel's cylinder)", () => statue.subtract(hole));
  const box = statue.boundingBox();
  const trimmed = timed("trim 6 mm off the bottom", () => statue.trimByPlane([0, 0, 1], 6));
  // a turned (revolved) base, drawn and made by the kernel, reaching 1 mm up into the trimmed statue
  const r = Math.ceil(Math.max(box.max[0], -box.min[0], box.max[1], -box.min[1])) + 4;
  const profile = draw([0, -8]).lineTo([r, -8]).lineTo([r, -3]).lineTo([r - 4, 0]).lineTo([r - 4, 4]).lineTo([r - 8, 7]).lineTo([0, 7]).close().sketchOnPlane("XZ").revolve([0, 0, 1]);
  const base = toMesh(profile, () => "fillet", 0.01);
  const stood = timed("join a revolved base", () => trimmed.add(base));
  const AT = 58;
  const [top, bottom] = [timed("split: the part above 58 mm", () => stood.trimByPlane([0, 0, 1], AT)), timed("split: the part below", () => stood.trimByPlane([0, 0, -1], -AT))];

  // two dowels in the cut, placed by the app's rule: 5 mm with 1.5 mm of material round, else 3 mm with 0.9 (its second try for thin parts)
  let t0 = performance.now();
  const cyl = (rr, half, x, y) => Manifold.cylinder(2 * half, rr, rr, 48, true).translate([x, y, AT]);
  const search = ({ dia, depth, wall }) => {
    const room = dia / 2 + wall, open = [];
    for (const loop of stood.slice(AT).offset(-room, "Round").toPolygons()) for (let i = 0; i < loop.length; i += Math.max(1, Math.floor(loop.length / 200))) open.push(loop[i]);
    const fits = ([x, y]) => { const c = cyl(room, depth, x, y); return stood.intersect(c).volume() >= 0.98 * c.volume(); };
    const spots = [], apart = (q) => Math.hypot(q[0] - spots[0][0], q[1] - spots[0][1]);
    for (const q of [...open].sort((a, b) => b[0] - a[0])) if (fits(q)) { spots.push(q); break; }
    if (spots.length) for (const q of [...open].sort((a, b) => apart(b) - apart(a))) if (apart(q) > 2 * room && fits(q)) { spots.push(q); break; }
    return { dia, depth, spots };
  };
  let found = search({ dia: 5, depth: 8, wall: 1.5 });
  if (!found.spots.length) found = search({ dia: 3, depth: 5.4, wall: 0.9 });
  const { dia, depth, spots } = found;
  say(`find places for ${spots.length} dowel(s) of ${dia} mm`, t0);
  const pins = spots.map(([x, y]) => cyl((dia + 0.2) / 2, depth + 0.2, x, y));
  const keyed = [top, bottom].map((p, i) => timed(`cut the dowel holes, ${i ? "lower" : "upper"} piece`, () => pins.reduce((a, c) => a.subtract(c), p)));
  for (const [label, m] of [["joined to the base", stood], ["upper piece", keyed[0]], ["lower piece", keyed[1]]]) console.log(`  shells of ${label}, mm3 (below zero: a closed hollow inside): ${m.decompose().map((q) => q.volume().toFixed(1)).join(", ")}`);

  t0 = performance.now();
  keyed.forEach((p, i) => writeStl(`out/statue-${i ? "lower" : "upper"}.stl`, p));
  say("write both pieces as STL", t0);
  shots.push(["as read", statue], ["drilled, trimmed, on a turned base", stood.subtract(hole)], ["split and keyed (upper piece lifted)", Manifold.compose([keyed[0].translate([0, 0, 28]), keyed[1]])]);
}

const shots = [];
const given = process.argv[2];
if (given) { console.log(`\n${given}`); work(given, shots); }
else for (const [label, edge] of [["stand-in, coarse", 1.25], ["stand-in, fine", 0.68], ["stand-in, very fine", 0.4]]) {
  const t0 = performance.now(), m = standIn(edge), n = m.numTri();
  console.log(`\n${label}: ${n} triangles (made in ${(performance.now() - t0).toFixed(0)} ms)`);
  if (n > MAX_READ_TRIANGLES) console.log(`  more than the ${MAX_READ_TRIANGLES} the app reads today: read here without that limit`);
  writeStl("out/standin.stl", m);
  if (n <= MAX_READ_TRIANGLES) work("out/standin.stl", label === "stand-in, coarse" ? shots : []);
  else {
    // the app's reader refuses it, so only the mesh operations are timed
    timed("drill a 10 mm hole", () => m.subtract(toMesh(makeCylinder(5, 80, [0, -40, 34], [0, 1, 0]), () => "hole", 0.01)));
    timed("split at 58 mm, one side", () => m.trimByPlane([0, 0, 1], 58));
  }
}
if (shots.length) await picture(shots, "out/statue.png", { centre: [0, 0, 62], scale: 3.6 });
