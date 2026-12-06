// Entering and leaving a sketch (`dec_normal_cad_sketches`, `in_1978`): a sketch that is there is opened again by its pencil or by Edit sketch with a part of it selected, what is drawn then belongs to it, and
// Exit sketch leaves it; the Sketches list has a row for each sketch; a sketch whose face is gone is said; a round wall has its lasting name.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { cutsNow } from "../src/interaction/control/section.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { panelOf } from "../src/interaction/panels.ts";
import type { Part } from "../src/operation/part.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 900, h: 700, now: 0 };
const partsOf = (s: Session): Part[] => Object.values(scene(s).parts);
const sketchOf = (s: Session, r: string) => scene(s).parts[r as Ref]?.sketch;
const cut = (st: ReturnType<typeof createState>) => cutsNow(st).some((c) => (c.ref as string) === "sketch:cut");
const rect = (s: Session, plane: Ref, x: number, z = 0) => drawRectangle(scene(s), plane, [x, 2, z], [x + 3, 5, z], [1, 0, 0], [0, 1, 0]);

/** A 10 x 10 x 10 block made from Sketch 1 (step `s_100`), and a rectangle beside it that no step uses (Sketch 2). */
function model() {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = rect(s, XY, 30); s = run(s, b.command);
  return { s: { ...s, sketchNow: null } as Session, used: a.lines, loose: b.lines };
}

test("[in_1978] a sketch's pencil opens it: the view is cut along its plane, a sketch its step had hidden is shown, and what is drawn belongs to it; Exit sketch leaves all of that", () => {
  const { s, used } = model();
  const k = sketchOf(s, used[0]!)!;
  assert.match(k, /^k_/);
  let st = createState(s);
  st = reduce(st, { type: "panelRow", id: `sk:${k}`, act: "edit" }, env);
  assert.equal(st.sketchOn?.edit?.id, k, "the sketch is open");
  assert.ok(cut(st), "the view is cut along its plane");
  assert.equal(st.showSketch, "s_100", "shown through the step that had hidden it");
  assert.equal(st.session.sketchNow?.id, k);
  assert.match(st.session.message ?? "", /Sketch 1 is open/);
  assert.equal(panelOf("sketches", scene(st.session), [], {}, st.showSketch, st.session.history, null, st.session.sketchNow?.id ?? null)!.rows.find((r) => r.id === `sk:${k}`)!.draw, true, "its pencil is lit");
  const more = rect(st.session, XY, 2);
  const drawn = run(st.session, more.command);
  assert.ok(more.lines.every((l) => sketchOf(drawn, l) === k), "what is drawn belongs to the open sketch");
  st = reduce({ ...st, session: drawn }, { type: "exitSketch" }, env);
  assert.equal(st.sketchOn, null);
  assert.ok(!cut(st), "the view is whole again");
  assert.equal(st.showSketch, null, "the sketch is put away as it was");
  assert.equal(st.session.sketchNow ?? null, null);
  const next = rect(st.session, XY, 50);
  const after = run(st.session, next.command);
  assert.notEqual(sketchOf(after, next.lines[0]!), k, "what is drawn after leaving begins a new sketch");
});

test("[in_1978] the pencil of the open sketch closes it, and so does Escape with nothing else open", () => {
  const { s, loose } = model();
  const k = sketchOf(s, loose[0]!)!;
  let st = reduce(createState(s), { type: "panelRow", id: `sk:${k}`, act: "edit" }, env);
  assert.equal(st.sketchOn?.edit?.id, k);
  assert.equal(st.showSketch, null, "a sketch no step uses is in view already: nothing is shown for it");
  st = reduce(st, { type: "panelRow", id: `sk:${k}`, act: "edit" }, env);
  assert.equal(st.sketchOn, null, "the pencil again");
  st = reduce(st, { type: "panelRow", id: `sk:${k}`, act: "edit" }, env);
  st = reduce(st, { type: "escape" }, env);
  assert.equal(st.sketchOn, null, "Escape");
  assert.equal(st.session.sketchNow ?? null, null);
});

test("[in_1978] Edit sketch in the ring opens the sketch a selected part belongs to, and asks for one when nothing of a sketch is selected", () => {
  const { s, loose } = model();
  const k = sketchOf(s, loose[0]!)!;
  let none = reduce(createState(s), { type: "runAction", id: "sketch:edit" } as never, env);
  assert.equal(none.sketchOn, null);
  assert.match(none.session.message ?? "", /select something drawn in one sketch/);
  let st = createState({ ...s, click: { ...s.click, selection: [loose[1]!] as never } });
  st = reduce(st, { type: "runAction", id: "sketch:edit" } as never, env);
  assert.equal(st.sketchOn?.edit?.id, k);
  assert.equal(st.session.sketchNow?.id, k);
  assert.ok(cut(st));
});

