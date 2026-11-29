// A dev check in the real page (not a test, `in_1444`): pointing from one bubble to another, where the first stood is dropped at once; the arrow from the pointed-at bubble to its spot was drawn from the first for a picture or two, a dashed line that flashed and went (`in_1763`).
//   node --experimental-strip-types dev/hoverarrow-browser.ts
import { S, ok, finish, evalIn, pxIn, clickIn } from "./page-lib.ts";
try {
  const { page, errors, close } = await S.open("", { width: 1280, height: 800 });
  const ev = evalIn(page),
    px = pxIn(ev),
    click = clickIn(page, px, 120);
  const stop = () => ev(`() => window.__sketch.stop()`);
  // two circles, one trimmed to an arc inside the other: selected, its two ends have a bubble each ("on")
  await ev(`() => window.__tool("circle")`);
  await page.waitForTimeout(900);
  await click(-10, -4);
  await click(6, -4);
  await stop();
  await ev(`() => window.__tool("circle")`);
  await click(-2, 2);
  await click(11.8, 2);
  await stop();
  await ev(`() => window.__tool("trim")`);
  await page.waitForTimeout(300);
  await click(11.8, 2);
  await page.waitForTimeout(300);
  await stop();
  const d = await ev<any>(`() => window.__sketch.debug().sketches[0][1]`);
  const a = d.arcs[0],
    P = (id: string) => d.points.find((q: any) => q.id === id);
  const c = P(a.c),
    p = P(a.a),
    q = P(a.b),
    r = Math.hypot(p.x - c.x, p.y - c.y),
    a0 = Math.atan2(p.y - c.y, p.x - c.x),
    ccw = (Math.atan2(q.y - c.y, q.x - c.x) - a0 + 2 * Math.PI) % (2 * Math.PI);
  for (const t of [a0 + ccw / 2, a0 + ccw / 2 + Math.PI]) {
    await stop();
    await click(70, -30);
    await click(c.x + r * Math.cos(t), c.y + r * Math.sin(t));
    await page.waitForTimeout(400);
    if ((await ev<any>(`() => window.__sketch.debug().selection`)).ids.includes(a.id)) break;
  }
  const swap = await page.evaluate(async () => {
    const boxes = [...document.querySelectorAll<HTMLElement>("[data-mark='locked']")];
    if (boxes.length < 2) return { n: boxes.length };
    const at = (b: HTMLElement) => {
      const r = b.getBoundingClientRect();
      return { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, pointerId: 1, pointerType: "mouse" };
    };
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const w = window as unknown as { __sketch: { debug(): { hoverPx: unknown } } };
    boxes[0]!.dispatchEvent(new PointerEvent("pointermove", at(boxes[0]!)));
    await frame();
    const first = w.__sketch.debug().hoverPx;
    boxes[1]!.dispatchEvent(new PointerEvent("pointermove", at(boxes[1]!)));
    const just = w.__sketch.debug().hoverPx; // (the same task: before the next picture says where the second stands)
    await frame();
    await frame();
    const later = w.__sketch.debug().hoverPx;
    return { n: boxes.length, first, just, later };
  });
  const s = swap as { n: number; first?: unknown; just?: unknown; later?: unknown };
  ok(s.n >= 2, `the selected arc has two bubbles on its ends (${s.n})`);
  ok(s.first !== null && s.first !== undefined, `pointing at the first, it is known where it stands: ${JSON.stringify(s.first)}`);
  ok(s.just === null, `pointing at the second, the place of the first is dropped at once: ${JSON.stringify(s.just)}`);
  ok(s.later !== null && s.later !== undefined, `and the second's own place is known a picture later: ${JSON.stringify(s.later)}`);
  ok(errors.length === 0, `no errors in the page ${errors.join(" | ").slice(0, 300)}`);
  await close();
} finally {
  await S.stop();
}
finish();
