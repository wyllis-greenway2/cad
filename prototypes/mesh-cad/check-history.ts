// Mesh to CAD (`dec_mesh_to_cad`): does a recipe made into history steps (`app/src/meshcad/interaction/history.ts`) build in the real kernel?
// Run: node prototypes/mesh-cad/check-history.ts [name-filter]
// For each case: ok or the error, the bodies made, the volume against the true one, the box against the expected one, the time, and whether Undo takes it away.
// Then (names that begin with "real"): recipes of the converter itself, from corpus parts brought in as mesh files, clean and as scans; and ("moved") an import whose body later steps moved.
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { createSession, scene, run, undoUser } from "../../app/src/interaction/session.ts";
import type { Session } from "../../app/src/interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../../app/src/interaction/importfile.ts";
import { exportFile } from "../../app/src/interaction/exportfile.ts";
import { splinePoints } from "../../app/src/operation/spline.ts";
import { commandsOf } from "../../app/src/meshcad/interaction/history.ts";
import type { Recipe, Frame, Loop, Outline, Region, Side, V2, V3 } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS } from "../../app/src/meshcad/compiler/types.ts";
import { convert } from "../../app/src/meshcad/compiler/convert.ts";
import { tessellate, volumeOfMesh } from "../../app/src/meshcad/compiler/tessellate.ts";
import { meshCadStanding, meshCadTarget, meshOfStep } from "../../app/src/interaction/meshcadtarget.ts";
import { applyPoint } from "../../app/src/operation/frames.ts";
import { CORPUS } from "./corpus.ts";
import { scanLike } from "./noise.ts";
import { stlBytes } from "./stl.ts";

await kernel.init();
const only = process.argv[2] ?? "";

// ---------- frames ----------
const WORLD: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** a frame turned about a skew axis and moved off the origin: no direction of it is along a world axis */
const TILTED: Frame = (() => {
  const k = [1, 2, 3].map((v) => v / Math.hypot(1, 2, 3)), a = 0.7, c = Math.cos(a), s = Math.sin(a);
  const rot = (v: number[]): V3 => { const kv = k[0]! * v[0]! + k[1]! * v[1]! + k[2]! * v[2]!; const cr = [k[1]! * v[2]! - k[2]! * v[1]!, k[2]! * v[0]! - k[0]! * v[2]!, k[0]! * v[1]! - k[1]! * v[0]!]; return [0, 1, 2].map((j) => v[j]! * c + cr[j]! * s + k[j]! * kv * (1 - c)) as V3; };
  return { o: [30, -20, 15], x: rot([1, 0, 0]), y: rot([0, 1, 0]), z: rot([0, 0, 1]) };
})();
const at = (f: Frame, x: number, y: number, z: number): V3 => [0, 1, 2].map((j) => f.o[j]! + f.x[j]! * x + f.y[j]! * y + f.z[j]! * z) as V3;

// ---------- the truth, worked out here and not by the app ----------
/** an outline as many points (an arc from its bulge, a curve as the app's spline through its points) */
function flat(o: Outline): V2[] {
  if ("r" in o) return Array.from({ length: 720 }, (_, i) => [o.c[0] + o.r * Math.cos((i / 720) * 2 * Math.PI), o.c[1] + o.r * Math.sin((i / 720) * 2 * Math.PI)] as V2);
  const out: V2[] = [];
  let a = o.start;
  for (const s of o.sides) {
    const b = s.to;
    if (s.kind === "arc" && s.bulge) {
      // the middle of the arc is `bulge` chords to the LEFT of the way from a to b (types.ts)
      const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0]!, d[1]!), left = [-d[1]! / L, d[0]! / L];
      const h = s.bulge * L, R = (L * L / 4 + h * h) / (2 * h); // (signed: the centre is R - h to the right of the middle of the arc)
      const c = [(a[0] + b[0]) / 2 + left[0]! * (h - R), (a[1] + b[1]) / 2 + left[1]! * (h - R)];
      const t0 = Math.atan2(a[1] - c[1]!, a[0] - c[0]!);
      let sweep = 4 * Math.atan(Math.abs(s.bulge) * 2); // (the angle of an arc whose height is `bulge` chords: tan(sweep / 4) = 2 bulge)
      sweep = s.bulge > 0 ? -sweep : sweep; // (bulging left, the way round is clockwise)
      for (let i = 0; i < 200; i++) out.push([c[0]! + Math.abs(R) * Math.cos(t0 + (sweep * i) / 200), c[1]! + Math.abs(R) * Math.sin(t0 + (sweep * i) / 200)]);
    } else if (s.kind === "curve") {
      const pts = splinePoints([a, ...s.through, b].map((p) => [p[0], p[1], 0] as V3), 32);
      for (const p of pts.slice(0, -1)) out.push([p[0], p[1]]);
    } else out.push(a);
    a = b;
  }
  return out;
}
const areaOf = (p: V2[]): number => p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]!; return s + (q[0] * r[1] - r[0] * q[1]) / 2; }, 0);
const regionArea = (r: Region): number => Math.abs(areaOf(flat(r.outer))) - r.holes.reduce((s, h) => s + Math.abs(areaOf(flat(h))), 0);
/** the volume a profile [r, h] sweeps in a full turn: pi times the integral of r squared dh round it */
const turnVolume = (p: V2[]): number => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]!; return s + ((q[0] * q[0] + q[0] * r[0] + r[0] * r[0]) / 3) * (r[1] - q[1]); }, 0)) * Math.PI;
type Box = { min: V3; max: V3 };
const boxOf = (pts: V3[]): Box => { const b: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; for (const p of pts) for (let j = 0; j < 3; j++) { b.min[j] = Math.min(b.min[j]!, p[j]!); b.max[j] = Math.max(b.max[j]!, p[j]!); } return b; };
const boxOff = (a: Box, b: Box): number => Math.max(...[0, 1, 2].flatMap((j) => [Math.abs(a.min[j]! - b.min[j]!), Math.abs(a.max[j]! - b.max[j]!)]));

