// A planetary set that keeps its numbers (`dec_planetary_gears`, `in_736` to `in_762`): the maths (teeth to ratio and ratio to teeth, the checks), the set as a command (gears, carrier, edit, delete, save), and the bodies the kernel makes from it.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { gearOutline, edgeOutlines, RING_TIP_HAIR } from "../src/operation/gear.ts";
import type { GearSpec } from "../src/operation/gear.ts";
import { meshWith } from "../src/operation/mesh.ts";
import { ratios, problemsOf, fromRatio, layoutOf, defaultPin, planetSteps, contactRatios, ringTipOf } from "../src/operation/planetary.ts";
import type { PlanetarySpec } from "../src/operation/planetary.ts";
import { toJSON, fromJSON } from "../src/operation/scene.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { gearRefs } from "../src/operation/gearscene.ts";
import { loopFaceRef } from "../src/operation/loops.ts";
import { undoLast } from "../src/interaction/session.ts";

await kernel.init();
const SPUR: PlanetarySpec = { sun: 16, planet: 12, planets: 4, module: 2, width: 6 };
const make = (spec: PlanetarySpec, at: [number, number, number] = [0, 0, 0], s: Session = createSession(kernel)) => run(s, { type: "planetary", id: "q_001", plane: worldRef("XY"), at, spec });
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body") as { ref: string; volume?: number; id?: string }[];

test("ratios: sun 12, planet 18 (ring 48): ring held 5, carrier held -4, sun held 1.25", () => {
  const r = ratios({ sun: 12, planet: 18 });
  assert.equal(r.ring, 5); assert.equal(r.carrier, -4); assert.equal(r.sun, 1.25);
});

test("the checks: whole numbers, (sun + ring) / planets whole, planets apart, a width, undercut warned", () => {
  assert.deepEqual(problemsOf(SPUR).filter((p) => p.fatal), []);
  assert.ok(problemsOf({ ...SPUR, planets: 3 }).some((p) => p.fatal && /not whole/.test(p.text))); // 56 / 3
  assert.ok(problemsOf({ ...SPUR, sun: 12, planet: 30, planets: 6 }).some((p) => p.fatal && /touch/.test(p.text)));
  assert.ok(problemsOf({ ...SPUR, width: 0 }).some((p) => p.fatal && /width/.test(p.text)));
  assert.ok(problemsOf({ ...SPUR, sun: 12, planet: 18, planets: 3 }).some((p) => !p.fatal && /undercut/.test(p.text)));
});

test("from a ratio: exact ones are found and pass the checks; four planets cannot reach 7.3 and the nearest is said", () => {
  const base = { planets: 3, module: 2, width: 6 };
  const a = fromRatio(5, "ring", base);
  assert.ok(a[0]!.error < 1e-9);
  assert.deepEqual(problemsOf({ ...base, sun: a[0]!.sun, planet: a[0]!.planet }).filter((p) => p.fatal), []);
  const c = fromRatio(7.3, "ring", { ...base, planets: 4 });
  assert.ok(c[0]!.ratio < 7 && c[0]!.error > 0.05, JSON.stringify(c[0]));
  const carrierHeld = fromRatio(-3, "carrier", base);
  assert.ok(carrierHeld[0]!.error < 1e-9 && carrierHeld[0]!.ratio === -3);
});

test("the set as a command: a sun, four planets and a ring, each a gear record with its own body steps, the ring turned to mesh the planets", () => {
  const s = make(SPUR);
  assert.equal(s.message, null);
  const sc = scene(s);
  assert.deepEqual(sc.gears!.map((g) => g.id), ["q_001s", "q_001p1", "q_001p2", "q_001p3", "q_001p4", "q_001r"]);
  assert.equal(sc.gears!.find((g) => g.id === "q_001r")!.spec.teeth, 40);
  assert.equal(sc.steps.filter((st) => st.params.gear).length, 6);
  assert.equal(sc.planetaries!.length, 1);
  const lay = layoutOf(SPUR, { u: [1, 0, 0], v: [0, 1, 0] }, [0, 0, 0]);
  assert.ok(lay.ok);
  const a = (SPUR.module * (SPUR.sun + SPUR.planet)) / 2;
  for (const p of (lay as unknown as { value: { planets: { at: number[] }[] } }).value.planets) assert.ok(Math.abs(Math.hypot(p.at[0]!, p.at[1]!) - a) < 1e-9);
});

test("a set that cannot be made is refused with the reason and the scene is as it was", () => {
  const s = make({ ...SPUR, planets: 3 });
  assert.match(s.message ?? "", /not whole/);
  assert.equal(scene(s).planetaries, undefined);
});

test("the kernel makes the bodies: six for a set with no carrier, and the carrier as one body (plate and pins) with it", () => {
  const plain = make(SPUR);
  assert.equal(bodies(plain).length, 6, JSON.stringify(bodies(plain).map((b) => b.ref)));
  const withCarrier = make({ ...SPUR, carrier: 4 });
  assert.equal(withCarrier.message, null);
  const bs = bodies(withCarrier);
  assert.equal(bs.length, 7, JSON.stringify(bs.map((b) => [b.ref, b.volume])));
  const plate = Math.PI * (2 * 28 / 2) ** 2 * 4; // (a rough upper bound: plate radius is the ring's pitch radius, 40 mm... checked below against the pins)
  void plate;
  const carrier = bs.find((b) => b.id === `x_${scene(withCarrier).planetaries![0]!.carrierStep}`)!;
  assert.ok(carrier && carrier.volume! > 0);
  const [R, t, pin, W, hole] = [40, 4, defaultPin(SPUR), 6, 5.4];
  const expected = Math.PI * R * R * t - Math.PI * (hole / 2) ** 2 * t + 4 * Math.PI * (pin / 2) ** 2 * W;
  assert.ok(Math.abs(carrier.volume! - expected) / expected < 0.01, `${carrier.volume} against ${expected}`);
});

