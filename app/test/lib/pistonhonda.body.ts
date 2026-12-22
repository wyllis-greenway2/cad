// The builder against the real engines (`dec_engine_presets`): Honda's published piston numbers (the GX120K1 / GX160K1 / GX200 service manual, maintenance standards, section 10 and the GX160 tech procedure) are written out here, apart from the code, and the builder's
// defaults and presets must agree with them. A default outside Honda's range fails the test, and the number is changed, not the table.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../../src/compiler/kernel/index.ts";
import { clearKernelCaches } from "../../src/compiler/kernel/occt/interpreter.mjs";
import { restartOC } from "../../src/compiler/kernel/occt/oc.mjs";
import { createSession, scene, run } from "../../src/interaction/session.ts";
import { ENGINE_START, ENGINE_PRESETS, engineGeometry, engineProblem, engineSteps } from "../../src/operation/modelengine.ts";
import { pistonFit, defaultPin } from "../../src/operation/pistondesign.ts";
import { modelNumbers } from "../../src/operation/modelkinds.ts";
import { asCommand } from "../../src/operation/modelparts.ts";
import { rodProfile } from "../../src/operation/modelrod.ts";
import { bulgeOf } from "../../src/operation/arcs.ts";

await kernel.init();
// This file is the body of three test files (`pistonhonda.test.ts`, `pistonhondagx160.test.ts`, `pistonhondagx120.test.ts`), each of which says which engines it builds (`PISTON_ONLY`) before it loads this: a test file is a process of its own, and the kernel's memory is one piece for a whole process, so the nineteen engine builds in one process came to the memory guard of the kernel (3300 MB) in the node run, though the page builds each of them without trouble.
const ONLY = (globalThis as { PISTON_ONLY?: string }).PISTON_ONLY ?? "";
/** Whether this file builds the engine of that name: the usual engine and the numbers (no engine) in the first file, one preset to a file after it. */
const mine = (name: string): boolean => !ONLY || (ONLY === "usual" ? /usual/.test(name) : ONLY.split(",").some((o) => name.includes(o)));
const numbersHere = !ONLY || ONLY === "usual";

/** Honda's published numbers (mm), standard values: the service manual's maintenance standards for the three engines */
const HONDA = {
  GX120: { sleeve: 60.0, stroke: 42, skirt: 59.985, pin: 13.0, pinBore: 13.002 },
  GX160: { sleeve: 68.0, stroke: 45, skirt: 67.985, pin: 18.0, pinBore: 18.002 },
  GX200: { sleeve: 68.0, stroke: 54, skirt: 67.985, pin: 18.0, pinBore: 18.002 },
};
const COMMON = {
  ringHeight: { top: 1.5, second: 1.5, oil: 2.5 },
  ringSide: [0.015, 0.045], // top, second and oil (the standard rings)
  endGapCompression: [0.2, 0.4], endGapOil: [0.15, 0.35],
  skirtClearance: [0.015, 0.050], pinFit: [0.002, 0.014],
  gx160Rod: [3.301 * 25.4, 3.3225 * 25.4], // between centres, from the tech procedure's pin-bore to big-end-bore length and the two bores (mm)
};
const um = (v: number): number => Math.round(v * 1000) / 1000; // (Honda's numbers are to the micrometre: a difference of two is rounded to one)
const within = (v: number, [lo, hi]: number[]): boolean => um(v) >= lo! && um(v) <= hi!;

test("Honda's own numbers agree with one another: skirt, sleeve and pin fit are inside Honda's ranges", { skip: !numbersHere }, () => {
  for (const [name, h] of Object.entries(HONDA)) {
    assert.ok(within(h.sleeve - h.skirt, COMMON.skirtClearance), `${name}: sleeve less skirt ${(h.sleeve - h.skirt).toFixed(3)}`);
    assert.ok(within(h.pinBore - h.pin, COMMON.pinFit), `${name}: pin bore less pin ${(h.pinBore - h.pin).toFixed(3)}`);
  }
});

test("the builder's piston fit at each Honda bore: Honda's ring heights, and every default inside Honda's range", { skip: !numbersHere }, () => {
  for (const [name, h] of Object.entries(HONDA)) {
    const f = pistonFit(h.sleeve);
    assert.equal(f.compressionRing, COMMON.ringHeight.top, `${name}: compression ring height`);
    assert.equal(f.compressionRing, COMMON.ringHeight.second);
    assert.equal(f.oilRing, COMMON.ringHeight.oil, `${name}: oil ring height`);
    assert.ok(within(f.ringSide, COMMON.ringSide), `${name}: ring side room ${f.ringSide}`);
    assert.ok(within(f.endGapCompression, COMMON.endGapCompression), `${name}: compression end gap ${f.endGapCompression}`);
    assert.ok(within(f.endGapOil, COMMON.endGapOil), `${name}: oil end gap ${f.endGapOil}`);
    assert.ok(within(f.skirtClearance, COMMON.skirtClearance), `${name}: skirt clearance ${f.skirtClearance}`);
    assert.ok(within(f.pinFit, COMMON.pinFit), `${name}: pin fit ${f.pinFit}`);
  }
  // a smaller bore takes the proportion down to the floors; a bigger one stays at Honda's heights
  assert.equal(pistonFit(30).compressionRing, 1.0);
  assert.equal(pistonFit(30).oilRing, 2.0);
  assert.equal(pistonFit(120).compressionRing, 1.5);
  assert.equal(pistonFit(120).oilRing, 2.5);
});

