// A mate keeps the faces it was made on (`dec_stable_references`): found by their names, never by likeness. Where the face is gone the mate is lost and says so; where it is not sure it shows "?". The person
// picks again or keeps it. Each of the first nine cases was a silent switch to another face before.
import test from "node:test";
import assert from "node:assert/strict";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, saveText, openSession, undoUser, redoUser, goToCursor } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { mateCommand, repickedMate, keptMate, solveStanding, setMateValue } from "../src/interaction/mate.ts";
import { mateStatus } from "../src/operation/mates.ts";
import { drawSquaredRectangle, drawCircle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { normalOfPlane } from "../src/operation/part.ts";
import { pivotOfBody } from "../src/operation/pivot.ts";

await kernel.init();
const XY = worldRef("XY");
type Any = any; // eslint-disable-line
const ext = (s: Session, parts: Ref[], depth: number, extra: Record<string, string> = {}) => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts, params: { depth, ...extra } } });
const box = (s: Session, x: number, y: number, w: number, d: number, h: number, extra: Record<string, string> = {}) => { const r = drawSquaredRectangle(scene(s), XY, [x, y, 0], [x + w, y + d, 0], [1, 0, 0], [0, 1, 0]); return ext(run(s, r.command), r.lines, h, extra); };
const round = (s: Session, x: number, y: number, r: number, h: number, extra: Record<string, string> = {}) => { const c = drawCircle(scene(s), XY, [x, y, 0], r); return ext(run(s, c.command), [c.circle], h, extra); };
const bodies = (s: Session): Any[] => Object.values(scene(s).parts).filter((p) => p.kind === "body" && p.ref !== "b/body/o");
const faces = (s: Session, b: Any): Any[] => Object.values(scene(s).parts).filter((p) => p.kind === "plane" && p.origin === "body" && p.of === b.ref);
const flat = (s: Session, b: Any, n: number[], pick: (f: Any) => boolean = () => true): Ref => { const f = faces(s, b).find((p) => !p.curved && !p.round && !p.rounded && normalOfPlane(p).every((v, i) => Math.abs(v - n[i]!) < 1e-6) && pick(p)); assert.ok(f, `a face facing ${n}`); return f.ref; };
const centreX = (f: Any): number => f.round?.center[0] ?? f.curved?.center[0] ?? f.at[0];
const roundAt = (s: Session, b: Any, x: number): Ref => { const f = faces(s, b).find((p) => (p.curved || p.round) && Math.abs(centreX(p) - x) < 0.5); assert.ok(f, `a round face at x = ${x}`); return f.ref; };
const mate = (s: Session, mode: Any, a: Ref, b: Ref): Session => { const r = mateCommand(scene(s), mode, a, b, 0, undefined, true, true); assert.ok("command" in r, "why" in r ? r.why : ""); const out = run(s, r.command); assert.ok(!out.message, `${out.message}`); return out; };
const mateRel = (s: Session) => scene(s).relations.find((r) => r.kind === "mate")!;
const one = (s: Session) => { const m = mateStatus(scene(s)); assert.equal(m.length, 1); return m[0]!; };
const low = (s: Session, i = -1) => bodies(s).at(i)!.bbox.min.map((v: number) => Math.round(v * 1e3) / 1e3);
const reopen = (s: Session): Session => { const r = openSession(kernel, saveText(s)); assert.ok(r.ok, r.ok ? "" : r.error); return (r as { ok: true; value: Session }).value; };
const remove = (s: Session, id: string) => run(s, { type: "removeStep", id });

/** A block on the top of a raised part of another body. */
function onRaised(): { s: Session; raised: string } {
  let s = box(createSession(kernel), 0, 0, 20, 10, 5);
  s = box(s, 0, 0, 10, 10, 10, { mode: "add" });
  const raised = scene(s).steps.at(-1)!.id;
  s = box(s, 40, 0, 4, 4, 4);
  const [a, c] = bodies(s);
  return { s: mate(s, "flush", flat(s, c, [0, 0, -1]), flat(s, a, [0, 0, 1], (f) => f.stable === `x_${raised}:end`)), raised };
}

