// Picking bodies and the drawings under the pointer in a real page (`docs/rebuild/sketching_requirements.md`: K33 K41 K47 K48 K49 K50 K55 K57 K62 K64 K69 K72 K75 K77 K80). Each test opens its own page; the scenes are those of `dev/autohandles-browser.ts`, `multibody-browser.ts`, `behind-browser.ts`, `otherplane-browser.ts` and `armface-browser.ts`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, pixels, type Session, type Page } from "./harness.ts";

let session: Session;
before(async () => { session = await start(); });
after(async () => { await session.stop(); });

type Step = { id: string; kind: string; params: Record<string, unknown>; inputs: string[] };
const poly = (id: string, pts: number[][]): Step => ({ id, kind: "sketchPolygon", params: { points: pts }, inputs: [] });
const extrude = (id: string, from: string, d: number): Step => ({ id, kind: "extrude", params: { d }, inputs: [from] });
/** a box 40 x 20 x 20: x -20..20, y -10..10, z 0..20 (its top face is at z = 20) */
const BOX: Step[] = [poly("s1", [[-20, -10], [20, -10], [20, 10], [-20, 10]]), extrude("e1", "s1", 20)];

const settle = (page: Page, ms = 700) => page.waitForTimeout(ms);
/** a recipe made in the page and built */
async function build(page: Page, steps: Step[]) {
  await page.evaluate((s: Step[]) => { (window as any).__studio.change(s); return 1; }, steps);
  await page.evaluate(() => (window as any).__studio.settled());
  await settle(page, 700);
}
const p3 = (page: Page, p: number[]) => page.evaluate((q: number[]) => (window as any).__proj3(q) as [number, number], p);
const sel = (page: Page) => page.evaluate(() => (window as any).__selection.get() as any);
const state = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    return { b: w.__bodies.debug() as any, pull: w.__ext.debug().pull as any, mv: w.__bmove.debug() as any, steps: w.__studio.state().steps.length as number };
  });
const NOTHING: [number, number] = [1000, 600];
const click = (page: Page, [x, y]: [number, number], o: object = {}) => page.mouse.click(x, y, o);

test("[K33] a double click picks the whole body with the orb in its middle; an orb not taken makes no step; taken and let go it makes one", async () => {
  const { page, errors, close } = await session.open("");
  await build(page, BOX);
  const g = await p3(page, [12, 4, 20]);
  await click(page, g); await settle(page, 400);
  await click(page, g, { clickCount: 2 }); await settle(page);
  let s = await state(page);
  assert.equal(s.b.sel.whole.length, 1);
  assert.equal(s.b.sel.faces.length, 0);
  assert.ok(s.mv && Math.abs(s.mv.now.origin[2] - 10) < 1e-6, `the orb is in the middle of the body: ${JSON.stringify(s.mv?.now.origin)}`);
  const steps0 = s.steps;
  await click(page, NOTHING); await settle(page, 400);
  s = await state(page);
  assert.ok(s.mv === null && s.b.sel === null && s.steps === steps0, "a click on nothing puts the orb away and makes no step");
  await click(page, g); await settle(page, 400);
  await click(page, g, { clickCount: 2 }); await settle(page);
  await page.evaluate(() => { const m = (window as any).__bmove, t = m.target().frame; m.set({ ...t, origin: [t.origin[0] + 8, t.origin[1], t.origin[2]] }); return 1; });
  await click(page, NOTHING); await settle(page, 900);
  s = await state(page);
  assert.ok(s.mv === null && s.steps > steps0, `moved and let go: one step (${steps0} -> ${s.steps})`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K47] two quick clicks on the place where an arrow stands take the whole body", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  await click(page, await p3(page, [12, 4, 20])); await settle(page, 800);
  const base = (await state(page)).pull.arrow.base as number[];
  const at = await p3(page, base);
  await click(page, at);
  await click(page, at);
  await settle(page, 800);
  const s = await state(page);
  assert.ok(s.b.sel.faces.length === 0 && s.b.sel.edges.length === 0 && s.b.sel.whole.length === 1, "the whole body");
  assert.ok(s.pull === null && s.mv !== null, "no arrow, the orb");
  await close();
});