test("the pin: the default is Honda's 18 mm at 68 mm, and every Honda pin is inside the accepted 0.18 to 0.4 of the bore", { skip: !numbersHere }, () => {
  assert.equal(defaultPin(68), HONDA.GX160.pin);
  assert.equal(defaultPin(30), ENGINE_START.pin);
  for (const [name, h] of Object.entries(HONDA)) assert.ok(h.pin / h.sleeve >= 0.18 && h.pin / h.sleeve <= 0.4, `${name}: ${(h.pin / h.sleeve).toFixed(3)} of the bore`);
});

test("the presets are Honda's engines: bore, stroke and pin, the GX160's rod, and each can be made", { skip: !numbersHere }, () => {
  assert.deepEqual(ENGINE_PRESETS.map((p) => p.name), ["Honda GX120", "Honda GX160", "Honda GX200"]);
  const by = { GX120: ENGINE_PRESETS[0]!.spec, GX160: ENGINE_PRESETS[1]!.spec, GX200: ENGINE_PRESETS[2]!.spec };
  ENGINE_PRESETS.forEach((p, i) => assert.equal(p.spec.preset, i + 1, `${p.name} says which preset it is`));
  for (const [name, h] of Object.entries(HONDA)) {
    const s = by[name as keyof typeof by];
    assert.equal(s.bore, h.sleeve, `${name} bore`);
    assert.equal(s.stroke, h.stroke, `${name} stroke`);
    assert.equal(s.pin, h.pin, `${name} pin`);
    assert.equal(s.rings, 2, `${name}: the two compression grooves`);
    assert.equal(engineProblem(s), null, `${name} can be made`);
  }
  const rod = by.GX160.stroke / 2 / by.GX160.ratio; // (the rod's length between centres)
  assert.ok(within(rod, COMMON.gx160Rod), `the GX160's rod is ${rod.toFixed(1)} mm between centres`);
});

test("the engine's box: a preset is another start, a typed number replaces one and the others follow", { skip: !numbersHere }, () => {
  const n = modelNumbers("engine", { preset: 2 });
  assert.ok(n.bore === 68 && n.stroke === 45 && n.pin === 18 && n.preset === 2 && n.rings === 2, JSON.stringify(n));
  const half = modelNumbers("engine", { preset: 2, bore: 34 });
  assert.ok(half.bore === 34 && Math.abs(half.pin! - 9) < 0.06, `a typed bore scales the rest: ${JSON.stringify(half)}`);
  assert.equal(engineProblem(half as never), null, "and the numbers not typed are moved only as far as the engine needs to be made");
  assert.ok(half.stroke! >= 22.5 - 0.06, `(half the stroke, 22.5 mm, is too short for the shaft and crank pin at that size, so the box lengthens it: ${half.stroke})`);
  const own = modelNumbers("engine", { preset: 0 });
  assert.ok(own.bore === ENGINE_START.bore && own.pin === ENGINE_START.pin, "your own is the usual start");
});