test("the mated face is taken away: the mate is lost and said, nothing moves; saved, undone, redone and picked again", () => {
  const { s, raised } = onRaised();
  for (const c of [{ type: "suppressStep", id: raised, on: true }, { type: "removeStep", id: raised }] as const) {
    const e = run(s, c);
    assert.equal(e.message, "A mate lost its face: pick it again");
    assert.equal(one(e).state, "lost");
    assert.equal(one(e).why, "gone");
    assert.deepEqual(one(e).pick, [1]);
    assert.deepEqual(low(e), [40, 0, 10], "the block did not drop to the lower face");
    assert.equal(one(reopen(e)).state, "lost", "the same after a save and reopen");
    assert.equal(one(undoUser(e)).state, "ok");
    assert.equal(one(redoUser(undoUser(e))).state, "lost");
    assert.equal(keptMate(scene(e), one(e).id), null, "there is nothing to keep");
    const [a] = bodies(e);
    const r = repickedMate(scene(e), one(e).id, { 1: flat(e, a, [0, 0, 1]) });
    assert.ok("command" in r);
    const picked = run(e, (r as Any).command);
    assert.equal(one(picked).state, "ok", `${picked.message}`);
    assert.deepEqual(low(picked), [40, 0, 5]);
    assert.equal(one(undoUser(picked)).state, "lost", "one undo takes the pick back");
    assert.equal(one(reopen(picked)).state, "ok");
  }
});

test("History rolled back to before the mate, and forward again: the mate is as it was", () => {
  const { s } = onRaised();
  const back = goToCursor(s, s.history.cursor - 1);
  assert.equal(mateStatus(scene(back)).length, 0);
  assert.equal(one(goToCursor(back, s.history.cursor)).state, "ok");
});

test("the mated hole is taken away: the pin does not move to the other hole", () => {
  let s = box(createSession(kernel), 0, 0, 40, 20, 5);
  s = round(s, 10, 10, 3, 10, { mode: "cut" });
  const h1 = scene(s).steps.at(-1)!.id;
  s = round(s, 30, 10, 3, 10, { mode: "cut" });
  const h2 = scene(s).steps.at(-1)!.id;
  s = round(s, 60, 10, 3, 8);
  const [a, p] = bodies(s);
  s = mate(s, "coaxial", roundAt(s, p, 60), roundAt(s, a, 10));
  const e = remove(s, h1);
  assert.equal(one(e).state, "lost");
  assert.deepEqual(low(e), [7, 7, 0]);
  assert.equal(one(remove(s, h2)).state, "ok", "the other hole taken away changes nothing");
});

test("the only mated hole is taken away from a plate with a rounded corner: the corner's fillet is not taken for it", () => {
  let s = box(createSession(kernel), 0, 0, 40, 20, 5);
  s = round(s, 10, 10, 3, 5, { mode: "cut" });
  const hole = scene(s).steps.at(-1)!.id;
  const at = (r: Ref) => (scene(s).parts[r] as Any).at;
  const edge = Object.values(scene(s).parts).find((p: Any) => p.kind === "line" && p.origin === "body" && !p.circle && [p.a, p.b].every((r: Ref) => Math.abs(at(r)[0] - 40) < 1e-4 && Math.abs(at(r)[1] - 20) < 1e-4)) as Any;
  s = run(s, { type: "addStep", step: { id: "s_900", type: "edgeMod", parts: [edge.ref], params: { mode: "fillet", value: 3, ...(edge.stable ? { enames: edge.stable } : {}) } } });
  s = round(s, 60, 10, 3, 8);
  const [a, p] = bodies(s);
  s = mate(s, "coaxial", roundAt(s, p, 60), roundAt(s, a, 10));
  const e = remove(s, hole);
  assert.equal(one(e).state, "lost");
  assert.deepEqual(low(e), [7, 7, 0]);
});