test("[K48] a corner is picked as a ball before edges and faces; Shift adds one; no arrow or orb comes of it", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  await click(page, await p3(page, [20, -10, 20])); await settle(page);
  let s = await state(page);
  assert.equal(s.b.sel.vertices.length, 1);
  assert.ok(s.b.sel.faces.length === 0 && s.b.sel.edges.length === 0);
  assert.ok(s.pull === null && s.mv === null, "no arrow, no orb");
  const [x, y] = await p3(page, [20, 10, 20]);
  await page.keyboard.down("Shift"); await page.mouse.click(x, y); await page.keyboard.up("Shift"); await settle(page, 500);
  s = await state(page);
  assert.equal(s.b.sel.vertices.length, 2, "Shift adds a second corner");
  await close();
});

test("[K49 K77] a click again on the same place takes the next of the one list (corner, then edge), saying 'n of N here'; the list is in classes", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  const corner = await p3(page, [20, -10, 20]);
  const list = await page.evaluate((c: [number, number]) => (window as any).__cands(c[0], c[1]) as { rank: number; kind: string }[], corner);
  assert.ok(list.length >= 3, `corner, edges and a face are under the pointer: ${list.length}`);
  assert.equal(list[0]!.kind, "vertex");
  assert.equal(list.at(-1)!.kind, "face");
  assert.deepEqual(list.map((c) => c.rank), [...list.map((c) => c.rank)].sort((a, b) => a - b), "the classes in order");
  await click(page, corner); await settle(page);
  assert.equal((await state(page)).b.sel.vertices.length, 1);
  await click(page, corner); await page.waitForTimeout(250);
  const said = await page.evaluate(() => document.body.innerText);
  assert.match(said, new RegExp(`2 of ${list.length} here`));
  await settle(page, 500);
  const s = await state(page);
  assert.ok(s.b.sel.edges.length === 1 && s.b.sel.vertices.length === 0, "the next: an edge");
  await close();
});

test("[K50] three clicks on a face take it alone and turn the view square to it", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  const at = await p3(page, [5, 3, 20]);
  for (let i = 0; i < 3; i++) await click(page, at);
  await settle(page, 1800);
  const cam = await page.evaluate(() => (window as any).__cad.cam as { ortho: number | null; pitch: number });
  assert.equal((await state(page)).b.sel.faces.length, 1);
  assert.ok(cam.ortho !== null && Math.abs(Math.abs(cam.pitch) - Math.PI / 2) < 0.05, `square to the top face: ${JSON.stringify(cam)}`);
  await close();
});

test("[K50] two clicks on empty space turn the view square to the plane that is on", async () => {
  const { page, close } = await session.open("");
  const before = await page.evaluate(() => (window as any).__cad.cam.ortho as number | null);
  assert.equal(before, null, "the home view is not straight");
  await click(page, NOTHING);
  await click(page, NOTHING);
  await settle(page, 1800);
  const cam = await page.evaluate(() => (window as any).__cad.cam as { ortho: number | null; pitch: number });
  assert.ok(cam.ortho !== null && Math.abs(Math.abs(cam.pitch) - Math.PI / 2) < 0.05, `square to the ground plane: ${JSON.stringify(cam)}`);
  await close();
});

/** two boxes, 10 mm each, joined in one answer: x 0..10 and x 30..40 */
const TWO: Step[] = [
  poly("s1", [[0, 0], [10, 0], [10, 10], [0, 10]]), extrude("E1", "s1", 10),
  poly("s2", [[30, 0], [40, 0], [40, 10], [30, 10]]), extrude("E2", "s2", 10),
  { id: "J", kind: "combine", params: { mode: "add" }, inputs: ["E1", "E2"] },
];