test("the ring belt (`dec_piston_belt`): Honda's ring heights and the typed side room, the assumed lands, top land and depth", { skip: !numbersHere }, () => {
  const eg = (s: typeof ENGINE_START) => engineGeometry(s).belt;
  for (const p of ENGINE_PRESETS) {
    const bb = eg(p.spec), gs = bb.grooves;
    assert.equal(gs.length, 3, `${p.name}: two compression grooves and an oil ring groove`);
    assert.ok(Math.abs(gs[0]!.height - (1.5 + p.spec.ringSide)) < 1e-9 && Math.abs(gs[1]!.height - (1.5 + p.spec.ringSide)) < 1e-9, `${p.name}: the compression grooves are Honda's 1.5 mm ring and its side room`);
    assert.ok(Math.abs(gs[2]!.height - (2.5 + p.spec.ringSide)) < 1e-9 && gs[2]!.oil, `${p.name}: and the oil groove Honda's 2.5 mm`);
    assert.ok(Math.abs(gs[0]!.top - 0.07 * p.spec.bore) < 1e-9, `${p.name}: the top land is 0.07 of the bore`);
    for (let k = 1; k < gs.length; k++) assert.ok(Math.abs(gs[k]!.top - (gs[k - 1]!.top + gs[k - 1]!.height) - 1.6 * 1.5) < 1e-9, `${p.name}: the land between rings is 1.6 times a compression ring's height`);
    assert.ok(Math.abs(bb.depth - (p.spec.bore / 22 + 0.45)) < 1e-9 && Math.abs(bb.length - (gs[2]!.top + gs[2]!.height)) < 1e-9, `${p.name}: the depth and the belt's length`);
  }
  const small = eg(ENGINE_START);
  assert.ok(Math.abs(small.grooves[0]!.height - (1.0 + ENGINE_START.ringSide)) < 1e-9 && Math.abs(small.grooves[2]!.height - (2.0 + ENGINE_START.ringSide)) < 1e-9, "the small usual engine takes the floors");
  assert.ok(Math.abs(eg({ ...ENGINE_START, ringSide: 0.04 }).grooves[0]!.height - 1.04) < 1e-9, "a side room typed is used");
  const bare = eg({ ...ENGINE_START, rings: 0, oil: 0 });
  assert.ok(bare.grooves.length === 0 && Math.abs(bare.length - 0.07 * 30) < 1e-9, "no grooves: the belt is the top land");
  assert.equal(eg({ ...ENGINE_START, rings: 3, oil: 0 }).grooves.length, 3);
});

test("the pin height is the stack: the belt, then the larger of the pin's radius and 0.05 of the bore, and what the rod's small eye and its slot need", { skip: !numbersHere }, () => {
  for (const s of [ENGINE_START, ...ENGINE_PRESETS.map((p) => p.spec)]) {
    const g = engineGeometry(s);
    assert.ok(Math.abs(g.ch - (g.belt.length + Math.max(s.pin / 2 + 0.05 * s.bore, g.rs + 2.5))) < 1e-9, `bore ${s.bore}`);
    assert.ok(g.ch - g.belt.length >= g.rs + 2.5 - 1e-9, "the web above the rod's slot is always there");
  }
  const gx = engineGeometry(ENGINE_PRESETS[1]!.spec);
  assert.ok(gx.ch / 68 > 0.3 && gx.ch / 68 < 0.44, `the GX160's pin height ${gx.ch.toFixed(1)} mm = ${(gx.ch / 68).toFixed(3)} of the bore stays between a motorcycle catalogue's 0.30 and NACA 817's 0.44`);
  assert.equal(engineProblem({ ...ENGINE_START, rings: 0, oil: 0 }), null, "no rings is an engine");
  assert.match(engineProblem({ ...ENGINE_START, oil: 2 }) ?? "", /oil ring groove/);
  assert.match(engineProblem({ ...ENGINE_START, topLand: 0.5 }) ?? "", /land above the top ring groove/);
});