test("an earlier, unrelated step is taken away: the mate stays on its face", () => {
  let s = box(createSession(kernel), 0, 0, 20, 10, 5);
  s = box(s, 0, 0, 10, 10, 10, { mode: "add" });
  s = box(s, 80, 0, 4, 4, 4);
  const unrelated = scene(s).steps.at(-1)!.id;
  s = box(s, 40, 0, 4, 4, 4);
  const [a, , c] = bodies(s);
  const r = mateCommand(scene(s), "flush", flat(s, c, [0, 0, -1]), flat(s, a, [0, 0, 1], (f) => f.stable === "x_s_013:end"), 0, undefined, true, false);
  s = run(s, (r as Any).command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "move", parts: [bodies(s)[0].ref], params: { axis: 0, value: 0, vx: 0, vy: 0, vz: -5, follow: 1, body: a.id } } });
  const e = remove(s, unrelated);
  assert.equal(one(e).state, "off");
  assert.equal((scene(e).parts[one(e).other!.ref] as Any).stable, "x_s_013:end");
});

test("the mated face moves past another that faces the same way: the mate goes with its own face", () => {
  let s = box(createSession(kernel), 0, 0, 20, 10, 5);
  s = box(s, 0, 0, 10, 10, 8, { mode: "add" });
  s = box(s, 40, 0, 4, 4, 4);
  const [a, c] = bodies(s);
  s = mate(s, "flush", flat(s, c, [0, 0, -1]), flat(s, a, [0, 0, 1], (f) => f.stable === "x_s_013:end"));
  for (const depth of [1.5, 0.2]) {
    const e = run(s, { type: "setStepParams", id: "s_013", params: { depth } });
    assert.equal(one(e).state, "ok", `${depth}: ${e.message}`);
    assert.equal(low(e)[2], depth);
  }
});

test("the body is cut in two and the mated face goes to the new body: the mate is lost, not moved onto the slot's wall", () => {
  let s = box(createSession(kernel), 0, 0, 30, 10, 5);
  s = box(s, 60, 0, 4, 4, 4);
  const [a, c] = bodies(s);
  s = mate(s, "flush", flat(s, c, [-1, 0, 0]), flat(s, a, [1, 0, 0]));
  const e = box(s, 20, -1, 2, 12, 5, { mode: "cut" });
  assert.equal(one(e).state, "lost");
  assert.equal(one(e).why, "body");
  assert.equal(low(e, 1)[0], 30);
});

test("a mated corner is notched away: the mate is lost, the block does not move to a corner of the notch", () => {
  let s = box(createSession(kernel), 0, 0, 20, 10, 5);
  s = box(s, 40, 0, 4, 4, 4);
  const corner = (q: Session, at: number[]) => Object.values(scene(q).parts).find((p: Any) => p.kind === "corner" && p.origin === "body" && p.at.every((v: number, i: number) => Math.abs(v - at[i]!) < 1e-4)) as Any;
  s = mate(s, "pointOnPoint", corner(s, [40, 0, 0]).ref, corner(s, [20, 10, 5]).ref);
  for (const [w, d] of [[3, 3], [3, 4]]) {
    const e = box(s, 20 - w!, 10 - d!, w!, d!, 5, { mode: "cut" });
    assert.equal(one(e).state, "lost", `${w} x ${d}`);
    assert.deepEqual(low(e), [20, 10, 5]);
  }
});