test("[K55] a double click picks one body whole and the orb stands in its middle; Shift adds the other body and takes it out again", async () => {
  const { page, close } = await session.open("");
  await build(page, TWO);
  const a = await p3(page, [5, 5, 10]), b = await p3(page, [35, 5, 10]);
  await click(page, a); await click(page, a); await settle(page);
  let s = await state(page);
  assert.equal(s.b.sel.whole.length, 1);
  assert.ok(Math.abs(s.mv.now.origin[0] - 5) < 0.5, `the orb is in the middle of that body: ${JSON.stringify(s.mv.now.origin)}`);
  const shiftClick = async () => { await page.keyboard.down("Shift"); await page.mouse.click(b[0], b[1]); await page.keyboard.up("Shift"); await settle(page); };
  await shiftClick();
  assert.equal((await state(page)).b.sel.whole.length, 2, "Shift adds the body under the pointer");
  await shiftClick();
  assert.equal((await state(page)).b.sel.whole.length, 1, "and takes it out");
  await close();
});

test("[K62] a body picked whole is tinted teal while it is picked", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  const g = await p3(page, [12, 4, 20]);
  const probe = await p3(page, [-14, -6, 20]); // (a place on the top face away from the orb in the middle)
  await page.mouse.move(NOTHING[0], NOTHING[1]); await settle(page, 300);
  const before = await pixels(page, await page.screenshot());
  await click(page, g); await settle(page, 400);
  await click(page, g, { clickCount: 2 }); await settle(page, 1500);
  await page.mouse.move(NOTHING[0], NOTHING[1]); await settle(page, 600);
  const after = await pixels(page, await page.screenshot());
  const a = before.at(Math.round(probe[0]), Math.round(probe[1])), b = after.at(Math.round(probe[0]), Math.round(probe[1]));
  assert.ok(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 30, `the colour changed: ${a} -> ${b}`);
  assert.ok(b[1] > b[0] && b[2] > b[0], `the new colour is teal (green and blue over red): ${b}`);
  await close();
});

test("[K57] a sketch tool armed with nothing placed begins on a flat face that stands before the plane", async () => {
  const { page, errors, close } = await session.open("");
  await build(page, [poly("s1", [[0, 0], [40, 0], [40, 25], [0, 25]]), extrude("e1", "s1", 10)]);
  assert.equal(await page.evaluate(() => (window as any).__cad.planes.sketch), null);
  await page.evaluate(() => (window as any).__tool("rect"));
  await settle(page);
  await click(page, await p3(page, [20, 12, 10]));
  await settle(page, 1500);
  const f = await page.evaluate(() => (window as any).__cad.planes.sketch as { normal: number[]; origin: number[] } | null);
  assert.ok(f && Math.abs(f.normal[2]! - 1) < 1e-6 && Math.abs(f.origin[2]! - 10) < 1e-6, `the sketch is on the top face: ${JSON.stringify(f)}`);
  assert.equal(await page.evaluate(() => (window as any).__sketch.drawStep()), 0, "no place is down yet");
  assert.deepEqual(errors, []);
  await close();
});

test("[K57] on the plane itself the click draws", async () => {
  const { page, close } = await session.open("");
  await build(page, [poly("s1", [[0, 0], [40, 0], [40, 25], [0, 25]]), extrude("e1", "s1", 10)]);
  await page.evaluate(() => (window as any).__tool("rect"));
  await settle(page, 900);
  const at = await page.evaluate(() => (window as any).__px([-10, -10]) as [number, number]); // (on the ground, off the body, on the screen)
  await click(page, at);
  await settle(page, 300);
  assert.equal(await page.evaluate(() => (window as any).__sketch.drawStep()), 1, "the first place is down");
  await close();
});

test("[K80] in a flat view a point on the face the sketch is on is seen, and the first click at the plane's origin draws", async () => {
  const { page, close } = await session.open("");
  await build(page, [poly("s1", [[0, 0], [40, 0], [40, 25], [0, 25]]), extrude("e1", "s1", 10)]);
  await page.evaluate(() => (window as any).__tool("rect"));
  await settle(page);
  await click(page, await p3(page, [20, 12, 10]));
  await settle(page, 1500); // (the view turns straight to the face)
  assert.ok(await page.evaluate(() => (window as any).__cad.cam.ortho !== null), "the view is flat");
  assert.equal(await page.evaluate(() => (window as any).__visible([20, 12.5, 10])), true, "a place on the face is not behind it");
  const origin = await page.evaluate(() => (window as any).__px([0, 0]) as [number, number]);
  await click(page, origin);
  await settle(page, 400);
  assert.equal(await page.evaluate(() => (window as any).__sketch.drawStep()), 1, "the click at the plane's origin is the first of the sketch");
  await close();
});