test("editing the set: new numbers change every gear; more planets add gears, fewer take them away; the carrier follows or goes", () => {
  let s = make({ ...SPUR, carrier: 4 });
  const stepsBefore = scene(s).steps.length;
  s = run(s, { type: "setPlanetary", id: "q_001", spec: { ...SPUR, planets: 2, carrier: 4 } });
  assert.equal(s.message, null);
  assert.equal(scene(s).gears!.length, 4);
  assert.equal(scene(s).planetaries![0]!.planetIds.length, 2);
  assert.equal(bodies(s).length, 5);
  s = run(s, { type: "setPlanetary", id: "q_001", spec: { ...SPUR, sun: 20, planet: 10, planets: 5, carrier: 4 } }); // 20 + 40 = 60 over 5: whole
  assert.equal(s.message, null);
  assert.equal(scene(s).gears!.find((g) => g.id === "q_001r")!.spec.teeth, 40);
  assert.equal(scene(s).gears!.length, 7);
  s = run(s, { type: "setPlanetary", id: "q_001", spec: { ...SPUR, carrier: 0 } });
  assert.equal(s.message, null);
  assert.equal(scene(s).planetaries![0]!.carrierStep, undefined);
  assert.equal(bodies(s).length, 6);
  assert.ok(scene(s).steps.length <= stepsBefore);
  const bad = run(s, { type: "setPlanetary", id: "q_001", spec: { ...SPUR, planets: 3 } });
  assert.match(bad.message ?? "", /not whole/);
  assert.equal(scene(bad).gears!.length, 6, "nothing changed");
});

test("a helical set: the sun one hand, the planets the other, the ring the planets' hand (an internal pair has the same hand), and the bodies are made", () => {
  const s = make({ ...SPUR, helix: 15, carrier: 4 });
  assert.equal(s.message, null);
  const g = (id: string) => scene(s).gears!.find((x) => x.id === id)!.spec.helix;
  assert.equal(g("q_001s"), 15);
  assert.equal(g("q_001p1"), -15);
  assert.equal(g("q_001r"), -15);
  assert.equal(bodies(s).length, 7);
});

test("deleting the set takes everything: gears, steps, carrier parts and the record", () => {
  const before = scene(createSession(kernel));
  const s = run(make({ ...SPUR, carrier: 4 }), { type: "deletePlanetary", id: "q_001" });
  assert.equal(s.message, null);
  const sc = scene(s);
  assert.equal(sc.gears, undefined); assert.equal(sc.planetaries, undefined);
  assert.equal(sc.steps.length, 0);
  assert.equal(Object.keys(sc.parts).filter((r) => r.startsWith("d/q_001")).length, 0);
  assert.equal(Object.keys(sc.parts).length, Object.keys(before.parts).length);
});

test("saved and opened again, the set is as it was", () => {
  const s = make({ ...SPUR, carrier: 4 });
  const j = JSON.parse(JSON.stringify(toJSON(scene(s))));
  assert.equal(j.planetaries.length, 1);
  const back = fromJSON(j);
  assert.deepEqual(back.planetaries, scene(s).planetaries);
});

/** how much two bodies of the set overlap, mm3 (the kernel's intersection of the two, `keep` so the others stay; 0 when it says they have nothing in common) */
function overlap(s: Session, a: string, b: string): number {
  const refs = bodies(s).filter((x) => x.id === `x_${a}` || x.id === `x_${b}`).map((x) => x.ref);
  assert.equal(refs.length, 2);
  const done = run(s, { type: "addStep", step: { id: "s_900", type: "combine", parts: refs as never, params: { mode: "intersect", keep: 1 } } });
  if (Object.values(done.outcome.errors).some((e) => /nothing in common/.test(e))) return 0;
  return Math.max(0, ...bodies(done).filter((x) => x.id === "x_s_900").map((x) => x.volume ?? 0));
}
const stepOf = (s: Session, gear: string): string => scene(s).steps.find((st) => st.params.gear === gear)!.id;
for (const [name, spec] of [["spur", { ...SPUR, carrier: 4 }], ["helical", { ...SPUR, helix: 15, carrier: 4 }]] as const) {
  test(`the ${name} set fits: no body of it runs into another (the sun, the planets, the ring and the carrier with the planets' pins)`, () => {
    const s = make(spec);
    assert.equal(s.message, null);
    const sc = scene(s);
    const st = (g: string) => stepOf(s, g);
    const carrier = sc.planetaries![0]!.carrierStep!;
    const pairs: [string, string, string][] = [["sun and planet 1", st("q_001s"), st("q_001p1")], ["sun and planet 2", st("q_001s"), st("q_001p2")], ["planet 1 and ring", st("q_001p1"), st("q_001r")], ["planet 3 and ring", st("q_001p3"), st("q_001r")], ["planet 1 and planet 2", st("q_001p1"), st("q_001p2")], ["carrier and planet 4", carrier, st("q_001p4")], ["carrier and sun", carrier, st("q_001s")]];
    for (const [what, a, b] of pairs) { const v = overlap(s, a, b); console.log(name, what, v); assert.ok(v < 3, `${name}: ${what} overlap ${v} mm3`); }
  });
}

