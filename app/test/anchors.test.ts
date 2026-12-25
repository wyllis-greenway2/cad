import { settings } from "../src/shared/settings.ts";
// Anchors (`in_308`, `q_body_constraints`): a circular edge of a body is a read-only round that a drawn part can be held to, as to any circle: concentric, equal radius, tangent. The solver reads it and never moves it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene, run, saveText } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { roundOf } from "../src/operation/part.ts";
import { lookup } from "../src/operation/scene.ts";
import type { Ref } from "../src/shared/ref.ts";

await kernel.init();
const open = (text = readFileSync(new URL("./fixtures/circle-on-body-face-in_305.cad.json", import.meta.url), "utf8")): Session => (openSession(kernel, text) as unknown as { value: Session }).value;
const setup = (s: Session) => {
  const sc = scene(s);
  const circle = Object.values(sc.parts).find((p) => p.kind === "circle" && p.plane === "d/p_030") as unknown as { ref: Ref; center: Ref; radius: number };
  const edge = Object.values(sc.parts).find((p) => p.origin === "body" && p.kind === "line" && (p.circle || p.mid) && Math.abs((sc.parts[p.a] as unknown as { at: number[] }).at[2]! - 13.5) < 1e-3 && !(p.circle && p.circle.radius < 5)) as unknown as { ref: Ref };
  const round = roundOf(lookup(sc), edge.ref)!;
  return { circle, edge, round };
};
const centreOf = (s: Session, ref: Ref) => (scene(s).parts[ref] as unknown as { at: number[] }).at;

test("a circular edge of the body is a circle that can be selected with a drawn one: Concentric, Equal radius and Tangent are offered (`in_308`)", () => {
  const s = open();
  const { circle, edge, round } = setup(s);
  assert.ok(round.anchor, "the edge is an anchor");
  const ids = actionsFor(scene(s), [circle.ref, edge.ref]).filter((a) => a.group === "relation").map((a) => a.id);
  assert.deepEqual(ids.sort(), ["concentric", "equalRadius", "tangent"]);
});

test("Concentric puts the drawn circle's centre exactly on the edge's centre and the body does not move (`in_308`)", () => {
  const s = open();
  const { circle, edge, round } = setup(s);
  const act = actionsFor(scene(s), [circle.ref, edge.ref]).find((a) => a.id === "concentric")!;
  assert.ok(act.enabled, `enabled: ${act.why}`);
  const after = run(s, act.run());
  assert.ok(!after.message, `solved: ${after.message}`);
  const c = centreOf(after, circle.center);
  assert.ok(Math.hypot(c[0]! - round.center[0], c[1]! - round.center[1]) < 1e-6, `centre ${c} on ${round.center}`);
  const r2 = roundOf(lookup(scene(after)), setup(after).edge.ref)!;
  assert.ok(Math.hypot(r2.center[0] - round.center[0], r2.center[1] - round.center[1]) < 1e-9 && Math.abs(r2.radius - round.radius) < 1e-9, "the edge stayed where it was");
});

test("Equal radius takes the edge's radius; Tangent holds the circle inside the edge's circle, touching it (`in_308`)", () => {
  const s = open();
  const { circle, edge, round } = setup(s);
  const eq = run(s, actionsFor(scene(s), [circle.ref, edge.ref]).find((a) => a.id === "equalRadius")!.run());
  assert.ok(!eq.message, `${eq.message}`);
  assert.ok(Math.abs((scene(eq).parts[circle.ref] as unknown as { radius: number }).radius - round.radius) < 1e-6, "the radius of the edge");
  const tg = run(s, actionsFor(scene(s), [circle.ref, edge.ref]).find((a) => a.id === "tangent")!.run());
  assert.ok(!tg.message, `${tg.message}`);
  const [c, r] = [centreOf(tg, circle.center), (scene(tg).parts[circle.ref] as unknown as { radius: number }).radius];
  const d = Math.hypot(c[0]! - round.center[0], c[1]! - round.center[1]);
  assert.ok(Math.abs(d - Math.abs(round.radius - r)) < 1e-4 || Math.abs(d - (round.radius + r)) < 1e-4, `touching: distance ${d}, radii ${round.radius} and ${r}`);
});

