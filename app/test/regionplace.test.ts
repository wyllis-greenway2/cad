// The region a face's pull is previewed from (`regionGraph` in `interaction/frame.ts`, `dec_tool_region`; drawn only with `?preview=tool` in the address, `settings.preview.kernelOnly`) stands where the
// person sees the body (`in_2997`; open point iii of the bullet "Mended (`in_2992`)" in `docs/roadmap.md`). Before, the graph left out the rounds that end the list and everything among them
// (`roundsTail`): the turns, moves and scales made after a round, and the pulls already made before the rounds. So the region of a turned body was the region of the upright one (clipped by the turned
// face's plane), and the region of a body with an earlier pull was of the body without it. Now the region's pull is added as the step itself would be, the compiler puts it where it puts the step
// (`floatRounds`) and makes the stepped-over moves, turns and scales on the region, the turns about the points they keep (`heldPivots`). Among several bodies the region is of the one body alone, and a
// region the kernel refuses is no answer (it came back as the whole body).
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with this change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import type { KernelGraph } from "../src/interaction/engine.ts";
import { isAside } from "../src/compiler/graph.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { regionGraph, REGION_STEP } from "../src/interaction/frame.ts";

await kernel.init();

/** the mesh the page asks a region at (`useRegions` in `main.ts`) */
const REGION_MESH = { tolerance: 0.02, angular: 0.1, last: true as const };
/** mm a corner of a region's mesh may be off its place: the mesh is handed out in single precision, about 3e-5 at 300 mm; seen 0.0000 to four places. What is guarded against is 6 mm and more (an upright region clipped by a turned face: its corners from 6.1 to 31.5 mm behind the face's plane, and 11 to 48 mm short of the reach) */
const MESH_NOISE = 1e-3;
/** mm3 between a region's volume by its mesh and the volume the pull really adds: seen 0.004 to 0.03 of 150 000 to 720 000 (single precision). What is guarded against is 37 500 (another body handed back with the region) */
const MESH_VOLUME = 1;
/** mm a square corner stands outside a fillet of radius r at the most, along any one axis: r (|a| + |b| - hypot(a, b)) for the axis' parts a, b along the two walls' normals, greatest at a = b. The region is made on the body before its rounds, so its corner along a rounded edge may stand that far outside the box of the body really pulled (seen 1.12457 of a 5 mm fillet turned 25 degrees about X and 40 about Y: 5 (0.76604 + 0.27165 - 0.81278)) */
const cornerGap = (r: number): number => r * (Math.SQRT2 - 1);
/** the largest fillet among the commands */
const largestRound = (commands: Command[]): number => Math.max(0, ...commands.map(stepOf).filter((st) => st?.type === "edgeMod" && st.params.mode === "fillet").map((st) => Number(st!.params.value)));

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
type Params = Record<string, string | number>;
type StepCommand = Extract<Command, { type: "addStep" }>;
type Vec = readonly number[];
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
const dot = (a: Vec, b: Vec): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const stepOf = (c: Command): StepCommand["step"] | null => (c.type === "addStep" ? c.step : c.type === "batch" ? c.commands.map(stepOf).find((x) => !!x) ?? null : null);
/** A whole-body turn or scale about the middle of the body's box as it stands, which the page also keeps relative (`rx`); `given`: about that point only, as a step with no kept offset is. A move has no point. */
const placing = (file: File, commands: Command[], id: string, type: "rotate" | "move" | "scale", params: Params, given = false): Command => {
  if (type === "move") return { type: "addStep", step: { id, type, parts: ["b/body/o"], params: { ...params, follow: 1 } } } as unknown as Command;
  const k = openIn(file, commands).outcome.kernel!;
  const own = params.body ? k.bodies!.find((b) => b.id === params.body)! : k.bbox!;
  const at = [0, 1, 2].map((i) => (own.min[i]! + own.max[i]!) / 2);
  return { type: "addStep", step: { id, type, parts: ["b/body/o"], params: { ...params, px: at[0]!, py: at[1]!, pz: at[2]!, follow: 1, ...(given ? {} : { rx: 0, ry: 0, rz: 0 }) } } } as unknown as Command;
};
/** A fillet of the edge of that lasting name as the page records it on the model so far. */
const filletOf = (file: File, commands: Command[], id: string, name: string, value: number): Command => {
  const e = (openIn(file, commands).outcome.kernel!.edgeNames ?? []).find((x) => x.name === name) as unknown as { a: number[]; b: number[]; mid: number[] } | undefined;
  assert.ok(e, `the body has the edge ${name}`);
  const at = (v: number[]): string => v.map((x) => Math.round(x * PART_PLACES) / PART_PLACES).join(",");
  return { type: "addStep", step: { id, type: "edgeMod", parts: [`b/body/e@${at(e.a)}~${at(e.b)}~${at(e.mid)}`], params: { mode: "fillet", value, enames: name } } } as unknown as Command;
};
/** a place in the name of a part of the body is written to six places of a mm, as the page writes it */
const PART_PLACES = 1e6;
type Make = (commands: Command[]) => Command;
const built = (base: Command[], makes: Make[]): Command[] => makes.reduce((all, make) => [...all, make(all)], base);

