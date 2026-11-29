// What a pick shows by itself, in a real page (`docs/rebuild/sketching_requirements.md`: K32): a face its push / pull arrow, edges their round arrow, a whole body the mover orb; Esc lets go one step at a time.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, type Session } from "./harness.ts";

let session: Session;
before(async () => {
  session = await start(5205);
});
after(async () => {
  await session.stop();
});

type W = {
  __studio: { change(s: unknown[]): void; settled(): Promise<void> };
  __proj3(p: number[]): [number, number];
  __bodies: { debug(): { sel: { faces: unknown[]; edges: unknown[]; whole: unknown[] } | null } };
  __ext: { debug(): { pull: { mode: string } | null } };
  __bmove: { debug(): unknown | null };
};

test("[K32] a pick shows its handle by itself: a face its arrow, edges their round arrow, a whole body the orb; Esc puts it away a step at a time", async () => {
  const { page, close } = await session.open("");
  await page.evaluate(async () => {
    const w = window as unknown as W;
    w.__studio.change([
      { id: "s1", kind: "sketchPolygon", params: { points: [[-20, -10], [20, -10], [20, 10], [-20, 10]] }, inputs: [] },
      { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] },
    ]);
    await w.__studio.settled();
  });
  await page.waitForTimeout(600);
  const at = (p: number[]) => page.evaluate((q) => (window as unknown as W).__proj3(q), p);
  const state = () =>
    page.evaluate(() => {
      const w = window as unknown as W;
      return { sel: w.__bodies.debug().sel, pull: w.__ext.debug().pull?.mode ?? null, mover: w.__bmove.debug() !== null };
    });
  // a face (a place on it away from the middle, where the arrow stands)
  const [gx, gy] = await at([12, 4, 20]);
  await page.mouse.click(gx, gy);
  await page.waitForTimeout(700);
  let s = await state();
  assert.equal(s.pull, "push", "a face picked shows its push / pull arrow with no button pressed");
  assert.equal(s.sel?.faces.length, 1);
  // an edge: its round arrow replaces the face's
  const [ex, ey] = await at([0, -10, 20]);
  await page.mouse.click(ex, ey);
  await page.waitForTimeout(700);
  s = await state();
  assert.equal(s.pull, "round", "an edge picked shows its round arrow by itself");
  assert.equal(s.sel?.edges.length, 1);
  // Esc puts the arrow away and then the pick
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  s = await state();
  assert.equal(s.sel, null, "Esc lets the pick go");
  assert.equal(s.pull, null, "and no arrow is left");
  // a double click picks the whole body: the mover orb shows by itself
  await page.mouse.click(gx, gy, { clickCount: 2 });
  await page.waitForTimeout(700);
  s = await state();
  assert.equal(s.sel?.whole.length, 1, "a double click picks the body whole");
  assert.ok(s.mover, "and the mover orb stands for it, with no button pressed");
  await close();
});