/** what a recipe should come out as: its volume (where it can be worked out from the outlines) and its box */
function truth(r: Recipe): { volume: number; box: Box } {
  if (r.kind === "revolve") {
    const p = flat(r.profile);
    const pts = p.flatMap((q) => Array.from({ length: 360 }, (_, i) => at(r.frame, q[0] * Math.cos((i * Math.PI) / 180), q[0] * Math.sin((i * Math.PI) / 180), q[1])));
    return { volume: turnVolume(p), box: boxOf(pts) };
  }
  if (r.kind === "prism") {
    const pts = r.slabs.flatMap((s) => s.regions.flatMap((g) => flat(g.outer).flatMap((q) => [at(r.frame, q[0], q[1], s.z0), at(r.frame, q[0], q[1], s.z1)])));
    return { volume: r.slabs.reduce((v, s) => v + s.regions.reduce((a, g) => a + regionArea(g), 0) * (s.z1 - s.z0), 0), box: boxOf(pts) };
  }
  if (r.kind === "loft") return { volume: NaN, box: boxOf(r.sections.flatMap((s) => s.points.map((q) => at(r.frame, q[0], q[1], s.z)))) };
  return { volume: NaN, box: boxOf([]) };
}

// ---------- the shapes ----------
const line = (x: number, y: number): Side => ({ kind: "line", to: [x, y] });
const arc = (x: number, y: number, bulge: number): Side => ({ kind: "arc", to: [x, y], bulge });
const Q = (1 - Math.SQRT1_2) / Math.SQRT2; // the bulge of a quarter turn
const rect = (x0: number, y0: number, x1: number, y1: number): Loop => ({ start: [x0, y0], sides: [line(x1, y0), line(x1, y1), line(x0, y1), line(x0, y0)] });

/** a stepped shaft with a bore of 4: 15 wide to a height of 15, a hollow fillet of 5 (an arc that bulges into the part: to the left), 10 wide to 40. One-sided on purpose: the wrong way round is another volume. */
const shaft = (frame: Frame): Recipe => ({ kind: "revolve", frame, profile: { start: [4, 0], sides: [line(15, 0), line(15, 15), arc(10, 20, Q), line(10, 40), line(4, 40), line(4, 0)] } });
/** a vase: its side a free curve r(h) = 20 + 8 sin(2 pi h / 60) + h / 10 through 15 points, closed along the axis */
const vaseR = (h: number): number => 20 + 8 * Math.sin((2 * Math.PI * h) / 60) + h / 10;
const vase = (frame: Frame): Recipe => {
  const pts = Array.from({ length: 15 }, (_, i) => [vaseR((60 * i) / 14), (60 * i) / 14] as V2);
  return { kind: "revolve", frame, profile: { start: [0, 0], sides: [line(pts[0]![0], 0), { kind: "curve", to: pts[14]!, through: pts.slice(1, 14) }, line(0, 60), line(0, 0)] } };
};
const vaseVolume = ((): number => { let v = 0; const n = 20000; for (let i = 0; i < n; i++) { const h = (60 * (i + 0.5)) / n; v += Math.PI * vaseR(h) ** 2 * (60 / n); } return v; })();
/** a plate 60 by 40 by 8, corners rounded by 6 (arcs that bulge out of a counterclockwise outline: to the right, so below nothing), a slot 20 long and 8 wide, two holes of radius 3 */
const plate = (frame: Frame): Recipe => ({ kind: "prism", frame, slabs: [{ z0: 0, z1: 8, regions: [{
  outer: { start: [6, 0], sides: [line(54, 0), arc(60, 6, -Q), line(60, 34), arc(54, 40, -Q), line(6, 40), arc(0, 34, -Q), line(0, 6), arc(6, 0, -Q)] },
  holes: [{ start: [24, 26], sides: [line(36, 26), arc(36, 34, -0.5), line(24, 34), arc(24, 26, -0.5)] }, { c: [12, 10], r: 3 }, { c: [48, 12], r: 3 }],
}] }] });
const plateVolume = (60 * 40 - (4 - Math.PI) * 36 - (12 * 8 + Math.PI * 16) - 2 * Math.PI * 9) * 8;
/** a hex nut: 24 across the flats, a hole of radius 6.5, 10 high */
const nut = (frame: Frame): Recipe => {
  const R = 24 / Math.sqrt(3), p = Array.from({ length: 6 }, (_, i) => [R * Math.cos((i * Math.PI) / 3), R * Math.sin((i * Math.PI) / 3)] as V2);
  return { kind: "prism", frame, slabs: [{ z0: 0, z1: 10, regions: [{ outer: { start: p[0]!, sides: [1, 2, 3, 4, 5, 0].map((i) => line(p[i]![0], p[i]![1])) }, holes: [{ c: [0, 0], r: 6.5 }] }] }] };
};
const nutVolume = ((3 * Math.sqrt(3)) / 2 * (24 / Math.sqrt(3)) ** 2 - Math.PI * 6.5 ** 2) * 10;
/** three slabs one on the other, not centred on each other */
const stack = (frame: Frame, sizes: [number, number, number]): Recipe => ({ kind: "prism", frame, slabs: sizes.map((w, i) => ({ z0: 10 * i, z1: 10 * i + 10, regions: [{ outer: rect(-w / 2 + 2 * i, -w / 2, w / 2 + 2 * i, w / 2 - 3 * i), holes: [] }] })) });
const bracket = (frame: Frame): Recipe => ({ kind: "prism", frame, slabs: [{ z0: -5, z1: 15, regions: [{ outer: { start: [0, 0], sides: [line(50, 0), line(50, 10), line(10, 10), line(10, 40), line(0, 40), line(0, 0)] }, holes: [] }] }] });
/** eight ellipses 10 apart that change size and turn a little, 24 points each */
const loftA = (z: number): number => 20 + 5 * Math.sin(z / 25), loftB = (z: number): number => 12 + 3 * Math.cos(z / 20);
const loft = (frame: Frame): Recipe => ({ kind: "loft", frame, sections: Array.from({ length: 8 }, (_, i) => {
  const z = 10 * i, t = (i * 5 * Math.PI) / 180;
  return { z, points: Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * 2 * Math.PI, [x, y] = [loftA(z) * Math.cos(a), loftB(z) * Math.sin(a)]; return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)] as V2; }) };
}) });
const loftVolume = ((): number => { let v = 0; const n = 7000; for (let i = 0; i < n; i++) { const z = (70 * (i + 0.5)) / n; v += Math.PI * loftA(z) * loftB(z) * (70 / n); } return v; })();

