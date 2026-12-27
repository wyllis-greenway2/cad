// The hollow body that was turned several times (`in_207`): its fillets can be pulled, and a flat side pulled is a step of the body, a prism added or cut, with the sketch left as drawn (`in_2036`; before, the sketch's side moved, or the pull was refused with the constraints shown).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { faceEdit, arcRadiusCommand } from "../src/interaction/faceedit.ts";
import { linkCommand } from "../src/interaction/linkstate.ts";
import { isLinked } from "../src/operation/scene.ts";
import { consumed } from "../src/operation/ownership.ts";
import { sketchOfEdge } from "../src/operation/edgesource.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { run } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { homeCamera, projector } from "../src/interaction/camera.ts";
import { pickOpts } from "../src/interaction/control/state.ts";
import { candidatesAt } from "../src/interaction/picking.ts";
import { snapOnPlane } from "../src/interaction/tools.ts";
import { annotationsFor } from "../src/interaction/annotations.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { faceEdges } from "../src/interaction/offsetbody.ts";
import { startOp, valueOf } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import type { Part } from "../src/operation/part.ts";
import { normalOfPlane } from "../src/operation/part.ts";

await kernel.init();
/** The same project before the body was turned: the commands up to the first turn. */
const unturned = () => { const file = JSON.parse(readFileSync(new URL("./fixtures/hollow-rotated.cad.json", import.meta.url), "utf8")) as { commands: { type: string; commands?: { type: string; step?: { type: string } }[] }[]; cursor: number }; const n = file.commands.findIndex((c) => c.commands?.some((x) => x.step?.type === "rotate")); return (openSession(kernel, JSON.stringify({ ...file, commands: file.commands.slice(0, n), cursor: n })) as unknown as { value: Session }).value; };
/**
 * The body let go of its sketch (Unlink of each of its extrusions, the body as it is, `dec_sketch_body_link`). These files were made before a body was linked or not, and so read as linked; a flat side pulled
 * as a step of the body (`in_2036`) is what a body NOT linked does, which every new one is. Since `in_3017` (row 8 of `docs/reviews/modelling_session_2026-12-17.md`) the side of a linked body writes its sketch
 * (`test/modellinglink.test.ts`), so the tests of the pull as a step unlink first; what they check of that pull is as it was.
 */