type Op = { id: string; type: string; mode?: string; target?: string | null; region?: boolean; distance?: number; ref?: { moved?: boolean }; pivotFrom?: { op: string } };
type Asked = {
  /** the graph the page asks the kernel (`regionGraph`), its ops that are not sketches, and the region's own op */
  graph: KernelGraph; ops: Op[]; pull: Op;
  /** the pull as the page begins it on the face: the normal and the point the view clips the region by (`regionTool`) */
  normal: Vec; origin: Vec;
  /** the kernel's answer: the corners of the region's mesh, its box, its volume by the mesh */
  corners: number[][]; lo: number[]; hi: number[]; volume: number;
  /** the largest fillet on the body: the region has none of them */
  round: number;
  /** the model with the pull really made by `far`, the reach the region was asked at as it is after the scales stepped over */
  pulled: (far: number) => Session;
};
/** The region of the flat face of that lasting name on the model so far, asked the way the page asks it: the pull begun on the face (`startOp`), its graph (`regionGraph`), the kernel's mesh of the graph's last op. */
const regionOf = async (file: File, commands: Command[], name: string): Promise<Asked> => {
  const s = openIn(file, commands), sc = scene(s);
  const face = Object.values(sc.parts).find((p) => p.origin === "body" && p.kind === "plane" && p.stable === name);
  assert.ok(face, `the body has a flat face ${name}`);
  const begun = startOp(sc, [face.ref], "pushpull");
  assert.ok(begun.ok, "a pull of it can be begun");
  const op = begun.op;
  assert.ok(op.kind === "pushpull" && !op.edit && op.normal && op.origin, "a pull of the face by itself (not a change of the step that made it): the kind a region is asked for");
  const graph = regionGraph(sc, op, s.outcome.kernel!.mesh!);
  assert.ok(graph, "a graph to ask");
  const ops = graph.ops.filter((o) => o.type !== "sketch") as unknown as Op[];
  const pull = ops.find((o) => o.region)!;
  const m = await kernel.exportMesh(graph, REGION_MESH);
  assert.ok(m.ok, `the kernel makes the region: ${m.ok ? "" : m.error}`);
  const v = m.vertices, t = m.triangles;
  const corners = Array.from({ length: v.length / 3 }, (_, i) => [v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!]);
  const lo = [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]!))), hi = [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!)));
  let volume = 0;
  for (let i = 0; i + 2 < t.length; i += 3) { const [a, b, c] = [corners[t[i]!]!, corners[t[i + 1]!]!, corners[t[i + 2]!]!]; volume += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6; }
  const pulled = (far: number): Session => openIn(file, [...commands, opCommand(sc, { ...op, value: far, typed: "" }) as Command]);
  return { graph, ops, pull, normal: op.normal, origin: op.origin, corners, lo, hi, volume, round: largestRound(commands), pulled };
};
/** The region stands on the face the person sees: its corners run from the face's own plane (at the point the view clips by) to the reach along the face's normal, none behind the face, and it lies inside the box of the body really pulled that far. */
const standsOnFace = (r: Asked, far: number, what: string): Session => {
  const along = r.corners.map((c) => dot(c, r.normal) - dot(r.origin, r.normal));
  const [near, end] = [Math.min(...along), Math.max(...along)];
  assert.ok(Math.abs(near) < MESH_NOISE, `${what}: the region starts on the face's plane, ${near} mm from it (the upright region of a body turned 25 degrees: 6.1 mm behind it)`);
  assert.ok(Math.abs(end - far) < MESH_NOISE, `${what}: and ends at the reach, ${end} against ${far}`);
  const real = r.pulled(far);
  assert.deepEqual(real.outcome.errors, {}, `${what}: the pull itself is made`);
  const box = real.outcome.kernel!.bbox!;
  const out = MESH_NOISE + cornerGap(r.round);
  for (let a = 0; a < 3; a++) assert.ok(r.lo[a]! > box.min[a]! - out && r.hi[a]! < box.max[a]! + out, `${what}: inside the box of the body really pulled, but for its square corners where the body is rounded (${out} mm): ${r.lo} .. ${r.hi} in ${box.min} .. ${box.max}`);
  return real;
};
/** the graph's ops in their order: a move, a turn or a scale by its kind, any other by its type; those made beside the model (`heldPivots`) marked */
const kinds = (r: Asked): string[] => r.ops.map((o) => `${isAside(o.id) ? "beside:" : ""}${o.type === "transform" ? o.mode : o.type}`);
const after = (r: Asked): Op[] => r.ops.slice(r.ops.indexOf(r.pull) + 1);