// ---------- the run ----------
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body");
const r3 = (v: number): string => v.toFixed(3);
let failed = 0;
function check(name: string, recipe: Recipe, volume: number | null, slack: number): Session | null {
  if (only && !name.includes(only)) return null;
  const s0 = createSession(kernel);
  const want = truth(recipe), vol = volume ?? want.volume;
  const made = commandsOf(scene(s0), recipe, { name: "part" });
  if ("error" in made) { failed++; console.log(`${name.padEnd(28)} REFUSED ${made.error}`); return null; }
  const t0 = performance.now();
  const s = run(s0, made.command);
  const ms = performance.now() - t0;
  const errors = Object.entries(s.outcome.errors).map(([k, v]) => `${k}: ${v}`);
  const b = bodies(s);
  const got = b[0]?.volume ?? NaN, off = Math.abs(got - vol) / vol;
  const box = b[0]?.bbox ? boxOff(b[0].bbox as Box, want.box) : NaN;
  // the box: exact shapes to 0.02 mm; a free curve is given to the kernel as arcs within 2 parts in 10,000 of its length (`splineTolerance`), and a skin swells between its sections, which the expected box does not know
  const boxSlack = recipe.kind === "loft" ? 0.5 : JSON.stringify(recipe).includes('"curve"') ? 0.05 : 0.02;
  const back = undoUser(s);
  const undone = bodies(back).length === 0 && scene(back).steps.length === 0 && Object.values(scene(back).parts).filter((p) => p.origin === "drawn").length === 0;
  const steps = scene(s).steps.map((x) => x.type).join("+");
  const good = !errors.length && s.history !== s0.history && b.length === 1 && off <= slack && box < boxSlack && undone;
  if (!good) failed++;
  console.log(`${name.padEnd(28)} ${good ? "ok  " : "FAIL"} steps ${steps.padEnd(24)} bodies ${b.length} (${b.map((x) => x.id).join(",")}; names ${Object.keys(scene(s).names ?? {}).join(",")})  volume ${r3(got)} true ${r3(vol)} off ${(off * 100).toFixed(3)}%  box off ${Number.isFinite(box) ? box.toFixed(4) : "-"} mm  ${ms.toFixed(0)} ms  undo ${undone ? "clean" : "NOT clean"}${errors.length ? `  errors: ${errors.join("; ")}` : ""}${s.history === s0.history ? `  refused: ${s.message}` : ""}`);
  return s;
}

for (const [fname, f] of [["world", WORLD], ["tilted", TILTED]] as const) {
  check(`${fname} shaft revolve`, shaft(f), null, 0.005);
  check(`${fname} vase revolve`, vase(f), vaseVolume, 0.005);
  check(`${fname} plate`, plate(f), plateVolume, 0.005);
  check(`${fname} hex nut`, nut(f), nutVolume, 0.005);
  check(`${fname} stack overhang`, stack(f, [40, 60, 20]), null, 0.005);
  check(`${fname} stack narrowing`, stack(f, [60, 40, 20]), null, 0.005);
  check(`${fname} L bracket`, bracket(f), 16000, 0.005);
  check(`${fname} loft 8 sections`, loft(f), loftVolume, 0.02);
}