test("[K64] bodies picked whole are carried only in free move; in normal a drag turns the view; a click on one picks that part alone", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  const g = await p3(page, [12, 4, 20]);
  await click(page, g); await settle(page, 400);
  await click(page, g, { clickCount: 2 }); await settle(page);
  const o0 = (await state(page)).mv.now.origin as number[];
  const cam0 = await page.evaluate(() => JSON.stringify((window as any).__cad.cam));
  const [hx, hy] = await p3(page, [12, -4, 20]);
  await page.mouse.move(hx, hy); await page.mouse.down(); await page.mouse.move(hx + 60, hy + 10, { steps: 6 });
  let s = await state(page);
  assert.ok(Math.hypot(...s.mv.now.origin.map((v: number, i: number) => v - o0[i]!)) < 1e-6, "in normal the body does not move");
  assert.notEqual(await page.evaluate(() => JSON.stringify((window as any).__cad.cam)), cam0, "the view turns");
  await page.mouse.up(); await settle(page, 300);
  // free move: the ball is pressed once
  const [bx, by] = await p3(page, o0);
  await click(page, [bx, by]); await settle(page, 300);
  assert.equal(await page.evaluate(() => (window as any).__cad.planes.free), true);
  const [fx, fy] = await p3(page, [12, -4, 20]);
  await page.mouse.move(fx, fy); await page.mouse.down(); await page.mouse.move(fx + 60, fy + 10, { steps: 6 });
  s = await state(page);
  assert.ok(Math.hypot(...s.mv.now.origin.map((v: number, i: number) => v - o0[i]!)) > 5, "in free move a drag on the body carries it");
  await page.mouse.up(); await settle(page, 300);
  // a click on the body picked whole picks that part alone
  const moved = s.mv.now.origin as number[];
  // what the click picks is read as it is picked: the click also ends the carry (a move step), and when that step's body lands the selection of the old one is put away
  await page.evaluate(() => { const sel = (window as any).__selection, f = sel.setBody; (window as any).__picked = []; sel.setBody = (p: any) => { (window as any).__picked.push(p && { faces: p.faces.length, whole: p.whole.length }); return f(p); }; return 1; });
  await click(page, await p3(page, [moved[0]! - 8, moved[1]! - 6, moved[2]! + 10])); // (a place on the top face of the body where it stands now)
  await settle(page, 700);
  const t = await state(page);
  const picked = await page.evaluate(() => (window as any).__picked as ({ faces: number; whole: number } | null)[]);
  assert.deepEqual(picked.at(0), { faces: 1, whole: 0 }, `a face alone: ${JSON.stringify(picked)}`);
  assert.equal(t.mv, null, "the carry is over");
  await close();
});

test("[K69] with the body picked whole and the orb up, a click on an edge near an arrow picks the edge", async () => {
  const { page, close } = await session.open("");
  await build(page, BOX);
  const g = await p3(page, [12, 4, 20]);
  await click(page, g); await settle(page, 500);
  await click(page, g, { clickCount: 2 }); await settle(page, 600);
  await click(page, await p3(page, [-20 + 40 * 0.65, 10, 20])); // (on the top front edge, near the orb's upright arrow)
  await settle(page);
  const s = await state(page);
  assert.ok(s.b.sel.edges.length === 1 && s.b.sel.whole.length === 0, `the edge: ${JSON.stringify(s.b.sel)}`);
  await close();
});