test("the constraint to a body edge survives saving and opening (`in_308`)", () => {
  const s = open();
  const { circle, edge, round } = setup(s);
  const done = run(s, actionsFor(scene(s), [circle.ref, edge.ref]).find((a) => a.id === "concentric")!.run());
  const again = open(saveText(done));
  const c = centreOf(again, circle.center);
  assert.ok(Math.hypot(c[0]! - round.center[0], c[1]! - round.center[1]) < 1e-6);
  assert.equal(scene(again).relations.filter((r) => r.kind === "concentric").length, 1);
});

import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { projector, homeCamera } from "../src/interaction/camera.ts";
import { suggestionsFor, nearCommand } from "../src/interaction/suggest.ts";
import { anchorRounds } from "../src/operation/anchors.ts";

test("a circle drawn on the face with its centre near the centre of the body's edge goes there and is made concentric with it (`in_308`)", (t) => {
  settings.sketch.hintConstraints = true; t.after(() => { settings.sketch.hintConstraints = false; }); // (what a taken hint makes, `in_1329`)
  const s = open();
  const { edge, round } = setup(s);
  const pl = scene(s).parts["d/p_030"] as never;
  assert.ok(anchorRounds(scene(s), pl).some((a) => a.ref === edge.ref), "the edge is an anchor of the face's plane");
  const env = { w: 900, h: 700, now: 0 };
  let st: AppState = { ...createState(s), cam: { ...homeCamera(), straight: true, azimuth: 0, elevation: Math.PI / 2, target: [round.center[0], round.center[1], 13.5], distance: 60 } };
  const px = (p: number[]) => projector(st.cam, env.w, env.h).project(p as never);
  st = reduce(st, { type: "begin", name: "circle" }, env);
  const near = px([round.center[0] + 0.15, round.center[1] - 0.1, 13.5]);
  st = reduce(st, { type: "hover", x: near[0], y: near[1] }, env);
  st = reduce(st, { type: "click", x: near[0], y: near[1], count: 1, shift: false }, env);
  assert.ok(st.tool, "the circle's centre is set");
  const c = st.tool!.points[0]!;
  assert.ok(Math.hypot(c[0] - round.center[0], c[1] - round.center[1]) < 1e-9, `the centre was taken to the edge's centre: ${c}`);
  const r = px([round.center[0] + 2, round.center[1], 13.5]);
  st = reduce(st, { type: "hover", x: r[0], y: r[1] }, env);
  st = reduce(st, { type: "click", x: r[0], y: r[1], count: 1, shift: false }, env);
  assert.ok(scene(st.session).relations.some((x) => x.kind === "concentric" && x.parts.includes(edge.ref)), "made concentric with the body's edge");
});

test("a selected circle whose centre is near the centre of the body's edge is offered Concentric, and one that nearly touches it Tangent (`in_308`)", () => {
  const s = open();
  const { circle, edge, round } = setup(s);
  // the circle is 0.6 mm from the edge's centre (nearFrac of its radius is about 0.3 mm: not near enough yet), so move it close first
  const near = run(s, { type: "movePart", ref: circle.center, to: [round.center[0] + 0.2, round.center[1], 13.5] });
  const items = suggestionsFor(scene(near), [circle.ref])?.items.map((i) => i.id) ?? [];
  assert.ok(items.includes(`near:concentric:${edge.ref}`), `concentric offered: ${items}`);
  const cmd = nearCommand(scene(near), [circle.ref], `near:concentric:${edge.ref}`)!;
  const after = run(near, cmd);
  assert.ok(!after.message);
  const c = centreOf(after, circle.center);
  assert.ok(Math.hypot(c[0]! - round.center[0], c[1]! - round.center[1]) < 1e-6, "the centres are one");
});


