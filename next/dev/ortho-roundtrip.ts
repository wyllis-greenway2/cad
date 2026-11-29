// scaffolding: into a straight view, zoom and pan in it, out again: where does the eye land, and how big does the part look before and after?
import { S, evalIn } from "./page-lib.ts";
const ZOOMS = (process.env.Z ?? "0,3,6,10,-4").split(",").map(Number);
try {
  const { page, errors, close } = await S.open("");
  const ev = evalIn(page);
  await ev(`() => { window.__studio.change([{ id: "s1", kind: "sketchPolygon", params: { points: [[-20, -10], [20, -10], [20, 10], [-20, 10]] }, inputs: [] }, { id: "e1", kind: "extrude", params: { d: 20 }, inputs: ["s1"] }]); return 1; }`);
  await ev(`() => window.__studio.settled()`);
  await page.waitForTimeout(600);
  const zButton = async () => {
    const b = await page.evaluate(() => { const e = [...document.querySelectorAll(".cadbtn")].find((x) => x.textContent?.trim().endsWith("Z"))!.getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
    await page.mouse.click(b.x, b.y);
  };
  const corners = [[-20, -10, 0], [20, -10, 0], [20, 10, 0], [-20, 10, 0], [-20, -10, 20], [20, -10, 20], [20, 10, 20], [-20, 10, 20]];
  const shot = async () => {
    const c = await ev<any>(`() => { const k = window.__cad.cam; return { eye: k.eye, ortho: k.ortho, lens: k.lens, yaw: k.yaw, pitch: k.pitch }; }`);
    const ps: number[][] = [];
    for (const p of corners) ps.push(await ev<number[]>(`() => window.__proj3(${JSON.stringify(p)})`));
    const xs = ps.map((p) => p[0]!), ys = ps.map((p) => p[1]!);
    return { c, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
  };
  for (const z of ZOOMS) {
    await zButton(); await page.waitForTimeout(1000);
    await page.mouse.move(550, 360);
    for (let i = 0; i < Math.abs(z); i++) { await page.mouse.wheel(0, z > 0 ? -150 : 150); await page.waitForTimeout(60); }
    if (z !== 0) { await page.mouse.move(500, 300); await page.mouse.down({ button: "middle" }); await page.mouse.move(540, 330, { steps: 5 }); await page.mouse.up({ button: "middle" }); }
    await page.waitForTimeout(400);
    const before = await shot();
    await page.mouse.move(200, 400); await page.mouse.down({ button: "right" });
    for (let k = 1; k <= 16; k++) await page.mouse.move(200 + k * 5, 400 + k);
    await page.mouse.up({ button: "right" });
    await page.waitForTimeout(1400);
    const after = await shot();
    const e = after.c.eye as number[], inside = Math.abs(e[0]!) < 20 && Math.abs(e[1]!) < 10 && e[2]! > 0 && e[2]! < 20;
    const dist = Math.hypot(e[0]!, e[1]!, e[2]! - 10);
    console.log(`zoom ${z}: ortho ${before.c.ortho?.toFixed(1)} mm tall; part ${before.w.toFixed(0)}x${before.h.toFixed(0)} px at ${before.cx.toFixed(0)},${before.cy.toFixed(0)}  ->  3D: eye ${dist.toFixed(0)} mm from the part's middle${inside ? " (INSIDE the part)" : ""}, lens ${after.c.lens}, part ${after.w.toFixed(0)}x${after.h.toFixed(0)} px at ${after.cx.toFixed(0)},${after.cy.toFixed(0)}`);
  }
  console.log("errors", errors.slice(0, 2));
  await close();
} finally { await S.stop(); }