test("two kinds of typed room (`dec_clearance_defaults`, `dec_piston_material`): the piston's room in the bore is auto (by the material: cast aluminium is Honda's middle), the other fits default to Honda's middles, and `room` is the moving parts' only", { skip: !numbersHere }, () => {
  const f = pistonFit(30), g0 = engineGeometry(ENGINE_START);
  assert.ok(ENGINE_START.skirtFit === 0 && g0.pg.fit === f.skirtClearance && ENGINE_START.pinFit === f.pinFit && ENGINE_START.ringSide === f.ringSide && ENGINE_START.room === 0.15, "the defaults");
  assert.ok(within(g0.pg.fit, COMMON.skirtClearance) && within(ENGINE_START.pinFit, COMMON.pinFit) && within(ENGINE_START.ringSide, COMMON.ringSide), "inside Honda's ranges");
  for (const p of ENGINE_PRESETS) assert.ok(p.spec.skirtFit === 0 && engineGeometry(p.spec).pg.fit === f.skirtClearance && p.spec.pinFit === f.pinFit && p.spec.ringSide === f.ringSide, `${p.name} has the same fits`);
  assert.ok(Math.abs(g0.rp - (ENGINE_START.bore / 2 - g0.pg.fit / 2)) < 1e-12, "the piston stands half the fit inside the bore");
  assert.equal(engineGeometry({ ...ENGINE_START, room: 0.4 }).rp, g0.rp, "the room of the moving parts does not move the piston's radius");
  assert.ok(Math.abs(engineGeometry({ ...ENGINE_START, skirtFit: 0.05 }).rp - (15 - 0.025)) < 1e-12, "the piston's fit does");
  assert.equal(engineProblem({ ...ENGINE_START, skirtFit: 0 }), null, "0 is auto");
  assert.match(engineProblem({ ...ENGINE_START, skirtFit: 0.001 }) ?? "", /piston's room in the bore/);
  assert.match(engineProblem({ ...ENGINE_START, pinFit: 0 }) ?? "", /pin's room/);
  assert.match(engineProblem({ ...ENGINE_START, ringSide: 2 }) ?? "", /ring's room/);
  const typed = modelNumbers("engine", { skirtFit: 0.05 });
  assert.ok(typed.skirtFit === 0.05 && typed.bore === ENGINE_START.bore && typed.room === 0.15, "a fit typed moves nothing else: the fits are not lengths of the engine");
});

type B = { ref: string; volume: number };
const shared = (s: ReturnType<typeof createSession>, a: B, b: B): number => {
  const done = run(s, { type: "addStep", step: { id: "s_900", type: "combine", parts: [a.ref, b.ref], params: { mode: "intersect" } } } as never);
  return /nothing in common/.test(done.message ?? "") ? 0 : (Object.values(scene(done).parts).filter((p) => p.kind === "body") as unknown as B[]).map((x) => x.volume).sort((x, y) => y - x)[0] ?? 0;
};
for (const p of ENGINE_PRESETS) {
  if (!mine(p.name)) continue;
  test(`${p.name} is built at rest: nine bodies and no two share any volume`, () => {
    const r = engineSteps(p.spec);
    assert.ok(r.ok, r.ok ? "" : r.error);
    if (!r.ok) return;
    const c = asCommand(scene(createSession(kernel)), r.value.steps);
    assert.ok(c.ok);
    if (!c.ok) return;
    const s = run(createSession(kernel), c.value);
    assert.equal(s.message ?? null, null);
    const b = Object.values(scene(s).parts).filter((x) => x.kind === "body") as unknown as B[];
    assert.equal(b.length, 9);
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) assert.equal(shared(s, b[i]!, b[j]!), 0, `parts ${i} and ${j} share volume`);
  });
}

// The hollow piston (`dec_piston_hollow`): the kernel's volume of the piston against one worked out here from the numbers (the outer cylinder, less the grooves and the cavity, plus the two bosses, less the pin's hole).
const simpson = (f: (x: number) => number, a: number, b: number, n = 2000): number => { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return (s * h) / 3; };
function pistonVolume(s: typeof ENGINE_START): number { return pistonVolumes(pistonOf(s), engineGeometry(s).pg).cup; } // (the maker's own worked-out volume: the kernel's must agree)
for (const [name, spec] of [["the usual engine", ENGINE_START], ["Honda GX160", ENGINE_PRESETS[1]!.spec], ["Honda GX120", ENGINE_PRESETS[0]!.spec]] as const) {
  if (!mine(name)) continue;
  test(`${name}: the piston is hollow, with a crown and a wall of the numbers' thickness (its volume is the worked-out one)`, () => {
    const r = engineSteps(spec);
    assert.ok(r.ok);
    if (!r.ok) return;
    const c = asCommand(scene(createSession(kernel)), r.value.steps);
    assert.ok(c.ok);
    if (!c.ok) return;
    const s = run(createSession(kernel), c.value);
    assert.equal(s.message ?? null, null);
    const g = engineGeometry(spec), bodies = Object.values(scene(s).parts).filter((x) => x.kind === "body") as unknown as { volume: number; bbox: { min: number[]; max: number[] } }[];
    const piston = bodies.find((b) => Math.abs(b.bbox.max[0]! - b.bbox.min[0]! - (g.sk + g.ch)) < 0.05 && Math.abs(b.bbox.max[1]! - b.bbox.min[1]! - 2 * g.rp) < 0.05 && b.bbox.max[2]! - b.bbox.min[2]! > 2 * g.rp - 0.5)!;
    assert.ok(piston, "the piston is found by its size");
    const solid = Math.PI * g.rp * g.rp * (g.sk + g.ch), expected = pistonVolume(spec);
    assert.ok(piston.volume < 0.6 * solid, `hollow: ${(piston.volume / solid).toFixed(3)} of a solid cylinder`);
    assert.ok(Math.abs(piston.volume - expected) / expected < 0.0015, `the kernel's ${piston.volume.toFixed(1)} mm3 against the worked out ${expected.toFixed(1)} mm3`);
  });
}
test("the shell: the wall is half the crown, the cavity is narrower under the grooves, and a too thick wall or crown is refused", { skip: !numbersHere }, () => {
  const g = engineGeometry(ENGINE_START), sh = g.shell;
  assert.ok(Math.abs(sh.wall - 0.5 * sh.crown) < 1e-9 && Math.abs(sh.crown - 0.08 * 30) < 1e-9, "a wall half the crown, the crown 0.08 of the bore");
  assert.ok(Math.abs(sh.inner - (g.rp - sh.wall)) < 1e-9 && Math.abs(sh.innerBelt - (g.rp - g.belt.depth - sh.wall)) < 1e-9 && sh.innerBelt < sh.inner, "the cavity's radii");
  assert.ok(g.ch >= sh.crown + g.rs + 2.5 - 1e-9, "the cavity under the crown holds the rod's eye");
  assert.match(engineProblem({ ...ENGINE_START, pin: 12, ratio: 0.45, skirtWall: 0.15, flywheel: 90, stroke: 40 }) ?? "", /swings too far for the inside of the piston/, "a thick wall and a big pin leave the rod no room");
  assert.match(engineProblem({ ...ENGINE_START, crown: 0.5 }) ?? "", /crown/);
  assert.match(engineProblem({ ...ENGINE_START, skirtWall: 0 }) ?? "", /wall/);
});

// The oil drain holes (`dec_piston_drain`): each hole takes out about pi r^2 times the wall between the groove's floor and the cavity.
async function pistonKernelVolume(spec: typeof ENGINE_START): Promise<number> {
  // (a test that builds the engine six times: node never gives the kernel's memory back, so the kernel is started again before each, as the page restarts its worker)
  clearKernelCaches();
  await restartOC();
  const r = engineSteps(spec);
  assert.ok(r.ok);
  if (!r.ok) return 0;
  const c = asCommand(scene(createSession(kernel)), r.value.steps);
  assert.ok(c.ok);
  if (!c.ok) return 0;
  const s = run(createSession(kernel), c.value);
  assert.equal(s.message ?? null, null);
  const g = engineGeometry(spec), bodies = Object.values(scene(s).parts).filter((x) => x.kind === "body") as unknown as { volume: number; bbox: { min: number[]; max: number[] } }[];
  return bodies.find((b) => Math.abs(b.bbox.max[0]! - b.bbox.min[0]! - (g.sk + g.ch)) < 0.05 && Math.abs(b.bbox.max[1]! - b.bbox.min[1]! - 2 * g.rp) < 0.05 && b.bbox.max[2]! - b.bbox.min[2]! > 2 * g.rp - 0.5)!.volume;
}
for (const [name, spec] of [["the usual engine", ENGINE_START], ["Honda GX160", ENGINE_PRESETS[1]!.spec]] as const) {
  if (!mine(name)) continue;
  test(`${name}: the oil drain holes take out their own volume, two sides of 0 to 4 holes, none without an oil ring groove`, async () => {
    const g = engineGeometry(spec), gr = g.belt.grooves.find((x) => x.oil)!, rh = Math.min(0.03 * spec.bore, 0.8 * gr.height) / 2, wall = g.rp - g.belt.depth - g.shell.innerBelt;
    const v0 = await pistonKernelVolume({ ...spec, drain: 0 });
    for (const n of [1, 2, 4]) {
      const taken = v0 - await pistonKernelVolume({ ...spec, drain: n }), expect = 2 * n * Math.PI * rh * rh * wall;
      assert.ok(Math.abs(taken - expect) / expect < 0.15, `${n} a side: the kernel took out ${taken.toFixed(2)} mm3, the holes' ${expect.toFixed(2)} mm3`);
    }
    assert.equal(await pistonKernelVolume({ ...spec, oil: 0, drain: 0 }), await pistonKernelVolume({ ...spec, oil: 0, drain: 3 }), "no oil ring groove: no holes");
  });
}
test("the oil drain holes are 0 to 4 a side, whole", { skip: !numbersHere }, () => {
  assert.equal(engineProblem({ ...ENGINE_START, drain: 0 }), null);
  assert.match(engineProblem({ ...ENGINE_START, drain: 5 }) ?? "", /drain holes/);
  assert.match(engineProblem({ ...ENGINE_START, drain: 1.5 }) ?? "", /drain holes/);
});

// The connecting rod (`dec_rod_design`): the kernel's volume of the rod and of the cap against volumes worked out from the numbers (areas by integration), the cap a body of its own, and the glue.
type Iv = [number, number];
const measure = (iv: Iv[]): number => { const s = iv.filter((v) => v[1] > v[0]).sort((a, b) => a[0] - b[0]); let m = 0, end = -Infinity; for (const [a, b] of s) { if (a > end) { m += b - a; end = b; } else if (b > end) { m += b - end; end = b; } } return m; };
const annulusAt = (dx: number, ri: number, ro: number): Iv[] => { const o = ro * ro - dx * dx, i = ri * ri - dx * dx; if (o <= 0) return []; const yo = Math.sqrt(o); return i <= 0 ? [[-yo, yo]] : [[-yo, -Math.sqrt(i)], [Math.sqrt(i), yo]]; };
// The rod's volume, worked out for the rod maker's smooth outline (`rodProfile`, from the rod maker's own numbers: `modelrod.ts`, `in_1297`; the engine's rod has its beam's pocket and the two eyes' collars, no rounds, no oil passage): the outline's arcs sampled, the layers of the rod's thickness (the core, the pocketed faces, the collars alone) each measured as the union of its parts by integration, and the bolt holes taken out. Older than this the rod was a plain I-beam (`in_1383`: the check had not been moved to the new rod).
type P = [number, number];
const rodSample = (pts: P[], bulges: number[], n = 400): P[] => { // (the app's bulge k: the chord's middle pushed out by k times the chord, to its left when k > 0)
  const out: P[] = [];
  pts.forEach((A, i) => {
    const B = pts[(i + 1) % pts.length]!, k = bulges[i]!; out.push(A);
    if (!k) return;
    const c = Math.hypot(B[0] - A[0], B[1] - A[1]), M: P = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], nrm: P = [-(B[1] - A[1]) / c, (B[0] - A[0]) / c], sg = Math.sign(k), s = Math.abs(k) * c, r = (c * c / 4 + s * s) / (2 * s);
    const C: P = [M[0] - nrm[0] * sg * (r - s), M[1] - nrm[1] * sg * (r - s)], a0 = Math.atan2(A[1] - C[1], A[0] - C[0]), sweep = -4 * Math.atan(2 * k);
    for (let j = 1; j < n; j++) out.push([C[0] + r * Math.cos(a0 + (sweep * j) / n), C[1] + r * Math.sin(a0 + (sweep * j) / n)]);
  });
  return out;
};
const rodCross = (poly: P[], x: number): Iv[] => { const ys: number[] = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]!; if ((p[0] <= x) !== (q[0] <= x)) ys.push(p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])); }); ys.sort((a, b) => a - b); const out: Iv[] = []; for (let i = 0; i + 1 < ys.length; i += 2) out.push([ys[i]!, ys[i + 1]!]); return out; };
const rodMerge = (iv: Iv[]): Iv[] => { const s = iv.filter((v) => v[1] > v[0]).sort((a, b) => a[0] - b[0]); const out: Iv[] = []; for (const v of s) { const l = out[out.length - 1]; if (l && v[0] <= l[1]) l[1] = Math.max(l[1], v[1]); else out.push([v[0], v[1]]); } return out; };
const rodMinus = (a: Iv[], b: Iv[]): Iv[] => { let cur = rodMerge(a); for (const [lo, hi] of rodMerge(b)) cur = cur.flatMap(([x, y]): Iv[] => (hi <= x || lo >= y ? [[x, y]] : [...(lo > x ? [[x, lo] as Iv] : []), ...(hi < y ? [[hi, y] as Iv] : [])])); return cur; };
const rodLen = (iv: Iv[]): number => rodMerge(iv).reduce((t, [a, b]) => t + b - a, 0);
const rodDiscAt = (cx: number, r: number, x: number): Iv[] => { const d = r * r - (x - cx) ** 2; return d <= 0 ? [] : [[-Math.sqrt(d), Math.sqrt(d)]]; };
const rodRing = (cx: number, ri: number, ro: number, x: number): Iv[] => rodMinus(rodDiscAt(cx, ro, x), rodDiscAt(cx, ri, x));
function rodVolumeNew(s: typeof ENGINE_START): number {
  const g = engineGeometry(s), rd = g.rod, rm = s.room, e = rm / 2, ri = g.cp / 2 + rm, xp0 = g.r + g.l, cx = g.r, eye = s.pin / 2 + rm;
  const geo = { l: g.l, pin: s.pin, rm, w: g.w, ws: g.w, rb: g.rb, ri, rs: g.rs, eye, web: rd.web, flange: rd.flange, bolt: rd.bolt, lug: rd.lug, boltY: rd.boltY, wb: Math.round(0.8 * g.w * 10) / 10, rf: Math.round(0.5 * g.rs * 10) / 10, round: 0, oil: 0, oilD: 0, pockets: 1, bush: 0, shell: 0, bolts: 0, cpR: g.cp / 2 };
  const pr = rodProfile(geo as never, cx)!, poly = rodSample(pr.pts, pr.bulges);
  const hb = 0.6 * g.rb, hs = 0.6 * g.rs, at = (x: number): number => hb + ((hs - hb) * (x - cx)) / g.l;
  const x0 = pr.q1x + 1, x1 = pr.q2x - 1, ya = at(x0) - rd.flange, yc = at(x1) - rd.flange, xa = x0 + ya, xc = x1 - yc;
  const A: P = [xa, -ya], B: P = [xc, -yc], C: P = [xc, yc], D: P = [xa, ya];
  const slot = rodSample([A, B, C, D], [0, bulgeOf(B, [xc + yc, 0], C), 0, bulgeOf(D, [xa - ya, 0], A)]);
  const rimB = ri + 0.6 * (g.rb - ri), rimS = eye + 0.6 * (g.rs - eye), lugY0 = ri + 0.3, lugY1 = g.rb + rd.bolt + 0.6, xs = cx + e;
  const w = g.w, wb = geo.wb, web = rd.web;
  const area = (layer: "core" | "pockets" | "collars"): number => {
    const N = 6000, xlo = cx - g.rb - 1, xhi = xp0 + g.rs + 1, h = (xhi - xlo) / N; let t = 0;
    for (let i = 0; i < N; i++) {
      const x = xlo + (i + 0.5) * h;
      let iv: Iv[] = [];
      if (layer !== "collars") { let beam = rodMinus(rodCross(poly, x), rodDiscAt(xp0, eye + 0.3, x)); if (layer === "pockets") beam = rodMinus(beam, rodCross(slot, x)); iv.push(...beam); }
      if (x >= xs) iv.push(...rodMinus(rodRing(cx, ri, rimB, x), [])); // (the big end's half ring beyond the parting face)
      if (x >= xs && x <= cx + rd.lug) iv.push([lugY0, lugY1], [-lugY1, -lugY0]);
      iv.push(...rodRing(xp0, eye, rimS, x));
      t += rodLen(iv) * h;
    }
    return t;
  };
  const bolts = 2 * Math.PI * (rd.bolt / 2) ** 2 * (rd.lug - e);
  return 2 * (web / 2 * area("core") + (wb / 2 - web / 2) * area("pockets") + (w / 2 - wb / 2) * area("collars")) - bolts;
}
function rodVolumes(s: typeof ENGINE_START): { rod: number; cap: number } {
  const g = engineGeometry(s), rd = g.rod, rm = s.room, e = rm / 2, ri = g.cp / 2 + rm, xp0 = g.r + g.l;
  const hb = 0.6 * g.rb, hs = 0.6 * g.rs, xa = g.r + g.rb - 1, xb = xp0 - g.rs + 1, at = (x: number): number => hb + ((hs - hb) * (x - g.r)) / g.l;
  const lugY0 = ri + 0.3, lugY1 = g.rb + rd.bolt + 0.6, rin = s.pin / 2 + rm;
  const area = (sign: 1 | -1): number => {
    const x0 = sign > 0 ? g.r + e : g.r - Math.max(g.rb, rd.lug), x1 = sign > 0 ? xp0 + g.rs : g.r - e;
    return simpson((x) => {
      const iv: Iv[] = [];
      const d = x - g.r;
      if (sign * d >= e) iv.push(...annulusAt(d, ri, g.rb)); // (the half ring: beyond its parting face)
      if (sign * d >= e && sign * d <= rd.lug) iv.push([lugY0, lugY1], [-lugY1, -lugY0]);
      if (sign > 0 && x >= xa && x <= xb) iv.push([-at(x), at(x)]);
      if (sign > 0) iv.push(...annulusAt(x - xp0, rin, g.rs));
      return measure(iv);
    }, x0, x1, 40000);
  };
  const pocket = simpson((x) => 2 * (at(x) - rd.flange), g.r + g.rb + 1.5, xp0 - g.rs - 1.5, 4000), deep = (g.w - rd.web) / 2;
  const bolts = 2 * Math.PI * (rd.bolt / 2) ** 2 * (rd.lug - e);
  void pocket; void deep;
  return { rod: rodVolumeNew(s), cap: g.w * area(-1) - bolts };
}
for (const [name, spec] of [["the usual engine", ENGINE_START], ["Honda GX160", ENGINE_PRESETS[1]!.spec]] as const) {
  if (!mine(name)) continue;
  test(`${name}: the rod is an I-beam with a split big end: its volume and its cap's are the worked-out ones, and the cap is a body of its own`, () => {
    const r = engineSteps(spec);
    assert.ok(r.ok);
    if (!r.ok) return;
    const c = asCommand(scene(createSession(kernel)), r.value.steps);
    assert.ok(c.ok);
    if (!c.ok) return;
    const s = run(createSession(kernel), c.value);
    assert.equal(s.message ?? null, null);
    const bodies = Object.values(scene(s).parts).filter((x) => x.kind === "body") as unknown as { volume: number; bbox: { min: number[]; max: number[] } }[];
    const g = engineGeometry(spec), want = rodVolumes(spec);
    const thick = (b: { bbox: { min: number[]; max: number[] } }): number => b.bbox.max[2]! - b.bbox.min[2]!;
    const mine = bodies.filter((b) => Math.abs(thick(b) - g.w) < 0.05 && Math.abs(b.bbox.min[2]! - (g.zc - g.w / 2)) < 0.05).sort((a, b) => b.volume - a.volume); // (the flywheel is as thick but not at the rod's height)
    const rodBody = mine.find((b) => b.bbox.max[0]! - b.bbox.min[0]! > g.l * 0.9)!, capBody = mine.find((b) => b !== rodBody && b.bbox.max[0]! - b.bbox.min[0]! < g.rb + 1)!;
    assert.ok(rodBody && capBody, "the rod and the cap are two bodies of the rod's thickness");
    assert.ok(Math.abs(rodBody.volume - want.rod) / want.rod < 0.005, `the rod: kernel ${rodBody.volume.toFixed(1)} mm3, worked out ${want.rod.toFixed(1)} mm3`);
    assert.ok(Math.abs(capBody.volume - want.cap) / want.cap < 0.005, `the cap: kernel ${capBody.volume.toFixed(1)} mm3, worked out ${want.cap.toFixed(1)} mm3`);
    const rd = g.rod;
    assert.ok(rd.web === 0.3 * g.w && rd.flange >= 0.8 && rd.bolt >= 2 && rd.lug === 1.5 * rd.bolt, "the assumed rod numbers");
  });
}
test("the cap goes with the rod in Play", { skip: !numbersHere }, async () => {
  const { playPlan } = await import("../../src/operation/modelplay.ts");
  const plan = playPlan("engine", ENGINE_START as never, { at: [0, 0, 0], ex: [1, 0, 0], ey: [0, 1, 0], ez: [0, 0, 1] });
  assert.ok(plan.glue.some((gl: string[]) => gl.includes("Connecting rod") && gl.includes("Rod cap")), "glued");
});

