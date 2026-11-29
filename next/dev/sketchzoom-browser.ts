// A dev check in the real page (not a test, `in_1444`): a sketch alone (no body), a straight view zoomed in close, then out into 3D by a drag: the eye ends above the sketch's plane, not through it, and the sketch is still in view (`in_1762`).
//   node --experimental-strip-types dev/sketchzoom-browser.ts
import { S, ok, finish, evalIn } from "./page-lib.ts";
import { writeFileSync } from "node:fs";
import * as cam from "../src/view/camera.ts";
// (the sketch of the human's model_11.cad: two circles and two tangent lines, no body)
const sketch = {"arcs": [], "circles": [{"c": "P1", "id": "K1", "r": 12.145119073236467}, {"c": "P2", "id": "K2", "r": 5.863779317714086}], "constraints": [{"id": "c1", "kind": "tangent", "parts": ["L1", "K2"]}, {"id": "c2", "kind": "tangent", "parts": ["L2", "K2"]}, {"id": "c3", "kind": "tangent", "parts": ["L2", "K1"]}, {"id": "c4", "kind": "tangent", "parts": ["L1", "K1"]}, {"id": "c5", "kind": "length", "parts": ["L1"], "value": 55}], "lines": [{"a": "P3", "b": "P4", "id": "L1"}, {"a": "P5", "b": "P6", "id": "L2"}], "points": [{"id": "P1", "x": 28.599545036148783, "y": 23.040288242721086}, {"id": "P2", "x": 49.97998740399643, "y": 45.05427451128644}, {"id": "P3", "x": 6.974759081296925, "y": 23.09429577077392}, {"id": "P4", "x": 52.55821265093832, "y": 53.870077818747504}, {"id": "P5", "x": 31.991203756206456, "y": 5.698697076035402}, {"id": "P6", "x": 59.61270840220675, "y": 49.3031312225152}]};
try {
  const { page, errors, close } = await S.open("", { width: 1280, height: 800 });
  const ev = evalIn(page),
    pg: any = page;
  writeFileSync("/tmp/sketchzoom.cad", JSON.stringify({ format: "cad-document", version: 1, parameters: {}, labels: {}, names: {}, drawings: { "world:2": sketch }, faces: {}, steps: [] }));
  await pg.click("[data-more='button']");
  await page.waitForTimeout(150);
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("[data-item='open']")]);
  await fc.setFiles("/tmp/sketchzoom.cad");
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => {
    const e = [...document.querySelectorAll(".cadbtn")].find((x) => x.textContent?.trim().endsWith("Z"))!.getBoundingClientRect();
    return { x: e.left + e.width / 2, y: e.top + e.height / 2 };
  });
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(1300);
  await page.mouse.move(1200, 100); // (zoomed about a point near a corner, as a hand does)
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -150);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(400);
  const k0 = await ev<any>(`() => window.__cad.cam`);
  await page.mouse.move(300, 500);
  await page.mouse.down({ button: "right" });
  for (let k = 1; k <= 30; k++) await page.mouse.move(300 + k * 4, 500 + k * 2);
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(1500);
  const k1 = await ev<any>(`() => window.__cad.cam`);
  const c1 = { eye: k1.eye, yaw: k1.yaw, pitch: k1.pitch, ortho: k1.ortho, lens: k1.lens } as any;
  const d = cam.project(c1, [k0.eye[0], k0.eye[1], 0], 1280, 800) // (the point of the plane at the middle of the screen before: it keeps its place);
  ok(k0.ortho < 20, `the straight view is zoomed in close: ${k0.ortho.toFixed(1)} mm tall`);
  ok(k1.ortho === null && k1.lens === 1, "the view is 3D again");
  ok(k1.eye[2] > 0, `the eye is above the sketch's plane, not through it: z = ${k1.eye[2].toFixed(1)} mm`);
  ok(d.depth > 0 && Math.abs(d.x - 640) < 100 && Math.abs(d.y - 400) < 100, `the sketch's plane is still in view, the point that was at the middle of the screen still near it: at ${d.x.toFixed(0)}, ${d.y.toFixed(0)} (${d.depth.toFixed(1)} mm ahead)`);
  ok(errors.length === 0, `no errors in the page ${errors.join(" | ").slice(0, 300)}`);
  await close();
} finally {
  await S.stop();
}
finish();
