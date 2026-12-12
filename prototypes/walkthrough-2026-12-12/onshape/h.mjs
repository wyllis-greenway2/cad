export * from '../lib.mjs';
import { model, see } from '../lib.mjs';
export const S = 11.885, ox = 700, oy = 450;
export const px = (r, z) => [ox + r * S, oy - z * S];
export async function profile(p) {
  await p.mouse.click(640, 400); await p.waitForTimeout(1500);
  await p.keyboard.press('l'); await p.waitForTimeout(600);
  const pts = [[10,0],[45,0],[45,10],[20,10],[20,25],[10,25]];
  const lens = [35,10,25,15,10,25];
  for (let i = 0; i < 6; i++) {
    const a = px(...pts[i]), b = px(...pts[(i+1)%6]);
    await p.mouse.move(a[0], a[1], {steps:4}); await p.waitForTimeout(250);
    await p.mouse.click(a[0], a[1]); await p.waitForTimeout(350);
    await p.mouse.move(b[0], b[1], {steps:6}); await p.waitForTimeout(350);
    if (i < 5) { await p.keyboard.type(String(lens[i])); await p.waitForTimeout(200); await p.keyboard.press('Enter'); }
    else await p.mouse.click(b[0], b[1]);
    await p.waitForTimeout(500);
  }
}
export const brief = async (p) => { const m = await model(p); return JSON.stringify({sel:m.selection,tool:m.tool&&m.tool.kind,op:m.op,panel:m.panel,msg:m.message,k:m.kernel,h:m.history.count+'/'+m.history.cursor, cam:m.camera}); };
export const titles = async (p) => (await see(p)).titled;
export async function clickExact(p, name) {
  const pos = await p.evaluate((name) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if (e.title === name && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, name);
  if (!pos) throw new Error('no ring bubble ' + name);
  await p.mouse.click(pos[0], pos[1]); await p.waitForTimeout(500);
}
export const ring = async (p, x, y, ...names) => { await p.mouse.click(x, y, {button:'right'}); await p.waitForTimeout(700); for (const n of names) { await clickExact(p, n); await p.waitForTimeout(400); } };
export async function flange(p, hv = true) {
  await profile(p);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.mouse.click(300,600); await p.waitForTimeout(400);
  await ring(p, 300, 250, 'Constraints', 'Dimension'); await p.waitForTimeout(800);
  await p.mouse.click(...px(10,0)); await p.waitForTimeout(600);
  await p.keyboard.down('Shift'); await p.mouse.click(700, 450); await p.keyboard.up('Shift'); await p.waitForTimeout(700);
  await p.mouse.click(758, 450); await p.waitForTimeout(600);
  await p.keyboard.press('Control+A'); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
  await p.mouse.click(300,600); await p.waitForTimeout(400);
  if (hv) for (const [name, mids] of [['Horizontal', [[27.5,0],[32.5,10],[15,25]]], ['Vertical', [[45,5],[20,17.5],[10,12.5]]]]) for (const m of mids) {
    await p.mouse.click(...px(...m)); await p.waitForTimeout(300);
    await ring(p, 300, 250, 'Constraints', name); await p.waitForTimeout(600);
    await p.keyboard.press('Escape'); await p.mouse.click(300,600); await p.waitForTimeout(300);
  }
  await p.mouse.click(...px(30,5)); await p.waitForTimeout(600);
  await ring(p, 300, 250, 'Shape', 'Revolve'); await p.waitForTimeout(800);
  await p.mouse.click(700, 250); await p.waitForTimeout(800);
  await p.keyboard.type('360'); await p.waitForTimeout(300);
  await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
}
export async function hole(p, cut = true) {
  await p.keyboard.press('Escape'); await p.mouse.click(200,700); await p.waitForTimeout(400);
  await p.keyboard.press('z'); await p.waitForTimeout(1500);
  const hx = 700 + 34*S;
  await p.mouse.click(hx, 450); await p.waitForTimeout(500);
  await p.keyboard.press('c'); await p.waitForTimeout(500);
  await p.mouse.click(hx, 450); await p.waitForTimeout(500);
  await p.mouse.move(hx+40, 450, {steps:5}); await p.waitForTimeout(500);
  await p.keyboard.type('9'); await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  if (cut) { await p.keyboard.type('-10'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); }
}
export const holePts = () => [0,1,2,3,4,5].map(i => [700 + 34*S*Math.cos(i*Math.PI/3) + 28, 450 - 34*S*Math.sin(i*Math.PI/3)]);
export async function holes6(p, depth = '-10') {
  await hole(p, false);
  await ring(p, 200, 300, 'Repeat', 'Round repeat'); await p.waitForTimeout(1200);
  await p.mouse.click(700 + 34*S + 13.5*S - 0.5, 450); await p.waitForTimeout(800);
  await p.mouse.click(700, 450); await p.waitForTimeout(800);
  await p.mouse.move(500, 700); await p.waitForTimeout(300);
  await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
  const s = await see(p); const m = /@(\d+),(\d+)/.exec(s.inputs[0]);
  await p.mouse.click(+m[1], +m[2]); await p.waitForTimeout(400); await p.keyboard.press('Control+A'); await p.keyboard.type('6'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  await p.mouse.click(700, 330); await p.waitForTimeout(400);
  const pts = holePts();
  await p.mouse.click(pts[0][0], pts[0][1]); await p.waitForTimeout(300);
  await p.keyboard.down('Shift'); for (const q of pts.slice(1)) { await p.mouse.click(q[0], q[1]); await p.waitForTimeout(300); } await p.keyboard.up('Shift');
  if (depth) { await p.keyboard.type(depth); await p.keyboard.press('Enter'); await p.waitForTimeout(4000); }
}
export async function finish(p) {
  const bx = 700 + 10*S, hx = 700 + 20*S;
  await p.mouse.click(bx, 450); await p.waitForTimeout(700);
  await p.keyboard.type('-2'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
  await p.keyboard.press('Escape'); await p.mouse.click(200, 800); await p.waitForTimeout(400);
  await p.mouse.click(hx, 450); await p.waitForTimeout(700);
  await p.keyboard.type('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
  await p.keyboard.press('Escape'); await p.mouse.click(200, 800); await p.waitForTimeout(400);
}
export const DL = '/home/user/cad/prototypes/walkthrough-2026-12-12/onshape/dl/';
export async function save(p, name) {
  await p.keyboard.press('Control+S'); await p.waitForTimeout(1200);
  const dl = p.waitForEvent('download', { timeout: 15000 });
  await p.getByRole('button', { name: 'Export', exact: true }).click();
  const d = await dl; const f = DL + (name || d.suggestedFilename()); await d.saveAs(f); await p.waitForTimeout(800); return [d.suggestedFilename(), f];
}
export async function load(p, file) {
  const fc = p.waitForEvent('filechooser', { timeout: 8000 });
  await p.keyboard.press('Control+O');
  const c = await fc; await c.setFiles(file); await p.waitForTimeout(6000);
}
export async function gasketSketch(p) {
  await p.keyboard.press('z'); await p.waitForTimeout(1200);
  if ((await model(p)).camera.el < 0) { await p.keyboard.press('z'); await p.waitForTimeout(1200); }
  await p.keyboard.press('c'); await p.waitForTimeout(500);
  await p.mouse.click(700, 450); await p.waitForTimeout(500);
  await p.mouse.move(900, 450, {steps:5}); await p.waitForTimeout(400);
  await p.keyboard.type('90'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.mouse.click(700, 450); await p.waitForTimeout(500);
  await p.mouse.move(800, 450, {steps:5}); await p.waitForTimeout(400);
  await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
}
export async function holes6b(p, depth, wantBottom) {
  await p.keyboard.press('Escape'); await p.mouse.click(200,700); await p.waitForTimeout(400);
  await p.keyboard.press('z'); await p.waitForTimeout(1500);
  if (((await model(p)).camera.el < 0) !== wantBottom) { await p.keyboard.press('z'); await p.waitForTimeout(1500); }
  const hx = 700 + 34*S;
  await p.mouse.click(hx, 450); await p.waitForTimeout(500);
  await p.keyboard.press('c'); await p.waitForTimeout(500);
  await p.mouse.click(hx, 450); await p.waitForTimeout(500);
  await p.mouse.move(hx+40, 450, {steps:5}); await p.waitForTimeout(500);
  await p.keyboard.type('9'); await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await ring(p, 200, 300, 'Repeat', 'Round repeat'); await p.waitForTimeout(1200);
  let s = await see(p); let m = /@(\d+),(\d+)/.exec(s.inputs[0]);
  await p.mouse.click(+m[1] - 35, +m[2] - 41); await p.waitForTimeout(800);
  await p.mouse.click(700, 450); await p.waitForTimeout(800);
  await p.mouse.move(500, 700); await p.waitForTimeout(300);
  await p.keyboard.press('Enter'); await p.waitForTimeout(1000);
  s = await see(p); m = /@(\d+),(\d+)/.exec(s.inputs[0]);
  await p.mouse.click(+m[1], +m[2]); await p.waitForTimeout(400); await p.keyboard.press('Control+A'); await p.keyboard.type('6'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  await p.mouse.click(700, 330); await p.waitForTimeout(400);
  const pts = holePts();
  await p.mouse.click(pts[0][0], pts[0][1]); await p.waitForTimeout(300);
  await p.keyboard.down('Shift'); for (const q of pts.slice(1)) { await p.mouse.click(q[0], q[1]); await p.waitForTimeout(300); } await p.keyboard.up('Shift');
  if (depth) { await p.keyboard.type(depth); await p.keyboard.press('Enter'); await p.waitForTimeout(4000); }
}
export async function dbl(p, x, y) { await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(50); await p.mouse.up(); await p.waitForTimeout(130); await p.mouse.down({clickCount:2}); await p.waitForTimeout(50); await p.mouse.up({clickCount:2}); await p.waitForTimeout(600); }
