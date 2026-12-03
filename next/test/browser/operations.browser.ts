// Operations and arrows in a real page (pull, extrude, round, chamfer, typed numbers): the scenarios of the page checks in dev/ (extrude, autohandles, round, wall, rim, face) as tests against the behaviour.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, type Page, type Session } from "./harness.ts";

let session: Session;
before(async () => { session = await start(); });
after(async () => { await session.stop(); });

type W = any; // (the page's dev hooks)
const BIG = [{ id: "s1", kind: "sketchPolygon", params: { points: [[-20, -10], [20, -10], [20, 10], [-20, 10]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] }];
const SMALL = [{ id: "s1", kind: "sketchPolygon", params: { points: [[-5, -5], [5, -5], [5, 5], [-5, 5]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 10 }, inputs: ["s1"] }];
const CYL = [{ id: "s1", kind: "sketchCircle", params: { r: 20 }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] }];

const load = async (page: Page, steps: unknown[]) => {
  await page.evaluate((s: unknown) => { (window as W).__studio.change(s); return 1; }, steps);
  await page.evaluate(() => (window as W).__studio.settled());
  await page.waitForTimeout(700);
};
const settle = async (page: Page, ms = 700) => { await page.evaluate(() => (window as W).__studio.settled()); await page.waitForTimeout(ms); };
const p3 = (page: Page, p: number[]) => page.evaluate((q: number[]) => (window as W).__proj3(q) as [number, number], p);
const pl = (page: Page, x: number, y: number) => page.evaluate((q: number[]) => (window as W).__px(q) as [number, number], [x, y]);
const pull = (page: Page) => page.evaluate(() => (window as W).__ext.debug().pull as null | { mode?: string; kind: string; d: number; pulled: number; edges?: number; arrow: { base: number[]; normal: number[] } | null });
const steps = (page: Page) => page.evaluate(() => (window as W).__studio.state().steps.map((s: W) => ({ kind: s.kind, params: s.params })) as { kind: string; params: Record<string, any> }[]);
const topZ = (page: Page) => page.evaluate(() => { const m = (window as W).__studio.state().meshes[0]; let z = -1e9; for (let i = 2; i < m.positions.length; i += 3) z = Math.max(z, m.positions[i]); return z as number; });
const picked = (page: Page) => page.evaluate(() => (window as W).__bodies.debug().sel as null | { faces: unknown[]; edges: unknown[]; whole: unknown[] });
const numberBox = (page: Page) => page.evaluate(() => {
  const e = [...document.querySelectorAll<HTMLElement>("[data-fact='d'] span")].find((s) => /^-?[\d.]+$/.test(s.textContent ?? ""));
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2] as [number, number];
});
/** a number typed as a person does: into the box when it shows, else the first digit opens it */
async function type(page: Page, v: string) {
  const n = await numberBox(page);
  if (n) { await page.mouse.click(n[0], n[1]); await page.keyboard.press("Control+a"); await page.keyboard.type(v); }
  else { await page.keyboard.type(v[0]!); await page.waitForTimeout(200); if (v.length > 1) await page.keyboard.type(v.slice(1)); }
  await page.keyboard.press("Enter");
}
const FACE = [12, 4, 20]; // (a place on the big box's top, not its middle)