// ---------- cuts taken away after, and a part made beside a body that is there already ----------
{
  // a hole of radius 2 drilled across the shaft at a height of 30, right through: its axis is the shaft frame's x
  const cross = (f: Frame): Recipe => ({ ...(shaft(f) as Extract<Recipe, { kind: "revolve" }>), cuts: [{ frame: { o: at(f, 0, 0, 30), x: f.y, y: f.z, z: f.x }, regions: [{ outer: { c: [0, 0], r: 2 }, holes: [] }], z0: -20, z1: 20 }] });
  let gone = 0; // (what the drill takes of a tube of radii 4 and 10: for each point of its disc, the two stretches of wall it goes through)
  const n = 800;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const y = -2 + (4 * (i + 0.5)) / n, z = -2 + (4 * (j + 0.5)) / n; if (y * y + z * z <= 4) gone += 2 * (Math.sqrt(100 - y * y) - Math.sqrt(16 - y * y)) * (4 / n) ** 2; }
  const whole = turnVolume(flat((shaft(WORLD) as Extract<Recipe, { kind: "revolve" }>).profile));
  check("world shaft cross hole", cross(WORLD), whole - gone, 0.005);
  check("tilted shaft cross hole", cross(TILTED), whole - gone, 0.005);
  // the plate with a pocket cut 3 deep from its top
  const pocket = (f: Frame): Recipe => ({ ...(plate(f) as Extract<Recipe, { kind: "prism" }>), cuts: [{ frame: f, regions: [{ outer: rect(40, 20, 55, 35), holes: [] }], z0: 5, z1: 8 }] });
  check("tilted plate pocket", pocket(TILTED), plateVolume - 15 * 15 * 3, 0.005);
}
if (!only || "beside".includes(only)) {
  // a block is there already, in the way of nothing: the stack is made beside it and joins only itself
  let s = createSession(kernel);
  const first = commandsOf(scene(s), bracket({ ...WORLD, o: [200, 0, 0] }), {});
  if (!("error" in first)) s = run(s, first.command);
  const made = commandsOf(scene(s), stack(TILTED, [40, 60, 20]), { name: "stack" });
  if (!("error" in made)) {
    const s2 = run(s, made.command), vols = bodies(s2).map((b) => r3(b.volume ?? NaN));
    const good = bodies(s2).length === 2 && !Object.keys(s2.outcome.errors).length && vols.includes("16000.000") && vols.includes("53000.000");
    if (!good) failed++;
    console.log(`beside another body          ${good ? "ok  " : "FAIL"} bodies ${bodies(s2).length} (${bodies(s2).map((b) => b.id).join(",")}) volumes ${vols.join(", ")} names ${JSON.stringify(scene(s2).names ?? {})} errors ${JSON.stringify(s2.outcome.errors)}; undo leaves bodies ${bodies(undoUser(s2)).length}`);
  }
}

// ---------- the bulge, said outright: the hollow fillet takes material away, the wrong way round adds it ----------
if (!only || "bulge".includes(only)) {
  const right = turnVolume(flat((shaft(WORLD) as Extract<Recipe, { kind: "revolve" }>).profile));
  const flipped = shaft(WORLD) as Extract<Recipe, { kind: "revolve" }>;
  const wrong = turnVolume(flat({ ...flipped.profile, sides: flipped.profile.sides.map((x) => (x.kind === "arc" ? { ...x, bulge: -x.bulge } : x)) }));
  console.log(`bulge: the shaft with its arc to the left is ${r3(right)}, to the right it would be ${r3(wrong)} (${(((wrong - right) / right) * 100).toFixed(2)}% more): the 0.5% check tells them apart`);
}