test("the overlap check can see a bad fit: a planet turned half a tooth runs into the sun", () => {
  let s = make(SPUR);
  const p1 = scene(s).gears!.find((g) => g.id === "q_001p1")!;
  s = run(s, { type: "setGear", id: "q_001p1", spec: p1.spec, turn: (p1.turn ?? 0) + Math.PI / 12 });
  assert.equal(s.message, null);
  const v = overlap(s, stepOf(s, "q_001s"), stepOf(s, "q_001p1"));
  assert.ok(v > 5, `${v}`);
});

test("a plate gap puts the carrier on a plane of its own below the gears: the pins are that much longer, nothing touches, and the gap can be changed or taken away", () => {
  const gap = 1.5;
  let s = make({ ...SPUR, carrier: 4, plateGap: gap });
  assert.equal(s.message, null);
  const sc = scene(s);
  assert.ok(sc.parts["d/q_001.pl" as never], "the carrier's own plane");
  assert.equal(bodies(s).length, 7);
  const carrier = bodies(s).find((b) => b.id === `x_${sc.planetaries![0]!.carrierStep}`)!;
  const [R, t, pin, W, hole] = [40, 4, defaultPin(SPUR), 6, 5.4];
  const expected = Math.PI * R * R * t - Math.PI * (hole / 2) ** 2 * t + 4 * Math.PI * (pin / 2) ** 2 * (W + gap);
  assert.ok(Math.abs(carrier.volume! - expected) / expected < 0.01, `${carrier.volume} against ${expected}`);
  const zs = (id: string) => { const b = bodies(s).find((x) => x.id === `x_${id}`) as unknown as { bbox: { min: number[]; max: number[] } }; return [b.bbox.min[2]!, b.bbox.max[2]!]; };
  const [cz, pz] = [zs(sc.planetaries!.at(0)!.carrierStep!), zs(stepOf(s, "q_001p1"))];
  assert.ok(Math.abs(cz[0]! + gap + 4) < 1e-6 && Math.abs(cz[1]! - 6) < 1e-6, `carrier z ${cz}`); // plate from -(gap + 4) to -gap, pins up to the planets' top, 6
  assert.ok(Math.abs(pz[0]!) < 1e-6 && cz[0]! + 4 < pz[0]! - gap + 1e-6, `planet z ${pz}`); // the planet starts at 0, the plate's top is gap below it
  for (const g of ["q_001p1", "q_001s", "q_001r"]) assert.equal(overlap(s, sc.planetaries![0]!.carrierStep!, stepOf(s, g)), 0, g);
  s = run(s, { type: "setPlanetary", id: "q_001", spec: { ...SPUR, carrier: 4 } }); // gap taken away: the plane goes
  assert.equal(s.message, null);
  assert.equal(scene(s).parts["d/q_001.pl" as never], undefined);
  assert.equal(bodies(s).length, 7);
  assert.match(run(make({ ...SPUR, carrier: 4 }), { type: "setPlanetary", id: "q_001", spec: { ...SPUR, carrier: 4, plateGap: -1 } }).message ?? "", /below zero/);
});

const faceOfGear = (s: Session, id: string) => loopFaceRef(gearRefs(scene(s).gears!.find((g) => g.id === id)!).lines);
function opOn(s: Session, id: string, kind: "move" | "rotate", axis: 0 | 1 | 2, value: number) {
  const o = startOp(scene(s), [faceOfGear(s, id) as never], kind);
  assert.ok(o.ok, o.ok ? "" : o.why);
  return opCommand(scene(s), { ...(o as { op: Op }).op, axis, value })!;
}

test("Move on a gear of the set moves the whole set: the record's centre, every gear and the carrier, as one command; undo puts it back", () => {
  const s = make({ ...SPUR, carrier: 4 });
  const cmd = opOn(s, "q_001p2", "move", 0, 30);
  assert.ok(cmd);
  const moved = run(s, cmd);
  assert.equal(moved.message, null);
  const sc = scene(moved);
  assert.deepEqual(sc.planetaries![0]!.at.map((x) => Math.round(x * 1e6) / 1e6), [30, 0, 0]);
  const before = scene(s).gears!;
  for (const g of sc.gears!) { const g0 = before.find((x) => x.id === g.id)!; assert.ok(Math.abs(g.at[0] - g0.at[0] - 30) < 1e-6 && Math.abs(g.at[1] - g0.at[1]) < 1e-6, g.id); }
  assert.equal(bodies(moved).length, 7);
  const bb = moved.outcome.kernel!.bbox!;
  assert.ok(Math.abs((bb.min[0] + bb.max[0]) / 2 - 30) < 1e-3, `${bb.min[0]} .. ${bb.max[0]}`);
  assert.deepEqual(scene(undoLast(moved)).planetaries![0]!.at, [0, 0, 0]);
  assert.equal(opOn(s, "q_001s", "move", 2, 10), null, "a move across the plane is not made");
});

test("Rotate on a gear of the set turns the whole set about that gear's centre: the planets go round the sun and every mesh still fits", () => {
  const s = make(SPUR);
  const turned = run(s, opOn(s, "q_001s", "rotate", 2, 90));
  assert.equal(turned.message, null);
  const sc = scene(turned);
  assert.ok(Math.abs((sc.planetaries![0]!.turn ?? 0) - Math.PI / 2) < 1e-9);
  const p1 = sc.gears!.find((g) => g.id === "q_001p1")!.at;
  assert.ok(Math.abs(p1[0]) < 1e-6 && Math.abs(p1[1] - (2 * 28) / 2) < 1e-6, `${p1}`); // the first planet was on +x at 28 mm, now on +y
  for (const g of ["q_001p1", "q_001p3"]) assert.ok(overlap(turned, stepOf(turned, "q_001s"), stepOf(turned, g)) < 0.01 && overlap(turned, stepOf(turned, g), stepOf(turned, "q_001r")) < 0.01, g);
  // turned about a planet: the set swings round it
  const about = run(s, opOn(s, "q_001p1", "rotate", 2, 180));
  assert.equal(about.message, null);
  const at = scene(about).planetaries![0]!.at;
  assert.ok(Math.abs(at[0] - 56) < 1e-6 && Math.abs(at[1]) < 1e-6, `${at}`); // the sun was 28 mm from planet 1 on its own side, now 28 mm past it
});