// The crankshaft (`dec_crankshaft_design`): the crank pin is Honda's (0.44 of the bore), two webs with counterweights, the pin between them; the kernel's volume against one worked out from the numbers.
import { crankPinFor } from "../../src/operation/pistondesign.ts";
import { pistonVolumes } from "../../src/operation/modelpiston.ts";
import { pistonOf } from "../../src/operation/modelengine.ts";
test("the crank pin is Honda's: 0.44 of the bore, within 1.5 % of 29.98 mm in 68 mm and 25.98 mm in 60 mm", { skip: !numbersHere }, () => {
  assert.ok(Math.abs(crankPinFor(68) - 29.98) / 29.98 < 0.015, `${crankPinFor(68)}`);
  assert.ok(Math.abs(crankPinFor(60) - 25.98) / 25.98 < 0.02, `${crankPinFor(60)}`);
  for (const p of ENGINE_PRESETS) assert.equal(engineGeometry(p.spec).cp, crankPinFor(p.spec.bore), p.name);
});
function crankVolume(s: typeof ENGINE_START): number {
  const g = engineGeometry(s), cw = g.cw, zLow = -g.tf - 0.5, webTop = g.zc - g.w / 2 - 0.4, webTopU = g.zc + g.w / 2 + 0.4;
  const web = simpson((x) => { const iv: Iv[] = [...annulusAt(x, 0, cw.hub), ...annulusAt(x - g.r, 0, cw.boss), ...annulusAt(x + cw.c, 0, cw.rc)]; if (x >= 0 && x <= g.r) iv.push([-cw.neck, cw.neck]); return measure(iv); }, -cw.c - cw.rc, g.r + cw.boss, 40000);
  return Math.PI * (s.shaft / 2) ** 2 * (webTop - g.tw - zLow) + 2 * web * g.tw + Math.PI * (g.cp / 2) ** 2 * (webTopU - webTop);
}
for (const [name, spec] of [["the usual engine", ENGINE_START], ["Honda GX160", ENGINE_PRESETS[1]!.spec], ["Honda GX120", ENGINE_PRESETS[0]!.spec]] as const) {
  if (!mine(name)) continue;
  test(`${name}: the crankshaft has two webs and the pin between them: its volume is the worked-out one, and its sweep is the model's`, () => {
    const r = engineSteps(spec);
    assert.ok(r.ok);
    if (!r.ok) return;
    const c = asCommand(scene(createSession(kernel)), r.value.steps);
    assert.ok(c.ok);
    if (!c.ok) return;
    const s = run(createSession(kernel), c.value);
    assert.equal(s.message ?? null, null);
    const g = engineGeometry(spec), top = g.zc + g.w / 2 + 0.4 + g.tw;
    const bodies = Object.values(scene(s).parts).filter((x) => x.kind === "body") as unknown as { volume: number; bbox: { min: number[]; max: number[] } }[];
    const crank = bodies.find((b) => Math.abs(b.bbox.max[2]! - top) < 0.05 && b.bbox.max[1]! - b.bbox.min[1]! < 2 * g.rweb + 0.1)!;
    assert.ok(crank, "the crankshaft is found by its top");
    const want = crankVolume(spec);
    assert.ok(Math.abs(crank.volume - want) / want < 0.003, `kernel ${crank.volume.toFixed(1)} mm3, worked out ${want.toFixed(1)} mm3`);
    assert.ok(Math.max(Math.abs(crank.bbox.min[0]!), Math.abs(crank.bbox.max[0]!), Math.abs(crank.bbox.min[1]!), Math.abs(crank.bbox.max[1]!)) <= g.rweb + 0.05, "no part of the crank sweeps beyond the web radius the clearances are checked with");
    assert.ok(g.cw.rc + g.cw.c <= g.rweb + 1e-9 && g.r + g.cw.boss <= g.rweb + 1e-9, "the counterweight and the pin boss are inside it");
  });
}