// ---------- a real import: a noisy mesh of a cylinder, a mesh body, made a revolve in its place ----------
if (!only || "import".includes(only)) {
  const R = 10, H = 30, N = 64, M = 20;
  let seed = 7;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const grid: V3[][] = Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * Math.PI, r = R + 0.1 * rnd(); return [r * Math.cos(a), r * Math.sin(a), (H * j) / M + (j > 0 && j < M ? 0.1 * rnd() : 0)] as V3; }));
  const tris: V3[][] = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const [a, b, c, d] = [grid[j]![i]!, grid[j]![(i + 1) % N]!, grid[j + 1]![(i + 1) % N]!, grid[j + 1]![i]!]; tris.push([a, b, c], [a, c, d]); }
  for (let i = 0; i < N; i++) { tris.push([[0, 0, 0], grid[0]![(i + 1) % N]!, grid[0]![i]!], [[0, 0, H], grid[M]![i]!, grid[M]![(i + 1) % N]!]); }
  const stl = new Uint8Array(84 + 50 * tris.length), dv = new DataView(stl.buffer);
  dv.setUint32(80, tris.length, true);
  tris.forEach((t, k) => t.forEach((p, c) => p.forEach((v, j) => dv.setFloat32(84 + 50 * k + 12 + 12 * c + 4 * j, v, true))));
  const imported = await importAny(createSession(kernel), "cylinder.stl", stl, { ...IMPORT_DEFAULTS, as: "mesh" });
  if (!imported.ok) { failed++; console.log(`import: FAILED ${imported.error}`); }
  else {
    const s1 = imported.session, step = scene(s1).steps[0]!;
    const skins = (s: Session): number => (s.outcome.kernel?.mesh?.skins?.length ?? 0) / 2;
    console.log(`import: ${tris.length} triangles as a mesh body (params.mesh = ${step.params.mesh}), bodies ${bodies(s1).length}, volume ${r3(bodies(s1)[0]?.volume ?? NaN)}, mesh skins ${skins(s1)}`);
    const recipe: Recipe = { kind: "revolve", frame: WORLD, profile: rect(0, 0, R, H) };
    const made = commandsOf(scene(s1), recipe, { replace: step.id, name: "cylinder" });
    if ("error" in made) { failed++; console.log(`import: REFUSED ${made.error}`); }
    else {
      const t0 = performance.now();
      const s2 = run(s1, made.command);
      const ms = performance.now() - t0;
      const b = bodies(s2), vol = Math.PI * R * R * H, got = b[0]?.volume ?? NaN;
      const kept = scene(s2).steps.find((x) => x.id === step.id);
      const round = Object.values(scene(s2).parts).filter((p) => p.kind === "plane" && p.origin === "body" && p.curved).length;
      const good = b.length === 1 && Math.abs(got - vol) / vol < 0.005 && !!kept && skins(s2) === 0 && !Object.keys(s2.outcome.errors).length;
      if (!good) failed++;
      console.log(`import: ${good ? "ok  " : "FAIL"} after the recipe: bodies ${b.length}, volume ${r3(got)} true ${r3(vol)}, mesh skins ${skins(s2)}, round faces ${round}, steps ${scene(s2).steps.map((x) => `${x.type}${x.suppressed ? "(suppressed)" : ""}`).join(" + ")}, name ${JSON.stringify(scene(s2).names ?? {})}, ${ms.toFixed(0)} ms, errors ${JSON.stringify(s2.outcome.errors)}, message ${JSON.stringify(s2.message)}`);
      const back = undoUser(s2);
      console.log(`import: undo gives bodies ${bodies(back).length}, volume ${r3(bodies(back)[0]?.volume ?? NaN)}, mesh skins ${skins(back)}, steps ${scene(back).steps.map((x) => `${x.type}${x.suppressed ? "(suppressed)" : ""}`).join(" + ")}`);
      const file = await exportFile(s2, kernel, "step");
      if (file.ok) console.log(`import: STEP export ${file.bytes.length} bytes (${file.name}); ${new TextDecoder().decode(file.bytes.subarray(0, 14))}; CYLINDRICAL_SURFACE in it: ${new TextDecoder().decode(file.bytes).includes("CYLINDRICAL_SURFACE")}`);
      else { failed++; console.log(`import: STEP export FAILED ${file.error}`); }
      // `surfaces`: a box's mesh (its corners already on its six flats) handed to Repair mesh's builder, in place of a mesh body and as a new step
      const corner = (i: number): V3 => [(i & 1) * 10, ((i >> 1) & 1) * 10, ((i >> 2) & 1) * 10];
      const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
      const boxMesh = { vertices: Array.from({ length: 8 }, (_, i) => corner(i)).flat(), triangles: quads.flatMap(([q0, q1, q2, q3]) => [q0!, q1!, q2!, q0!, q2!, q3!]) };
      const boxStl = new Uint8Array(84 + 50 * 12), bv = new DataView(boxStl.buffer);
      bv.setUint32(80, 12, true);
      for (let t = 0; t < 12; t++) for (let c = 0; c < 3; c++) corner(boxMesh.triangles[3 * t + c]!).forEach((v, j) => bv.setFloat32(84 + 50 * t + 12 + 12 * c + 4 * j, v, true));
      const surfaces: Recipe = { kind: "surfaces", ...boxMesh, shapes: [], label: [] };
      const b1 = await importAny(createSession(kernel), "box.stl", boxStl, { ...IMPORT_DEFAULTS, as: "mesh" });
      for (const [what, s0, replace] of [["in place of the mesh body", b1.ok ? b1.session : null, b1.ok ? scene(b1.session).steps[0]!.id : undefined], ["as a new step", createSession(kernel), undefined]] as const) {
        if (!s0) { failed++; continue; }
        const surf = commandsOf(scene(s0), surfaces, { ...(replace ? { replace } : {}), name: "box" });
        if ("error" in surf) { failed++; console.log(`surfaces ${what}: REFUSED ${surf.error}`); continue; }
        const s3 = run(s0, surf.command, { watchAll: true }), st = scene(s3).steps[0];
        const good = s3.history !== s0.history && bodies(s3).length === 1 && Math.abs((bodies(s3)[0]!.volume ?? 0) - 1000) < 0.01 && skins(s3) === 0 && !Object.keys(s3.outcome.errors).length;
        if (!good) failed++;
        console.log(`surfaces ${what}: ${good ? "ok  " : "FAIL"} ${surf.command.type}, bodies ${bodies(s3).length}, volume ${r3(bodies(s3)[0]?.volume ?? NaN)}, mesh skins ${skins(s3)}, step ${st?.type} restore ${st?.params.restore} mesh ${st?.params.mesh}, errors ${JSON.stringify(s3.outcome.errors)}, message ${JSON.stringify(s3.message)}; undo gives mesh skins ${skins(undoUser(s3))}, bodies ${bodies(undoUser(s3)).length}`);
      }
    }
  }
}

