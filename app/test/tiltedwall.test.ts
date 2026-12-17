// A pull of a round wall about a tilted axis keeps the wall's lasting name, is found by it, and takes the rounds with it as an upright wall's pull does (`in_2976`, `in_2977`, `dec_stable_reference_mechanism`,
// `dec_rounds_belong_to_edges`). The owner's file: a cylinder with two fillets, pulled several times (each pull made before the fillets, which were made again on it), then turned twice, then its wall pulled
// once more: that last pull had no name (a tilted wall kept its place only), stood after the fillets and the turns, and added a plain ring to the rounded body, the old rounds left inside it.
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import { buildGraph, carriedBack, distanceBack, isAside } from "../src/compiler/graph.ts";
import { troubles } from "../src/compiler/compile.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";

await kernel.init();

/** mm3 between two ways of building one body (a pulled wall with its rounds made again, and the same model with the wall at that size from the start or pulled before the turns): seen 1e-10 of 549 936 and 3e-11 of 33 813. What is guarded against is 48 mm3 (the hole) to 85 008 mm3 (the owner's file). */
const BUILD_NOISE = 1e-3;
/** mm a point of a wall's axis may differ by between two builds (the kernel hands a wall's axis out rounded to four places, its direction to six: a point of the axis 100 mm from the one it is measured from is then 1e-4 off). What is guarded against is 0.9 mm, the owner's wall after a pull that moved the point the turns are about. */
const PLACE_NOISE = 2e-3;
/** mm a radius may differ by from the one asked for (handed out rounded to four places) */
const RADIUS_NOISE = 1e-3;
/** mm3 a saved file's volume may differ by from the one it had before this change (seen: the same to the last digit) */
const SAME_FILE = 1e-6;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as File;
const openIn = (file: File, commands: Command[]): Session => (openSession(kernel, JSON.stringify({ ...file, commands, cursor: commands.length })) as unknown as { value: Session }).value;
type Face = { type?: string; surface?: string; radius?: number; axis?: number; center?: number[]; axisOf?: { axis: number; center: number[]; dir?: number[]; convex: boolean } };
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];
const faces = (s: Session): Face[] => (s.outcome.kernel!.faces ?? []) as unknown as Face[];
/** The round walls of a body as axis lines: the radius, and the point of the axis nearest the model's origin (the same for any point the kernel names on the axis, and for either way the axis is said to run). */
const walls = (s: Session): { r: number; foot: number[] }[] => faces(s).filter((f) => f.type === "cyl" || f.surface === "CYLINDRE").map((f) => {
  const d = f.axisOf?.dir ?? [0, 1, 2].map((i) => (i === (f.axisOf?.axis ?? f.axis) ? 1 : 0)), c = (f.axisOf?.center ?? f.center)!;
  const t = c[0]! * d[0]! + c[1]! * d[1]! + c[2]! * d[2]!;
  return { r: f.radius!, foot: c.map((v, i) => v - t * d[i]!) };
});
const wallOf = (s: Session, r: number): { r: number; foot: number[] } => { const w = walls(s).filter((x) => Math.abs(x.r - r) < RADIUS_NOISE); assert.equal(w.length, 1, `one wall of radius ${r}: ${JSON.stringify(walls(s))}`); return w[0]!; };
const apart = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
/** the ops of the model's graph that are not sketches, as `<id>:<type>` */
const order = (s: Session): string[] => buildGraph(scene(s)).graph.ops.filter((o) => o.type !== "sketch").map((o) => `${o.id}:${o.type}`);
const pullStep = (id: string, params: Record<string, string | number>): Command => ({ type: "addStep", step: { id, type: "pushPull", parts: [], params } }) as unknown as Command;