test("spacing 1: any number of planets at the nearest meshing positions (whole tooth steps from the first); equal spacing still needs the whole number", () => {
  const odd: PlanetarySpec = { ...SPUR, planets: 3 }; // 56 / 3 is not whole
  assert.ok(problemsOf(odd).some((x) => x.fatal && /Spacing to 1/.test(x.text)));
  const near: PlanetarySpec = { ...odd, spacing: 1 };
  assert.deepEqual(problemsOf(near).filter((x) => x.fatal), []);
  assert.ok(problemsOf(near).some((x) => !x.fatal && /not evenly spaced/.test(x.text)));
  assert.deepEqual(planetSteps(near), [0, 19, 37]); // 56 / 3 = 18.67: steps of 19, 18, 19
  assert.deepEqual(planetSteps({ ...SPUR }), [0, 14, 28, 42]); // equal: unchanged
  assert.ok(!problemsOf({ ...SPUR, spacing: 1 }).some((x) => /not evenly/.test(x.text)), "an even set has no warning");
  const [evenOnly, anyCount] = [fromRatio(6, "ring", { planets: 3, module: 2, width: 6 }), fromRatio(6, "ring", { planets: 3, module: 2, width: 6, spacing: 1 })];
  assert.ok(anyCount.length > evenOnly.length && anyCount[0]!.error <= evenOnly[0]!.error, `${anyCount.length} against ${evenOnly.length}`); // more sets reach a ratio when the spacing may be nearest
});

for (const [name, spec] of [["spur", { ...SPUR, planets: 3, spacing: 1 }], ["helical", { ...SPUR, planets: 3, spacing: 1, helix: 15 }], ["five planets on 24 / 18 teeth", { sun: 24, planet: 18, planets: 5, module: 2, width: 6, spacing: 1 }]] as const) {
  test(`unevenly spaced set (${name}): every planet meshes with the sun and the ring, and none touches another`, () => {
    const s = make(spec);
    assert.equal(s.message, null);
    const n = spec.planets;
    for (let k = 1; k <= n; k++) {
      const p = stepOf(s, `q_001p${k}`);
      for (const [what, v] of [["sun", overlap(s, stepOf(s, "q_001s"), p)], ["ring", overlap(s, p, stepOf(s, "q_001r"))], ...(k < n ? [["next planet", overlap(s, p, stepOf(s, `q_001p${k + 1}`))] as [string, number]] : [])] as [string, number][]) assert.ok(v < 0.1, `${name}: planet ${k} and ${what} overlap ${v} mm3`);
    }
    const angles = scene(s).gears!.filter((g) => g.id.startsWith("q_001p")).map((g) => Math.atan2(g.at[1], g.at[0]));
    assert.ok(Math.max(...angles) - Math.min(...angles) > 0);
  });
}

/** the set rolled on: the sun turned by `f` of a tooth with the carrier still, so each planet and the ring turn by what the teeth make them (`in_2745`: a rub shows only at some places of the roll) */
function rolled(s: Session, f: number): Session {
  const rec = scene(s).planetaries![0]!, [zs, zp] = [rec.spec.sun, rec.spec.planet], zr = zs + 2 * zp, by = (f * 2 * Math.PI) / zs;
  let cur = s;
  for (const g of scene(s).gears!) {
    cur = run(cur, { type: "setGear", id: g.id, spec: g.spec, turn: (g.turn ?? 0) + (g.id === rec.sunId ? by : g.id === rec.ringId ? (-by * zs) / zr : (-by * zs) / zp) });
    assert.equal(cur.message, null);
  }
  return cur;
}
for (const [name, spec] of [["16 / 12 teeth, three planets unevenly spaced", { ...SPUR, planets: 3, spacing: 1 }], ["20 / 10 teeth, four planets", { ...SPUR, sun: 20, planet: 10 }]] as const) {
  test(`a set with a small planet (${name}) rolled through a tooth (\`in_2745\`): at every quarter of it no planet runs into the ring or the sun`, () => {
    const s0 = make(spec);
    assert.equal(s0.message, null);
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const s = f ? rolled(s0, f) : s0;
      for (let k = 1; k <= spec.planets; k++) {
        const p = stepOf(s, `q_001p${k}`);
        for (const [what, v] of [["ring", overlap(s, p, stepOf(s, "q_001r"))], ["sun", overlap(s, stepOf(s, "q_001s"), p)]] as [string, number][]) assert.ok(v < 0.1, `${name}, ${f} of a tooth on: planet ${k} and ${what} overlap ${v} mm3`);
      }
    }
  });
}