// a block 60 by 40 and 20 high, one upright edge filleted by 5, turned 25 degrees about X, a side pulled out by 10 and the top by 6 (`in_2991`, row 1)
const post = read("modelling-tilted-top-post-in_2991.cad.json");
/** how many of the file's commands make the block and its fillet, before the turn; and with the turn and the side's pull */
const BLOCK_ROUNDED = 5, SIDE_PULLED = 7;
const block = (): Command[] => post.commands.slice(0, BLOCK_ROUNDED);
const TOP = "x_s_015:end", SIDE_BY_FILLET = "x_s_015:side:d/e_001.s2", FAR_SIDE = "x_s_015:side:d/e_001.s0";
const SECOND_EDGE = "x_s_015:side:d/e_001.s2|x_s_015:side:d/e_001.s3";
const TILT = { axis: 0, value: 25 }, SECOND_TILT = { axis: 1, value: 40 };
const REGION_OP = `x_${REGION_STEP}`;

test("a filleted block never turned: the region is asked on the body before the fillet, as it was, and nothing is made beside the model (`in_2997`)", async () => {
  const r = await regionOf(post, block(), SIDE_BY_FILLET);
  assert.deepEqual(kinds(r), ["extrude", "faceExtend"], "the block, then the region's pull: the fillet that ends the list is not in the graph");
  assert.equal(r.pull.id, REGION_OP);
  assert.equal(r.pull.ref?.moved, undefined, "no move or turn was stepped over");
  standsOnFace(r, r.pull.distance!, "never turned");
});

test("a filleted block turned: the region of its side stands on the turned side, turned about the point the body was turned about (`in_2997`)", async () => {
  const turned = built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT)]);
  const r = await regionOf(post, turned, SIDE_BY_FILLET);
  // (seen: box -30, 13.9, 9.389 to 30, 190.232, 105.799, the far corner that of the body really pulled; before: -30, 20, 0 to 30, 205.235, 20, the upright block's)
  assert.deepEqual(kinds(r), ["extrude", "beside:edgeMod", "beside:rotate", "faceExtend", "rotate"], "the fillet and the turn as they stood beside the model, the region's pull on the block, the turn on the region; no fillet on the region");
  assert.equal(r.pull.ref?.moved, true, "the face is found by its name: the place the step carries is of the turned body");
  assert.ok(after(r).every((o) => o.type === "transform"), "only moves and turns are made on the region");
  assert.ok(isAside(after(r)[0]!.pivotFrom!.op), "the turn takes its point from the body as it stood, not from the region's own box");
  const real = standsOnFace(r, r.pull.distance!, "turned");
  const added = real.outcome.kernel!.volume! - openIn(post, turned).outcome.kernel!.volume!;
  assert.ok(Math.abs(r.volume - added) < MESH_VOLUME, `the region is what the pull adds: ${r.volume} against ${added}`);
});