// ---- the owner's file ----
const owner = read("tilted-wall-rounds-in_2977.cad.json");
const WALL = "x_s_002:side:d/e_001.k"; // (the cylinder's wall: the side of the extrusion made by its circle)
const SMALL = 9.896, PULL = 34.24, BIG = SMALL + PULL; // (the wall before the last pull, the pull as the file has it, the wall after)
const ROUNDS = ["x_s_011:edgeMod", "x_s_012:edgeMod"], TURNS = ["x_s_020:transform", "x_s_021:transform"];
const last = owner.commands.at(-1) as Extract<Command, { type: "addStep" }>;
const beforePull = (): Command[] => owner.commands.slice(0, -1);
/** the file's last step with the wall's name beside the numbers it has: what the page records now */
const named = (): Command => ({ ...last, step: { ...last.step, params: { ...last.step.params, fname: WALL } } });
/** the same pull made while the body stood upright, before the two turns (its numbers are the upright wall's, as the page recorded them there) */
const uprightPull = (): Command => pullStep("s_022", { depth: PULL, cax: 2, ccx: 46.81, ccy: 85.092, ccz: 73.596, cr: SMALL, clo: 73.596, chi: 148.904, cconvex: 1, fname: WALL, extend: 1, early: 1 });
const isTurn = (c: Command): boolean => c.type === "addStep" && c.step.type === "rotate";

test("the page gives a tilted round wall its lasting name, and a pull of it keeps the name beside its place (`in_2977`)", () => {
  const s = openIn(owner, beforePull()), sc = scene(s);
  const wall = Object.values(sc.parts).find((p) => p.origin === "body" && p.kind === "plane" && p.rounded === "CYLINDRE");
  assert.ok(wall && wall.kind === "plane", "the turned cylinder's wall is a part");
  assert.equal(wall.stable, WALL, "it carries the name the upright wall had");
  const begun = startOp(sc, [wall.ref], "pushpull");
  assert.ok(begun.ok, "a pull of it can be begun");
  const made = opCommand(sc, { ...begun.op, value: PULL, typed: "" }) as Extract<Command, { type: "addStep" }>;
  assert.equal(made.step.params.fname, WALL, "the step keeps the name");
  for (const k of ["cax", "cdx", "cdy", "cdz", "ccx", "ccy", "ccz", "cr", "clo", "chi"]) assert.notEqual(made.step.params[k], undefined, `and the wall's place as before (${k}): the fallback for a wall with no name`);
  assert.equal(made.step.params.early, 1, "marked as made before the rounds");
});

test("the owner's file as it was saved, its last pull with no name, is made as it was (`in_2977`)", () => {
  const s = openIn(owner, owner.commands);
  assert.deepEqual(s.outcome.errors, {}, "made");
  assert.equal(order(s).at(-1), "x_s_022:cylRadius", "the pull stands where it was recorded, after the rounds and the turns");
  assert.ok(Math.abs(vol(s) - 464928.010555062) < SAME_FILE, `the volume it had: ${vol(s)}`);
  assert.ok(faces(s).filter((f) => f.surface === "SPHERE").length === 2, "with the old rounds in it");
});

