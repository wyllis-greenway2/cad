// The render ladder in a real page (`docs/rebuild/render_requirements.md`: R6, R8): bodies drawn at a lower level when they cost more than the budget, lower still while the view is worked, whole again after the hand stops; a body at its lower level has no outline.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, type Session } from "./harness.ts";

let session: Session;
before(async () => { session = await start(5206); });
after(async () => { await session.stop(); });

type W = any; // (the page's dev hooks)
/** a gear-like body of n teeth: 16 n triangles and 8 n edges' segments, so it is dearer than the settings' small-body limit */
const gear = (n: number) => {
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) for (const [da, rr] of [[0, 37], [0.3, 37], [0.4, 43], [0.7, 43]] as const) { const a = ((i + da) / n) * Math.PI * 2; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); }
  return [{ id: "s1", kind: "sketchPolygon", params: { points: pts }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 10 }, inputs: ["s1"] }];
};
const load = async (page: any, steps: unknown[]) => {
  await page.evaluate((s: unknown) => { (window as W).__studio.change(s); return 1; }, steps);
  await page.evaluate(() => (window as W).__studio.settled());
  await page.waitForTimeout(500);
};
type Lvl = { thing: string; shown: string; outline: boolean };
const levels = (page: any): Promise<Lvl[]> => page.evaluate(() => (window as W).__levels() as Lvl[]);
const setLadder = (page: any, o: Record<string, number>) => page.evaluate((x: Record<string, number>) => { Object.assign((window as W).__settings.ladder, x); return 1; }, o);

test("[R6 R8] over the budget a body is drawn at its lower level with no outline; with room it is whole and has its outline; picking still sees the whole mesh", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, gear(100)); // 1596 triangles: under the small-body limit, so one level, never lowered
  assert.deepEqual((await levels(page)).map((l) => l.shown), ["full"], "a small body is always whole");
  await load(page, gear(400)); // 6396 triangles, 4800 segments
  await setLadder(page, { budget: 5000 });
  await page.waitForTimeout(400);
  let l = await levels(page);
  assert.deepEqual(l.map((x) => [x.shown, x.outline]), [["coarse", false]], "over the budget: the lower level and no outline");
  const picked = await page.evaluate(() => { const m = (window as W).__studio.state().meshes[0]; return m.indices.length / 3; });
  assert.equal(picked, 6396, "the mesh picking uses is the whole one");
  await setLadder(page, { budget: 1e9 });
  await page.waitForTimeout(400);
  l = await levels(page);
  assert.deepEqual(l.map((x) => [x.shown, x.outline]), [["full", true]], "with room: whole, with its outline");
  assert.deepEqual(errors, []);
  await close();
});

test("[R6] while the view is worked the body is at its lower level, and whole again after the hand stops and the settle", async () => {
  const { page, errors, close } = await session.open("");
  await load(page, gear(400)); // dearer than 40 000 in all
  await setLadder(page, { budget: 60000, workingShare: 0.4, settleMs: 150 });
  await page.waitForTimeout(400);
  assert.equal((await levels(page))[0]!.shown, "full", "at rest it fits");
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(340, 320, { steps: 4 });
  await page.waitForTimeout(250);
  assert.equal((await levels(page))[0]!.shown, "coarse", "while the press is held and the view turns");
  await page.mouse.up();
  await page.waitForTimeout(60);
  assert.equal((await levels(page))[0]!.shown, "coarse", "within the settle after the release it is still lower");
  await page.waitForTimeout(500);
  assert.equal((await levels(page))[0]!.shown, "full", "after it, whole again");
  assert.deepEqual(errors, []);
  await close();
});