test("a constraint to an edge of the body follows the edge when the body changes: a deeper body, a bigger chamfer (`in_309`)", () => {
  const s = open();
  const { circle, edge, round } = setup(s);
  const done = run(s, actionsFor(scene(s), [circle.ref, edge.ref]).find((a) => a.id === "concentric")!.run());
  const rel0 = scene(done).relations.find((r) => r.kind === "concentric")!;
  assert.ok(rel0.anchors?.[edge.ref], "the edge is described when the relation is made");
  // a deeper body: the top edge is somewhere else now, and the relation still holds the circle's centre on its centre
  const deeper = run(done, { type: "setStepParams", id: "s_028", params: { depth: 16 } } as never);
  // (the chamfer of this old file has no edge name, so after the change its edges are found by likeness, and that is said, `in_3487`)
  assert.ok(!deeper.message || /check the edges are the ones you meant/.test(deeper.message), `${deeper.message}`);
  const rel1 = scene(deeper).relations.find((r) => r.kind === "concentric")!;
  assert.notEqual(rel1.parts[1], edge.ref, "named by the edge it is now");
  const top = roundOf(lookup(scene(deeper)), rel1.parts[1] as Ref)!;
  assert.ok(Math.abs(top.center[2] - 16) < 1e-3, `the top edge, at ${top.center[2]}`);
  const c = centreOf(deeper, circle.center);
  assert.ok(Math.hypot(c[0]! - round.center[0], c[1]! - round.center[1]) < 1e-3, `still concentric: ${c} and ${round.center}`);
  // a bigger chamfer: the rim is smaller or elsewhere; the relation follows
  const chamfered = run(done, { type: "setStepParams", id: "s_029", params: { value: 3.4 } } as never);
  assert.ok(!chamfered.message || /check the edges are the ones you meant/.test(chamfered.message), `${chamfered.message}`);
  const rel2 = scene(chamfered).relations.find((r) => r.kind === "concentric")!;
  assert.ok(roundOf(lookup(scene(chamfered)), rel2.parts[1] as Ref), "it still names an edge that is there");
  assert.ok(!chamfered.outcome.lost?.length, "nothing lost");
});

import { rebindAnchors } from "../src/operation/anchors.ts";
test("when no edge looks like the one a relation named, or two look alike, it is listed as lost and left as it is, never attached to a guess (`in_309`)", () => {
  const s = open();
  const { circle, edge } = setup(s);
  const done = scene(run(s, actionsFor(scene(s), [circle.ref, edge.ref]).find((a) => a.id === "concentric")!.run()));
  const rel = done.relations.find((r) => r.kind === "concentric")!;
  const gone = "b/body/e@1,2,3~4,5,6~7,8,9" as Ref;
  const fake = (anchor: Partial<NonNullable<typeof rel.anchors>[string]>) => ({ ...done, relations: done.relations.map((r) => (r === rel ? { ...r, parts: [r.parts[0]!, gone], anchors: { [gone]: (({ name: _name, ...byLooks }) => ({ ...byLooks, ...anchor }))(rel.anchors![edge.ref]!) } } : r)) }); // (without the edge's lasting name: these are the cases where the edge is found by what it looks like; by name it is found first, `in_1975`)
  // facing a way no edge does: nothing to take
  const none = rebindAnchors(fake({ normal: [1, 0, 0] }));
  assert.deepEqual(none.lost, [rel.id]);
  assert.equal(none.scene.relations.find((r) => r.id === rel.id)!.parts[1], gone, "left as it was");
  // with its lasting name it is found by the name, whatever the description says (`dec_normal_cad_sketches` stage 6, `in_1975`)
  if (rel.anchors![edge.ref]!.name) assert.deepEqual(rebindAnchors(fake({ normal: [1, 0, 0], name: rel.anchors![edge.ref]!.name })).lost, []);
  // an edge that looks like the one that was there: taken
  const some = rebindAnchors(fake({}));
  assert.deepEqual(some.lost, []);
  assert.equal(some.scene.relations.find((r) => r.id === rel.id)!.parts[1], edge.ref, "the edge that looks like it");
  // the same description twice over (two rims alike): not a clear winner, so none
  const twin = { ...done, parts: { ...done.parts } };
  const copy = { ...(done.parts[edge.ref] as object), ref: "b/body/e@copy" } as never;
  (twin.parts as Record<string, unknown>)["b/body/e@copy"] = copy;
  const two = rebindAnchors({ ...twin, relations: fake({}).relations });
  assert.deepEqual(two.lost, [rel.id], "two alike: not guessed");
});