// ---------- the converter's own recipes (not ones written by hand): a corpus part as a mesh file, brought in, measured by `convert`, and the plan put into the history in the import's place ----------
// For each: the plan taken (the first, or the first of the kind asked for), what the kernel made of it (ONE body, whatever the number of slabs), its volume against the recipe's own as triangles (1 %),
// what a STEP file of it holds (faces of real surfaces, not a facet a triangle), and whether Undo brings the mesh back.
type Noise = "exact" | "scan";
const skins = (s: Session): number => (s.outcome.kernel?.mesh?.skins?.length ?? 0) / 2;
const SURFACES = ["PLANE", "CYLINDRICAL_SURFACE", "CONICAL_SURFACE", "SPHERICAL_SURFACE", "TOROIDAL_SURFACE", "B_SPLINE_SURFACE_WITH_KNOTS", "SURFACE_OF_REVOLUTION", "SURFACE_OF_LINEAR_EXTRUSION"];
const shapeOf = (r: Recipe): string => (r.kind === "revolve" ? `${r.profile.sides.length} sides (${["line", "arc", "curve"].map((k) => `${r.profile.sides.filter((x) => x.kind === k).length} ${k}`).join(", ")}; ${r.profile.sides.filter((x, i) => Math.abs(x.to[0]) < 1e-9 && Math.abs((i ? r.profile.sides[i - 1]!.to : r.profile.start)[0]) < 1e-9).length} on the axis; bulge to ${Math.max(0, ...r.profile.sides.map((x) => (x.kind === "arc" ? Math.abs(x.bulge) : 0))).toFixed(2)}), ${r.cuts?.length ?? 0} cuts`
  : r.kind === "prism" ? `${r.slabs.length} slabs, ${r.slabs.reduce((n, x) => n + x.regions.length, 0)} regions (${r.slabs.reduce((n, x) => n + x.regions.filter((g) => "r" in g.outer).length, 0)} ring outers, ${r.slabs.reduce((n, x) => n + x.regions.reduce((m, g) => m + g.holes.length, 0), 0)} holes; bulge to ${Math.max(0, ...r.slabs.flatMap((x) => x.regions.flatMap((g) => [g.outer, ...g.holes].flatMap((o) => ("r" in o ? [] : o.sides.map((q) => (q.kind === "arc" ? Math.abs(q.bulge) : 0))))))).toFixed(2)}; ${r.slabs.reduce((n, x) => n + x.regions.reduce((m, g) => m + [g.outer, ...g.holes].reduce((c, o) => c + ("r" in o ? 0 : o.sides.filter((q) => q.kind === "curve").length), 0), 0), 0)} curves), ${r.cuts?.length ?? 0} cuts`
  : r.kind === "loft" ? `${r.sections.length} sections of ${r.sections[0]?.points.length} points` : `${r.triangles.length / 3} triangles on ${r.shapes.length} surfaces`);