test("a turn about a point the step gives: nothing is made beside the model, and the region stands on the turned side (`in_2997`)", async () => {
  const r = await regionOf(post, built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT, true)]), SIDE_BY_FILLET);
  assert.deepEqual(kinds(r), ["extrude", "faceExtend", "rotate"]);
  standsOnFace(r, r.pull.distance!, "a given point");
});

test("two turns; a turn, a move and a scale; a round made after a turn: the region is carried through each in its order (`in_2997`)", async () => {
  const twice = await regionOf(post, built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => placing(post, all, "s_101", "rotate", SECOND_TILT)]), SIDE_BY_FILLET);
  assert.deepEqual(after(twice).map((o) => o.id), ["x_s_100", "x_s_101"], "both turns on the region, in their order");
  standsOnFace(twice, twice.pull.distance!, "two turns");
  // (the distance of the region's pull is taken on the body before the scale, `distanceBack`, and the scale made on the region brings it back to the reach)
  const SCALE = 1.5;
  const scaled = await regionOf(post, built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => placing(post, all, "s_101", "move", { axis: 1, value: 17 }), (all) => placing(post, all, "s_102", "scale", { axis: 0, value: SCALE })]), SIDE_BY_FILLET);
  assert.deepEqual(after(scaled).map((o) => o.mode), ["rotate", "move", "scale"]);
  standsOnFace(scaled, scaled.pull.distance! * SCALE, "a turn, a move and a scale");
  const between = await regionOf(post, built(block(), [(all) => placing(post, all, "s_100", "rotate", TILT), (all) => filletOf(post, all, "s_101", SECOND_EDGE, 5), (all) => placing(post, all, "s_102", "rotate", SECOND_TILT)]), FAR_SIDE);
  assert.deepEqual(after(between).map((o) => o.id), ["x_s_100", "x_s_102"], "the two turns on the region; the round made between them is made beside the model only");
  assert.equal(between.ops.filter((o) => isAside(o.id) && o.type === "edgeMod").length, 2, "both rounds beside the model");
  standsOnFace(between, between.pull.distance!, "round, turn, round, turn");
});

test("the saved file, its side already pulled before the fillet: the region of the top is of the body with that pull in it, turned (`in_2997`)", async () => {
  const pulledSide = post.commands.slice(0, SIDE_PULLED);
  assert.equal(stepOf(pulledSide[SIDE_PULLED - 1]!)?.type, "pushPull", "the file's side pull");
  const r = await regionOf(post, pulledSide, TOP);
  // (seen: box -30, -106.996, 10.611 to 40, 13.9, 209.035; before: -30, -20, 20 to 30, 20, 220.285: upright, and 60 long where the body is 70)
  assert.ok(r.ops.slice(0, r.ops.indexOf(r.pull)).some((o) => o.id === "x_s_017" && o.type === "faceExtend"), "the side's pull is made before the region's");
  const SIDE_PULL = 10, LONG = 60;
  assert.ok(Math.abs(r.hi[0]! - r.lo[0]! - (LONG + SIDE_PULL)) < MESH_NOISE, `the region is as long as the body with its side pulled: ${r.hi[0]! - r.lo[0]!}`);
  standsOnFace(r, r.pull.distance!, "the saved file's top");
});

// two posts side by side, the first with a filleted rim (`in_2977`)
const posts = read("two-posts-rounds-in_2977.cad.json");
const POST_START = "x_s_002:start", MINE = "x_s_002", OTHER = "x_s_004";
/** the radius of each post, and where the other post begins along X */
const POST_R = 20, OTHER_FROM = 80;