test("a ring's tips end at the interference limit of a small planet (`in_2745`): no further in than where the line of action touches the planet's base circle, spur and helical; a set with large planets and a ring on its own are as they were, to the last digit", () => {
  const plane = { u: [1, 0, 0] as [number, number, number], v: [0, 1, 0] as [number, number, number] };
  const ringOf = (spec: PlanetarySpec) => { const l = layoutOf(spec, plane, [0, 0, 0]); assert.ok(l.ok); return l.value.ring; };
  const outline = (spec: GearSpec) => { const o = gearOutline(spec); assert.ok(o.ok); return o.value; };
  /** numbers of an outline that any change to it changes: the tip, the count of corners, the first corner, and sums over every corner and every side */
  const digest = (o: ReturnType<typeof outline>) => [o.tipRadius, o.points.length, o.points[0], o.points.reduce((a, q) => a + q[0] * 3 + q[1] * 7, 0), o.bulges.reduce((a, q) => a + q, 0)];
  // the limit, worked out here from the textbook's triangle (the ring's base circle and the centre distance), in the section across the gears
  let short = 0;
  for (const [sun, planet] of [[16, 12], [20, 10], [12, 9], [30, 8], [24, 18], [30, 15]] as const) for (const helix of [0, 15, 30]) for (const pressure of [14.5, 20, 25]) {
    const spec: PlanetarySpec = { sun, planet, planets: 1, module: 2, width: 6, pressure, ...(helix ? { helix } : {}) };
    const k = Math.cos((helix * Math.PI) / 180), [mt, alpha, zr] = [2 / k, Math.atan(Math.tan((pressure * Math.PI) / 180) / k), sun + 2 * planet];
    const limit = Math.hypot((mt * zr * Math.cos(alpha)) / 2, ((mt * (zr - planet)) / 2) * Math.sin(alpha));
    const ring = ringOf(spec), o = outline(ring.spec), what = `${sun} / ${planet} teeth, helix ${helix}, ${pressure} degrees`;
    assert.ok(o.tipRadius >= limit - 1e-9, `${what}: the tips at ${o.tipRadius} mm stop short of the limit ${limit}`);
    assert.ok(Math.min(...o.points.map((q) => Math.hypot(q[0], q[1]))) > o.tipRadius - 1e-9, `${what}: no corner of the hole is inside the tip circle`);
    // a helical set's ring (found in review of `in_2745`): its tips are one normal module inside the pitch circle at the most, as the sun's and the planets' are outside theirs, so they keep the clearance from the planet's root circle
    const normal = (mt * zr) / 2 - 2, rootReach = (mt * zr) / 2 - 2 * 1.25; // (`rootReach`: how far from the ring's middle the planet's root circle comes, the centre distance and its root radius)
    if (helix) assert.ok(ring.spec.tipHeight !== undefined && o.tipRadius >= normal - 1e-9 && o.tipRadius - rootReach >= 2 * 0.25 - 1e-9, `${what}: the tips at ${o.tipRadius} mm keep the clearance from the planet's root at ${rootReach}`);
    if (ring.spec.tipHeight === undefined) { assert.ok(!helix && o.tipRadius === (2 * zr) / 2 - 2); continue; } // (a spur set whose planet is large enough: the standard tooth, nothing is changed)
    const standard = outline({ ...ring.spec, tipHeight: undefined });
    if (limit + RING_TIP_HAIR * mt <= normal) { assert.ok(helix && Math.abs(o.tipRadius - normal) < 1e-9, `${what}: the tips at ${o.tipRadius} mm are one normal module inside the pitch circle (${normal})`); continue; } // (a helical set whose planet's foot asks for no more than that)
    short++;
    assert.ok(o.tipRadius > limit && o.tipRadius <= limit + RING_TIP_HAIR * mt + 1e-9, `${what}: the tips at ${o.tipRadius} mm are a hair short of the limit ${limit}, no more`);
    assert.ok(o.tipRadius > standard.tipRadius && o.rootRadius === standard.rootRadius && o.outerRadius === standard.outerRadius && o.points.length === standard.points.length, `${what}: only the tips are shorter`);
    const [rbRing, rbPlanet, reach] = [(mt * zr * Math.cos(alpha)) / 2, (mt * planet * Math.cos(alpha)) / 2, ((mt * (zr - planet)) / 2) * Math.sin(alpha)]; // (`reach`: the centre distance's share of the line of action, a sin(alpha))
    const most = (Math.sqrt(((mt * planet) / 2 + 2) ** 2 - rbPlanet ** 2) + reach - Math.sqrt((limit + RING_TIP_HAIR * mt) ** 2 - rbRing ** 2)) / (Math.PI * mt * Math.cos(alpha)) + (helix ? (6 * Math.sin((helix * Math.PI) / 180)) / (Math.PI * 2) : 0);
    assert.ok(contactRatios(spec).planetRing <= most + 1e-9, `${what}: the contact ratio ${contactRatios(spec).planetRing} counts no contact past the ring's tip (${most} at the most)`);
  }
  assert.ok(short >= 40, `${short} of the 54 sets have a shorter tip`);
  // the uneven set of the fault: 38.79 mm and the hair, where the standard tooth gave 38
  const r16 = ringOf({ ...SPUR, planets: 3, spacing: 1 });
  assert.ok(Math.abs(outline(r16.spec).tipRadius - (Math.hypot(40 * Math.cos(Math.PI / 9), 28 * Math.sin(Math.PI / 9)) + 2 * RING_TIP_HAIR)) < 1e-9, `${outline(r16.spec).tipRadius}`);
  assert.ok(Math.abs(contactRatios({ ...SPUR, planets: 3, spacing: 1 }).planetRing - 1.398) < 0.002, "the planet and ring's contact ratio is the real one (2.08 with the tips that cut in)");
  // large planets: the ring has no tip height of its own and its outline, its place and the contact ratios are what they were before (the numbers are those of the code before the change)
  const big: PlanetarySpec = { sun: 12, planet: 30, planets: 3, module: 2, width: 6 };
  assert.deepEqual(ringOf(big), { spec: { teeth: 72, module: 2, width: 6, internal: true }, at: [0, 0, 0], turn: -1.3962634015954638 });
  assert.deepEqual(digest(outline(ringOf(big).spec)), [70, 720, [74.45188631115371, -2.6770552312271665], 6.288658482844767e-11, -3.88520719485093]);
  assert.deepEqual(contactRatios(big), { sunPlanet: 1.5369277172452733, planetRing: 1.9563802972549351 });
  // a ring on its own: the standard tooth, as before
  assert.deepEqual(digest(outline({ teeth: 40, module: 2, internal: true })), [38, 400, [42.40605555902588, -2.8242613060427297], 5.2796877980654244e-11, -4.132474170509505]);
  assert.deepEqual(outline({ teeth: 40, module: 2, internal: true, tipHeight: 1 }), outline({ teeth: 40, module: 2, internal: true }));
  // a helical ring on its own is as it was too (its tips one module of the section across it inside the pitch circle); the ring of a helical set at 45 degrees stood 0.33 mm inside the planet's root circle with that tooth (tip 53.740 mm, the root's reach 54.069) and now clears it by the clearance
  const [mt45, lone45] = [2 / Math.cos(Math.PI / 4), outline({ teeth: 40, module: 2, internal: true, helix: 45, width: 6 })];
  assert.ok(Math.abs(lone45.tipRadius - (20 * mt45 - mt45)) < 1e-9, `${lone45.tipRadius}`);
  const r45 = outline(ringOf({ ...SPUR, helix: 45 }).spec);
  assert.ok(Math.abs(r45.tipRadius - (20 * mt45 - 2)) < 1e-9 && r45.tipRadius - (20 * mt45 - 2.5) > 0.5 - 1e-9, `${r45.tipRadius}`);
  assert.ok(Math.abs(outline({ ...ringOf({ ...SPUR, helix: 45 }).spec, tipHeight: undefined }).tipRadius - 53.74) < 0.001, "the ring it was");
  assert.ok(!gearOutline({ teeth: 40, module: 2, internal: true, tipHeight: 0 }).ok && !gearOutline({ teeth: 40, module: 2, internal: true, tipHeight: 1.2 }).ok, "a tip height outside 0 to 1 is refused");
  // the tip height is the ring's own: a gear meshed inside that ring does not take it
  const inside = meshWith({ id: "r", plane: worldRef("XY"), at: [0, 0, 0], spec: r16.spec, turn: r16.turn }, plane.u, plane.v, { teeth: 12 }, 0);
  assert.ok(inside.ok && inside.value.spec.tipHeight === undefined && !inside.value.spec.internal);
});

