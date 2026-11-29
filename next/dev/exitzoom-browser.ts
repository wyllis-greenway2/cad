// A dev check in the real page (not a test, `in_1444`): going out of a straight view by a drag and back by a world button, again and again, lands in the same 3D view every time (`in_1706`).
//   node --experimental-strip-types dev/exitzoom-browser.ts
import { S, ok, finish, evalIn } from "./page-lib.ts";
try {
  const { page, errors, close } = await S.open("");
  const ev = evalIn(page);
  await ev(
    `() => { window.__studio.change([{ id: "s1", kind: "sketchPolygon", params: { points: [[-20, -10], [20, -10], [20, 10], [-20, 10]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] }]); return 1; }`,
  );
  await ev(`() => window.__studio.settled()`);
  await page.waitForTimeout(600);
  const zButton = async () => {
    const b = await page.evaluate(() => {
      const e = [...document.querySelectorAll(".cadbtn")]
        .find((x) => x.textContent?.trim().endsWith("Z"))!
        .getBoundingClientRect();
      return { x: e.left + e.width / 2, y: e.top + e.height / 2 };
    });
    await page.mouse.click(b.x, b.y);
  };
  // how far the eye is from the point the straight view was entered about, and where that point is (the Z button alternates the side it looks from, so the distance from the origin is no measure)
  const dist = () => ev<number>(`() => Math.hypot(...window.__cad.cam.eye.map((v, i) => v - window.__cad.held[i]))`);
  const heldAt = () => ev<number[]>(`() => window.__cad.held.map((v) => Math.round(v * 10) / 10)`);
  await zButton(); // a straight view
  await page.waitForTimeout(900);
  const seen: number[] = [],
    helds: string[] = [];
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(200, 400);
    await page.mouse.down({ button: "right" });
    for (let k = 1; k <= 16; k++) await page.mouse.move(200 + k * 5, 400 + k, { steps: 1 }); // just enough to go out (a right drag: a left one is the click's for the first 300 ms, `in_1765`)
    await page.mouse.up({ button: "right" });
    await page.waitForTimeout(1000); // fully out: the 3D view it entered
    seen.push(await dist());
    helds.push((await heldAt()).join());
    await zButton(); // back to the straight view
    await page.waitForTimeout(900);
  }
  const spread = Math.max(...seen) / Math.min(...seen);
  ok(new Set(helds).size === 1, `the same point is held each time: ${[...new Set(helds)].join(" | ")}`);
  ok(
    spread < 1.01,
    `the 3D view entered is the same each time: eye distances from the point held ${seen.map((x) => x.toFixed(0)).join(", ")} (spread ${spread.toFixed(3)})`,
  );
  // zoomed in on a detail and slid, then out: the part keeps about the size it had (`in_1760`), and the eye is not in it
  const corners = [[-20, -10, 0], [20, -10, 0], [20, 10, 0], [-20, 10, 0], [-20, -10, 20], [20, -10, 20], [20, 10, 20], [-20, 10, 20]];
  const size = async () => {
    const xs: number[] = [];
    for (const p of corners) xs.push((await ev<number[]>(`() => window.__proj3(${JSON.stringify(p)})`))[0]!);
    return Math.max(...xs) - Math.min(...xs);
  };
  await zButton();
  await page.waitForTimeout(900);
  await page.mouse.move(550, 360);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -150);
    await page.waitForTimeout(60);
  }
  await page.mouse.move(500, 300);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(540, 330, { steps: 5 });
  await page.mouse.up({ button: "middle" });
  await page.waitForTimeout(400);
  const wide0 = await size();
  await page.mouse.move(200, 400);
  await page.mouse.down({ button: "right" });
  for (let k = 1; k <= 16; k++) await page.mouse.move(200 + k * 5, 400 + k);
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(1400);
  const wide1 = await size();
  const eye = await ev<number[]>(`() => window.__cad.cam.eye`);
  ok(
    wide1 / wide0 < 1.25 && wide1 / wide0 > 0.75,
    `zoomed in and slid in a straight view, then out: the part is ${(wide1 / wide0).toFixed(2)} times the width it had (${wide0.toFixed(0)} to ${wide1.toFixed(0)} px)`,
  );
  ok(!(Math.abs(eye[0]!) < 20 && Math.abs(eye[1]!) < 10 && eye[2]! > 0 && eye[2]! < 20), `and the eye is not inside the part (${eye.map((v) => v.toFixed(1)).join(", ")})`);
  ok(errors.length === 0, `no errors in the page ${errors.join(" | ").slice(0, 300)}`);
  await close();
} finally {
  await S.stop();
}
finish();