test("a second mate between other faces of the same two bodies, near the first, is another mate", () => {
  let s = box(createSession(kernel), 0, 0, 40, 20, 5);
  for (const x of [10, 18]) s = round(s, x, 10, 2, 5, { mode: "cut" });
  for (const x of [60, 68]) s = round(s, x, 10, 2, 8, { mode: "add" });
  s = box(s, 58, 8, 12, 4, 2, { mode: "add" });
  for (const [px, hx] of [[60, 10], [68, 18]]) {
    const [a, p] = bodies(s);
    const pins = faces(s, p).filter((f) => f.curved || f.round).sort((u, v) => centreX(u) - centreX(v));
    s = run(s, actionsFor(scene(s), [pins[px === 60 ? 0 : 1].ref, roundAt(s, a, hx!)]).find((x) => x.id === "mate:coaxial")!.run());
  }
  assert.equal(mateStatus(scene(s)).length, 2);
});

test("a body made to turn: its axis goes with the body's later moves", () => {
  let s = round(createSession(kernel), 0, 0, 3, 8);
  s = box(s, 40, 0, 4, 4, 4);
  const [a] = bodies(s);
  s = run(s, { type: "pivot", body: a.id, point: [0, 0, 0], dir: [0, 0, 1] });
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "move", parts: [a.ref], params: { axis: 0, value: 0, vx: 0, vy: 25, vz: 0, follow: 1, body: a.id } } });
  assert.deepEqual(pivotOfBody(scene(s), bodies(s)[0].ref)!.point, [0, 25, 0]);
  assert.deepEqual(pivotOfBody(scene(reopen(s)), bodies(reopen(s))[0].ref)!.point, [0, 25, 0]);
  assert.deepEqual(pivotOfBody(scene(undoUser(s)), bodies(undoUser(s))[0].ref)!.point, [0, 0, 0]);
});

/** The same session's file with the mates as a file from before names were kept has them. */
function asOld(s: Session): Session {
  const strip = (x: Any): Any => (Array.isArray(x) ? x.map(strip) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== "faces" && k !== "after" && k !== "mateNames").map(([k, v]) => [k, strip(v)])) : x);
  const r = openSession(kernel, JSON.stringify(strip(JSON.parse(saveText(s)))));
  assert.ok(r.ok, r.ok ? "" : r.error);
  return (r as { ok: true; value: Session }).value;
}

test("a mate from a file that kept no names is given them with the first change, and follows its face from then on", () => {
  const { s, raised } = onRaised();
  const old = asOld(s);
  assert.equal(mateRel(old).faces, undefined);
  assert.equal(one(old).state, "ok");
  const e = remove(old, raised);
  assert.equal(one(e).state, "lost", "it does not drop to the lower face");
  assert.deepEqual(low(e), [40, 0, 10]);
  assert.equal(one(reopen(e)).state, "lost");
  assert.equal(mateRel(undoUser(e)).faces, undefined, "the names are part of that one change");
});

test("a face with the mate's name gone but one exactly where it was is taken, shown with \"?\", and kept when the person says so", () => {
  const { s } = onRaised();
  // (the record is given a name the body has not: what a renaming by the model would leave)
  const rel = mateRel(s);
  const lied = run(s, { type: "batch", commands: [{ type: "removeRelation", id: rel.id }, { type: "addRelation", relation: { ...rel, faces: [rel.faces![0], { name: "x_s_999:end" }] } }] });
  const m = one(lied);
  assert.equal(m.state, "ok");
  assert.ok(m.unsure && !m.guess);
  assert.deepEqual(low(lied), [40, 0, 10]);
  assert.equal(solveStanding(scene(lied)).commands.length, 0);
  const kept = run(lied, keptMate(scene(lied), rel.id)!);
  assert.ok(!one(kept).unsure, `${kept.message}`);
  assert.ok(one(undoUser(kept)).unsure, "one undo brings the ? back");
  assert.ok(!one(reopen(kept)).unsure);
});

