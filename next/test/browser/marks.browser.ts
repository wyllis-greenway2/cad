// The marks of a sketch in a real page (`docs/rebuild/sketching_requirements.md`: K82, K85): a bubble the person moved goes with the sketch when the camera turns, and pointing from one bubble to another draws nothing from the first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { start, type Session } from "./harness.ts";

let session: Session;
before(async () => {
  session = await start(5203);
});
after(async () => {
  await session.stop();
});

type P = Awaited<ReturnType<Session["open"]>>["page"];
type W = {
  __tool(k: string): void;
  __px(p: [number, number]): [number, number];
  __sketch: {
    stop(): void;
    snapshot(): Record<string, unknown>;
    restore(s: unknown): void;
    debug(): { sketches: [string, { arcs: { id: string; c: string; a: string; b: string }[]; points: { id: string; x: number; y: number }[] }][]; selection: { ids: string[] }; hoverPx: unknown };
  };
};
/** a click at a place of the sketch plane */
const click = async (page: P, x: number, y: number) => {
  const [a, b] = await page.evaluate(([x, y]) => (window as unknown as W).__px([x!, y!]), [x, y] as [number, number]);
  await page.mouse.click(a, b);
  await page.waitForTimeout(120);
};
const stop = (page: P) => page.evaluate(() => (window as unknown as W).__sketch.stop());

test("[K82] a bubble the person moved goes with the sketch when the camera turns", async () => {
  const { page, close } = await session.open("");
  await page.evaluate(() => (window as unknown as W).__tool("line"));
  await page.waitForTimeout(600);
  await click(page, 10, 10);
  await click(page, 20, 10);
  await stop(page);
  // a circle and a line of known places, the circle selected: its number stands on a bubble
  await page.evaluate(() => {
    const w = window as unknown as W & { __sketch: { snapshot(): Record<string, unknown> } };
    const s = structuredClone(w.__sketch.snapshot()) as Record<string, unknown>,
      k = Object.keys(s)[0]!;
    s[k] = {
      arcs: [],
      circles: [{ c: "P1", id: "K1", r: 7 }],
      constraints: [],
      lines: [{ a: "P2", b: "P3", id: "L1" }],
      points: [
        { id: "P1", x: 15, y: 20 },
        { id: "P2", x: 32, y: 14 },
        { id: "P3", x: 46, y: 22 },
      ],
    };
    w.__sketch.restore(s);
  });
  await page.waitForTimeout(400);
  await click(page, 22, 20); // the circle
  await page.waitForTimeout(500);
  const box = () =>
    page.evaluate(() => {
      const e = [...document.querySelectorAll("[data-key]")].find((x) => /^measure/.test(x.getAttribute("data-key") ?? "")) as HTMLElement | undefined;
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x };
    });
  const b = (await box())!;
  assert.ok(b, "the circle's number is on a bubble");
  // the bubble is dragged out of the way (by its edge: the middle is the number's field)
  await page.mouse.move(b.l + 3, b.y);
  await page.mouse.down();
  await page.mouse.move(b.l + 3 + 80, b.y + 60, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const moved = (await box())!;
  assert.ok(Math.abs(moved.x - b.x - 80) < 6, "it went where it was dragged");
  // the camera turns (a right drag): the sketch goes round on the screen and the bubble goes with it, it is not held at a place of the screen
  await page.mouse.move(5, 300);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(120, 270, { steps: 14 });
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(400);
  const turned = (await box())!;
  assert.ok(Math.hypot(turned.x - moved.x, turned.y - moved.y) > 8, `the bubble moved with the sketch: ${(turned.x - moved.x).toFixed(0)}, ${(turned.y - moved.y).toFixed(0)}`);
  await close();
});

test("[K85] pointing from one bubble to another draws nothing from the first: its place is dropped at once and the second's is known a picture later", async () => {
  const { page, close } = await session.open("", { width: 1280, height: 800 });
  // two circles, one trimmed to an arc inside the other: selected, its two ends have a bubble each ("on")
  await page.evaluate(() => (window as unknown as W).__tool("circle"));
  await page.waitForTimeout(900);
  await click(page, -10, -4);
  await click(page, 6, -4);
  await stop(page);
  await page.evaluate(() => (window as unknown as W).__tool("circle"));
  await click(page, -2, 2);
  await click(page, 11.8, 2);
  await stop(page);
  await page.evaluate(() => (window as unknown as W).__tool("trim"));
  await page.waitForTimeout(300);
  await click(page, 11.8, 2);
  await page.waitForTimeout(300);
  await stop(page);
  const d = await page.evaluate(() => (window as unknown as W).__sketch.debug().sketches[0]![1]);
  const arc = d.arcs[0]!,
    pt = (id: string) => d.points.find((q) => q.id === id)!;
  const c = pt(arc.c),
    p = pt(arc.a),
    q = pt(arc.b),
    r = Math.hypot(p.x - c.x, p.y - c.y),
    a0 = Math.atan2(p.y - c.y, p.x - c.x),
    ccw = (Math.atan2(q.y - c.y, q.x - c.x) - a0 + 2 * Math.PI) % (2 * Math.PI);
  for (const t of [a0 + ccw / 2, a0 + ccw / 2 + Math.PI]) {
    await stop(page);
    await click(page, 70, -30);
    await click(page, c.x + r * Math.cos(t), c.y + r * Math.sin(t));
    await page.waitForTimeout(400);
    if ((await page.evaluate(() => (window as unknown as W).__sketch.debug().selection)).ids.includes(arc.id)) break;
  }
  const swap = await page.evaluate(async () => {
    const boxes = [...document.querySelectorAll<HTMLElement>("[data-mark='locked']")];
    if (boxes.length < 2) return { n: boxes.length };
    const at = (b: HTMLElement) => {
      const r = b.getBoundingClientRect();
      return { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, pointerId: 1, pointerType: "mouse" };
    };
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const w = window as unknown as W;
    boxes[0]!.dispatchEvent(new PointerEvent("pointermove", at(boxes[0]!)));
    await frame();
    const first = w.__sketch.debug().hoverPx;
    boxes[1]!.dispatchEvent(new PointerEvent("pointermove", at(boxes[1]!)));
    const just = w.__sketch.debug().hoverPx; // (the same task: before the next picture says where the second stands)
    await frame();
    await frame();
    return { n: boxes.length, first, just, later: w.__sketch.debug().hoverPx };
  });
  const s = swap as { n: number; first?: unknown; just?: unknown; later?: unknown };
  assert.ok(s.n >= 2, `the selected arc has two bubbles on its ends (${s.n})`);
  assert.ok(s.first !== null && s.first !== undefined, "pointing at the first, it is known where it stands");
  assert.equal(s.just, null, "pointing at the second, the place of the first is dropped at once");
  assert.ok(s.later !== null && s.later !== undefined, "and the second's own place is known a picture later");
  await close();
});
