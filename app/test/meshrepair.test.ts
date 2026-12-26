// Holes filled and big meshes reduced on import (`dec_exchange_gaps`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, saveText, openSession } from "../src/interaction/session.ts";
import { exportFile } from "../src/interaction/exportfile.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import type { Session } from "../src/interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../src/interaction/importfile.ts";
import { importDialog } from "../src/interaction/transfer.ts";
import { parseStl, weld, shellsOf } from "../src/compiler/meshfile.ts";
import { fillHoles, decimate, meshVolume } from "../src/compiler/meshrepair.ts";
import { stlBytes } from "../src/compiler/stl.ts";

await kernel.init();
const fixture = (n: string): Uint8Array => new Uint8Array(readFileSync(new URL(`./fixtures/${n}`, import.meta.url)));
const meshOf = (n: string) => { const p = parseStl(fixture(n)); assert.ok(p.ok); return weld(p.value).mesh; };
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body");
const volume = (s: Session): number => bodies(s).reduce((t, p) => t + ((p as { volume?: number }).volume ?? 0), 0);
const faces = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "plane" && p.origin === "body").length;
/** a cube of 40 by 20 by 10 whose faces are grids of small triangles (a boxy part from a program that tessellates finely): n by n squares on each face */
function fineBox(n: number): Uint8Array {
  const [W, D, H] = [40, 20, 10];
  const v: number[] = [], t: number[] = [];
  const face = (o: number[], a: number[], b: number[]) => { // origin, the two edge vectors, counter-clockwise seen from outside
    const base = v.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(o[0]! + (a[0]! * i) / n + (b[0]! * j) / n, o[1]! + (a[1]! * i) / n + (b[1]! * j) / n, o[2]! + (a[2]! * i) / n + (b[2]! * j) / n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = base + j * (n + 1) + i; t.push(p, p + 1, p + n + 2, p, p + n + 2, p + n + 1); }
  };
  face([0, 0, 0], [0, D, 0], [W, 0, 0]); face([0, 0, H], [W, 0, 0], [0, D, 0]);
  face([0, 0, 0], [W, 0, 0], [0, 0, H]); face([0, D, 0], [0, 0, H], [W, 0, 0]);
  face([0, 0, 0], [0, 0, H], [0, D, 0]); face([W, 0, 0], [0, D, 0], [0, 0, H]);
  return stlBytes(v, t, "fine box");
}

test("holes: a sphere with four triangles missing (one hole, written by trimesh) is filled and comes in as one body of about the whole sphere's volume", async () => {
  const r = await importAny(createSession(kernel), "holey.stl", fixture("trimesh-holey-sphere.stl"));
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.match(r.message, /1 hole in the surface filled/);
  assert.equal(bodies(r.session).length, 1);
  assert.ok(Math.abs(volume(r.session) - 112124.0) / 112124.0 < 0.005, `${volume(r.session)} against trimesh's 112124`); // (trimesh: the whole mesh's volume)
});

test("holes: with Repair off the same file is refused as open, and a hole bigger than 64 edges stays and is said", async () => {
  const off = await importAny(createSession(kernel), "holey.stl", fixture("trimesh-holey-sphere.stl"), { ...IMPORT_DEFAULTS, repair: false });
  assert.ok(!off.ok);
  assert.match(off.error, /open \(holes in the surface\)/);
  const m = meshOf("trimesh-holey-sphere.stl");
  assert.equal(fillHoles(m, 3).filled, 0, "a loop of more than the largest allowed is left");
  assert.equal(fillHoles(m, 3).left, 1);
  assert.equal(fillHoles(m).filled, 1);
  assert.ok(shellsOf(fillHoles(m).mesh).ok, "closed and consistent after");
});

test("reduce: a sphere of 20,480 triangles (trimesh) comes in reduced to fit, within 1 % of its volume, with the reduction said; with Reduce off it is refused and told how", async () => {
  const r = await importAny(createSession(kernel), "ico.stl", fixture("trimesh-ico-20480.stl"), { ...IMPORT_DEFAULTS, as: "solid" }); // (on Auto a mesh this large is a mesh body, `dec_mesh_bodies`)
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.match(r.message, /reduced from 20,480 to \d[\d,]* triangles/);
  assert.ok(faces(r.session) <= 6000, `${faces(r.session)} faces`);
  assert.ok(Math.abs(volume(r.session) - 113036.17) / 113036.17 < 0.01, `${volume(r.session)} against trimesh's 113036`);
  const off = await importAny(createSession(kernel), "ico.stl", fixture("trimesh-ico-20480.stl"), { ...IMPORT_DEFAULTS, as: "solid", reduce: false });
  assert.ok(!off.ok);
  assert.match(off.error, /Reduce big meshes/);
});

