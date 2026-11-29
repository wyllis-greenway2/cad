// scaffolding: from a perspective view moved by the hands (wheel in or out, slid, turned) into a straight view by the Z button: how big does the part look before and after, and where?
import { S, evalIn } from "./page-lib.ts";
const WHEELS = (process.env.W ?? "0,4,8,12,-6").split(",").map(Number);
import * as cam from "../src/view/camera.ts";
const mk = (k: any) => ({ eye: k.eye, yaw: k.yaw, pitch: k.pitch, ortho: k.ortho, lens: k.lens }) as any;
/** pixels per mm at a point, across the view (1100 x 720 page) */
const scaleAt = (k: any, p: number[]) => { const c = mk(k), a = cam.project(c, p as any, 1100, 720), r = cam.rightOf(c), b = cam.project(c, [p[0]! + r[0], p[1]! + r[1], p[2]! + r[2]], 1100, 720); return { px: Math.hypot(b.x - a.x, b.y - a.y), x: a.x, y: a.y, depth: a.depth }; };
for (const wv of WHEELS) {
  const { page, errors, close } = await S.open("");
  const ev = evalIn(page);
  await ev(`() => { window.__studio.change([{ id: "s1", kind: "sketchPolygon", params: { points: [[-20, -10], [20, -10], [20, 10], [-20, 10]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] }]); return 1; }`);
  await ev(`() => window.__studio.settled()`);
  await page.waitForTimeout(700);
  const zButton = async () => {
    const b = await page.evaluate(() => { const e = [...document.querySelectorAll(".cadbtn")].find((x) => x.textContent?.trim().endsWith("Z"))!.getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
    await page.mouse.click(b.x, b.y);
  };
  await page.mouse.move(550, 360);
  for (let i = 0; i < Math.abs(wv); i++) { await page.mouse.wheel(0, wv > 0 ? -150 : 150); await page.waitForTimeout(60); }
  if (process.env.PAN) { await page.mouse.move(500, 300); await page.mouse.down({ button: "middle" }); await page.mouse.move(540, 330, { steps: 5 }); await page.mouse.up({ button: "middle" }); }
  await page.waitForTimeout(500);
  const b = await ev<any>(`() => window.__cad.cam`);
  await zButton(); await page.waitForTimeout(1400);
  const a = await ev<any>(`() => window.__cad.cam`);
  const pts: [string, number[]][] = [["middle", [0, 0, 10]], ["top face", [0, 0, 20]], ["bottom face", [0, 0, 0]]];
  const row = pts.map(([n, p]) => { const s0 = scaleAt(b, p), s1 = scaleAt(a, p); return `${n} x${(s1.px / s0.px).toFixed(2)} (moves ${Math.hypot(s1.x - s0.x, s1.y - s0.y).toFixed(0)} px)`; }).join("; ");
  console.log(`wheel ${wv}${process.env.PAN ? " + slide" : ""}: eye ${Math.hypot(b.eye[0], b.eye[1], b.eye[2] - 10).toFixed(0)} mm from the middle; scale after / before: ${row}`);
  await close();
  if (errors.length) console.log("errors", errors.slice(0, 2));
}
await S.stop();