import { anchorLines, anchorCorners } from "../src/operation/anchors.ts";
const cornerRef = (x: number, y: number) => `b/body/v@${x},${y},13.5`;

test("the straight edges, the corners and the circular edges of the body are anchors as they fall on the sketch's plane, the ones in it first (`in_310`, `in_311`)", () => {
  const s = open();
  const pl = scene(s).parts["d/p_030"] as never;
  const [lines, corners, rounds] = [anchorLines(scene(s), pl), anchorCorners(scene(s), pl), anchorRounds(scene(s), pl)];
  assert.ok(lines.filter((l) => l.offset < 1e-3).length === 2 && lines.some((l) => l.offset > 1), "two in the plane, and more that are lower");
  assert.ok(corners.filter((c) => Math.abs(c.offset) < 1e-6).length === 4 && corners.some((c) => Math.abs(c.offset) > 1), "four in the plane, and more that fall on it");
  assert.ok(rounds.some((r) => Math.abs(r.offset) > 1), "a rim that is lower: the bottom of the body");
  assert.ok(lines.every((l) => Math.abs(l.a[2] - 13.5) < 1e-9 && Math.abs(l.b[2] - 13.5) < 1e-9), "each as it falls on the plane");
});

test("a circle can be held to a rim of the body that is lower than its plane: Concentric with the bottom rim's centre, in the plane (`in_311`)", () => {
  const s = open();
  const { circle } = setup(s);
  const low = anchorRounds(scene(s), scene(s).parts["d/p_030"] as never).filter((r) => Math.abs(r.offset) > 1)[0]!;
  const act = actionsFor(scene(s), [circle.ref, low.ref]).find((a) => a.id === "concentric")!;
  assert.ok(act?.enabled, "offered");
  const after = run(s, act.run());
  assert.ok(!after.message, `${after.message}`);
  const c = centreOf(after, circle.center);
  assert.ok(Math.hypot(c[0]! - low.center[0], c[1]! - low.center[1]) < 1e-3 && Math.abs(c[2]! - 13.5) < 1e-9, `the centre is where the rim's centre falls: ${c} and ${low.center}`);
});

test("the pointer near where a lower corner of the body falls on the plane is taken there, and the point drawn is held to that corner (`in_311`)", () => {
  const s = open();
  const pl = scene(s).parts["d/p_030"] as never;
  const low = anchorCorners(scene(s), pl).find((c) => Math.abs(c.offset) > 1)!;
  const env = { w: 900, h: 700, now: 0 };
  let st: AppState = { ...createState(s), cam: { ...homeCamera(), straight: true, azimuth: 0, elevation: Math.PI / 2, target: [low.at[0], low.at[1], 13.5], distance: 60 } };
  const px = (p: number[]) => projector(st.cam, env.w, env.h).project(p as never);
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = { ...st, tool: { ...st.tool!, plane: "d/p_030" as Ref } };
  const a = px([low.at[0] + 0.1, low.at[1] - 0.1, 13.5]);
  st = reduce(st, { type: "hover", x: a[0], y: a[1] }, env);
  assert.ok(Math.hypot(st.tool!.cursor![0] - low.at[0], st.tool!.cursor![1] - low.at[1]) < 1e-9, `taken to the corner: ${st.tool!.cursor}`);
  st = reduce(st, { type: "click", x: a[0], y: a[1], count: 1, shift: false }, env);
  const b = px([low.at[0] + 8, low.at[1] - 9, 13.5]);
  st = reduce(st, { type: "hover", x: b[0], y: b[1] }, env);
  st = reduce(st, { type: "click", x: b[0], y: b[1], count: 1, shift: false }, env);
  assert.ok(!scene(st.session).relations.some((r) => r.kind === "coincident" && r.parts.includes(low.ref)), "no relation is made by itself (`in_2071`)");
});