test("reduce: a boxy part tessellated in 19,200 small triangles is reduced to a block: its volume is exact and its faces are six", async () => {
  const r = await importAny(createSession(kernel), "box.stl", fineBox(40));
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.ok(Math.abs(volume(r.session) - 8000) < 1e-3, `${volume(r.session)}`);
  assert.ok(faces(r.session) <= 12, `${faces(r.session)} faces`);
});

test("reduce: the reduced mesh stays closed and turned one way, at every target, and keeps a sphere's volume to a few percent down to 500 triangles", () => {
  const m = meshOf("trimesh-ico-20480.stl");
  const whole = meshVolume(m);
  for (const [target, within] of [[5000, 0.005], [1000, 0.01], [500, 0.02]] as const) {
    const d = decimate(m, target);
    assert.equal(d.triangles.length / 3, target);
    assert.ok(shellsOf(d).ok, `closed at ${target}`);
    assert.ok(Math.abs(meshVolume(d) - whole) / whole < within, `${target}: ${meshVolume(d)} against ${whole}`);
  }
  assert.equal(decimate(m, 100000), m, "a mesh already small enough is left as it is");
});

test("the import dialog offers Repair and Reduce for a mesh, and not for a drawing", () => {
  for (const f of ["a.stl", "a.3mf", "a.obj"]) assert.ok(importDialog(f, {}).fields.some((x) => x.id === "repair") && importDialog(f, {}).fields.some((x) => x.id === "reduce"), f);
  assert.ok(!importDialog("a.dxf", {}).fields.some((x) => x.id === "reduce"));
  assert.ok(!importDialog("a.step", {}).fields.some((x) => x.id === "repair"));
});

// (`in_3488`: the original of a reduced mesh is kept and written by a mesh export while the body is still the reduced copy)
test("reduce: the export has the original triangles until a step changes the body, and says when it does not", async () => {
  const src = fixture("trimesh-ico-20480.stl");
  const r = await importAny(createSession(kernel), "ball.stl", src, { ...IMPORT_DEFAULTS, as: "solid" });
  assert.ok(r.ok, r.ok ? "" : r.error);
  if (!r.ok) return;
  assert.match(r.message, /The original is kept/);
  const count = async (s: Session) => {
    const out = await exportFile(s, kernel, "stl");
    assert.ok(out.ok, out.ok ? "" : out.error);
    return out.ok ? { n: new DataView(out.bytes.buffer, out.bytes.byteOffset).getUint32(80, true), message: out.message, bytes: out.bytes } : null!;
  };
  const first = await count(r.session);
  assert.equal(first.n, 20480);
  assert.match(first.message, /with the original triangles of ball\.stl/);
  // the same points, to the figure the file holds
  const corners = (b: Uint8Array) => { const c = parseStl(b); assert.ok(c.ok); return c.ok ? [...new Set(Array.from({ length: c.value.length / 3 }, (_, i) => [0, 1, 2].map((k) => (Math.round(c.value[3 * i + k]! * 100) / 100 + 0)).join()))].sort() : []; };
  assert.deepEqual(corners(first.bytes), corners(src));

  const body = Object.values(scene(r.session).parts).find((p) => p.kind === "body")! as unknown as { id: string; ref: Ref };
  const reopened = openSession(kernel, saveText(r.session));
  assert.ok(reopened.ok);
  if (reopened.ok) assert.equal((await count(reopened.value)).n, 20480);

  const moved = run(r.session, { type: "addStep", step: { id: nextId(scene(r.session), "s"), type: "move", parts: [body.ref], params: { axis: 0, value: 30, body: body.id } } });
  assert.equal(moved.message, null);
  const after = await count(moved);
  assert.equal(after.n, 20480, "a moved body is still the copy");
  assert.ok(Math.abs(Math.min(...corners(after.bytes).map((c) => Number(c.split(",")[0]))) - Math.min(...corners(src).map((c) => Number(c.split(",")[0]))) - 30) < 0.02);

  // a post joined to it changes the body
  let cut = r.session;
  const sq = drawSquaredRectangle(scene(cut), worldRef("XY"), [1.3, 1.7, 0], [9, 8, 0], [1, 0, 0], [0, 1, 0]);
  cut = run(cut, sq.command);
  cut = run(cut, { type: "addStep", step: { id: nextId(scene(cut), "s"), type: "extrude", parts: sq.lines, params: { depth: 40, mode: "add" } } });
  assert.equal(cut.message, null);
  const changed = await count(cut);
  assert.notEqual(changed.n, 20480);
  assert.match(changed.message, /ball\.stl was changed after import: what the file has of it comes from the simplified mesh/);

  const step = await exportFile(r.session, kernel, "step");
  assert.ok(step.ok && /comes from the simplified mesh/.test(step.message));
});