test("a set saved before the ring's tips were shortened (`in_2745`) opens with the ring it was saved with; the ring's tips are shortened when the set's numbers are next set; and the shortened ring is saved and opened as it is", () => {
  const s = make({ ...SPUR, planets: 3, spacing: 1 });
  const j = JSON.parse(JSON.stringify(toJSON(scene(s))));
  const ringIn = (sc: { gears?: readonly { id: string; spec: GearSpec }[] }) => sc.gears!.find((g) => g.id === "q_001r")!.spec;
  assert.ok(ringIn(scene(s)).tipHeight! > 0.6 && ringIn(scene(s)).tipHeight! < 0.62);
  assert.deepEqual(fromJSON(j).gears, scene(s).gears, "saved and opened: the ring keeps its tip height");
  delete j.gears.find((g: { id: string }) => g.id === "q_001r").spec.tipHeight; // (the file as it was written before the change: the ring's record has no tip height)
  const old = fromJSON(j);
  assert.equal(ringIn(old).tipHeight, undefined);
  const o = gearOutline(ringIn(old));
  assert.ok(o.ok && o.value.tipRadius === 38, "opened: the ring's outline is the one it was saved with");
  const edited = run(createSession(kernel, old), { type: "setPlanetary", id: "q_001", spec: { ...SPUR, planets: 3, spacing: 1, backlash: 0.05 } });
  assert.equal(edited.message, null);
  assert.ok(ringIn(scene(edited)).tipHeight! > 0.6, "edited: the ring is laid out again, with the shorter tips");
});