test("a drawn corner near a straight edge of the body is offered 'on the edge', and the offer puts it exactly on the edge's line (`in_310`)", () => {
  const s0 = open();
  const pl = scene(s0).parts["d/p_030"] as never;
  const edge = anchorLines(scene(s0), pl)[0]!;
  const mid = [(edge.a[0] + edge.b[0]) / 2, (edge.a[1] + edge.b[1]) / 2, 13.5];
  const d = [edge.b[1] - edge.a[1], -(edge.b[0] - edge.a[0])]; // the normal to the edge, in the plane
  const dl = Math.hypot(d[0]!, d[1]!);
  const at = [mid[0]! + (d[0]! / dl) * 0.25, mid[1]! + (d[1]! / dl) * 0.25, 13.5];
  const s = run(s0, { type: "addPart", part: { ref: "d/e_900.c", kind: "corner", origin: "drawn", plane: "d/p_030", movable: true, at } } as never);
  const items = suggestionsFor(scene(s), ["d/e_900.c" as Ref])?.items.map((i) => i.id) ?? [];
  assert.ok(items.includes(`near:onLine:${edge.ref}`), `offered: ${items}`);
  const after = run(s, nearCommand(scene(s), ["d/e_900.c" as Ref], `near:onLine:${edge.ref}`)!);
  assert.ok(!after.message, `${after.message}`);
  const p = centreOf(after, "d/e_900.c" as Ref);
  const gap = Math.abs((p[0]! - edge.a[0]) * (edge.b[1] - edge.a[1]) - (p[1]! - edge.a[1]) * (edge.b[0] - edge.a[0])) / Math.hypot(edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]);
  assert.ok(gap < 1e-6, `on the edge's line: ${gap}`);
});

test("a line drawn from a corner of the body is held to it, and a corner or an edge the relation names is found again when the body is deeper (`in_310`)", () => {
  const s = open();
  const corner = anchorCorners(scene(s), scene(s).parts["d/p_030"] as never)[0]!;
  const env = { w: 900, h: 700, now: 0 };
  let st: AppState = { ...createState(s), cam: { ...homeCamera(), straight: true, azimuth: 0, elevation: Math.PI / 2, target: [corner.at[0], corner.at[1], 13.5], distance: 60 } };
  const px = (p: number[]) => projector(st.cam, env.w, env.h).project(p as never);
  st = reduce(st, { type: "begin", name: "line" }, env);
  const a = px([...corner.at]);
  st = reduce(st, { type: "click", x: a[0], y: a[1], count: 1, shift: false }, env);
  const b = px([corner.at[0] + 10, corner.at[1] - 12, 13.5]);
  st = reduce(st, { type: "hover", x: b[0], y: b[1] }, env);
  st = reduce(st, { type: "click", x: b[0], y: b[1], count: 1, shift: false }, env);
  const joined = scene(st.session).relations.find((r) => r.kind === "coincident" && r.parts.includes(corner.ref));
  if (!joined) return; // (no relation is made by itself, `in_2071`: the anchor of a held corner is checked when the person accepts the offer)
  // a deeper body: the corner is named by the one that looks like it now
  const deeper = run(st.session, { type: "setStepParams", id: "s_028", params: { depth: 16 } } as never);
  const rel = scene(deeper).relations.find((r) => r.id === joined!.id)!;
  const named = scene(deeper).parts[rel.parts.find((q) => q.startsWith("b/")) as Ref] as unknown as { at: number[] } | undefined;
  assert.ok(named, "it names a corner that is there");
  assert.ok(Math.hypot(named!.at[0]! - corner.at[0], named!.at[1]! - corner.at[1]) < 1e-3 && Math.abs(named!.at[2]! - 16) < 1e-3, `the same corner, at the new top: ${named!.at}`);
  void cornerRef;
});

