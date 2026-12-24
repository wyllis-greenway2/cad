import { open, see, model, shot, rclick, drag, clickTitle, clickText, under } from '../lib.mjs';
export { open, see, model, shot, rclick, drag, clickTitle, clickText, under };
export const M = async (p, t) => { const m = await model(p); console.log(t, JSON.stringify({sel:m.selection, tool:m.tool&&m.tool.kind, op:m.op&&{kind:m.op.kind,typed:m.op.typed,value:m.op.value}, msg:m.message, k:m.kernel, h:[m.history.count,m.history.cursor], panel:m.panel})); return m; };
export const titles = async (p) => (await see(p)).titled;
export const text = async (p) => (await see(p)).text;
// project a world point to the screen through the app's own camera, read-only
export const scr = (p, pt) => p.evaluate((pt) => { const c = window.__cad; for (const k of ['project','toScreen','worldToScreen','screenOf']) if (typeof c[k]==='function') return c[k](pt); return null; }, pt);
export async function box(p) { // 70x45x25 from the origin, then zoomed out
  await p.mouse.move(700,300);
  await p.keyboard.press('r'); await p.waitForTimeout(500);
  await p.mouse.click(700,450); await p.waitForTimeout(500);
  await p.mouse.move(800,580); await p.waitForTimeout(300);
  await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('e'); await p.waitForTimeout(500); await p.keyboard.type('25'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
}