// Two bodies that touch share edges and places: that must not cost a mate the names of its faces.
const corner = (s: Session, at: number[]): Ref => (Object.values(scene(s).parts).find((p: Any) => p.kind === "corner" && p.origin === "body" && p.at.every((v: number, i: number) => Math.abs(v - at[i]!) < 1e-4)) as Any).ref;
const edge = (s: Session, a: number[], b: number[]): Ref => { const [p, q] = [corner(s, a), corner(s, b)]; return (Object.values(scene(s).parts).find((l: Any) => l.kind === "line" && l.origin === "body" && ((l.a === p && l.b === q) || (l.a === q && l.b === p))) as Any).ref; };
const twoBoxes = () => { const s = box(createSession(kernel), 0, 0, 20, 10, 10); const first = scene(s).steps.at(-1)!.id; return { s: box(s, 40, 0, 20, 10, 10), first }; };
const taller = (s: Session, id: string) => run(s, { type: "setStepParams", id, params: { depth: 14 } });
const onCorner = (s: Session) => mate(s, "pointOnPoint", corner(s, [40, 0, 0]), corner(s, [20, 0, 10]));
const onEdge = (s: Session) => mate(s, "lineOnLine", edge(s, [40, 0, 0], [40, 10, 0]), edge(s, [20, 0, 10], [20, 10, 10]));
const follows = (s: Session, first: string) => { const e = taller(s, first), m = one(e); assert.equal(m.state, "ok", `${e.message}`); assert.ok(!m.unsure); assert.ok(Math.abs(m.mover!.point[2] - 14) < 1e-4, `${m.mover!.point}`); };

test("a pin in a hole of its own size keeps its face's name and follows the hole", () => {
  for (const h of [8, 3]) {
    let s = box(createSession(kernel), 0, 0, 40, 20, 5);
    s = round(s, 10, 10, 2, 5, { mode: "cut" });
    s = round(s, 100, 10, 2, h);
    const [a, p] = bodies(s);
    s = run(s, actionsFor(scene(s), [roundAt(s, p, 100), roundAt(s, a, 10)]).find((x) => x.id === "mate:coaxial")!.run());
    assert.ok(!one(s).unsure, `height ${h}`);
    assert.ok(mateRel(s).faces!.every((f) => !!f.name));
    const circle = Object.values(scene(s).parts).find((q: Any) => q.kind === "circle" && q.origin === "drawn" && (scene(s).parts[q.center] as Any).at[0] === 10) as Any;
    const e = run(s, { type: "movePart", ref: circle.center, to: [15, 10, 0] });
    assert.equal(one(e).state, "ok", `${e.message}`);
    assert.deepEqual(low(e), [13, 8, 0]);
  }
});

test("a corner or edge mate between touching bodies is sure, keeps its names when its number is typed over, and follows a resize", () => {
  for (const make of [onCorner, onEdge]) {
    const { s: two, first } = twoBoxes();
    const s = make(two);
    assert.ok(!one(s).unsure);
    follows(s, first);
    const typed = run(s, setMateValue(scene(s), one(s).id, 0)!);
    assert.ok(mateRel(typed).faces!.every((f) => !!f.name), JSON.stringify(mateRel(typed).faces));
    follows(typed, first);
  }
});

test("a file that kept no names, with a corner or edge mate between touching bodies: it follows a resize as before", () => {
  for (const make of [onCorner, onEdge]) {
    const { s, first } = twoBoxes();
    follows(asOld(make(s)), first);
  }
});

test("the same face of the body that moves mated to another face of the same body: the mate is replaced", () => {
  const { s } = onRaised();
  const [a, c] = bodies(s);
  const lower = flat(s, a, [0, 0, 1], (f) => Math.abs(f.at[2] - 5) < 1e-4);
  const e = run(s, actionsFor(scene(s), [flat(s, c, [0, 0, -1]), lower]).find((x) => x.id === "mate:flush")!.run());
  assert.equal(mateStatus(scene(e)).length, 1, `${e.message}`);
  assert.equal(low(e)[2], 5);
});