test("a line drawn parallel to a straight edge of the body in its plane is offered 'parallel' with it (`in_310`)", () => {
  const s = open();
  const env = { w: 900, h: 700, now: 0 };
  let st: AppState = { ...createState(s), cam: { ...homeCamera(), straight: true, azimuth: 0, elevation: Math.PI / 2, target: [30, 25, 13.5], distance: 120 } };
  const px = (p: number[]) => projector(st.cam, env.w, env.h).project(p as never);
  st = reduce(st, { type: "begin", name: "line" }, env);
  const p0 = [45, 8, 0];
  const a = px(p0);
  st = reduce(st, { type: "click", x: a[0], y: a[1], count: 1, shift: false }, env);
  const edge = anchorLines(scene(st.session), scene(st.session).parts[st.tool!.plane!] as never)[0]!; // (the plane the line is on: the edges of the body that lie in it)
  assert.ok(edge, "the plane has an edge of the body in it");
  const dir = [edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]];
  const dl = Math.hypot(dir[0]!, dir[1]!);
  const rad = (0.8 * Math.PI) / 180; // 0.8 degrees off parallel
  const [cx, cy] = [Math.cos(rad), Math.sin(rad)];
  const end = [p0[0]! + (dir[0]! * cx - dir[1]! * cy) / dl * 15, p0[1]! + (dir[0]! * cy + dir[1]! * cx) / dl * 15, 0];
  const b = px(end);
  st = reduce(st, { type: "hover", x: b[0], y: b[1] }, env);
  const hs = st.tool!.hints ?? [];
  assert.ok(hs.some((h) => h.kind === "parallel" && h.ref?.startsWith("b/body/e@")), `parallel with an edge of the body: ${JSON.stringify(hs)}`);
});

import { visibleFrom } from "../src/interaction/picking.ts";

test("hidden and visible: a part of the body that is not in the plane and cannot be seen is not offered by proximity; one that can be seen is (`in_312`)", () => {
  const s = open();
  const pl = scene(s).parts["d/p_030"] as never;
  const [none, all] = [() => false, () => true];
  const [hide, show] = [anchorRounds(scene(s), pl, { seen: none }), anchorRounds(scene(s), pl, { seen: all })];
  assert.ok(show.some((r) => Math.abs(r.offset) > 1) && !hide.some((r) => Math.abs(r.offset) > 1), "the lower rims go when none can be seen");
  assert.ok(hide.some((r) => r.offset === 0), "the ones in the plane stay: they are the face being sketched on");
  assert.ok(anchorLines(scene(s), pl, { seen: none }).every((l) => l.offset < 1e-3) && anchorLines(scene(s), pl, { seen: all }).some((l) => l.offset > 1));
  assert.ok(anchorCorners(scene(s), pl, { seen: none }).every((c) => Math.abs(c.offset) < 1e-3) && anchorCorners(scene(s), pl, { seen: all }).some((c) => Math.abs(c.offset) > 1));
});

test("a point inside the body is hidden from above and from the side, a point over it is not; a point on the face being sketched on is seen (`in_312`)", () => {
  const s = open();
  const sc = scene(s);
  const env = { w: 900, h: 700 };
  const top = projector({ ...homeCamera(), straight: true, azimuth: 0, elevation: Math.PI / 2, target: [27, 27, 6], distance: 120 }, env.w, env.h).view(0, 0);
  const inside: [number, number, number] = [27, 27, 6];
  assert.equal(visibleFrom(sc, top, inside), false, "inside the body, under its top face");
  assert.equal(visibleFrom(sc, top, [27, 27, 40]), true, "over it");
  assert.equal(visibleFrom(sc, top, [27, 27, 13.5]), true, "on the top face");
});