test("[K16 K17 K40] the Extrude tool: a click in the drawing opens the arrow with its number at once, a drag pulls it, Enter makes a sketch and an extrude step and the body", async () => {
  const { page, errors, close } = await session.open("");
  await page.evaluate(() => (window as W).__tool("rect"));
  await page.waitForTimeout(900);
  for (const [x, y] of [[0, 0], [40, 25]] as const) { const [a, b] = await pl(page, x, y); await page.mouse.click(a, b); await page.waitForTimeout(120); }
  await page.evaluate(() => (window as W).__sketch.stop());
  await page.evaluate(() => (window as W).__startExtrude());
  assert.equal(await page.evaluate(() => (window as W).__ext.debug().armed), true);
  const [cx, cy] = await pl(page, 20, 12);
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(900);
  let d = await pull(page);
  assert.equal(d?.d, 0, "the arrow stands on the picked region");
  assert.notEqual(await numberBox(page), null, "the Extrude tool's number shows at once");
  const arrow = await page.evaluate(() => (window as W).__ext.drawing(null).handles[0].points as number[][]);
  const [mx, my] = await p3(page, arrow[1]!);
  await page.mouse.move(mx, my); await page.mouse.down();
  await page.mouse.move(mx, my - 40, { steps: 4 }); await page.mouse.move(mx, my - 110, { steps: 6 });
  await page.waitForTimeout(150);
  d = await pull(page);
  assert.ok(d!.d > 5, `dragging the arrow pulls: ${d!.d}`);
  await page.mouse.up();
  await type(page, "12");
  d = await pull(page);
  assert.equal(d?.d, 12, "Enter after typing keeps the number over the arrow");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.equal(await pull(page), null, "a second Enter applies the pull");
  await settle(page, 600);
  const st = await page.evaluate(() => { const s = (window as W).__studio.state(); return { kinds: s.steps.map((x: W) => x.kind) as string[], d: s.steps.find((x: W) => x.kind === "extrude")?.params.d as number, meshes: s.meshes.length as number, problem: s.problem as string }; });
  assert.deepEqual(st.kinds, ["sketch", "extrude"]);
  assert.equal(st.d, 12);
  assert.equal(st.meshes, 1);
  assert.equal(st.problem, "");
  assert.deepEqual(errors, []);
  await close();
});

test("[K22 K40] a face picked shows its arrow by itself: Sketch on this face is not in the bar (it is a tool of the ring), and no number shows until the arrow is taken", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, BIG);
  const [x, y] = await p3(page, FACE);
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  assert.equal((await pull(page))?.mode, "push", "the face's pull arrow is open");
  assert.equal(await page.$("[data-bar='body:sketch']"), null, "no Sketch on this face in the bar");
  assert.equal(await page.$("[data-fact='d']"), null, "an arrow that came by itself has no number");
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(250);
  assert.notEqual(await page.$("[data-fact='d']"), null, "taken (a key) it shows its number");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  await page.evaluate(() => (window as W).__tool("sketch-face"));
  await page.waitForTimeout(1000);
  await page.evaluate(() => (window as W).__tool("rect"));
  await page.waitForTimeout(900);
  for (const [a, b] of [[-8, -5], [8, 5]] as const) { const [px, py] = await pl(page, a, b); await page.mouse.click(px, py); await page.waitForTimeout(120); }
  await page.evaluate(() => (window as W).__sketch.stop());
  const keys = await page.evaluate(() => Object.keys((window as W).__sketch.snapshot()) as string[]);
  assert.ok(keys.some((k) => k.startsWith("face:")), `the ring's tool made a sketch on the face: ${keys}`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K24] a face pulled out by dragging its arrow and applied with Enter is a push step that adds what was pulled", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, BIG);
  const [x, y] = await p3(page, FACE);
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  await page.evaluate(() => (window as W).__ext.option("push"));
  const base = (await pull(page))!.arrow!.base;
  const [ax, ay] = await p3(page, base);
  await page.mouse.move(ax, ay); await page.mouse.down();
  await page.mouse.move(ax, ay - 20, { steps: 4 }); await page.mouse.move(ax, ay - 70, { steps: 6 });
  await page.waitForTimeout(150);
  const d = (await pull(page))!.d;
  await page.mouse.up();
  assert.ok(d > 1, `the drag pulled out: ${d}`);
  const before = (await steps(page)).length;
  await page.keyboard.press("Enter");
  await settle(page, 900);
  const after = await steps(page);
  assert.equal(after.length, before + 1);
  assert.equal(after.at(-1)!.kind, "push");
  assert.ok(Math.abs(after.at(-1)!.params.dist - d) < 1e-6, `the step has the distance pulled: ${after.at(-1)!.params.dist} ${d}`);
  assert.ok(Math.abs((await topZ(page)) - (20 + d)) < 1e-3, "and the body is taller by it");
  assert.deepEqual(errors, []);
  await close();
});