test("a set with a small planet and an edge chamfer larger than the ring's shortened tips (found in review of `in_2745`): the ring's two outlines of the chamfer are made and sound (the set made, edited, moved and rotated with the kernel: `planetaryedge.test.ts`); the most an edge chamfer may be is one module, as for the standard ring", () => {
  // 16 / 12 teeth at module 2: the ring's tips are 1.2 mm high, the edge chamfer 1.3 mm; 20 / 10: 1.03 mm and 1.2 mm; 30 / 8: 0.85 mm and 1.0 mm (each was refused: "the tip circle would be outside the pitch circle")
  for (const [sun, planet, edge] of [[16, 12, 1.3], [20, 10, 1.2], [30, 8, 1.0]] as const) {
    const l = layoutOf({ sun, planet, planets: 1, module: 2, width: 6, edge }, { u: [1, 0, 0], v: [0, 1, 0] }, [0, 0, 0]);
    assert.ok(l.ok);
    const ring = l.value.ring.spec, what = `${sun} / ${planet} teeth, edge ${edge} mm`;
    assert.ok(ring.tipHeight! * 2 < edge, `${what}: the chamfer is larger than the tip (${ring.tipHeight! * 2} mm)`);
    const o = gearOutline(ring);
    assert.ok(o.ok, `${what}: ${o.ok ? "" : o.error}`);
    const e = edgeOutlines(ring)!;
    assert.ok(e, `${what}: the two outlines of the chamfer`);
    assert.equal(e.full.points.length, e.inset.points.length);
    assert.ok(Math.abs(e.inset.tipRadius - e.full.tipRadius - edge) < 1e-9 && Math.abs(e.inset.rootRadius - e.full.rootRadius - edge) < 1e-9 && e.inset.tipRadius < e.inset.rootRadius, `${what}: the inset outline's circles are the chamfer further out`);
    // the inset outline is a sound one: each tooth of the ring still has a width at its tip (the corners at the two ends of a tip's arc are in the order they go round), and no corner is inside the tip circle
    const at = e.inset.points.map((q) => [Math.hypot(q[0], q[1]), Math.atan2(q[1], q[0])] as const), tips = at.filter(([r]) => Math.abs(r - e.inset.tipRadius) < 1e-9);
    assert.equal(tips.length, 2 * (sun + 2 * planet));
    assert.ok(tips[1]![1] - tips[0]![1] > 0.2 / e.inset.tipRadius, `${what}: the tip of the inset tooth is ${(tips[1]![1] - tips[0]![1]) * e.inset.tipRadius} mm wide`);
    assert.ok(Math.min(...at.map(([r]) => r)) > e.inset.tipRadius - 1e-9);
    // the most is as it was, judged from the standard tooth: a chamfer of one module is refused for the shortened ring as for the standard one, and under it both are taken
    for (const spec of [ring, { ...ring, tipHeight: undefined }]) {
      const over = gearOutline({ ...spec, edge: 2 });
      assert.ok(!over.ok && /too big for these teeth \(the tip circle would be outside the pitch circle/.test(over.error), what);
      assert.ok(gearOutline({ ...spec, edge }).ok, what);
    }
  }
});

test("a housing: a tube round the ring and an end cap, each a body, with a fit all round the ring; the carrier, the gap and the housing together; edit and delete take them with the set", () => {
  const spec: PlanetarySpec = { ...SPUR, carrier: 4, plateGap: 1, housing: 3, housingCap: 2, housingFit: 0.3 };
  let s = make(spec);
  assert.equal(s.message, null);
  const sc = scene(s);
  const rec = sc.planetaries![0]!;
  assert.ok(rec.shellStep && rec.capStep && rec.carrierStep);
  assert.equal(bodies(s).length, 9); // sun, 4 planets, ring, carrier, tube, cap
  const ring = sc.gears!.find((g) => g.id === "q_001r")!;
  const ro = (gearOutline(ring.spec) as { value: { outerRadius: number } }).value.outerRadius;
  const shell = bodies(s).find((b) => b.id === `x_${rec.shellStep}`)!;
  const wantShell = Math.PI * ((ro + 0.3 + 3) ** 2 - (ro + 0.3) ** 2) * (6 + 1);
  assert.ok(Math.abs(shell.volume! - wantShell) / wantShell < 0.01, `${shell.volume} against ${wantShell}`);
  const cap = bodies(s).find((b) => b.id === `x_${rec.capStep}`)!;
  const wantCap = (Math.PI * (ro + 0.3 + 3) ** 2 - Math.PI * (5.4 / 2) ** 2) * 2;
  assert.ok(Math.abs(cap.volume! - wantCap) / wantCap < 0.01, `${cap.volume} against ${wantCap}`);
  const zs = (id: string) => { const b = bodies(s).find((x) => x.id === `x_${id}`) as unknown as { bbox: { min: number[]; max: number[] } }; return [b.bbox.min[2]!, b.bbox.max[2]!]; };
  assert.ok(Math.abs(zs(rec.shellStep!)[0]!) < 1e-6 && Math.abs(zs(rec.shellStep!)[1]! - 7) < 1e-6, `tube z ${zs(rec.shellStep!)}`); // from the gears' plane up past the gap
  assert.ok(Math.abs(zs(rec.capStep!)[0]! - 7) < 1e-6 && Math.abs(zs(rec.capStep!)[1]! - 9) < 1e-6, `cap z ${zs(rec.capStep!)}`);
  for (const [a, b] of [[rec.shellStep!, stepOf(s, "q_001r")], [rec.shellStep!, rec.carrierStep!], [rec.capStep!, stepOf(s, "q_001p1")], [rec.capStep!, stepOf(s, "q_001s")], [rec.capStep!, rec.shellStep!], [rec.shellStep!, stepOf(s, "q_001p2")]] as [string, string][]) assert.equal(overlap(s, a, b), 0, `${a} ${b}`);
  s = run(s, { type: "setPlanetary", id: "q_001", spec: { ...spec, housingCap: 0 } }); // the cap goes
  assert.equal(s.message, null);
  assert.equal(bodies(s).length, 8);
  assert.equal(scene(s).planetaries![0]!.capStep, undefined);
  assert.equal(scene(s).parts["d/q_001.hp" as never], undefined);
  s = run(s, { type: "setPlanetary", id: "q_001", spec: { ...spec, housing: 0, housingCap: 0 } });
  assert.equal(bodies(s).length, 7);
  assert.match(run(make(SPUR), { type: "setPlanetary", id: "q_001", spec: { ...SPUR, housingCap: 2 } }).message ?? "", /needs a housing/);
  s = run(make(spec), { type: "deletePlanetary", id: "q_001" });
  assert.equal(Object.keys(scene(s).parts).filter((r) => r.startsWith("d/q_001")).length, 0);
  assert.equal(scene(s).steps.length, 0);
});

test("harmonic and contact checks (`in_870`): the contact ratio is the textbook one; a ratio under 1.2 and teeth with a common factor are warnings, not refusals; the sets with whole teeth and a standard tooth never fall under 1", () => {
  const base = { planets: 3, module: 1, width: 6 };
  const c = contactRatios({ ...base, sun: 20, planet: 20 });
  assert.ok(Math.abs(c.sunPlanet - 1.557) < 0.002, `two 20 tooth gears: ${c.sunPlanet}`);
  assert.ok(Math.abs(c.planetRing - 1.93) < 0.002, `a 20 tooth gear in a 60 tooth ring: ${c.planetRing}`); // (1.95 with the standard ring, whose tips reach 0.009 of a module past where the planet's involute starts; the ring of a set ends there less a hair, `in_2745`, and the contact with it)
  const helical = contactRatios({ ...base, sun: 20, planet: 20, helix: 20, width: 12 });
  assert.ok(helical.sunPlanet > c.sunPlanet + 0.5, "a helix adds the overlap of the width");
  // a set whose contact ratio is under 1.2: a warning that says so
  const low = problemsOf({ ...base, sun: 9, planet: 9, pressure: 30 });
  assert.ok(low.some((p) => !p.fatal && /contact ratio of the sun and planet is 1\.[12]\d/.test(p.text)), JSON.stringify(low));
  assert.ok(!low.some((p) => p.fatal));
  // teeth with a common factor: a warning with the factor; none without
  const shared = problemsOf({ ...base, sun: 24, planet: 18 });
  assert.ok(shared.some((p) => !p.fatal && /share a factor of 6/.test(p.text)));
  assert.ok(!problemsOf({ ...base, sun: 24, planet: 17 }).some((p) => /factor/.test(p.text)));
  assert.ok(!shared.some((p) => p.fatal), "only a warning");
  // from 8 teeth up with the standard tooth none is under 1; three teeth at 14.5 degrees in a ring are (0.66, with the ring's tips ending where they would cut into the planet, `in_2745`; 0.92 before, which counted contact below the planet's base circle): refused, as the planet would let go of the ring
  assert.ok(problemsOf({ ...base, sun: 3, planet: 3, pressure: 14.5 }).some((p) => p.fatal && /contact ratio of the planet and ring is 0\.66/.test(p.text)));
  let least = Infinity;
  for (let a = 8; a <= 40; a++) for (let b = 8; b <= 40; b++) for (const pressure of [14.5, 20, 25, 30]) { const r = contactRatios({ ...base, sun: a, planet: b, pressure }); least = Math.min(least, r.sunPlanet, r.planetRing); }
  assert.ok(least > 1, `the least contact ratio of 8 to 40 teeth: ${least}`);
});

test("a planet too small for the ring (found in review of `in_2745`): with the ring's tips ending at the planet's foot the contact is the planet's own tooth above its base circle, whatever the sun, so a spur set with a planet of up to 7 teeth at 14.5 degrees, 6 at 20, 5 at 25, 4 at 30 is refused, and the reason says what makes it longer", () => {
  const base = { planets: 1, module: 1, width: 6 };
  const ringFault = (spec: PlanetarySpec) => problemsOf(spec).find((p) => p.fatal && /contact ratio of the planet and ring/.test(p.text));
  for (const [pressure, last] of [[14.5, 7], [20, 6], [25, 5], [30, 4]] as const) for (const sun of [12, 25, 60]) for (let planet = 3; planet <= 12; planet++) {
    const [spec, what] = [{ ...base, sun, planet, pressure }, `${sun} / ${planet} teeth at ${pressure} degrees`];
    const [bad, c] = [ringFault(spec), contactRatios(spec).planetRing];
    // the figure is sqrt(ra^2 - rb^2) over the base pitch, less what the hair of room takes (under 0.02)
    const own = Math.sqrt((planet / 2 + 1) ** 2 - ((planet / 2) * Math.cos((pressure * Math.PI) / 180)) ** 2) / (Math.PI * Math.cos((pressure * Math.PI) / 180));
    assert.ok(c <= own + 1e-9 && (ringTipOf(spec) === undefined || c > own - 0.02), `${what}: ${c} against the planet's own ${own}`); // (less than it where the standard ring ends short of the planet's foot)
    if (planet <= last) assert.ok(bad && /under 1: .*\(more teeth on the planet, or a larger pressure angle, or a helix\)/.test(bad.text) && c < 1, `${what}: ${bad?.text}`);
    else assert.ok(!bad && c >= 1, `${what}: ${c}`);
  }
  assert.ok(Math.abs(contactRatios({ ...base, sun: 25, planet: 6 }).planetRing - 0.96) < 0.006); // (2.08 with the standard ring, which counted contact below the planet's base circle)
  const l = layoutOf({ ...base, sun: 25, planet: 6 }, { u: [1, 0, 0], v: [0, 1, 0] }, [0, 0, 0]);
  assert.ok(!l.ok && /contact ratio of the planet and ring is 0\.9\d, under 1/.test(l.error), "such a set is not laid out: not made, and one saved before is not edited, moved or rotated (it opens as it was saved)");
  assert.equal(ringFault({ ...base, sun: 25, planet: 6, pressure: 25 }), undefined, "a larger pressure angle is a cure");
  assert.equal(ringFault({ ...base, sun: 25, planet: 6, helix: 20 }), undefined, "a helix is a cure");
  // where the standard tooth clears the planet the advice is the usual one (the sun and planet's figure is not changed)
  assert.ok(problemsOf({ ...base, sun: 3, planet: 3, pressure: 30 }).every((p) => !/sun and planet.*larger pressure angle/.test(p.text)));
});
