// A dev check in the real page (not a test, `in_1444`): with a sketch tool on, a left press let go soon is ONE click wherever the hand drifted; held and moved it turns the view; a fast long drag turns it; both buttons still draw a box (`in_1765`).
//   node --experimental-strip-types dev/leftdrag-browser.ts
import { S, ok, finish, evalIn, pxIn } from "./page-lib.ts";
try {
  const { page, errors, close } = await S.open("");
  const ev = evalIn(page),
    px = pxIn(ev);
  const tool = () => ev<any>(`() => window.__sketch.debug().tool`);
  const cam = () => ev<any>(`() => { const k = window.__cad.cam; return { yaw: k.yaw, pitch: k.pitch, ortho: k.ortho }; }`);
  await ev(`() => window.__tool("circle")`); // (a sketch tool: the view is straight to the floor)
  await page.waitForTimeout(1200);
  const c0 = await cam();
  const [x, y] = await px(0, 0);
  // 1. quick press, a drift of 20 px, let go: one click, at where it is let go; the view has not turned (the events are sent in one step, so that how fast the machine is does not decide whether it was quick)
  await page.evaluate(
    ([x0, y0]) => {
      const el = document.getElementById("view")!;
      const send = (type: string, dx: number, dy: number, buttons: number) =>
        el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, buttons, clientX: x0! + dx, clientY: y0! + dy }));
      send("pointerdown", 0, 0, 1);
      send("pointermove", 8, 6, 1);
      send("pointermove", 20, 5, 1);
      send("pointerup", 20, 5, 0);
    },
    [x, y],
  );
  await page.waitForTimeout(300);
  const t1 = await tool();
  const c1 = await cam();
  ok(!!t1 && t1.pts?.length === 1, `a quick press with a drift of 20 px is one click: the circle has its centre (${t1?.pts?.length} point)`);
  ok(Math.abs(c1.yaw - c0.yaw) < 1e-6 && c1.ortho !== null, "and the view did not turn");
  await ev(`() => window.__sketch.stop()`);
  await ev(`() => window.__tool("circle")`);
  // 2. held, then moved: the view turns (from the straight view it is left after 60 px, so a good way)
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(450);
  for (let k = 1; k <= 30; k++) await page.mouse.move(x + k * 5, y + k * 2);
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const c2 = await cam();
  const t2 = await tool();
  ok(c2.ortho === null || Math.abs(c2.yaw - c0.yaw) > 0.01, `a press held and moved turns the view: ortho ${c2.ortho}, yaw ${(c2.yaw - c0.yaw).toFixed(2)}`);
  ok(!t2 || (t2.pts?.length ?? 0) === 0, "and puts nothing down");
  // 3. a fast long drag turns the view at once
  await ev(`() => window.__sketch.stop()`);
  await ev(`() => window.__tool("circle")`);
  await page.waitForTimeout(1300);
  const c3 = await cam();
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) await page.mouse.move(x + k * 12, y + k * 3);
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const c4 = await cam();
  const t4 = await tool();
  ok(c4.ortho === null || Math.abs(c4.yaw - c3.yaw) > 0.01, `a fast drag of 140 px turns the view: ortho ${c4.ortho}`);
  ok(!t4 || (t4.pts?.length ?? 0) === 0, "and puts nothing down");
  ok(errors.length === 0, `no errors in the page ${errors.join(" | ").slice(0, 300)}`);
  await close();
} finally {
  await S.stop();
}
finish();
