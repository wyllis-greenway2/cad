// A hole drawn to touch the line round it, or another hole: the solid's mesh keeps every face, at first, after the model is made again with the body there, and when opened again. Rounding left a circle a few millionths past the side (no top and bottom in the STL) or a split side bent (refused as no solid).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelOp } from "../src/compiler/kernel/adapter.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { graphOf } from "../src/interaction/engine.ts";
import { openEdges, pinchedEdges } from "../src/compiler/stl.ts";
import { easeTouching } from "../src/compiler/touching.ts";

await kernel.init();

const base = { version: 1, counter: 0, parts: [], relations: [], steps: [] };
const part = (o: Record<string, unknown>) => ({ type: "addPart", part: { origin: "drawn", movable: true, plane: "w/XY", sketch: "k_001", ...o } });
const corner = (ref: string, at: number[]) => part({ ref, kind: "corner", at: [...at, 0] });
const circle = (n: number, at: number[], radius: number) => ({ type: "batch", commands: [corner(`d/e_${n}.c`, at), part({ ref: `d/e_${n}.k`, kind: "circle", center: `d/e_${n}.c`, radius })] });
const lines = (n: number, pts: number[][], closed: boolean) => ({ type: "batch", commands: [...pts.map((p, i) => corner(`d/e_${n}.p${i}`, p)), ...(closed ? pts : pts.slice(1)).map((_, i) => part({ ref: `d/e_${n}.s${i}`, kind: "line", a: `d/e_${n}.p${i}`, b: `d/e_${n}.p${(i + 1) % pts.length}` }))] });
const open = (commands: unknown[]): Session => { const o = openSession(kernel, JSON.stringify({ format: "cad-project", version: 1, base, commands, cursor: commands.length })); assert.ok(o.ok, "opens"); return o.value; };
const dir = (deg: number): number[] => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
/** the point `u` along the direction `deg` and `t` across it from `from` */
const at = (from: number[], deg: number, u: number, t = 0): number[] => { const d = dir(deg); return [from[0]! + d[0]! * u - d[1]! * t, from[1]! + d[1]! * u + d[0]! * t]; };

async function whole(s: Session, what: string): Promise<void> {
  assert.deepEqual(Object.values(s.outcome.errors), [], what);
  const m = await kernel.exportMesh(graphOf(s.history.scene), { tolerance: 0.01, angular: 0.2 });
  assert.ok(m.ok, `${what}: ${m.ok ? "" : m.error}`);
  if (!m.ok) return;
  assert.equal(openEdges(m.vertices, m.triangles) - pinchedEdges(m.vertices, m.triangles), 0, `${what}: no edge open but the pinched one`);
}
/** every face with a hole is extruded: whole then, and opened again */
async function holed(commands: unknown[], what: string): Promise<void> {
  const s = open(commands);
  const faces = Object.values(scene(s).parts).filter((p) => p.kind === "face" && p.ref.startsWith("d/loop") && p.holes?.length);
  assert.ok(faces.length, `${what}: a face with a hole`);
  for (const f of faces) {
    const st = startOp(scene(s), [f.ref], "extrude");
    assert.ok(st.ok);
    const out = runOp(s, { ...st.op, value: 6 });
    assert.ok(out);
    await whole(out.session, what);
    await whole(open([...commands, out.cmd]), `${what}, opened again`);
  }
}

test("a line tangent to a ring's inner circle, at various angles", async () => {
  const C = [33.48, 32.38], R = 18.256, r = 11.949;
  for (const deg of [0, 0.4, 17, 37, 90, 123, 180, 180.3]) await holed([circle(1, C, R), circle(2, C, r), lines(3, [at(C, deg, r, -30), at(C, deg, r, 30)], false)], `ring at ${deg}`);
});

test("a hole touching a straight side, and two holes touching, turned to various angles", async () => {
  const O = [50, 50];
  for (const deg of [23, 45]) {
    const square = lines(1, [at(O, deg, -20, -20), at(O, deg, 20, -20), at(O, deg, 20, 20), at(O, deg, -20, 20)], true);
    await holed([square, circle(2, at(O, deg, 13), 7)], `hole on a side at ${deg}`);
    await holed([square, circle(2, at(O, deg, -5), 5), circle(3, at(O, deg, 6), 6)], `two holes at ${deg}`);
    await holed([square, lines(2, [O, at(O, deg, 8, 5), at(O, deg, 8, -5)], true), circle(3, at(O, deg, -4), 4)], `a triangle and a circle at ${deg}`);
  }
});

test("a circle touching a round side inside, where its two arcs meet", async () => {
  const C = [33.48, 32.38], R = 18.256;
  for (const [rad, small] of [[0.3, 4], [2, 4], [2.5, 1]] as const) {
    const deg = (rad * 180) / Math.PI;
    await holed([circle(1, C, R), circle(2, at(C, deg, R - small), small), lines(3, [[C[0]! + 8, C[1]! - 30], [C[0]! + 8, C[1]! + 30]], false)], `round side at ${rad}`);
  }
});

test("a circle a hair past a side is made that hair smaller; one clear of it, or well across it, is left", () => {
  const poly = { id: "o", type: "sketch", shape: "polygon", points: [[0, 0], [10, 0], [10, 10], [0, 10]] } as unknown as KernelOp;
  const hole = (x: number) => ({ id: "h", type: "sketch", shape: "circle", at: [x, 5], radius: 2 }) as unknown as KernelOp;
  const radius = (x: number) => (easeTouching([poly, hole(x), { id: "x", type: "extrude", profile: "o", holes: ["h"] } as unknown as KernelOp])[1] as unknown as { radius: number }).radius;
  assert.ok(Math.abs(radius(8.0000001) - (2 - 1e-7)) < 1e-12);
  assert.equal(radius(7.9), 2);
  assert.equal(radius(9), 2);
});

test("the disc that fills an eased hole stays the size of the hole: extruding both gives the whole plate, not the disc alone", async () => {
  for (const over of [3e-6, 1e-5, 5e-5]) {
    const s = open([lines(1, [[0, 0], [40, 0], [40, 20], [0, 20]], true), circle(2, [20, 5 - over], 5)]);
    const faces = Object.values(scene(s).parts).filter((p) => p.kind === "face" && /^d\/(loop|disk)/.test(p.ref));
    const st = startOp(scene(s), faces.map((f) => f.ref), "extrude");
    assert.ok(st.ok);
    const out = runOp(s, { ...st.op, value: 6 });
    assert.ok(out);
    await whole(out.session, `past by ${over}`);
    const m = await kernel.exportMesh(graphOf(out.session.history.scene), { tolerance: 0.01, angular: 0.2 });
    assert.ok(m.ok);
    let v = 0;
    for (let t = 0; t < m.triangles.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((i) => m.vertices[3 * m.triangles[t + k]! + i]!)) as [number[], number[], number[]];
      v += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6;
    }
    assert.ok(Math.abs(v - 40 * 20 * 6) < 0.1, `past by ${over}: volume ${v}`);
  }
});
