// Three wrong shapes that were made with no word: a line tangent to a hole (the hole was filled in), a face of no area left under a block built on a ring, and a round cut to the wall's width (a sliver left).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { createState } from "../src/interaction/controller.ts";
import { commitOp } from "../src/interaction/control/modal.ts";
import { ZERO_WALL } from "../src/compiler/touching.ts";

await kernel.init();

const C = [33.48, 32.38], R = 18.256, r = 11.949, H = 11.9;
const base = { version: 1, counter: 0, parts: [], relations: [], steps: [] };
const part = (o: Record<string, unknown>) => ({ type: "addPart", part: { origin: "drawn", movable: true, ...o } });
const corner = (plane: string, ref: string, at: number[]) => part({ plane, ref, kind: "corner", at, sketch: "k_001" });
const circle = (n: number, radius: number, at = C) => ({ type: "batch", commands: [corner("w/XY", `d/e_00${n}.c`, [...at, 0]), part({ plane: "w/XY", ref: `d/e_00${n}.k`, kind: "circle", center: `d/e_00${n}.c`, radius, sketch: "k_001" })] });
const line = (plane: string, a: number[], b: number[]) => ({ type: "batch", commands: [corner(plane, "d/e_005.p0", a), corner(plane, "d/e_005.p1", b), part({ plane, ref: "d/e_005.s0", kind: "line", a: "d/e_005.p0", b: "d/e_005.p1", sketch: "k_001" })] });
const project = (commands: unknown[]) => JSON.stringify({ format: "cad-project", version: 1, base, commands, cursor: commands.length });
const open = (commands: unknown[]): Session => { const o = openSession(kernel, project(commands)); assert.ok(o.ok, "opens"); return o.value; };
const volumes = (s: Session): number[] => Object.values(scene(s).parts).flatMap((p) => (p.kind === "body" ? [p.volume ?? 0] : []));
const total = (s: Session): number => volumes(s).reduce((a, b) => a + b, 0);
const regions = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "face" && p.ref.startsWith("d/loop") ? [p] : []));
const extrude = (s: Session, ref: string, depth: number) => { const st = startOp(scene(s), [ref as never], "extrude"); assert.ok(st.ok); const out = runOp(s, { ...st.op, value: depth }); assert.ok(out); return out; };
/** the part of a disc on the far side of a chord `d` from its middle */
const cap = (radius: number, d: number) => radius * radius * Math.acos(d / radius) - d * Math.sqrt(radius * radius - d * d);

const ring = [circle(1, R), circle(2, r), { type: "addStep", step: { id: "s_003", type: "extrude", parts: ["d/e_001.k"], params: { depth: H, holes: "d/e_002.k" } } }];
const top = { type: "addPart", part: { ref: "d/p_004", kind: "plane", origin: "drawn", plane: null, movable: false, at: [0, 0, H], u: [1, 0, 0], v: [0, 1, 0], onBody: true, body: "x_s_003", face: "x_s_003:end" } };
const tangentAt = C[0]! + r; // the line x = this touches the hole

test("a line tangent to a ring's hole: the side with the hole leaves the hole open", () => {
  const cmds = [...ring, top, line("d/p_004", [tangentAt, C[1]! - 30, H], [tangentAt, C[1]! + 30, H])];
  const s = open(cmds);
  const before = total(s);
  const big = Math.PI * (R * R - r * r) - cap(R, r), small = cap(R, r);
  const got = regions(s).map((f) => { const out = extrude(s, f.ref, 6); assert.ok(!out.session.message || out.session.message === ZERO_WALL, String(out.session.message)); return (total(out.session) - before) / 6; }).sort((a, b) => a - b);
  assert.equal(got.length, 2);
  assert.ok(Math.abs(got[0]! - small) < 0.01, `small side ${got[0]} of ${small}`);
  assert.ok(Math.abs(got[1]! - big) < 0.01, `big side ${got[1]} of ${big}`);
});

test("a line tangent to a drawn inner circle: the ring side keeps its hole, and the step is made again on opening", () => {
  const cmds = [circle(1, R), circle(2, r), line("w/XY", [tangentAt, C[1]! - 30, 0], [tangentAt, C[1]! + 30, 0])];
  const s = open(cmds);
  const big = Math.PI * (R * R - r * r) - cap(R, r);
  const face = regions(s).find((f) => f.holes?.length);
  assert.ok(face, "the side with the circle in it has it as a hole");
  const out = extrude(s, face.ref, 6);
  assert.ok(!out.session.message || out.session.message === ZERO_WALL, String(out.session.message));
  assert.ok(Math.abs(total(out.session) - big * 6) < 0.05);
  const again = open([...cmds, out.cmd]);
  assert.deepEqual(scene(again).steps.filter((x) => (x as { error?: string }).error), []);
  assert.ok(Math.abs(total(again) - big * 6) < 0.05, `opened again ${total(again)}`);
});

