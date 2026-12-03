// How bodies and drawings are looked at, in a real page: the two looks and the View menu, the orb's teal on a face, a body's own surface hiding a drawing's centre point, several bodies each their own thing.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, pixels, type Page, type Session } from "./harness.ts";

let session: Session;
before(async () => {
  session = await start();
});
after(async () => {
  await session.stop();
});

type W = { __studio: any; __proj3(p: number[]): [number, number]; __restore(d: unknown): void; __bmove: any; __bodies: any };
const box = (n: string, x0: number, x1: number, h: number) => [
  { id: `s${n}`, kind: "sketchPolygon", params: { points: [[x0, 0], [x1, 0], [x1, 25], [x0, 25]] }, inputs: [] },
  { id: `e${n}`, kind: "extrude", params: { d: h }, inputs: [`s${n}`] },
];
async function make(page: Page, steps: unknown[]) {
  await page.evaluate(async (s: unknown[]) => {
    (window as unknown as W).__studio.change(s);
    await (window as unknown as W).__studio.settled();
  }, steps);
  await page.waitForTimeout(700);
}
const where = (page: Page, p: number[]) => page.evaluate((q: number[]) => (window as unknown as W).__proj3(q), p);
/** the pixel (rounded) of a place of the world, with the pointer parked on empty space */
async function colourAt(page: Page, p: number[]): Promise<[number, number, number]> {
  await page.mouse.move(1050, 690);
  await page.waitForTimeout(250);
  const [x, y] = await where(page, p);
  return (await pixels(page, await page.screenshot())).at(Math.round(x), Math.round(y));
}
const grey = (c: [number, number, number]) => (c[0] + c[1] + c[2]) / 3;
/** the ring's View section: choose its one item by title */
async function viewItem(page: Page, title: string) {
  await page.mouse.click(900, 150, { button: "right" });
  await page.waitForTimeout(500);
  for (const t of ["View", title]) {
    await page.locator(`[title="${t}"]`).waitFor({ timeout: 3000 });
    await page.click(`[title="${t}"]`);
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(400);
}

test("[K28] the View section turns every body from Solid (light grey, lit) to Wireframe (dark, nearly clear) and back, the item naming what it turns to", async () => {
  const { page, errors, close } = await session.open("?boxes=0");
  await make(page, box("1", 0, 40, 10));
  const top = [20, 12.5, 10];
  const solid = grey(await colourAt(page, top));
  assert.ok(solid > 235, `solid: the top face is a light grey, lit (${solid})`);
  await viewItem(page, "Wireframe");
  const wire = grey(await colourAt(page, top));
  assert.ok(solid - wire > 25, `wireframe: seen through, the dark clear look (${wire} against ${solid})`);
  await page.mouse.click(900, 150, { button: "right" });
  await page.waitForTimeout(500);
  await page.locator('[title="View"]').waitFor({ timeout: 3000 });
  await page.click('[title="View"]');
  await page.waitForTimeout(450);
  assert.ok(await page.$('[title="Solid"]'), "in Wireframe the item says Solid");
  await page.click('[title="Solid"]');
  await page.waitForTimeout(800);
  const back = grey(await colourAt(page, top));
  assert.ok(Math.abs(back - solid) < 6, `Solid puts it back (${back} against ${solid})`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K30 K44] a face pointed at shows a teal disc at the pointer; a click leaves the whole face tinted teal", async () => {
  const { page, errors, close } = await session.open("?boxes=0");
  await make(page, box("1", 0, 40, 10));
  const under = [30, 5, 10], far = [3, 22, 10];
  const base = await colourAt(page, under), baseFar = await colourAt(page, far);
  const [x, y] = await where(page, under);
  await page.mouse.move(x, y, { steps: 4 });
  await page.waitForTimeout(500);
  const lit = (await pixels(page, await page.screenshot())).at(Math.round(x), Math.round(y));
  assert.ok(base[0] - lit[0] >= 8, `the disc takes the red out of the pointer's place (${base} -> ${lit})`);
  assert.ok(lit[1] - lit[0] > base[1] - base[0], "and the place turns teal (green over red)");
  await page.mouse.click(x, y);
  await page.waitForTimeout(1000); // (the spread takes 520 ms)
  const tinted = await colourAt(page, far);
  assert.ok(baseFar[0] - tinted[0] >= 25, `the teal has spread to the far corner of the face (${baseFar} -> ${tinted})`);
  assert.ok(tinted[1] > tinted[0] + 15, "and it is teal");
  assert.deepEqual(errors, []);
  await close();
});

test("[K54] several bodies in one answer: the mesh names the body of every face, edge and corner, and one body can be moved alone", async () => {
  const { page, errors, close } = await session.open("?boxes=0");
  await make(page, [...box("1", 0, 10, 10), ...box("2", 30, 40, 10), { id: "J", kind: "combine", params: { mode: "add" }, inputs: ["e1", "e2"] }]);
  const info = await page.evaluate(() => {
    const m = (window as unknown as W).__studio.state().meshes[0];
    const keys = m.bodies.map((b: { key: string }) => b.key) as string[];
    const named = (l: { body: string | null }[]) => l.length > 0 && l.every((x) => x.body !== null && keys.includes(x.body));
    return { n: keys.length, faces: named(m.faces), edges: named(m.edgeInfo), corners: named(m.vertexInfo), used: new Set(m.faces.map((f: { body: string }) => f.body)).size };
  });
  assert.equal(info.n, 2, "two bodies");
  assert.ok(info.faces && info.edges && info.corners, `each face, edge and corner says its body: ${JSON.stringify(info)}`);
  assert.equal(info.used, 2, "both bodies have faces");
  const a = [2, 2, 10], b = [38, 2, 10];
  const a0 = colourAt(page, a), b0 = colourAt(page, b);
  const [ca, cb] = [await a0, await b0];
  const [ax, ay] = await where(page, [5, 12, 10]);
  await page.mouse.click(ax, ay);
  await page.mouse.click(ax, ay);
  await page.waitForTimeout(700);
  await page.evaluate(() => { const t = (window as unknown as W).__bmove.target().frame; (window as unknown as W).__bmove.set({ ...t, origin: [t.origin[0], t.origin[1] + 60, t.origin[2]] }); });
  await page.waitForTimeout(400);
  const a1 = await colourAt(page, a), b1 = await colourAt(page, b);
  assert.ok(Math.abs(grey(b1) - grey(cb)) < 6, `the other body stays where it was (${cb} -> ${b1})`);
  assert.ok(Math.abs(grey(a1) - grey(ca)) > 8, `the moved body is gone from its old place (${ca} -> ${a1})`);
  assert.deepEqual(errors, []);
  await close();
});

test("[K59] the centre of a circle is hidden by a body in front of it (it shows when the body is see-through)", async () => {
  const { page, errors, close } = await session.open("?boxes=0");
  const ground = {
    arcs: [],
    circles: [{ id: "K1", c: "P1", r: 5 }],
    constraints: [],
    lines: [],
    points: [{ id: "P1", x: 15, y: 12 }],
  };
  const steps = box("1", 0, 40, 20);
  await page.evaluate(async (d: { ground: unknown; steps: unknown[] }) => {
    (window as unknown as W).__restore({ sketches: { "world:2": d.ground }, steps: d.steps, faces: new Map() });
    await (window as unknown as W).__studio.settled();
  }, { ground, steps });
  await page.waitForTimeout(900);
  const centre = [15, 12, 0];
  const solid = grey(await colourAt(page, centre));
  assert.ok(solid > 200, `under a solid body the place of the centre is the body's light grey (${solid})`);
  await viewItem(page, "Wireframe");
  const wire = grey(await colourAt(page, centre));
  assert.ok(wire < 170, `seen through the body the centre point is there (${wire})`);
  assert.deepEqual(errors, []);
  await close();
});
