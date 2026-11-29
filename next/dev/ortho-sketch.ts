// scaffolding: a sketch alone (no body), a straight view zoomed in close, then out into 3D by a drag: does the sketch stay where it is, at its size, and the eye above its plane?
import { S, evalIn } from "./page-lib.ts";
import * as cam from "../src/view/camera.ts";
const NOTCHES = (process.env.N ?? "0,4,8,12").split(",").map(Number);
const mk = (k: any) => ({ eye: k.eye, yaw: k.yaw, pitch: k.pitch, ortho: k.ortho, lens: k.lens }) as any;
for (const n of NOTCHES) {
  const { page, errors, close } = await S.open("", { width: 1280, height: 800 });
  const ev = evalIn(page), pg: any = page;
  await pg.click("[data-more='button']"); await page.waitForTimeout(150);
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("[data-item='open']")]);
  await fc.setFiles("/tmp/fz/model_11.cad"); await page.waitForTimeout(1500);
  const zButton = async () => {
    const b = await page.evaluate(() => { const e = [...document.querySelectorAll(".cadbtn")].find((x) => x.textContent?.trim().endsWith("Z"))!.getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
    await page.mouse.click(b.x, b.y);
  };
  await zButton(); await page.waitForTimeout(1300);
  // zoom in about a point of the sketch (the small circle's middle P2 = 49.98, 45.05)
  const at = await ev<number[]>(`() => window.__px([49.98, 45.05])`);
  console.log("point at", at.map(Math.round).join(","), "ortho before wheel", (await ev<any>(`() => window.__cad.cam.ortho`))?.toFixed(1)); await page.mouse.move(Math.min(1200, Math.max(80, at[0]!)), Math.min(720, Math.max(80, at[1]!)));
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, -150); await page.waitForTimeout(60); }
  await page.waitForTimeout(400);
  const k0 = await ev<any>(`() => window.__cad.cam`);
  const pts = [[28.6, 23.04, 0], [49.98, 45.05, 0], [6.97, 23.09, 0]];
  const sc = (k: any, p: number[]) => { const c = mk(k), a = cam.project(c, p as any, 1280, 800), r = cam.rightOf(c), b = cam.project(c, [p[0]! + r[0], p[1]! + r[1], p[2]! + r[2]], 1280, 800); return { x: a.x, y: a.y, px: Math.hypot(b.x - a.x, b.y - a.y) }; };
  const before = pts.map((p) => sc(k0, p));
  await page.mouse.move(300, 500); await page.mouse.down({ button: "right" });
  for (let k = 1; k <= 30; k++) await page.mouse.move(300 + k * 4, 500 + k * 2);
  await page.mouse.up({ button: "right" }); await page.waitForTimeout(1500);
  const k1 = await ev<any>(`() => window.__cad.cam`);
  const after = pts.map((p) => sc(k1, p));
  console.log(`zoom ${n}: ortho ${k0.ortho.toFixed(1)} mm tall (${(800 / k0.ortho).toFixed(1)} px/mm); after: eye height above the plane z=${k1.eye[2].toFixed(1)} mm; scale of the sketch x${(after[1]!.px / before[1]!.px).toFixed(2)}; the small circle's middle moves ${Math.hypot(after[1]!.x - before[1]!.x, after[1]!.y - before[1]!.y).toFixed(0)} px; behind the eye? ${after.map((a) => (cam.forwardDepth(mk(k1), [0, 0, 0]) < 0 ? "yes" : "no"))[0]}`);
  await close();
  if (errors.length) console.log("errors", errors.slice(0, 2));
}
await S.stop();