test("a circle touching a rectangle's side from inside: the frame round it can be extruded", () => {
  const pts = [[0, 0], [40, 0], [40, 20], [0, 20]];
  const rect = { type: "batch", commands: [...pts.map((p, i) => corner("w/XY", `d/r.p${i}`, [...p, 0])), ...pts.map((_, i) => part({ plane: "w/XY", ref: `d/r.s${i}`, kind: "line", a: `d/r.p${i}`, b: `d/r.p${(i + 1) % 4}`, sketch: "k_001" }))] };
  const s = open([rect, circle(7, 5, [10, 5])]);
  const face = regions(s)[0]!;
  const out = extrude(s, face.ref, 6);
  assert.ok(!out.session.message || out.session.message === ZERO_WALL, String(out.session.message));
  assert.ok(Math.abs(total(out.session) - (800 - Math.PI * 25) * 6) < 0.05);
});

test("a block built across a ring by a slanted line leaves no face of no area", () => {
  const d = JSON.parse(readFileSync(new URL("./fixtures/face-no-area-model_95.json", import.meta.url), "utf8")) as { commands: unknown[] };
  const s = open(d.commands.slice(0, 5));
  for (const f of regions(s)) {
    const out = extrude(s, f.ref, 16.3);
    assert.ok(!out.session.message || out.session.message === ZERO_WALL, String(out.session.message));
    const faces = Object.values(scene(out.session).parts).filter((p) => p.kind === "plane" && p.ref.startsWith("b/"));
    assert.equal(faces.length, 8, "no ninth face under the block");
  }
});

test("a round typed or dragged to the wall's width says that a sliver is left", () => {
  const s = open(ring);
  const rim = Object.values(scene(s).parts).find((p) => p.kind === "line" && !!p.circle && Math.abs(p.circle.radius - R) < 0.001)!;
  const st = startOp(scene(s), [rim.ref], "edge");
  assert.ok(st.ok);
  const said = (op: Op) => String(commitOp({ ...createState(s), op }).session.message ?? "");
  assert.match(said({ ...st.op, typed: "8" }), /is cut down; a sliver is left/);
  assert.match(said({ ...st.op, value: 20 }), /the largest fillet here; a sliver is left/);
  assert.equal(said({ ...st.op, typed: "2" }), "");
});

test("a circle touching a round side from inside is a hole of the piece beside it", () => {
  for (const [angle, small] of [[0.3, 4], [2, 4], [2.5, 1]] as const) {
    const s = open([circle(1, R), circle(2, small, [C[0]! + (R - small) * Math.cos(angle), C[1]! + (R - small) * Math.sin(angle)]), line("w/XY", [C[0]! + 8, C[1]! - 30, 0], [C[0]! + 8, C[1]! + 30, 0])]);
    const face = regions(s).find((f) => f.holes?.length);
    assert.ok(face, `a hole at ${angle}`);
    const out = extrude(s, face.ref, 6);
    assert.ok(!out.session.message || out.session.message === ZERO_WALL, String(out.session.message));
    const beyond = (R - small) * Math.cos(angle) > 8; // (which side of the chord the circle is on)
    const want = ((beyond ? cap(R, 8) : Math.PI * R * R - cap(R, 8)) - Math.PI * small * small) * 6;
    assert.ok(Math.abs(total(out.session) - want) < 0.05, `${total(out.session)} of ${want}`);
  }
});

test("a side beside a tangent circle stays when the disc is extruded after it", () => {
  const cmds = [circle(1, R), circle(2, r), line("w/XY", [tangentAt, C[1]! - 30, 0], [tangentAt, C[1]! + 30, 0])];
  const s = open(cmds);
  const side = regions(s).find((f) => f.ref.startsWith("d/loop") && !f.holes?.length)!;
  const first = extrude(s, side.ref, 6);
  const disc = Object.values(scene(first.session).parts).find((p) => p.kind === "face" && !!p.disk)!;
  const second = extrude(first.session, disc.ref, 9);
  assert.ok(!second.session.message || second.session.message === ZERO_WALL, String(second.session.message));
  const again = open([...cmds, first.cmd, second.cmd]);
  assert.deepEqual(scene(again).steps.filter((x) => (x as { error?: string }).error), []);
  assert.ok(Math.abs(total(again) - (cap(R, r) * 6 + Math.PI * r * r * 9)) < 0.05, `${total(again)}`);
});
