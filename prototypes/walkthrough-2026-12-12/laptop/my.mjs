import { open, see, model, shot, rclick, clickTitle, clickText, under } from '../lib.mjs';
export * from '../lib.mjs';
export const M = async (p, t) => { const m = await model(p); console.log(t, JSON.stringify({sel:m.selection,tool:m.tool&&m.tool.kind,op:m.op&&{kind:m.op.kind,typed:m.op.typed,value:m.op.value},msg:m.message,k:m.kernel,h:m.history.count+'/'+m.history.cursor,cam:m.camera,focus:m.focus})); return m; };
// sketch: rect 60x40 with corner at origin, circle d10 at its middle. Returns px per mm.
export async function sketchPart(p, { ring = async (x,y)=>rclick(p,x,y) } = {}) {
  const vp = p.viewportSize(); const cx = vp.width/2, cy = vp.height/2;
  await ring(cx+150, cy+150); await p.waitForTimeout(600);
  await clickTitle(p, 'Sketch'); await clickTitle(p, 'Rectangle'); await p.waitForTimeout(900);
  const m0 = await model(p); const c = m0.camera; 
  await p.mouse.click(cx, cy); await p.mouse.move(cx+100, cy-60, {steps:5}); await p.waitForTimeout(300);
  await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
}
// find screen extent of the thing under (x,y) by scanning for the same ref
export async function extent(p, x, y, step = 6) {
  const ref = async (x, y) => { try { const a = JSON.parse(await under(p, x, y)); return a.find(c=>c.kind==='face')?.ref || a[0]?.ref; } catch { return null; } };
  const r0 = await ref(x, y); const vp = p.viewportSize();
  let l = x, r = x, t = y, b = y;
  while (l - step > 0 && await ref(l - step, y) === r0) l -= step;
  while (r + step < vp.width && await ref(r + step, y) === r0) r += step;
  const mx = (l + r) / 2;
  while (t - step > 0 && await ref(mx, t - step) === r0) t -= step;
  while (b + step < vp.height && await ref(mx, b + step) === r0) b += step;
  return { ref: r0, l, r, t, b, cx: (l + r) / 2, cy: (t + b) / 2 };
}
export async function pinch(p, total) { await p.keyboard.down('Control'); const n = 8; for (let i = 0; i < n; i++) { await p.mouse.wheel(0, total / n); await p.waitForTimeout(20); } await p.keyboard.up('Control'); await p.waitForTimeout(400); }
export async function scroll(p, dx, dy) { const n = 10; for (let i = 0; i < n; i++) { await p.mouse.wheel(dx / n, dy / n); await p.waitForTimeout(16); } await p.waitForTimeout(400); }
// scan the screen for refs; returns map ref -> list of points
export async function scan(p, step = 40, kinds = null) {
  const vp = p.viewportSize(); const out = {};
  for (let y = 60; y < vp.height - 110; y += step) for (let x = 20; x < vp.width - 20; x += step) {
    let a; try { a = JSON.parse(await under(p, x, y)); } catch { continue; }
    const c = a[0]; if (!c || (kinds && !kinds.includes(c.kind))) continue; (out[c.ref] ||= []).push([x, y]);
  }
  return out;
}
export const mid = (pts) => { const s = pts.slice().sort((a,b)=>a[1]-b[1]||a[0]-b[0]); // pick point nearest centroid
  const cx = pts.reduce((s,q)=>s+q[0],0)/pts.length, cy = pts.reduce((s,q)=>s+q[1],0)/pts.length; return pts.slice().sort((a,b)=>Math.hypot(a[0]-cx,a[1]-cy)-Math.hypot(b[0]-cx,b[1]-cy))[0]; };
// whole sketch: rect + circle, exit. leaves 3D view
export async function sketchAll(p, opts = {}) {
  await sketchPart(p, opts); const vp = p.viewportSize();
  await p.mouse.move(vp.width/2, vp.height/2); await pinch(p, 60);
  const e = await extent(p, vp.width/2 + 20, vp.height/2 - 20);
  await p.keyboard.press('c'); await p.waitForTimeout(400);
  await p.mouse.click(e.cx, e.cy); await p.mouse.move(e.cx+20, e.cy, {steps:3}); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await clickTitle(p,'Exit sketch'); await p.waitForTimeout(1500);
}
export async function find(p, re, step = 12) { const s = await scan(p, step); const k = Object.keys(s).filter(k => re.test(k)); return k.map(k => [k, mid(s[k])]); }
export async function extrudePlate(p) {
  const sc = await scan(p, 14); const pts = (sc['d/loop@e_001.s0']||[]).sort((a,b)=>a[0]-b[0]); if (!pts.length) throw new Error('plate region not found');
  const pt = pts[Math.floor(pts.length*0.2)]; console.log('plate click', pt, 'of', pts.length); await p.mouse.click(...pt); await p.waitForTimeout(400); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
}
export const VEDGE = /^b\/[^/]+\/e@(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)~\1,\2,(?!\3)/;
export async function fillets(p) {
  for (let i = 0; i < 2; i++) { const v = await find(p, VEDGE, 8); if (!v.length) throw new Error('no vertical edge'); await p.mouse.click(...v[0][1]); await p.waitForTimeout(500); await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
}
