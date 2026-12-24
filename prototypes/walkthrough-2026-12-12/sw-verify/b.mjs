import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact } from './h.mjs';
export const S = 3.735, sx = x => 700 + x * S, sy = y => 450 - y * S;
export async function plate(p) {
  await ring(p, 1100, 200, 'Sketch'); await p.mouse.move(900, 600); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await w(p, 150); }
  await ring(p, 1100, 200, 'Sketch', 'Rectangle');
  await p.mouse.click(702, 452); await w(p, 400); await p.mouse.move(900, 350, { steps: 8 }); await w(p, 300);
  await keys(p, '80'); await p.keyboard.press('Tab'); await keys(p, '50'); await p.keyboard.press('Enter'); await w(p, 900);
  await p.keyboard.press('Escape'); await w(p, 300);
  await ring(p, 1100, 600, 'Constraints', 'Fix'); await p.mouse.click(sx(0), sy(0)); await w(p, 600); await p.keyboard.press('Escape'); await w(p, 300);
  await clickExact(p, 'Exit sketch'); await w(p, 1200);
  await p.mouse.click(640, 560); await w(p, 600); await keys(p, '6'); await p.keyboard.press('Enter'); await w(p, 2500);
}
export async function flangeSketch(p) {
  await p.mouse.click(650, 540); await w(p, 700);
  await ring(p, 650, 540, 'Sketch'); await w(p, 1200);
  await ring(p, 1100, 650, 'Sketch', 'Rectangle');
  await p.mouse.click(sx(0) + 2, sy(0) + 2); await w(p, 400); await p.mouse.move(sx(10), sy(40), { steps: 8 }); await w(p, 300);
  await keys(p, '6'); await p.keyboard.press('Tab'); await keys(p, '50'); await p.keyboard.press('Enter'); await w(p, 900);
  await p.keyboard.press('Escape'); await w(p, 400);
}
export async function save(p, name) { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), (async () => { await p.keyboard.press('Control+s'); await w(p, 800); await p.keyboard.press('Enter'); })()]); await d.saveAs(name); await w(p, 500); await p.keyboard.press('Escape'); }
export async function flange(p) { await flangeSketch(p); await clickExact(p, 'Exit sketch'); await w(p, 1500);
  await p.mouse.move(765, 468); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -100); await w(p, 200); }
  await p.mouse.click(765, 468); await w(p, 700); const m = await model(p); if (!/loop/.test(JSON.stringify(m.selection))) console.log('WARN flange sel', JSON.stringify(m.selection));
  await keys(p, '34'); await p.keyboard.press('Enter'); await w(p, 3000);
  await p.mouse.move(765, 468); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await w(p, 200); } await w(p, 400); }
export async function top(p) { const c = (await model(p)).camera; const S = 1427.9 / c.dist; return { S, X: x => 700 + (x - c.target[0]) * S, Y: y => 450 - (y - c.target[1]) * S }; }
export async function holeSketch(p) { await p.mouse.click(600, 570); await w(p, 700); await ring(p, 600, 570, 'Sketch'); await w(p, 1500);
  const T = await top(p); await ring(p, 1150, 700, 'Sketch', 'Circle');
  await p.mouse.click(T.X(66), T.Y(14)); await w(p, 400); await p.mouse.move(T.X(70), T.Y(16), { steps: 5 }); await w(p, 400);
  await keys(p, '6.5'); await p.keyboard.press('Enter'); await w(p, 900); await p.keyboard.press('Escape'); await w(p, 400); return T; }
export const rels = async p => ((await cmds(p)).match(/"kind":"(distance|diameter|fixed|length)"[^}]*/g) || []).join('\n');