test("[K25] a picked edge opens a round of about a tenth of its length to type over; the Chamfer chip and a typed size make a chamfer step", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, SMALL);
  const [x, y] = await p3(page, [0, -5, 10]);
  await page.mouse.click(x, y);
  await page.waitForTimeout(800);
  const d = await pull(page);
  assert.equal(d?.mode, "round");
  assert.ok(Math.abs(d!.d - 1) < 0.5, `the size to begin with is about a tenth of the 10 mm edge: ${d!.d}`);
  await page.click("[data-bar='opt:chamfer']");
  await page.waitForTimeout(250);
  await type(page, "2");
  await page.keyboard.press("Enter"); // (the first Enter sets the number, the second applies)
  await settle(page, 800);
  const s = (await steps(page)).at(-1)!;
  assert.equal(s.kind, "round");
  assert.equal(s.params.mode, "chamfer");
  assert.equal(s.params.size, 2);
  assert.deepEqual(errors, []);
  await close();
});

test("[K37] a face picked and Round chosen from the ring takes all its edges, and the step is named for the edges", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, SMALL);
  const [x, y] = await p3(page, [2, 1, 10]);
  await page.mouse.click(x, y);
  await page.waitForTimeout(700);
  await page.evaluate(() => (window as W).__tool("round"));
  await page.waitForTimeout(800);
  assert.equal((await pull(page))?.edges, 4, "the four edges of the face");
  await page.keyboard.press("Enter");
  await settle(page, 900);
  const s = (await steps(page)).at(-1)!;
  assert.equal(s.kind, "round");
  assert.equal(s.params.edges.length, 4);
  assert.deepEqual(errors, []);
  await close();
});

test("[K36] digits typed while a face's arrow shows start the pull with that number: 10 on a face pushes it 10", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, BIG);
  const [x, y] = await p3(page, FACE);
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  await page.keyboard.type("1");
  await page.waitForTimeout(250);
  await page.keyboard.type("0");
  await page.keyboard.press("Enter");
  await settle(page, 1200);
  assert.ok(Math.abs((await topZ(page)) - 30) < 1e-3, `the top is 10 higher: ${await topZ(page)}`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K38] Shift adds a face of the same body; both are pulled by one number, one push step each, with no kinds to choose", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, BIG);
  const [x, y] = await p3(page, FACE), [sx, sy] = await p3(page, [20, 0, 10]);
  await page.mouse.click(x, y);
  await page.waitForTimeout(800);
  await page.keyboard.down("Shift"); await page.mouse.click(sx, sy); await page.keyboard.up("Shift");
  await page.waitForTimeout(800);
  assert.equal((await picked(page))?.faces.length, 2);
  assert.equal(await page.$("[data-bar^='opt:']"), null, "no Move kind or any other chip");
  const before = (await steps(page)).length;
  await page.keyboard.type("3");
  await page.keyboard.press("Enter");
  await settle(page, 900);
  const after = await steps(page);
  assert.equal(after.length, before + 2);
  assert.deepEqual(after.slice(-2).map((s) => [s.kind, s.params.dist]), [["push", 3], ["push", 3]]);
  assert.deepEqual(errors, []);
  await close();
});