const unlinkAll = (s: Session): Session => {
  let out = s;
  for (const st of scene(s).steps) {
    if (st.type !== "extrude" || !isLinked(st)) continue;
    const c = linkCommand(scene(out), st.id, false);
    assert.ok("cmd" in c, "why" in c ? c.why : "");
    if ("cmd" in c) out = run(out, c.cmd);
  }
  return out;
};
const open = () => (openSession(kernel, readFileSync(new URL("./fixtures/hollow-rotated.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;

test("the fillets of a body that has been turned still find their step (the face is measured where the step made it)", () => {
  const s = open();
  const sc = scene(s);
  const fillets = (Object.values(sc.parts) as Part[]).filter((p) => p.kind === "plane" && p.origin === "body" && p.rounded === "TORUS");
  assert.ok(fillets.length >= 3);
  for (const f of fillets) assert.equal(faceEdit(sc, f.ref)?.kind, "edgeSize", f.ref);
});

/** The area of a face of the body, from its triangles: a flat side pulled by d adds (or cuts) the prism it sweeps, area x d (`in_2036`). */
const areaOf = (p: Part): number => { const m = (p as { mesh?: readonly number[] }).mesh ?? []; let sum = 0; for (let i = 0; i + 8 < m.length; i += 9) { const u = [m[i + 3]! - m[i]!, m[i + 4]! - m[i + 1]!, m[i + 5]! - m[i + 2]!], v = [m[i + 6]! - m[i]!, m[i + 7]! - m[i + 1]!, m[i + 8]! - m[i + 2]!]; sum += Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2; } return sum; };
/** Where everything drawn is (corners and middles), as text: to see that a pull of the body left the sketches as they were drawn. */
const drawnOf = (sc: ReturnType<typeof scene>): string => JSON.stringify((Object.values(sc.parts) as Part[]).filter((p) => p.kind === "corner" && p.origin === "drawn").map((p) => [p.ref, (p as unknown as { at: number[] }).at]));

test("a side next to arcs, in a body that has been turned: pulled, it is a push / pull step at the end, the prism the side sweeps, added or cut; the sketch and its constraints stay as they were and nothing is refused (`in_208`, `in_229`, `in_2036`)", () => {
  const s0 = open();
  const sc0 = scene(s0);
  // (the side is told by the sketch line it was extruded from while the body is linked, as the file reads; then the body is let go of its sketch, and pulling the side does not move that line)
  const outer = (Object.values(sc0.parts) as Part[]).find((p) => p.kind === "plane" && p.origin === "body" && faceEdit(sc0, p.ref)?.kind === "side" && (faceEdit(sc0, p.ref) as { corners: string[] }).corners.some((c) => c.startsWith("d/e_013")))!;
  const s = unlinkAll(s0);
  const sc = scene(s);
  const st = startOp(sc, [outer.ref], "pushpull") as { ok: true; op: Parameters<typeof valueOf>[0] };
  assert.ok(st.ok);
  assert.equal(st.op.edit, undefined, "no step is changed: the sketch's side is not moved");
  const area = areaOf(outer);
  assert.ok(area > 100, `the side has an area (${area})`);
  const n = normalOfPlane(outer as Extract<Part, { kind: "plane" }>);
  for (const d of [2, -1]) {
    const r = runOp(s, { ...st.op, value: d } as typeof st.op)!;
    assert.equal(r.session.message, null, `${d}: not refused`);
    assert.equal(r.session.conflict, null, `${d}: no constraint is in the way`);
    assert.deepEqual(r.session.outcome.errors, {}, `${d}: every step is made`);
    const steps = scene(r.session).steps;
    assert.equal(steps.length, sc.steps.length + 1, `${d}: one step was added`);
    assert.deepEqual(steps.slice(0, -1), sc.steps, `${d}: the steps before it are as they were`);
    const last = steps.at(-1)!;
    assert.equal(last.type, "pushPull");
    assert.equal(last.params.depth, d);
    assert.ok(Math.hypot(Number(last.params.nx) - n[0], Number(last.params.ny) - n[1], Number(last.params.nz) - n[2]) < 1e-9, "along the face's normal as the body stands now, turned");
    assert.equal(last.params.cax, undefined, "a flat face");
    assert.ok(Math.abs(r.session.outcome.kernel!.volume! - (s.outcome.kernel!.volume! + area * d)) < 0.5, `${d}: the volume changed by the prism, ${area} x ${d} (${s.outcome.kernel!.volume} to ${r.session.outcome.kernel!.volume})`);
    assert.equal(drawnOf(scene(r.session)), drawnOf(sc), `${d}: the sketch is as drawn (the arcs' ends did not move)`);
    assert.deepEqual(scene(r.session).relations, sc.relations, `${d}: its constraints are as they were`);
  }
});

test("a selected curved face of the body is outlined by its own edges, a few, not by the sides of its triangles (`in_208`)", () => {
  const s = open();
  const sc = scene(s);
  const wall = (Object.values(sc.parts) as Part[]).find((p) => p.kind === "plane" && p.origin === "body" && p.rounded === "CYLINDRE" && (p.mesh?.length ?? 0) > 300)!;
  const edges = faceEdges(sc, wall as Extract<Part, { kind: "plane" }>);
  assert.ok(edges.length >= 3 && edges.length <= 12, `${edges.length} edges`);
});

test("the round walls of a turned body find their circle and can be pulled (the kernel says where the cylinder's axis points, `in_209`)", () => {
  const s = open();
  const sc = scene(s);
  const walls = (Object.values(sc.parts) as Part[]).filter((p) => p.kind === "plane" && p.origin === "body" && p.rounded === "CYLINDRE" && (p as { round?: unknown }).round);
  assert.ok(walls.length >= 4, `${walls.length} cylinders with an axis`);
  const edits = walls.map((w) => faceEdit(sc, w.ref)?.kind);
  assert.ok(edits.filter((k) => k === "radius").length >= 4, edits.join());
  const w = walls.find((x) => { const e = faceEdit(sc, x.ref); return e?.kind === "radius" && e.convex; })!;
  const st = startOp(sc, [w.ref], "pushpull") as unknown as { ok: boolean; op: Parameters<typeof valueOf>[0] };
  assert.ok(st.ok);
  const r = runOp(s, { ...st.op, value: 1 } as typeof st.op)!;
  assert.ok(!r.session.message || !/cannot/.test(r.session.message), String(r.session.message));
  assert.notEqual(Math.round(r.session.outcome.kernel!.volume!), Math.round(s.outcome.kernel!.volume!));
});

test("an edge of the body that lies where a sketch part was shows its radius and the constraints that part carries (`in_207`, `in_209`)", () => {
  const s = open();
  const sc = scene(s);
  const arcs = (Object.values(sc.parts) as Part[]).filter((p) => p.kind === "line" && p.origin === "body" && (p.mid || p.circle));
  const found = arcs.map((e) => ({ e, src: sketchOfEdge(sc, e.ref) })).filter((x) => x.src);
  assert.ok(found.length >= 4, `${found.length} curved edges with a sketch behind them`);
  const outer = found.find((x) => x.src!.ref === "d/e_015.s0")!;
  const notes = annotationsFor(sc, [outer.e.ref], null);
  assert.ok(notes.some((a) => a.symbol === "R" || a.symbol === "Ø" || a.kind === "radius"), notes.map((a) => a.kind).join());
  assert.ok(!notes.some((a) => a.relationId === "r_016" || a.relationId === "r_017"), "the points on lines only join the outline: not shown (`in_239`)");
  assert.ok(annotationsFor(sc, [outer.e.ref], null, true).some((a) => a.relationId === "r_016" || a.relationId === "r_017"), "but shown when all constraints are asked for");
  const straight = (Object.values(sc.parts) as Part[]).filter((p) => p.kind === "line" && p.origin === "body" && !p.mid && !p.circle && sketchOfEdge(sc, p.ref));
  assert.ok(straight.length >= 2, `${straight.length} straight edges with a sketch behind them`);
});

test("the sketch behind a body edge stays a regular sketch (`in_210`): its radius can be set through the edge, a size the steps cannot take is refused and the holding constraints flash, and a sketch tool starts on its plane", () => {
  const turned = open();
  const sc = scene(turned);
  const edge = (src: string) => (Object.values(sc.parts) as Part[]).find((p) => p.kind === "line" && p.origin === "body" && p.mid && sketchOfEdge(sc, p.ref)?.ref === src)!;
  const outerTurned = edge("d/e_015.s0");
  const radius = actionsFor(sc, [outerTurned.ref]).find((a) => a.id === "radius")!;
  assert.ok(radius.enabled, "the radius of the sketch's arc can be set from the body's edge");
  const bigger = run(turned, radius.run(radius.measure()! + 1), { watchAll: true });
  assert.ok(!bigger.message, String(bigger.message));
  assert.ok((bigger.outcome.kernel?.volume ?? 0) > (turned.outcome.kernel?.volume ?? 0), "the body grew");
  const smaller = run(turned, radius.run(radius.measure()! - 1), { watchAll: true });
  assert.ok(smaller.message, "the lines tangent to the arc cannot follow a smaller radius: refused");
  assert.deepEqual(smaller.conflict?.culprits.sort(), ["r_016", "r_017"], "the constraints that hold the arc flash");
  assert.deepEqual(smaller.conflict?.victims.sort(), ["r_016", "r_017"], "and can be deleted: a violated constraint always offers it (`inv_constraint_uniformity`)");
  assert.ok(smaller.conflict?.retry, "with the change to go on with");
  assert.equal(scene(smaller).parts["d/e_015.s0"]?.kind, "line");
  // a sketch tool, with that edge selected, starts on the sketch's own plane: of a body that is where its sketch made it (a turned body is not over its sketch, which stays where it was drawn, `dec_normal_cad_sketches` stage 2)
  const s = unturned();
  const flat = scene(s);
  const outer = (Object.values(flat.parts) as Part[]).find((p) => p.kind === "line" && p.origin === "body" && p.mid && sketchOfEdge(flat, p.ref)?.ref === "d/e_015.s0")!;
  const st = { ...createState({ ...s, click: { ...s.click, selection: [outer.ref] as never } }), cam: homeCamera() };
  const t = reduce(st, { type: "begin", name: "line" }, { w: 800, h: 600, now: 0 });
  const plane = (scene(s).parts["d/e_015.s0"] as { plane: string }).plane;
  assert.equal(t.tool?.plane, plane);
  // the hidden sketch of that plane is shown and can be picked and snapped to while the tool is on (`in_211`), and hidden again when it is put away
  assert.equal(t.session.reveal, plane);
  const shown = scene(t.session);
  assert.ok(!consumed(shown).has("d/e_015.s0" as never) && !consumed(shown).has("d/e_015.p0" as never), "the arc and its ends are not hidden");
  assert.ok(consumed(scene(s)).has("d/e_015.s0" as never), "but still hidden otherwise");
  // snapping: near the end of the hidden arc, the pointer takes its place
  const pl = shown.parts[plane as never] as never;
  const end = (shown.parts["d/e_015.p0" as never] as unknown as { at: [number, number, number] }).at;
  const pj = projector(t.cam, 800, 600);
  const q = pj.project(end);
  const snapped = q ? snapOnPlane(shown, pj.view(q[0] + 2, q[1] + 1), pl) : null;
  assert.ok(snapped && Math.hypot(snapped[0] - end[0], snapped[1] - end[1], snapped[2] - end[2]) < 1e-3 /* (the body's own corner lies on the arc's end here, and either is that place) */, `snapped to ${JSON.stringify(snapped)}, not ${JSON.stringify(end)}`);
  const centre = "d/e_001.c" as never;
  assert.ok(!consumed(shown).has(centre), "the centre of the arc can be picked");
});

test("an arc edge of the body offers its radius as the number to type over (not the chord's length)", () => {
  const s = open();
  const sc = scene(s);
  const e = (Object.values(sc.parts) as Part[]).find((p) => p.kind === "line" && p.origin === "body" && p.mid && sketchOfEdge(sc, p.ref)?.ref === "d/e_015.s0")!;
  const m = annotationsFor(sc, [e.ref], null).find((a) => a.id === "measure");
  assert.equal(m?.kind, "radius");
  assert.equal(m?.editable, true);
});

test("the middle point drawn on a selected curved edge of the body can be picked: it is the sketch's middle point (`in_214`)", () => {
  const s = open();
  const sc = scene(s);
  const e = (Object.values(sc.parts) as Part[]).find((p) => p.kind === "line" && p.origin === "body" && p.mid && sketchOfEdge(sc, p.ref)?.ref === "d/e_015.s0")!;
  const st = { ...createState({ ...s, click: { ...s.click, selection: [e.ref] as never } }), cam: homeCamera(), sketchOn: { ref: "w/XY", centre: [0, 0, 0], n: [0, 0, 1] } as never }; // (the middle points show only while sketching, \`in_2132\`)
  const src = sketchOfEdge(sc, e.ref)!;
  const pj = projector(st.cam, 800, 600);
  const q = pj.project(src.centre!);
  const opts = pickOpts(st);
  assert.equal(opts.centres?.length, 1);
  const found = candidatesAt(sc, pj.view(q[0] + 3, q[1] - 2), opts);
  assert.equal(found[0]?.ref, src.centreRef, "the middle point is under the pointer");
  assert.equal(candidatesAt(sc, pj.view(q[0] + 3, q[1] - 2), { ...opts, centres: [] }).some((c) => c.ref === src.centreRef), false, "and only while its edge is selected");
});

test("the thin-wall body (`in_229`, `in_2036`): a side of a trimmed sketch pulled out or pushed in is a push / pull step at the end (the prism the side sweeps; the sketch and the steps before stay as they were); the open operation shows the body as it would be, and the first undo puts the open operation away instead of undoing the step before it", () => {
  const r = openSession(kernel, readFileSync(new URL("./fixtures/thin-wall.cad.json", import.meta.url), "utf8")) as unknown as { value: Session };
  const s = unlinkAll(r.value);
  const sc = scene(s);
  const side = "b/body/f@0.5264,-0.838,0.1437,4.5712" as never;
  const area = areaOf(sc.parts[side] as Part);
  assert.ok(area > 100, `the side has an area (${area})`);
  const begin = () => reduce({ ...createState({ ...s, click: { ...s.click, selection: [side] as never } }), cam: homeCamera() }, { type: "begin", name: "pushpull" }, { w: 800, h: 600, now: 0 });
  // out by 3, and in by half a millimetre (less than the wall is thick): the prism is added or cut
  for (const d of [3, -0.5]) {
    let st = begin();
    assert.equal(st.op!.edit, undefined, "no step is changed: the sketch's side is not moved");
    st = { ...st, op: { ...st.op!, value: d } };
    const out = reduce(st, { type: "typed", key: "Enter", shift: false }, { w: 800, h: 600, now: 0 });
    assert.equal(out.session.message, null, `${d}`);
    assert.deepEqual(out.session.outcome.errors, {}, `${d}: every step is made`);
    const steps = scene(out.session).steps;
    assert.equal(steps.length, sc.steps.length + 1, `${d}: one step was added`);
    const bare = (list: typeof steps) => list.map((x) => { const { footing: _f, ...params } = x.params; return { ...x, params }; }); // (what a step remembers of its footing is written when first read, `footing.ts`)
    assert.deepEqual(bare(steps.slice(0, -1)), bare(sc.steps), `${d}: the steps before it are as they were`);
    assert.equal(steps.at(-1)!.type, "pushPull");
    assert.equal(steps.at(-1)!.params.depth, d);
    assert.ok(Math.abs(out.session.outcome.kernel!.volume! - (s.outcome.kernel!.volume! + area * d)) < 0.5, `${d}: the volume changed by the prism, ${area} x ${d} (${s.outcome.kernel!.volume} to ${out.session.outcome.kernel!.volume})`);
    assert.equal(drawnOf(scene(out.session)), drawnOf(sc), `${d}: the sketch is as drawn (the arcs' ends did not move)`);
    assert.deepEqual(scene(out.session).relations, sc.relations, `${d}: its constraints are as they were`);
  }
  // in by 6, through the thin wall: the fillet made before is not made again on a narrower body (the old way broke it); the cut is made on the body as it is, and takes less than a full prism, as the body is hollow behind the wall
  let st = begin();
  st = { ...st, op: { ...st.op!, value: -6 } };
  const f = frameOf(st, { w: 800, h: 600 });
  assert.notEqual(f.mesh, s.outcome.kernel!.mesh, "the body is shown as it would be");
  const deep = reduce(st, { type: "typed", key: "Enter", shift: false }, { w: 800, h: 600, now: 0 });
  assert.equal(deep.session.message, null);
  assert.deepEqual(deep.session.outcome.errors, {}, "no step lost its shape");
  assert.equal(scene(deep.session).steps.at(-1)!.params.depth, -6);
  const cut = s.outcome.kernel!.volume! - deep.session.outcome.kernel!.volume!;
  assert.ok(cut > area * 0.5 + 100 && cut < area * 6 - 100, `more than the half millimetre took, less than a solid prism of 6 (${cut} of ${area * 6})`);
  // the first undo puts the open operation away; the steps stay
  const undone = reduce(st, { type: "undo" } as never, { w: 800, h: 600, now: 0 });
  assert.equal(undone.op, null);
  assert.equal(scene(undone.session).steps.length, sc.steps.length, "no step was undone");
});

test("an arc's radius changed while lines are tangent to it: the lines turn to stay tangent and the other arc changes size, as when a tangent line is moved (`in_229`)", () => {
  const r = openSession(kernel, readFileSync(new URL("./fixtures/tangent-trimmed.cad.json", import.meta.url), "utf8")) as unknown as { value: Session };
  let s = r.value;
  // the trimmed sketch lost its tangents (trim used to drop them): put them back as they were drawn
  for (const [i, parts] of [["r_t1", ["d/e_012.s0", "d/e_013.s0"]], ["r_t2", ["d/e_012.s0", "d/e_016.s0"]], ["r_t3", ["d/e_011.s0", "d/e_013.s0"]], ["r_t4", ["d/e_011.s0", "d/e_016.s0"]]] as const) s = run(s, { type: "addRelation", relation: { id: i, kind: "tangent", parts: [...parts] as never } });
  const sc = scene(s);
  const dist = (sc2: ReturnType<typeof scene>, line: string, arc: string): [number, number] => {
    const L = sc2.parts[line] as { a: string; b: string }; const A = sc2.parts[arc] as { a: string; center: string };
    const at = (q: string) => (sc2.parts[q] as unknown as { at: [number, number, number] }).at;
    const [p, q, c, e] = [at(L.a), at(L.b), at(A.center), at(A.a)];
    const d = [q[0] - p[0], q[1] - p[1]]; const len = Math.hypot(d[0]!, d[1]!);
    return [Math.abs((c[0] - p[0]) * d[1]! - (c[1] - p[1]) * d[0]!) / len, Math.hypot(e[0] - c[0], e[1] - c[1])];
  };
  const before = dist(sc, "d/e_012.s0", "d/e_013.s0");
  assert.ok(Math.abs(before[0] - before[1]) < 0.05, `tangent to start with (${before})`);
  const cmd = arcRadiusCommand(sc, "d/e_013.s0" as never, before[1] + 1.5)!;
  assert.ok(cmd, "a command");
  const t = run(s, cmd);
  const sc2 = scene(t);
  for (const [line, arc] of [["d/e_012.s0", "d/e_013.s0"], ["d/e_012.s0", "d/e_016.s0"], ["d/e_011.s0", "d/e_013.s0"], ["d/e_011.s0", "d/e_016.s0"]] as const) { const d = dist(sc2, line, arc); assert.ok(Math.abs(d[0] - d[1]) < 0.05, `${line} stays tangent to ${arc} (${d})`); }
  assert.ok(Math.abs(dist(sc2, "d/e_012.s0", "d/e_013.s0")[1] - (before[1] + 1.5)) < 0.05, "the arc has the radius asked for");
});

test("an arc's radius that its tangent lines cannot follow is refused, with the reason, and the sketch stays as it was (`in_229`)", () => {
  const r = openSession(kernel, readFileSync(new URL("./fixtures/tangent-trimmed.cad.json", import.meta.url), "utf8")) as unknown as { value: Session };
  let s = r.value;
  for (const [i, parts] of [["r_t1", ["d/e_012.s0", "d/e_013.s0"]], ["r_t2", ["d/e_012.s0", "d/e_016.s0"]], ["r_t3", ["d/e_011.s0", "d/e_013.s0"]], ["r_t4", ["d/e_011.s0", "d/e_016.s0"]]] as const) s = run(s, { type: "addRelation", relation: { id: i, kind: "tangent", parts: [...parts] as never } });
  // the other arc and the two lines' ends are held, so the first arc cannot change size and stay tangent to both
  s = run(s, { type: "addRelation", relation: { id: "r_h1", kind: "radius", parts: ["d/e_016.s0"] as never, value: 3.5, locked: true } });
  s = run(s, { type: "addRelation", relation: { id: "r_h2", kind: "radius", parts: ["d/e_013.s0"] as never, value: 11.4, locked: true } });
  const sc = scene(s);
  assert.equal(arcRadiusCommand(sc, "d/e_013.s0" as never, 5), null, "no command that lets go of the tangents");
});

test("a flat side of an extrusion whose walls are tangent to arcs, in a body that has been turned, can be pulled: it is a push / pull step at the end, the prism the side sweeps; the sketch stays as drawn (the arcs keep their size) and every step keeps its shape (`in_231`, `in_2036`)", () => {
  const r = openSession(kernel, readFileSync(new URL("./fixtures/inset-chamfer.cad.json", import.meta.url), "utf8")) as unknown as { value: Session };
  const sc0 = scene(r.value);
  // (the side is told by the sketch line it was extruded from while the body is linked, as the file reads; then the body is let go of its sketch, and pulling the side does not move that line)
  const side = (Object.values(sc0.parts) as Part[]).find((p) => p.kind === "plane" && p.origin === "body" && !p.rounded && faceEdit(sc0, p.ref)?.kind === "side" && Math.abs(p.at[0]) > 0 && p.ref.includes("f@-0.1761"))!;
  const s = unlinkAll(r.value);
  const sc = scene(s);
  assert.ok(side, "the flat wall of the rounded extrusion");
  const op = startOp(sc, [side.ref], "pushpull");
  assert.ok(op.ok);
  assert.equal(op.op.edit, undefined, "no step is changed: the sketch's side is not moved");
  const area = areaOf(side);
  assert.ok(area > 100, `the side has an area (${area})`);
  for (const d of [3, -1]) {
    const made: { session: Session } = runOp(s, { ...op.op, value: d })!;
    assert.equal(made.session.message, null, `${d}: it moves`);
    assert.equal(made.session.conflict, null);
    assert.deepEqual(made.session.outcome.errors, {}, `${d}: no step lost its shape`);
    const after = scene(made.session);
    assert.equal(after.steps.length, sc.steps.length + 1, `${d}: one step was added`);
    assert.deepEqual(after.steps.slice(0, -1), sc.steps, `${d}: the steps before it are as they were`);
    assert.equal(after.steps.at(-1)!.type, "pushPull");
    assert.equal(after.steps.at(-1)!.params.depth, d);
    for (const ref of sc.steps[0]!.parts) assert.ok(after.parts[ref as never], `${ref} is still there`);
    // (the list ends with the chamfer: the pull is made before it and the chamfer is made again on the pulled body, `dec_rounds_belong_to_edges` stage 1, `in_2049`; so the volume is near the prism's, not exactly it)
    assert.equal(after.steps.at(-1)!.params.early, 1, `${d}: made before the chamfer that ends the list`);
    assert.ok(Math.abs(made.session.outcome.kernel!.volume! - (s.outcome.kernel!.volume! + area * d)) < Math.abs(area * d) * 0.05, `${d}: the volume changed by about the prism, ${area} x ${d} (${s.outcome.kernel!.volume} to ${made.session.outcome.kernel!.volume})`);
    // the sketch: every corner and middle where it was drawn, its constraints as they were
    assert.equal(drawnOf(after), drawnOf(sc), `${d}: the sketch is as drawn`);
    assert.deepEqual(after.relations, sc.relations);
  }
});