const circle = (x: number, y: number, r: number) => ({ arcs: [], circles: [{ c: "P1", id: "K1", r }], constraints: [], lines: [], points: [{ id: "P1", x, y }] });
const rectDef = (a: number, b: number) => ({
  arcs: [], circles: [], constraints: [],
  lines: [{ id: "L1", a: "P1", b: "P2" }, { id: "L2", a: "P2", b: "P3" }, { id: "L3", a: "P3", b: "P4" }, { id: "L4", a: "P4", b: "P1" }],
  points: [{ id: "P1", x: a, y: a }, { id: "P2", x: b, y: a }, { id: "P3", x: b, y: b }, { id: "P4", x: a, y: b }],
});
const restore = (page: Page, sketches: object, steps: Step[]) =>
  page.evaluate((a: { sketches: object; steps: Step[] }) => { (window as any).__restore({ sketches: a.sketches, steps: a.steps, faces: new Map() }); return 1; }, { sketches, steps });

test("[K72 K77] a figure and a part of a drawing on a plane that is not the one that is on are picked, and a press on the part drags it along its own plane", async () => {
  const { page, errors, close } = await session.open("");
  await restore(page, { "world:2": circle(30, 30, 3), "world:1": circle(0, 0, 10) }, []);
  await settle(page, 900);
  const [x, y] = await p3(page, [3, 0, 3]); // (inside the circle of the XZ plane)
  await page.mouse.move(x, y); await settle(page, 300);
  await page.mouse.click(x, y); await settle(page, 500);
  const s = await sel(page);
  assert.ok(s?.kind === "region" && s.key === "world:1", `the figure on another plane: ${JSON.stringify(s)?.slice(0, 120)}`);
  await click(page, NOTHING); await settle(page, 300);
  const radius = () => page.evaluate(() => (window as any).__sketch.snapshot()["world:1"].circles[0].r as number);
  const r0 = await radius();
  const [ox, oy] = await p3(page, [10, 0, 0]);
  await page.mouse.move(ox, oy); await page.mouse.down(); await page.mouse.move(ox + 50, oy + 5, { steps: 8 }); await page.mouse.up();
  await settle(page, 500);
  assert.ok(Math.abs((await radius()) - r0) > 1, "the edge of the circle on another plane sets its radius");
  assert.deepEqual(errors, []);
  await close();
});

test("[K41] a closed figure behind a body's surface is not picked (the body is); one in front of the body is", async () => {
  const { page, close } = await session.open("");
  // the figure lies on the ground under a body 20 mm high: a click on the body's top, where the figure seems to be
  await restore(page, { "world:2": rectDef(0, 30) }, [poly("s1", [[-10, -10], [40, -10], [40, 30], [-10, 30]]), extrude("e1", "s1", 20)]);
  await page.evaluate(() => (window as any).__studio.settled());
  await settle(page, 900);
  await click(page, await p3(page, [15, 10, 20])); await settle(page);
  assert.equal((await sel(page))?.kind, "body", "behind the surface: the body");
  await close();
  // the circle on the XZ plane (y = 0) stands in front of a body that lies at y -30..-5, as seen from the home view
  const second = await session.open("");
  await restore(second.page, { "world:1": circle(10, 10, 4) }, [poly("s1", [[0, -30], [40, -30], [40, -5], [0, -5]]), extrude("e1", "s1", 20)]);
  await second.page.evaluate(() => (window as any).__studio.settled());
  await settle(second.page, 900);
  await click(second.page, await p3(second.page, [12, 0, 10])); await settle(second.page);
  const s = await sel(second.page);
  assert.ok(s?.kind === "region" && s.key === "world:1", `in front of the surface: the figure: ${JSON.stringify(s)?.slice(0, 100)}`);
  await second.close();
});

test("[K75] a click over a line of a drawing that is under a body picks the body, not the line", async () => {
  const { page, close } = await session.open("");
  await restore(page, { "world:2": rectDef(0, 30) }, [poly("s1", [[-10, -10], [40, -10], [40, 30], [-10, 30]]), extrude("e1", "s1", 20)]);
  await page.evaluate(() => (window as any).__studio.settled());
  await settle(page, 900);
  const [lx, ly] = await p3(page, [15, 0, 0]); // (the drawing's line from (0,0) to (30,0), seen through the body)
  await page.mouse.move(lx, ly); await settle(page, 300);
  await page.mouse.click(lx, ly); await settle(page);
  assert.equal((await sel(page))?.kind, "body");
  await close();
});