test("[K31] a face's arrow stands on the face a little way from the click, and an edge's on the edge a little way along it, out of the body between its two faces", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, BIG);
  const [x, y] = await p3(page, FACE);
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  const a = (await pull(page))!.arrow!;
  const [bx, by] = await p3(page, a.base);
  const away = Math.hypot(bx - x, by - y);
  assert.ok(Math.abs(a.base[2]! - 20) < 1e-6 && away > 25 && away < 90, `on the face, ${Math.round(away)} px from the click`);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.mouse.click(1000, 650);
  await page.waitForTimeout(400);
  const [ex, ey] = await p3(page, [0, -10, 20]);
  await page.mouse.click(ex, ey);
  await page.waitForTimeout(900);
  const e = (await pull(page))!;
  assert.equal(e.mode, "round");
  const b = e.arrow!.base, n = e.arrow!.normal;
  assert.ok(Math.abs(b[1]! + 10) < 0.05 && Math.abs(b[2]! - 20) < 0.05, `on the edge: ${b}`);
  assert.ok(Math.abs(b[0]!) > 1, `a little way along it from the click: ${b[0]}`);
  assert.ok(Math.abs(n[1]! + Math.SQRT1_2) < 0.02 && Math.abs(n[2]! - Math.SQRT1_2) < 0.02, `out of the body between the top and the front: ${n}`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K43] a face's arrow stands on a curved face near the click, pointing out of the body there (the wall of a cylinder)", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, CYL);
  const [x, y] = await p3(page, [14.1, 14.1, 10]);
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  const a = (await pull(page))!.arrow!;
  const r = Math.hypot(a.base[0]!, a.base[1]!);
  assert.ok(Math.abs(r - 20) < 0.3, `on the wall, not on the axis: ${r}`);
  assert.ok((a.normal[0]! * a.base[0]! + a.normal[1]! * a.base[1]!) / r > 0.99 && Math.abs(a.normal[2]!) < 0.02, `straight out from the axis: ${a.normal}`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K58] a pull on a round wall shows its diameter: Arrow Up makes 40.1, and 50 typed on the 40 wall is an offset of 5", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, CYL);
  const [x, y] = await p3(page, [14.1, 14.1, 10]);
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  assert.equal((await pull(page))?.kind, "offset");
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(250);
  assert.match(await page.evaluate(() => document.querySelector("[data-fact='d']")?.textContent ?? ""), /40\.1/);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.mouse.click(x, y);
  await page.waitForTimeout(900);
  await page.keyboard.type("5");
  await page.waitForTimeout(250);
  await page.keyboard.type("0");
  await page.keyboard.press("Enter");
  await settle(page, 1500);
  const s = (await steps(page)).at(-1)!;
  assert.equal(s.kind, "offsetFace");
  assert.ok(Math.abs(s.params.dist - 5) < 1e-9, `${s.params.dist}`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K61] a click that does not move makes an open operation that was taken, and puts it away when it is not valid", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, BIG);
  const [x, y] = await p3(page, FACE);
  const recipe = () => page.evaluate(() => JSON.stringify((window as W).__studio.state().steps));
  const r0 = await recipe();
  await page.mouse.click(x, y);
  await page.waitForTimeout(800);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown"); // (a value of nothing: not valid)
  await page.waitForTimeout(200);
  await page.mouse.click(1000, 600);
  await settle(page, 700);
  assert.equal(await pull(page), null, "put away");
  assert.equal(await recipe(), r0, "and nothing was made");
  await page.mouse.click(x, y);
  await page.waitForTimeout(800);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(200);
  await page.mouse.click(1000, 600);
  await settle(page, 1200);
  assert.equal(await pull(page), null);
  assert.notEqual(await recipe(), r0, "a valid one taken is made by the click");
  assert.deepEqual(errors, []);
  await close();
});

test("[K71] the round arrow of a circle's rim points up and straight out from the axis at every place of the rim", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, CYL);
  for (const deg of [20, 70, 100]) {
    const a = (deg * Math.PI) / 180;
    const [x, y] = await p3(page, [20 * Math.cos(a), 20 * Math.sin(a), 20]);
    await page.mouse.click(1000, 650);
    await page.waitForTimeout(300);
    await page.mouse.click(x, y);
    await page.waitForTimeout(800);
    const ar = (await pull(page))?.arrow;
    assert.ok(ar, `an arrow at ${deg} degrees`);
    const b = ar!.base, n = ar!.normal, r = Math.hypot(b[0]!, b[1]!);
    assert.ok(Math.abs(n[2]! - Math.SQRT1_2) < 0.02, `${deg}: up ${n}`);
    assert.ok(Math.abs(n[0]! * b[0]! + n[1]! * b[1]! - Math.SQRT1_2 * r) < 0.3, `${deg}: straight out from the axis ${n} at ${b}`);
  }
  assert.deepEqual(errors, []);
  await close();
});