async function real(name: string, noise: Noise, kind?: Recipe["kind"]): Promise<void> {
  const tag = `real ${name} ${noise}${kind ? ` (${kind})` : ""}`;
  if (only && !tag.includes(only)) return;
  const part = CORPUS.find((p) => p.name === name);
  if (!part) { failed++; console.log(`${tag}: no such part`); return; }
  const given = noise === "scan" ? scanLike(part.fine(), { voxel: 1.5, lumps: 0.3, grain: 0.1, seed: 5 }) : part.mesh();
  const imported = await importAny(createSession(kernel), `${name}.stl`, stlBytes(given), { ...IMPORT_DEFAULTS, as: "mesh", place: "file" });
  if (!imported.ok) { failed++; console.log(`${tag}: import FAILED ${imported.error}`); return; }
  const s1 = imported.session, step = scene(s1).steps[0]!, mesh = meshOfStep(step);
  if (!mesh) { failed++; console.log(`${tag}: the step's mesh could not be read`); return; }
  const t0 = performance.now(), answer = convert(mesh, { ...DEFAULT_KNOBS, off: [] }), tc = performance.now() - t0;
  const plan = kind ? answer.plans.find((p) => p.recipe?.kind === kind) : answer.plans[0];
  if (!plan?.recipe) { failed++; console.log(`${tag}: FAIL no ${kind ?? "first"} plan with a recipe (plans: ${answer.plans.map((p) => `${p.level} ${p.recipe?.kind ?? "mesh"}`).join(", ")})`); return; }
  const r = plan.recipe, made = commandsOf(scene(s1), r, { replace: step.id, name });
  if ("error" in made) { failed++; console.log(`${tag}: FAIL commandsOf refused: ${made.error} [${shapeOf(r)}]`); return; }
  const t1 = performance.now(), s2 = run(s1, made.command, r.kind === "surfaces" ? { watchAll: true } : {}), tk = performance.now() - t1;
  if (s2.history === s1.history) { failed++; console.log(`${tag}: FAIL the kernel refused: ${s2.message} [${shapeOf(r)}]`); return; }
  const b = bodies(s2), got = b[0]?.volume ?? NaN, want = Math.abs(volumeOfMesh(r.kind === "surfaces" ? { vertices: r.vertices, triangles: r.triangles } : tessellate(r, 0.02))), off = Math.abs(got - want) / want;
  const errors = Object.entries(s2.outcome.errors).map(([k, v]) => `${k}: ${v}`);
  const kept = scene(s2).steps.find((x) => x.id === step.id), put = r.kind === "surfaces" ? !!kept && !kept.suppressed && kept.params.restore === 1 : !!kept?.suppressed;
  const file = await exportFile(s2, kernel, "step"), text = file.ok ? new TextDecoder().decode(file.bytes) : "";
  const count = (word: string): number => (text.match(new RegExp(`[=(\\s]${word}\\s*\\(`, "g")) ?? []).length; // (a rational spline surface is written as one of several names in a bracket, not after the "=")
  const faces = count("ADVANCED_FACE"), kinds = SURFACES.map((w) => [w, count(w)] as const).filter(([, n]) => n > 0);
  // real surfaces: as many faces as the drawing has sides, not as the mesh has triangles; and of a turned or skinned part at least one that is not flat
  const realFaces = file.ok && faces > 0 && faces <= 600 && (r.kind === "prism" || kinds.some(([w]) => w !== "PLANE"));
  const back = undoUser(s2), undone = bodies(back).length === bodies(s1).length && skins(back) === skins(s1) && scene(back).steps.length === 1 && !scene(back).steps[0]!.suppressed && scene(back).steps[0]!.params.mesh === step.params.mesh && Object.values(scene(back).parts).filter((p) => p.origin === "drawn").length === 0;
  const good = b.length === 1 && off <= 0.01 && !errors.length && skins(s2) === 0 && put && realFaces && undone;
  if (!good) failed++;
  console.log(`${tag.padEnd(34)} ${good ? "ok  " : "FAIL"} level ${plan.level} ${r.kind} [${shapeOf(r)}]; steps ${scene(s2).steps.map((x) => `${x.type}${x.suppressed ? "(off)" : ""}`).join("+")}; bodies ${b.length}; volume ${r3(got)} recipe ${r3(want)} off ${(off * 100).toFixed(3)}%; STEP ${file.ok ? `${faces} faces: ${kinds.map(([w, n]) => `${n} ${w}`).join(", ")}` : `FAILED ${file.error}`}; undo ${undone ? "brings the mesh back" : "NOT clean"}; convert ${(tc / 1000).toFixed(1)} s, kernel ${(tk / 1000).toFixed(1)} s${errors.length ? `; errors ${errors.join("; ")}` : ""}${skins(s2) ? `; mesh skins left ${skins(s2)}` : ""}${put ? "" : "; the import step is not as it should be"}`);
}
await real("stepped-shaft", "exact"); // a turned part of lines: sides on the axis close it
await real("stepped-shaft", "scan");
await real("sphere-on-stem", "exact"); // an arc that ends on the axis
await real("round-pin", "scan");
await real("vase", "exact"); // a turned part whose side is a free curve
await real("goblet", "exact");
await real("washer", "exact", "prism"); // a ring as the outer outline, a ring as its hole
await real("slot-plate", "exact"); // half-circle arcs (the ends of a slot), rounded corners
await real("slot-plate", "scan");
await real("link", "exact"); // an outline of two large arcs
await real("stepped-block", "exact"); // slabs one on another: one body
await real("stepped-block", "scan");
await real("boss-plate", "exact"); // a round boss on a plate, a hole through both
await real("pocket-plate", "scan");
await real("bolt-circle", "exact"); // a ring with a ring of holes
await real("free-outline", "exact"); // a pulled part whose outline has free curves
await real("gear", "scan");
await real("elbow", "exact"); // a skin through many sections, unevenly spaced
await real("soap", "scan");
await real("sphere", "exact", "loft"); // a skin that runs out in a point at both ends
await real("cross-hole-bracket", "exact"); // exact faces: Repair mesh's builder, the import step changed in place