test("two bodies: the region is of the pulled body alone, and is turned or moved with that body only (`in_2997`)", async () => {
  // (before: the other post came back with the region, 425 055 mm3 against 387 372, and reached 30 mm behind the face)
  const own = await regionOf(posts, built(posts.commands, [(all) => placing(posts, all, "s_050", "rotate", { axis: 0, value: 20, body: MINE })]), POST_START);
  assert.deepEqual(after(own).map((o) => o.id), ["x_s_050"], "the body's own turn is made on the region");
  assert.ok(own.hi[0]! < OTHER_FROM - POST_R, `the other post is not in the region: it ends at x ${own.hi[0]}`);
  const real = standsOnFace(own, own.pull.distance!, "its own turn");
  assert.ok(real.outcome.kernel!.bbox!.max[0]! > OTHER_FROM, "(the body really pulled has the other post beside it)");
  const other = await regionOf(posts, built(posts.commands, [(all) => placing(posts, all, "s_050", "rotate", { axis: 0, value: 20, body: OTHER })]), POST_START);
  assert.deepEqual(after(other), [], "another body's turn did nothing to the face: it is not made on the region");
  standsOnFace(other, other.pull.distance!, "the other body's turn");
  const moved = await regionOf(posts, built(posts.commands, [(all) => placing(posts, all, "s_050", "move", { axis: 0, value: 13, body: OTHER }), (all) => placing(posts, all, "s_051", "move", { axis: 1, value: 9, body: MINE })]), POST_START);
  assert.deepEqual(after(moved).map((o) => o.id), ["x_s_051"], "its own move only");
  standsOnFace(moved, moved.pull.distance!, "two moves");
});

test("two bodies: the region of the second body is turned, moved or scaled with that body as the first body's is (`in_2997`, after review)", async () => {
  // (as first built the region came back named as the one body left is, by the first body's name, and the second body's own turn, move or scale made on it was refused: "that body is not there any more".
  // The region now says whose it is.)
  const OTHER_START = "x_s_004:start", SCALE = 1.5;
  const turned = await regionOf(posts, built(posts.commands, [(all) => placing(posts, all, "s_050", "rotate", { axis: 0, value: 20, body: OTHER })]), OTHER_START);
  assert.deepEqual(after(turned).map((o) => o.id), ["x_s_050"], "the second body's own turn is made on the region");
  assert.ok(turned.lo[0]! > OTHER_FROM - MESH_NOISE, `the first post is not in the region: it begins at x ${turned.lo[0]}`);
  standsOnFace(turned, turned.pull.distance!, "the second body's turn");
  const moved = await regionOf(posts, built(posts.commands, [(all) => placing(posts, all, "s_050", "move", { axis: 1, value: 9, body: OTHER })]), OTHER_START);
  assert.deepEqual(after(moved).map((o) => o.id), ["x_s_050"], "its own move");
  standsOnFace(moved, moved.pull.distance!, "the second body's move");
  const scaled = await regionOf(posts, built(posts.commands, [(all) => placing(posts, all, "s_050", "scale", { axis: 0, value: SCALE, body: OTHER })]), OTHER_START);
  assert.deepEqual(after(scaled).map((o) => o.mode), ["scale"], "its own scale");
  standsOnFace(scaled, scaled.pull.distance! * SCALE, "the second body's scale");
});

test("a region the kernel refuses is no answer; a file is still written from the last body that could be made (`in_2997`)", async () => {
  // the owner's cylinder with two fillets, turned twice, its wall pulled (`in_2977`): the flat end that last pull named has a fillet's ring beside it, which no pull of the face by itself carries on
  const wall = read("tilted-wall-rounds-in_2977.cad.json"), END = "x_s_022:1";
  const s = openIn(wall, wall.commands), sc = scene(s);
  const face = Object.values(sc.parts).find((p) => p.origin === "body" && p.kind === "plane" && p.stable === END);
  assert.ok(face, "the end is a face of the body");
  const begun = startOp(sc, [face.ref], "pushpull");
  assert.ok(begun.ok && !begun.op.edit, "a pull of it can be begun");
  const graph = regionGraph(sc, begun.op, s.outcome.kernel!.mesh!)!;
  const asked = await kernel.exportMesh(graph, REGION_MESH);
  assert.ok(!asked.ok, "no region");
  assert.match(asked.ok ? "" : asked.error, /cannot be moved by itself/, "with the kernel's reason (before: the whole body came back as the region, 464 928 mm3)");
  const { last: _last, ...forFile } = REGION_MESH;
  const file = await kernel.exportMesh(graph, forFile);
  assert.ok(file.ok && Math.abs(file.volume - s.outcome.kernel!.volume!) < MESH_VOLUME, "without `last` the answer is the body before the op that failed, as a file's is");
});