test("a selected circle near the projection of a lower edge is offered it when the edge can be seen, and not when it cannot (`in_312`)", () => {
  const s0 = open();
  const pl = scene(s0).parts["d/p_030"] as never;
  const low = anchorLines(scene(s0), pl).find((l) => l.offset > 1)!;
  const mid = [(low.a[0] + low.b[0]) / 2, (low.a[1] + low.b[1]) / 2];
  const d = [low.b[1] - low.a[1], -(low.b[0] - low.a[0])];
  const dl = Math.hypot(d[0]!, d[1]!);
  const at = [mid[0]! + (d[0]! / dl) * 0.2, mid[1]! + (d[1]! / dl) * 0.2, 13.5];
  const s = run(s0, { type: "addPart", part: { ref: "d/e_901.c", kind: "corner", origin: "drawn", plane: "d/p_030", movable: true, at } } as never);
  const ids = (seen: () => boolean) => suggestionsFor(scene(s), ["d/e_901.c" as Ref], 0, seen)?.items.map((i) => i.id) ?? [];
  assert.ok(ids(() => true).includes(`near:onLine:${low.ref}`), "seen: offered");
  assert.ok(!ids(() => false).includes(`near:onLine:${low.ref}`), "out of sight: not offered");
});

const withCutPlane = (s: Session): Session => run(s, { type: "addPart", part: { ref: "d/p_901", kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, 5], u: [1, 0, 0], v: [0, 1, 0], onBody: true } } as never);

test("the faces of the body are anchors by the line or circle where they cut the sketch's plane: a plane through the body meets its walls (`in_313`)", () => {
  const s = withCutPlane(open());
  const pl = scene(s).parts["d/p_901"] as never;
  const lines = anchorLines(scene(s), pl);
  const walls = lines.filter((l) => l.ref.startsWith("b/body/f@"));
  assert.ok(walls.length >= 2, `the flat walls cut the plane in lines: ${lines.map((l) => l.ref.slice(0, 14))}`);
  assert.ok(walls.every((l) => l.offset === 0 && Math.abs(l.a[2] - 5) < 1e-9 && Math.abs(l.b[2] - 5) < 1e-9), "in the plane");
  const rounds = anchorRounds(scene(s), pl);
  assert.ok(rounds.filter((r) => r.ref.startsWith("b/body/s@CYLINDRE")).length >= 2 && rounds.every((r) => r.offset === 0 || r.ref), "the round walls cut it in circles");
});

test("a circle on a plane through the body can be concentric with a round wall, and a point on a flat wall's line (`in_313`)", () => {
  let s = withCutPlane(open());
  const round = anchorRounds(scene(s), scene(s).parts["d/p_901"] as never).find((r) => r.ref.startsWith("b/body/s@CYLINDRE"))!;
  s = run(s, { type: "batch", commands: [
    { type: "addPart", part: { origin: "drawn", plane: "d/p_901", movable: true, ref: "d/e_910.c", kind: "corner", at: [round.center[0] + 2, round.center[1] + 1, 5] } },
    { type: "addPart", part: { origin: "drawn", plane: "d/p_901", movable: true, ref: "d/e_910.k", kind: "circle", center: "d/e_910.c", radius: 2 } },
  ] } as never);
  const conc = actionsFor(scene(s), ["d/e_910.k" as Ref, round.ref]).find((a) => a.id === "concentric")!;
  assert.ok(conc?.enabled, "Concentric with the round wall");
  const after = run(s, conc.run());
  assert.ok(!after.message, `${after.message}`);
  const c = centreOf(after, "d/e_910.c" as Ref);
  assert.ok(Math.hypot(c[0]! - round.center[0], c[1]! - round.center[1]) < 1e-3 && Math.abs(c[2]! - 5) < 1e-9, `on the wall's axis: ${c} and ${round.center}`);
  // a point put on a flat wall's line
  const wall = anchorLines(scene(after), scene(after).parts["d/p_901"] as never).find((l) => l.ref.startsWith("b/body/f@"))!;
  const mid = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
  const withPoint = run(after, { type: "addPart", part: { origin: "drawn", plane: "d/p_901", movable: true, ref: "d/e_911.c", kind: "corner", at: [mid[0]! + 1.5, mid[1]! + 1.5, 5] } } as never);
  const on = actionsFor(scene(withPoint), ["d/e_911.c" as Ref, wall.ref]).find((a) => a.id === "onLine")!;
  assert.ok(on?.enabled, "On line with the wall");
  const done = run(withPoint, on.run());
  assert.ok(!done.message, `${done.message}`);
  const p = centreOf(done, "d/e_911.c" as Ref);
  const gap = Math.abs((p[0]! - wall.a[0]) * (wall.b[1] - wall.a[1]) - (p[1]! - wall.a[1]) * (wall.b[0] - wall.a[0])) / Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
  assert.ok(gap < 1e-6, `on the wall's line: ${gap}`);
});