// ---------- an import whose body was moved, turned and scaled by later steps: the CAD part is made where the body IS (`meshCadStanding`) ----------
// The step holds the mesh as the file had it. The page measures the mesh moved to where the body stands; the steps that put it there and would have nothing left to work on go off with the import.
async function moved(title: string, later: (body: { ref: string; id: string }) => { id: string; type: "move" | "rotate" | "scale"; params: Record<string, number | string> }[], expect: "made" | "refused", partName = "stepped-shaft", kind?: Recipe["kind"]): Promise<void> {
  const tag = `moved: ${title}`;
  if (only && !tag.includes(only)) return;
  const part = CORPUS.find((p) => p.name === partName)!;
  const imported = await importAny(createSession(kernel), "part.stl", stlBytes(part.mesh()), { ...IMPORT_DEFAULTS, as: "mesh", place: "file" });
  if (!imported.ok) { failed++; console.log(`${tag}: import FAILED ${imported.error}`); return; }
  let s1 = imported.session;
  const step = scene(s1).steps[0]!, body = bodies(s1)[0]!;
  for (const st of later({ ref: String(body.ref), id: body.id! })) s1 = run(s1, { type: "addStep", step: { ...st, parts: [body.ref] } });
  const before = bodies(s1)[0]!, stands = meshCadStanding(scene(s1), step.id), target = meshCadTarget(scene(s1), [body.ref]);
  if (!stands.ok || !target.ok) {
    const good = expect === "refused" && !stands.ok && !target.ok;
    if (!good) failed++;
    console.log(`${tag.padEnd(58)} ${good ? "ok  " : "FAIL"} not offered: "${stands.ok ? "" : stands.why}" (the ring: "${target.ok ? "offered" : target.why}")`);
    return;
  }
  if (expect === "refused") { failed++; console.log(`${tag.padEnd(58)} FAIL offered, and should not be`); return; }
  const read = meshOfStep(step)!, at = Float32Array.from(read.vertices);
  for (let i = 0; i < at.length; i += 3) { const p = applyPoint(stands.motion, [at[i]!, at[i + 1]!, at[i + 2]!]); at[i] = p[0]; at[i + 1] = p[1]; at[i + 2] = p[2]; }
  const meshBox = boxOf(Array.from({ length: at.length / 3 }, (_, i) => [at[3 * i]!, at[3 * i + 1]!, at[3 * i + 2]!] as V3));
  const laid = boxOff(before.bbox as Box, meshBox); // (the mesh moved as the steps say lies on the body as the kernel has it: what the page checks before it opens)
  const answer = convert({ vertices: at, triangles: read.triangles }, { ...DEFAULT_KNOBS, off: [] }), plan = kind ? answer.plans.find((p) => p.recipe?.kind === kind) : answer.plans[0];
  if (!plan?.recipe) { failed++; console.log(`${tag}: FAIL no plan with a recipe`); return; }
  const made = commandsOf(scene(s1), plan.recipe, { replace: step.id, name: "part", stands });
  if ("error" in made) { failed++; console.log(`${tag}: FAIL refused ${made.error}`); return; }
  const s2 = run(s1, made.command, plan.recipe.kind === "surfaces" ? { watchAll: true } : {});
  const b = bodies(s2), errors = Object.entries(s2.outcome.errors).map(([k, v]) => `${k}: ${v}`), where = b[0]?.bbox ? boxOff(b[0].bbox as Box, before.bbox as Box) : NaN;
  const back = undoUser(s2), undone = bodies(back).length === 1 && boxOff(bodies(back)[0]!.bbox as Box, before.bbox as Box) < 1e-6 && scene(back).steps.every((x) => !x.suppressed) && skins(back) === skins(s1);
  const good = s2.history !== s1.history && b.length === 1 && !errors.length && laid < 0.01 && where < 0.5 && Math.abs((b[0]!.volume ?? 0) / (before.volume ?? 1) - 1) < 0.02 && undone;
  if (!good) failed++;
  console.log(`${tag.padEnd(58)} ${good ? "ok  " : "FAIL"} ${plan.recipe.kind}; the moved mesh lies ${laid.toFixed(4)} mm off the body's box; steps ${scene(s2).steps.map((x) => `${x.type}${x.suppressed ? "(off)" : ""}`).join("+")}; bodies ${b.length}; the CAD part's box is ${Number.isFinite(where) ? where.toFixed(3) : "-"} mm off the body's as it stood; volume ${r3(b[0]?.volume ?? NaN)} was ${r3(before.volume ?? NaN)}; undo ${undone ? "brings the mesh back where it stood" : "NOT clean"}${errors.length ? `; errors ${errors.join("; ")}` : ""}${s2.history === s1.history ? `; REFUSED ${s2.message}` : ""}`);
}
const quarter = { axis: 2, value: 90, px: 10, py: 20, pz: 0, follow: 1 };
await moved("nothing after the import", () => [], "made");
await moved("a move that names the body", (b) => [{ id: "s_900", type: "move", params: { axis: 0, value: 0, vx: 100, vy: -30, vz: 12, follow: 1, body: b.id } }], "made");
await moved("a move of the whole model (the only body)", () => [{ id: "s_900", type: "move", params: { axis: 0, value: 0, vx: 100, vy: -30, vz: 12, follow: 1 } }], "made");
await moved("a move, a turn about a point, a skew turn, a scale", (b) => [
  { id: "s_900", type: "move", params: { axis: 0, value: 0, vx: 40, vy: 0, vz: 5, follow: 1, body: b.id } },
  { id: "s_901", type: "rotate", params: { ...quarter, body: b.id } },
  { id: "s_902", type: "rotate", params: { axis: 0, value: 35, dx: 1 / 3, dy: 2 / 3, dz: 2 / 3, px: 0, py: 0, pz: 10, follow: 1, body: b.id } },
  { id: "s_903", type: "scale", params: { axis: 0, value: 1.5, px: 5, py: 5, pz: 5, body: b.id } },
], "made");
await moved("exact faces of a part that was moved and turned", (b) => [{ id: "s_900", type: "move", params: { axis: 0, value: 0, vx: 70, vy: 10, vz: 0, follow: 1, body: b.id } }, { id: "s_901", type: "rotate", params: { ...quarter, body: b.id } }], "made", "cross-hole-bracket", "surfaces");
await moved("a turn about a point that was not recorded", (b) => [{ id: "s_900", type: "rotate", params: { axis: 2, value: 90, body: b.id } }], "refused");

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