test("the owner's pull by name: made before the rounds, the rounds on it, the turns after, and the body where it stood (`in_2977`)", () => {
  const was = openIn(owner, beforePull()), now = openIn(owner, [...beforePull(), named()]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
  assert.equal(now.outcome.notes?.["s_022"], undefined, "nothing is said of the pull: the wall ended on flat faces when it was pulled");
  const ops = order(now).filter((o) => !o.includes("~"));
  assert.deepEqual(ops.slice(-5), ["x_s_022:cylRadius", ...ROUNDS, ...TURNS], `the order: ${ops.join(" ")}`);
  assert.equal(faces(now).filter((f) => f.surface === "SPHERE" && Math.abs((f.radius ?? 0) - SMALL) < RADIUS_NOISE).length, 0, "no ball of the old wall's size is left in the body");
  assert.equal(faces(now).filter((f) => f.surface === "TORUS").length, 2, "the two fillets are made again where the wall now is, as rounds of a rim");
  // the same body as the pull made before the turns
  const first = openIn(owner, [...owner.commands.slice(0, 25), uprightPull(), ...owner.commands.slice(25, 27)]);
  assert.deepEqual(first.outcome.errors, {}, "the model with the pull before the turns is made");
  assert.ok(Math.abs(vol(now) - vol(first)) < BUILD_NOISE, `${vol(now)} against ${vol(first)} (the plain ring on the rounded body was 464928.01)`);
  // and it stands where the person pulled it: the wall's axis is the line it was
  assert.ok(apart(wallOf(now, BIG).foot, wallOf(was, SMALL).foot) < PLACE_NOISE, `the wall's axis did not move: ${JSON.stringify(wallOf(now, BIG))} against ${JSON.stringify(wallOf(was, SMALL))}`);
});

test("turns that are stepped over keep the point they were about: only then are the rounds and turns made a second time, beside the model (`in_2977`)", () => {
  // (the owner's turns are about the middle of the body's box: with the pull made before them that middle is another, and the body made that way stands 0.9 mm off)
  const now = openIn(owner, [...beforePull(), named()]);
  const aside = order(now).filter((o) => o.includes("~"));
  assert.deepEqual(aside, ["x_s_011~was~s_022:edgeMod", "x_s_012~was~s_022:edgeMod", "x_s_020~was~s_022:transform", "x_s_021~was~s_022:transform"], "the rounds and turns as they stood without the pull, under the pull's own step");
  const first = openIn(owner, [...owner.commands.slice(0, 25), uprightPull(), ...owner.commands.slice(25, 27)]);
  assert.ok(apart(wallOf(first, BIG).foot, wallOf(now, BIG).foot) > 0.5, "(what is guarded against: the model with the pull before the turns stands elsewhere)");
  // turns about a point the step gives: nothing is made twice
  const given = beforePull().map((c) => (isTurn(c) && c.type === "addStep" ? ({ ...c, step: { ...c.step, params: { axis: c.step.params.axis!, value: c.step.params.value!, px: c.step.params.px!, py: c.step.params.py!, pz: c.step.params.pz! } } } as Command) : c));
  const fixed = openIn(owner, [...given, named()]);
  assert.deepEqual(fixed.outcome.errors, {}, "made");
  assert.deepEqual(order(fixed).filter((o) => o.includes("~")), [], "no op beside the model");
  assert.deepEqual(order(fixed).slice(-5), ["x_s_022:cylRadius", ...ROUNDS, ...TURNS], "the same order");
  assert.ok(Math.abs(vol(fixed) - vol(now)) < BUILD_NOISE, `${vol(fixed)} against ${vol(now)}`);
});

test("a tilted wall with no rounds: the pull by name is made where it stands, and is the cylinder at the new radius (`in_2977`)", () => {
  const says = (c: Command, id: string): boolean => JSON.stringify(c).includes(`"${id}"`);
  const plain = owner.commands.filter((c) => !says(c, "s_011") && !says(c, "s_012"));
  const s = openIn(owner, [...plain.slice(0, -1), named()]);
  assert.deepEqual(s.outcome.errors, {}, "made");
  assert.equal(order(s).at(-1), "x_s_022:cylRadius", "nothing to go in front of: the pull is the last op");
  assert.equal(s.outcome.notes?.["s_022"], undefined, "nothing is said");
  // (the cylinder: the circle's radius after the pulls, 9.896008, and the height the extrusion and the two pulls of its top give, 72.2 + 15.7 + 7.2)
  const want = Math.PI * (9.896008 + PULL) ** 2 * (72.2 + 15.7 + 7.2);
  assert.ok(Math.abs(vol(s) - want) < BUILD_NOISE, `${vol(s)} against ${want}`);
  assert.equal(faces(s).length, 3, "two flat ends and the wall, no sliver of the old wall (found by its numbers, rounded, the same pull leaves seven faces)");
});

test("a pull of a tilted wall after a scale: found by name at its new size, the distance taken on the scaled body (`in_2977`)", () => {
  const scale = { type: "addStep", step: { id: "s_030", type: "scale", parts: ["b/body/o"], params: { axis: 0, value: 1.5, follow: 1, rx: 0, ry: 0, rz: 0 } } } as unknown as Command;
  const was = openIn(owner, [...beforePull(), scale]);
  // (the numbers of the step are the unscaled wall's, on purpose: only the name can find the wall)
  const now = openIn(owner, [...beforePull(), scale, pullStep("s_031", { ...last.step.params, depth: 10, fname: WALL })]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(order(now).filter((o) => !o.includes("~")).slice(-6), ["x_s_031:cylRadius", ...ROUNDS, ...TURNS, "x_s_030:transform"], "made before the rounds, the turns and the scale");
  const grown = wallOf(now, SMALL * 1.5 + 10);
  assert.ok(apart(grown.foot, wallOf(was, SMALL * 1.5).foot) < PLACE_NOISE, "the wall is 10 mm further out on the scaled body, on the axis it had");
});

test("a pull by name whose wall the body has lost, made before the turns: an error, never another wall (`in_2977`)", () => {
  const s = openIn(owner, [...beforePull(), pullStep("s_022", { ...last.step.params, fname: "x_s_099:side:d/e_099.k" })]);
  assert.match(s.outcome.errors["s_022"] ?? "", /round face not found \(x_s_099:side:d\/e_099\.k is not a face of the body any more\)/);
});

test("the upright pulls of the owner's file, and the file of `in_2942`, are made as they were (`in_2977`)", () => {
  const upright = openIn(owner, owner.commands.slice(0, 25));
  assert.deepEqual(upright.outcome.errors, {}, "made");
  assert.ok(Math.abs(vol(upright) - 27228.6605974395) < SAME_FILE, `the owner's file before the turns: ${vol(upright)}`);
  const pipe = read("wall-pull-pipe-in_2942.cad.json");
  const s = openIn(pipe, pipe.commands);
  assert.ok(Math.abs(vol(s) - 22496.922910777746) < SAME_FILE, `the file of in_2942: ${vol(s)}`);
});

// ---- a tilted hole and a tilted post: a cylinder of radius 20 and height 30 with a hole of radius 8 through it, the hole's top rim filleted by 3, the outer bottom rim by 4, turned twice ----
const drilled = read("tilted-hole-rounds-in_2977.cad.json");
const TILT = { cax: 2, cdx: 0.382801, cdy: 0.464375, cdz: -0.798636, extend: 1, early: 1 };
/** the two walls as the page records them on the turned body (read in a scratch replay through `startOp` and `opCommand`) */
const HOLE = { ...TILT, ccx: 15.4509, ccy: 27.5841, ccz: 3.0197, cr: 8, clo: -10.68862941624737, chi: 16.311385474050045, cconvex: 0, fname: "x_s_004:side:d/e_003.k" };
const POST = { ...TILT, ccx: 15.4506, ccy: 27.5836, ccz: 3.0205, cr: 20, clo: -13.688638236734391, chi: 12.311393182391404, cconvex: 1, fname: "x_s_002:side:d/e_001.k#1" };
/** the model with one of its two circles drawn at another radius from the start */
const redrawn = (circle: string, radius: number): Command[] => {
  const commands = JSON.parse(JSON.stringify(drilled.commands)) as { commands?: { part?: { ref?: string; kind?: string; radius?: number } }[] }[];
  let found = 0;
  for (const c of commands) for (const inner of c.commands ?? []) if (inner.part?.ref === circle && inner.part.kind === "circle") { inner.part.radius = radius; found++; }
  assert.equal(found, 1, `the fixture has the circle ${circle} once`);
  return commands as unknown as Command[];
};
const HOLE_ORDER = ["x_s_005:edgeMod", "x_s_006:edgeMod", "x_s_007:transform", "x_s_008:transform"];

test("a tilted hole pulled in: the hole cut smaller in the first place, its rim's fillet made again on it (`in_2977`)", () => {
  const was = openIn(drilled, drilled.commands), now = openIn(drilled, [...drilled.commands, pullStep("s_009", { depth: 2, ...HOLE })]), same = openIn(drilled, redrawn("d/e_003.k", 6));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
  assert.equal(now.outcome.notes?.["s_009"], undefined, "nothing is said");
  assert.deepEqual(order(now).filter((o) => !o.includes("~")).slice(-5), ["x_s_009:cylRadius", ...HOLE_ORDER], "the pull before the rounds and the turns");
  assert.ok(Math.abs(vol(now) - vol(same)) < BUILD_NOISE, `${vol(now)} against ${vol(same)} (the pull by its place, after the rounds, gives 33764.64)`);
  assert.ok(apart(wallOf(now, 6).foot, wallOf(was, 8).foot) < PLACE_NOISE, "the hole is on the axis it had");
  const [a, b] = [box(now), box(same)];
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(a[i]! - b[i]!) < PLACE_NOISE, `the same box: ${a} against ${b}`);
});

test("a tilted post pulled out, which makes the body's box larger: the post drawn larger in the first place, standing where it stood (`in_2977`)", () => {
  const was = openIn(drilled, drilled.commands), now = openIn(drilled, [...drilled.commands, pullStep("s_009", { depth: 5, ...POST })]), same = openIn(drilled, redrawn("d/e_001.k", 25));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
  assert.ok(Math.abs(vol(now) - vol(same)) < BUILD_NOISE, `${vol(now)} against ${vol(same)}`);
  assert.ok(apart(wallOf(now, 25).foot, wallOf(was, 20).foot) < PLACE_NOISE, "the post is on the axis it had");
  assert.ok(apart(wallOf(now, 8).foot, wallOf(was, 8).foot) < PLACE_NOISE, "and so is the hole in it");
});

test("a tilted hole pulled twice: the second pull goes in front of the rounds and the turns too (`in_2977`)", () => {
  const now = openIn(drilled, [...drilled.commands, pullStep("s_009", { depth: 2, ...HOLE }), pullStep("s_010", { depth: 1, ...HOLE, cr: 6 })]), same = openIn(drilled, redrawn("d/e_003.k", 5));
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(order(now).filter((o) => !o.includes("~")).slice(-6), ["x_s_009:cylRadius", "x_s_010:cylRadius", ...HOLE_ORDER], "both before the rounds");
  assert.equal(order(now).filter((o) => o.includes("~")).length, 4, "the rounds and turns as they stood are made beside the model once, not once for each pull");
  assert.ok(Math.abs(vol(now) - vol(same)) < BUILD_NOISE, `${vol(now)} against ${vol(same)}`);
});

test("a tilted hole moved sideways by name: it goes where the step says on the turned body, and its rim's fillet with it (`in_2977`)", () => {
  // (3 mm along x, less the part along the hole's axis: as the Mover records it)
  const by = [2.5603901831969997, -0.533289643125, 0.9171559783080001];
  const was = openIn(drilled, drilled.commands), now = openIn(drilled, [...drilled.commands, pullStep("s_009", { depth: 0, cmove: 1, mx: by[0]!, my: by[1]!, mz: by[2]!, ...HOLE })]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(now.outcome.skipped ?? {}, {}, "no round left out");
  assert.deepEqual(order(now).filter((o) => !o.includes("~")).slice(-5), ["x_s_009:cylMove", ...HOLE_ORDER], "the move before the rounds and the turns");
  assert.ok(Math.abs(vol(now) - vol(was)) < BUILD_NOISE, `the same volume: ${vol(now)} against ${vol(was)}`);
  const [a, b] = [wallOf(was, 8).foot, wallOf(now, 8).foot];
  assert.ok(apart(b, [a[0]! + by[0]!, a[1]! + by[1]!, a[2]! + by[2]!]) < PLACE_NOISE, `the hole's axis moved by the step's own numbers: ${b} from ${a}`);
  assert.ok(apart(wallOf(now, 20).foot, wallOf(was, 20).foot) < PLACE_NOISE, "the outer wall did not move");
});

test("a tilted hole pulled by a step with no name (a file from before) is made where it stands, as it was (`in_2977`)", () => {
  const { fname: _name, ...unnamed } = HOLE;
  const s = openIn(drilled, [...drilled.commands, pullStep("s_009", { depth: 2, ...unnamed })]);
  assert.deepEqual(s.outcome.errors, {}, "made");
  assert.equal(order(s).at(-1), "x_s_009:cylRadius", "after the rounds and the turns");
  assert.ok(Math.abs(vol(s) - 33764.636237307444) < SAME_FILE, `the volume it had before this change: ${vol(s)}`);
});

// ---- what is carried back over the moves, turns and scales that are stepped over ----
test("a direction carried back over turns and a scale: each undone, the last first; a distance only by the scale (`in_2977`)", () => {
  const near = (a: number[], b: number[]): void => assert.ok(apart(a, b) < 1e-12, `${a} against ${b}`);
  const turnZ = { type: "transform", mode: "rotate", axis: 2, value: 90 }, turnX = { type: "transform", mode: "rotate", axis: 0, value: 90 };
  near(carriedBack([0, 1, 0], [turnZ]), [1, 0, 0]); // (x turned a quarter about z is y: y is what x became)
  near(carriedBack([0, 0, 1], [turnZ, turnX]), [1, 0, 0]); // (x, a quarter about z: y; then a quarter about x: z)
  near(carriedBack([1, 2, 3], [{ type: "transform", mode: "move", axis: 0, value: 50 }]), [1, 2, 3]); // (a move changes no direction)
  near(carriedBack([0, 3, 0], [turnZ, { type: "transform", mode: "scale", axis: 0, value: 1.5 }]), [2, 0, 0]);
  near(carriedBack([0, 0, 2], [{ type: "transform", mode: "rotate", axis: 0, value: 120, dir: [1, 1, 1] }]), [0, 2, 0]); // (a third of a turn about the diagonal takes x to y, y to z, z to x)
  assert.equal(distanceBack(3, [turnZ, { type: "transform", mode: "scale", axis: 0, value: 1.5 }]), 2);
  assert.equal(distanceBack(3, [turnZ]), 3);
});

// ---- after review (`in_2977`): what a reviewer found in the first mend; each case was replayed through the kernel when this was written, before and after its mend ----
const turnStep = (id: string, params: Record<string, string | number>): Command => ({ type: "addStep", step: { id, type: "rotate", parts: ["b/body/o"], params } }) as unknown as Command;
const scaleStep = (id: string, params: Record<string, string | number>): Command => ({ type: "addStep", step: { id, type: "scale", parts: ["b/body/o"], params } }) as unknown as Command;

test("a turn between two pulls of a tilted wall: the second pull's rounds and turns beside the model are its own, and the body stays where it stood (`in_2977`, after review)", () => {
  // (the ops made beside the model had the op's id alone: the second pull's set took the first's place in the kernel, the first turn was about the middle of a body with the first pull in it, and the whole
  // body jumped 0.8 mm when the second pull was made)
  const third = turnStep("s_090", { axis: 0, value: 25, follow: 1, rx: 0, ry: 0, rz: 0 });
  const was = openIn(owner, [...beforePull(), named(), third]);
  // the second pull as the page records it on the body turned a third time (read in a scratch replay through `startOp` and `opCommand`)
  const second = pullStep("s_091", { depth: 3, cax: 1, cdx: -0.382801, cdy: -0.758385, cdz: 0.527556, ccx: 65.0122, ccy: 121.5228, ccz: 86.667, cr: BIG, clo: -51.62612180049895, chi: 9.491717425441749, cconvex: 1, fname: WALL, extend: 1, early: 1 });
  const now = openIn(owner, [...beforePull(), named(), third, second]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  const ids = buildGraph(scene(now)).graph.ops.map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length, "no two ops of the graph have one id");
  assert.deepEqual(order(now).filter((o) => isAside(o.split(":")[0]!)), [
    "x_s_011~was~s_022:edgeMod", "x_s_012~was~s_022:edgeMod", "x_s_020~was~s_022:transform", "x_s_021~was~s_022:transform",
    "x_s_011~was~s_091:edgeMod", "x_s_012~was~s_091:edgeMod", "x_s_020~was~s_091:transform", "x_s_021~was~s_091:transform", "x_s_090~was~s_091:transform",
  ], "a set for each pull that needs one");
  assert.deepEqual(order(now).filter((o) => !isAside(o.split(":")[0]!)).slice(-7), ["x_s_022:cylRadius", "x_s_091:cylRadius", ...ROUNDS, ...TURNS, "x_s_090:transform"], "both pulls before the rounds and the three turns");
  assert.ok(apart(wallOf(now, BIG + 3).foot, wallOf(was, BIG).foot) < PLACE_NOISE, `the wall's axis did not move with the second pull: ${JSON.stringify(wallOf(now, BIG + 3))} against ${JSON.stringify(wallOf(was, BIG))} (it was 0.8 mm off)`);
});

// ---- two bodies: two posts of radius 20 and height 30, the first (`x_s_002`, at 10,20) with its top rim filleted by 3, the second (`x_s_004`, at 100,20) plain ----
const posts = read("two-posts-rounds-in_2977.cad.json");
const POST_A = { cax: 2, ccx: 10, ccy: 20, ccz: 0, cr: 20, clo: 0, chi: 27, cconvex: 1, fname: "x_s_002:side:d/e_001.k", fbody: "x_s_002", extend: 1, early: 1 };

test("a scale of another body does not change the pull: the pull of this body's wall is by the distance it says (`in_2977`, after review)", () => {
  // (the other body's scale by 2 was stepped over and the pull's 4 mm made 2)
  const now = openIn(posts, [...posts.commands, scaleStep("s_050", { value: 2, body: "x_s_004" }), pullStep("s_051", { depth: 4, ...POST_A })]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  // (brought up to date, `in_2997`: the pull is now put in front of the round and of the other body's scale, which stays as it stood, with its distance as it is; until then it stood where it was made,
  // after the scale, on the rounded body: question 2 of `in_2977`. `steporder.test.ts` has the rest.)
  assert.deepEqual(order(now).filter((o) => !isAside(o.split(":")[0]!)).slice(-3), ["x_s_051:cylRadius", "x_s_005:edgeMod", "x_s_050:transform"], "the pull before the round and the other body's scale");
  assert.equal((buildGraph(scene(now)).graph.ops.find((o) => o.id === "x_s_051") as unknown as { delta: number }).delta, 4, "the distance is not divided by the other body's scale");
  assert.equal(wallOf(now, 24).r > 0, true, "the wall is 4 mm further out");
  assert.equal(walls(now).filter((w) => Math.abs(w.r - 22) < RADIUS_NOISE).length, 0, "(what is guarded against: 2 mm)");
});

test("a scale of the wall's own body alone is stepped over, the distance taken on the scaled body (`in_2977`, after review)", () => {
  const now = openIn(posts, [...posts.commands, scaleStep("s_050", { value: 2, body: "x_s_002" }), pullStep("s_051", { depth: 4, ...POST_A, ccz: -15, cr: 40, clo: -15, chi: 39 })]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.deepEqual(order(now).filter((o) => !isAside(o.split(":")[0]!)).slice(-3), ["x_s_051:cylRadius", "x_s_005:edgeMod", "x_s_050:transform"], "the pull before the round and the scale");
  assert.ok(apart(wallOf(now, 44).foot, [10, 20, 0]) < PLACE_NOISE, "the wall is 4 mm further out on the scaled body, on its axis");
  assert.ok(apart(wallOf(now, 20).foot, [100, 20, 0]) < PLACE_NOISE, "the other body is as it was");
});

test("two bodies turned so that each stands where the other stood: the pull by name is made on the body that has the wall (`in_2977`, after review)", () => {
  // (the pull is made before the turn, where the centre it carries is in the other body's place: the kernel looked for the wall on that body and the step failed)
  const now = openIn(posts, [...posts.commands, turnStep("s_050", { axis: 2, value: 180 }), pullStep("s_051", { depth: 4, ...POST_A, ccx: 100 })]);
  assert.deepEqual(now.outcome.errors, {}, "made");
  assert.ok(apart(wallOf(now, 24).foot, [100, 20, 0]) < PLACE_NOISE, "the filleted post, which stands at 100,20 after the turn, is 4 mm wider");
  assert.ok(apart(wallOf(now, 20).foot, [10, 20, 0]) < PLACE_NOISE, "the other post is as it was");
  assert.equal(faces(now).filter((f) => f.surface === "TORUS").length, 1, "the fillet is on it still");
});

test("a pull whose wall's name is gone, with turns about points the steps give: the pull alone is in error and the body is the model without it, rounded and turned (`in_2977`, after review)", () => {
  // (with no ops beside the model the rounds and the turns failed after the pull, and the body shown was the one before the rounds, upright)
  const given = beforePull().map((c) => (isTurn(c) && c.type === "addStep" ? ({ ...c, step: { ...c.step, params: { axis: c.step.params.axis!, value: c.step.params.value!, px: c.step.params.px!, py: c.step.params.py!, pz: c.step.params.pz! } } } as Command) : c));
  const was = openIn(owner, given);
  const lost = (id: string): Command => pullStep(id, { ...last.step.params, fname: "x_s_099:side:d/e_099.k" });
  for (const pulls of [[lost("s_022")], [lost("s_022"), lost("s_023")]]) {
    const now = openIn(owner, [...given, ...pulls]);
    assert.deepEqual(Object.keys(now.outcome.errors).sort(), pulls.map((c) => (c as Extract<Command, { type: "addStep" }>).step.id), "only the pulls are in error");
    assert.ok(Math.abs(vol(now) - vol(was)) < BUILD_NOISE, `${vol(now)} against ${vol(was)}`);
    assert.ok(apart(wallOf(now, SMALL).foot, wallOf(was, SMALL).foot) < PLACE_NOISE, "where it stood");
  }
  // the same with the owner's own turns (about the middle of the body)
  const own = openIn(owner, [...beforePull(), lost("s_022")]);
  assert.deepEqual(Object.keys(own.outcome.errors), ["s_022"], "only the pull is in error");
  assert.ok(Math.abs(vol(own) - vol(openIn(owner, beforePull()))) < BUILD_NOISE, "the model without the pull");
});

test("what is made beside the model is no trouble of the model's: a round left out there is counted once, where the model leaves it out (`in_2977`, after review)", () => {
  const ops = [{ id: "x_s_011~was~s_022", ms: 0, skipped: "left out" }, { id: "x_s_022", ms: 0 }, { id: "x_s_011", ms: 0, skipped: "left out" }, { id: "x_s_012~was~s_022", ms: 0, error: "failed" }];
  assert.equal(troubles({ ops } as unknown as Parameters<typeof troubles>[0]), 1);
  assert.equal(isAside("x_s_011"), false);
});