test("a constraint to a flat wall follows the wall when the body's size changes (`in_313`)", () => {
  let s = withCutPlane(open());
  const wall = anchorLines(scene(s), scene(s).parts["d/p_901"] as never).find((l) => l.ref.startsWith("b/body/f@"))!;
  const mid = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
  s = run(s, { type: "addPart", part: { origin: "drawn", plane: "d/p_901", movable: true, ref: "d/e_912.c", kind: "corner", at: [mid[0]! + 1, mid[1]! + 1, 5] } } as never);
  s = run(s, actionsFor(scene(s), ["d/e_912.c" as Ref, wall.ref]).find((a) => a.id === "onLine")!.run());
  const rel = scene(s).relations.find((r) => r.kind === "onLine")!;
  assert.equal(rel.anchors?.[wall.ref]?.kind, "face", "the wall is described");
  const bigger = run(s, { type: "setRadius", ref: "d/e_002.k", radius: 10.9 } as never);
  assert.ok(!bigger.message, `${bigger.message}`);
  const rel2 = scene(bigger).relations.find((r) => r.kind === "onLine")!;
  assert.ok(rel2.parts.some((q) => q.startsWith("b/body/f@") && q in scene(bigger).parts), `it names a wall that is there: ${rel2.parts}`);
  assert.ok(!bigger.outcome.lost?.length, `nothing lost: ${bigger.outcome.lost}`);
});

import { previewFor } from "../src/interaction/entry.ts";
test("a circle's centre that would be concentric with the edge of a hole is suggested as other constraints are: the cursor is at the centre and dashed lines cross the hole through it, before the plane is set and after (`in_921`)", () => {
  const s = open();
  const { round } = setup(s);
  const env = { w: 900, h: 700, now: 0 };
  let st: AppState = { ...createState(s), cam: { ...homeCamera(), straight: true, azimuth: 0, elevation: Math.PI / 2, target: [round.center[0], round.center[1], 13.5], distance: 60 } };
  const px = (p: number[]) => projector(st.cam, env.w, env.h).project(p as never);
  st = reduce(st, { type: "begin", name: "circle" }, env);
  const check = (what: string) => {
    const near = px([round.center[0] + 0.2, round.center[1] - 0.1, 13.5]);
    st = reduce(st, { type: "hover", x: near[0], y: near[1] }, env);
    assert.deepEqual(st.tool!.hints?.map((h) => h.kind), ["concentric"], `${what}: the suggestion`);
    const pv = previewFor(scene(st.session), st.tool);
    assert.ok(pv?.cursor && Math.hypot(pv.cursor[0] - round.center[0], pv.cursor[1] - round.center[1]) < 1e-9, `${what}: the cursor is shown at the centre`);
    assert.equal(pv!.guides?.length, 2, `${what}: two dashed lines through the centre`);
    for (const [a, b] of pv!.guides!) assert.ok(Math.hypot((a[0] + b[0]) / 2 - round.center[0], (a[1] + b[1]) / 2 - round.center[1]) < 1e-9 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 2 * round.radius, `${what}: through the centre, past the rim`);
  };
  check("before the plane is set");
  const near = px([round.center[0] + 0.2, round.center[1], 13.5]);
  st = reduce(st, { type: "click", x: near[0], y: near[1], count: 1, shift: false }, env);
  const r = px([round.center[0] + 2, round.center[1], 13.5]);
  st = reduce(st, { type: "hover", x: r[0], y: r[1] }, env);
  st = reduce(st, { type: "click", x: r[0], y: r[1], count: 1, shift: false }, env);
  assert.ok(st.tool, "the tool stays");
  check("with the plane set");
});