test("[in_1978] a sketch tool begun with a part of a sketch selected goes on in that sketch", () => {
  const { s, loose } = model();
  const k = sketchOf(s, loose[0]!)!;
  let st = createState({ ...s, click: { ...s.click, selection: [loose[0]!] as never } });
  st = reduce(st, { type: "begin", name: "rect" } as never, env);
  assert.equal(st.session.sketchNow?.id, k);
});

test("[in_1978] the Sketches list has one row for each sketch, with its pencil; every one has its eye (`in_2074`) and says nothing more (`in_2011`)", () => {
  const { s, used, loose } = model();
  const p = panelOf("sketches", scene(s), [], {}, null, s.history, null, null)!;
  assert.equal(p.kind, "sketches");
  assert.deepEqual(p.rows.map((r) => r.label), ["Sketch 1", "Sketch 2"]);
  assert.deepEqual(p.rows.map((r) => r.id), [`sk:${sketchOf(s, used[0]!)}`, `sk:${sketchOf(s, loose[0]!)}`]);
  assert.ok(p.rows.every((r) => r.draw === false), "each has its pencil, none is open");
  assert.equal(p.rows[0]!.sketch, false, "the used one has its eye");
  assert.equal(p.rows[1]!.sketch, true, "and so has the one no step uses, shown (`in_2074`: every sketch has its eye)");
  assert.equal(p.rows[1]!.detail, undefined, "a plain row: its name only");
  assert.ok(p.tabs?.some((t) => t.id === "sketches" && t.on), "it is one of the three buttons of the History list");
});

test("[in_1978] a sketch on a face that a later step takes away is said; it stays where it was drawn", () => {
  let { s } = model();
  const top = partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && Math.abs(p.at[2] - 10) < 1e-6 && p.ref.includes("0,0,1")) as Extract<Part, { kind: "plane" }>;
  const pd = planeForDrawing(scene(s), top.ref);
  s = run(s, pd.command!);
  // a second plane on the same face, for a sketch of its own that no step uses
  const own = "p/second-on-top" as Ref;
  s = run(s, { type: "addPart", part: { ...(scene(s).parts[pd.plane] as Part), ref: own } } as never);
  const small = rect(s, own, 2, 10); s = run({ ...s, sketchNow: null } as Session, small.command);
  const k = sketchOf(s, small.lines[0]!)!;
  assert.equal(s.outcome.adrift, undefined, "its face is there");
  // the whole top is cut away, 3 deep, from a sketch on the first plane
  const big = drawRectangle(scene(s), pd.plane as never, [-1, -1, 10], [11, 11, 10], [1, 0, 0], [0, 1, 0]); s = run({ ...s, sketchNow: null } as Session, big.command);
  s = run(s, { type: "addStep", step: { id: "s_200", type: "extrude", parts: big.lines, params: { depth: -3, mode: "cut" } } } as never);
  assert.deepEqual(s.outcome.errors, {});
  assert.equal(s.outcome.adrift?.[k], "gone");
  assert.match(s.message ?? "", /was drawn on a face of the body that is gone/);
  const corner = scene(s).parts[(scene(s).parts[small.lines[0]! as Ref] as Extract<Part, { kind: "line" }>).a] as Extract<Part, { kind: "corner" }>;
  assert.ok(Math.abs(corner.at[2] - 10) < 1e-6, "it stays where it was drawn");
});

test("[in_1978] the round wall of a hole carries the lasting name the kernel gave it, as the circular edges beside it do", () => {
  let { s } = model();
  const c = drawCircle(scene(s), XY, [5, 5, 0], 2); s = run({ ...s, sketchNow: null } as Session, c.command);
  s = run(s, { type: "addStep", step: { id: "s_300", type: "extrude", parts: [c.circle], params: { depth: 10, mode: "cut" } } } as never);
  assert.deepEqual(s.outcome.errors, {});
  const wall = partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && !!p.curved) as Extract<Part, { kind: "plane" }>;
  assert.ok(wall, "the hole has a wall");
  assert.match(wall.stable ?? "", /^x_s_300:/);
  const rims = partsOf(s).filter((p) => p.kind === "line" && p.origin === "body" && !!p.circle) as Extract<Part, { kind: "line" }>[];
  assert.ok(rims.length >= 2 && rims.every((e) => (e.stable ?? "").includes(wall.stable!)), "its rims are named from it");
});
