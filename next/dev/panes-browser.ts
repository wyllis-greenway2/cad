// A dev check in the real page (not a test, `in_1444`): one click on a pane of a world plane turns the view square to that plane, as the Z button does, and what is selected stays selected (`in_1764`).
//   node --experimental-strip-types dev/panes-browser.ts
import { S, ok, finish, evalIn } from "./page-lib.ts";
try {
  const { page, errors, close } = await S.open("");
  const ev = evalIn(page);
  await ev(
    `() => { window.__studio.change([{ id: "s1", kind: "sketchPolygon", params: { points: [[28, -16], [46, -16], [46, 0], [28, 0]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 10 }, inputs: ["s1"] }]); return 1; }`,
  );
  await ev(`() => window.__studio.settled()`);
  await page.waitForTimeout(800);
  // pick the body: its middle (off the panes, which stand about the origin)
  const mid = await ev<number[]>(`() => window.__proj3([37, -8, 10])`);
  await page.mouse.click(mid[0]!, mid[1]!);
  await page.waitForTimeout(400);
  const picked = () => ev<string>(`() => JSON.stringify(window.__selection.get())`);
  const before = await picked();
  console.log("body at", mid.map(Math.round).join(","));
  ok(before.includes("e1") || before.includes("body"), `the body is selected: ${before.slice(0, 120)}`);
  // a point of the floor pane (the XY plane's), well away from the body
  const pane = [550, 408]; // (the floor pane: the small square just in front of the origin, in the default view)
  console.log("pane at", pane.map(Math.round).join(","));
  const cam0 = await ev<any>(`() => ({ ortho: window.__cad.cam.ortho, go: !!window.__cad.go })`);
  await page.mouse.click(pane[0]!, pane[1]!);
  await page.waitForTimeout(1500);
  const cam1 = await ev<any>(`() => { const k = window.__cad.cam; return { ortho: k.ortho, pitch: k.pitch, go: !!window.__cad.go }; }`);
  const after = await picked();
  ok(cam0.ortho === null, "the view starts in 3D");
  ok(cam1.ortho !== null && !cam1.go, `one click on the pane turns the view square to it: straight (${cam1.ortho?.toFixed(1)} mm tall), pitch ${cam1.pitch.toFixed(2)}`);
  ok(after === before, `and what was selected is still selected: ${after.slice(0, 120)}`);
  ok(errors.length === 0, `no errors in the page ${errors.join(" | ").slice(0, 300)}`);
  await close();
} finally {
  await S.stop();
}
finish();
