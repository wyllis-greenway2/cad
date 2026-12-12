import { model } from '../lib.mjs';
import { open, st, txt, shot, rclick, drag, clickTitle, type } from './h.mjs';
export async function ring(p, x, y, ...titles) { await rclick(p, x, y); await p.waitForTimeout(600); for (const t of titles) { await clickTitle(p, t); await p.waitForTimeout(400); } }
export async function zoomOut(p, n = 6) { await p.mouse.move(900, 600); for (let i = 0; i < n; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(150); } }
// plate sketch 80x50 from origin, scale after zoomOut(6): 3.735 px/mm, origin 700,450
export async function plateSketch(p) {
  await ring(p, 1100, 200, 'Sketch'); await zoomOut(p);
  await ring(p, 1100, 200, 'Sketch', 'Rectangle');
  await p.mouse.click(702, 452); await p.waitForTimeout(400);
  await p.mouse.move(900, 350, { steps: 8 }); await p.waitForTimeout(300);
  await type(p, '80'); await p.keyboard.press('Tab'); await type(p, '50'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
}
export const S = 3.735; export const sx = x => 700 + x * S; export const sy = y => 450 - y * S;
export const cmds = p => p.evaluate(() => JSON.stringify(window.__cad.snapshot().project.commands));
export const rels = async p => ((await cmds(p)).match(/"kind":"[a-zA-Z]+","parts"[^}]*/g) || []).join('\n');
export const pts = async p => ((await cmds(p)).match(/"at":\[[^\]]*\]/g) || []).join(' ');
export const bar = async (p, l) => { const s = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')); console.log(l, 'BAR:', s); return s; };
export async function plateFixed(p) { await plateSketch(p); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await ring(p, 1100, 600, 'Constraints', 'Fix'); await p.mouse.click(sx(0), sy(0)); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
export async function plate(p) { await plateFixed(p); await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1200);
  await p.mouse.click(640, 560); await p.waitForTimeout(600); await type(p, '6'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); }
import { under as _under } from './h.mjs';
export async function find(p, re, x0, y0, x1, y1, step = 6) { // first screen point whose top candidate matches
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) { const u = JSON.parse(await _under(p, x, y)); if (u[0] && re.test(u[0].ref)) return [x, y, u[0].ref]; } return null; }
export async function flangeSketch(p, esc = true) { await plate(p);
  await p.mouse.click(650, 540); await p.waitForTimeout(700);
  await ring(p, 650, 540, 'Sketch'); await p.waitForTimeout(1200);
  await ring(p, 1100, 650, 'Sketch', 'Rectangle');
  await p.mouse.click(sx(0)+2, sy(0)+2); await p.waitForTimeout(400);
  await p.mouse.move(sx(10), sy(40), { steps: 8 }); await p.waitForTimeout(300);
  await type(p, '6'); await p.keyboard.press('Tab'); await type(p, '50'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  if (esc) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); } }
export async function flange(p) { await flangeSketch(p, true);
  await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500);
  await p.mouse.move(765, 468); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(200); }
  await p.mouse.click(765, 468); await p.waitForTimeout(700); await type(p, '34'); await p.waitForTimeout(300); }
export async function bracket(p) { await flange(p); await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
  await p.mouse.move(765, 468); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(200); } await p.waitForTimeout(400); }
// top view mapping (after a Z straight view): world x,y -> screen
export async function top(p) { const c = await p.evaluate(() => { const c = window.__cad.snapshot().camera; return { d: c.distance, t: c.target }; }); const S = 1427.9 / c.d;
  return { S, X: x => 700 + (x - c.t[0]) * S, Y: y => 450 - (y - c.t[1]) * S }; }
export async function holeSketch(p) { await bracket(p);
  await p.mouse.click(600, 570); await p.waitForTimeout(700); await ring(p, 600, 570, 'Sketch'); await p.waitForTimeout(1500);
  const T = await top(p); await ring(p, 1150, 700, 'Sketch', 'Circle');
  await p.mouse.click(T.X(66), T.Y(14)); await p.waitForTimeout(400); await p.mouse.move(T.X(70), T.Y(16), { steps: 5 }); await p.waitForTimeout(400);
  await type(p, '6.5'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await p.keyboard.press('Escape'); await p.waitForTimeout(400); return T; }
export async function dimTo(p, T, cx, cy, ex, ey, v) { await p.mouse.click(300, 750); await p.waitForTimeout(400);
  await p.mouse.click(T.X(cx), T.Y(cy)); await p.waitForTimeout(500);
  await p.keyboard.down('Control'); await p.mouse.click(T.X(ex), T.Y(ey)); await p.keyboard.up('Control'); await p.waitForTimeout(600);
  try { await clickTitle(p, "Type a new number"); } catch (e) { await shot(p, "dbg3.png"); console.log(JSON.stringify((await model(p)).selection)); throw e; } await p.waitForTimeout(400); await p.keyboard.press("Control+a"); await type(p, v); await p.keyboard.press('Enter'); await p.waitForTimeout(1000); }
export async function holes(p) { const T = await holeSketch(p);
  await dimTo(p, T, 66.03, 14.01, 80, 30, '12'); await dimTo(p, T, 68, 14.01, 40, 0, '12');
  await p.mouse.click(300, 750); await p.waitForTimeout(400);
  await p.keyboard.press('c'); await p.waitForTimeout(500);
  await p.mouse.click(T.X(64), T.Y(35)); await p.waitForTimeout(400); await p.mouse.move(T.X(67), T.Y(33), { steps: 5 }); await p.waitForTimeout(400);
  await type(p, '6.5'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const cc = JSON.parse(await cmds(p)); const flat = []; const walk = c => { if (c.commands) c.commands.forEach(walk); else flat.push(c); }; cc.forEach(walk);
  const [x, y] = flat.filter(c => c.type === 'addPart' && /\.c$/.test(c.part.ref)).pop().part.at; console.log("circle2 centre", x, y); await shot(p, "dbg2.png");
  await dimTo(p, T, x, y, 80, 30, '12'); await dimTo(p, T, 68, y, 40, 50, '12');
  await p.mouse.click(300, 750); await p.waitForTimeout(400); return T; }
export async function clickExact(p, title) { const pos = await p.evaluate((t) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); if (e.title === t && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, title);
  if (!pos) throw new Error('no exact title ' + title); await p.mouse.click(pos[0], pos[1]); await p.waitForTimeout(500); return pos; }
export async function ringX(p, x, y, ...titles) { await rclick(p, x, y); await p.waitForTimeout(600); for (const t of titles) await clickExact(p, t); }
export async function cutHoles(p) { const T = await holes(p); await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500);
  await p.mouse.move(560, 570); for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(200); } await p.waitForTimeout(500);
  const d1 = await find(p, /disk@e_033/, 200, 300, 1200, 800, 9), d2 = await find(p, /disk@e_037/, 200, 300, 1200, 800, 9);
  await p.mouse.click(d1[0], d1[1] + 4); await p.waitForTimeout(600);
  await p.keyboard.down('Control'); await p.mouse.click(d2[0], d2[1] + 4); await p.keyboard.up('Control'); await p.waitForTimeout(600); return [d1, d2]; }
export async function plateHoles(p) { await cutHoles(p); await type(p, '-6'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
  await p.mouse.move(560, 570); for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(200); } await p.waitForTimeout(500); }
export async function flangeHoleSketch(p) { await plateHoles(p);
  await p.mouse.click(760, 420); await p.waitForTimeout(600); await ringX(p, 760, 420, 'Sketch', 'Circle'); await p.waitForTimeout(1500);
  await p.mouse.click(790, 380); await p.waitForTimeout(400); await p.mouse.move(800, 370, { steps: 5 }); await p.waitForTimeout(400);
  await type(p, '10'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const dim = async (cx, cy, ex, ey, v) => { await p.mouse.click(300, 750); await p.waitForTimeout(400); await p.mouse.click(cx, cy); await p.waitForTimeout(500);
    await p.keyboard.down('Control'); await p.mouse.click(ex, ey); await p.keyboard.up('Control'); await p.waitForTimeout(600);
    await clickTitle(p, 'Type a new number'); await p.waitForTimeout(400); await p.keyboard.press('Control+a'); await type(p, v); await p.keyboard.press('Enter'); await p.waitForTimeout(1000); };
  await dim(790, 380, 698.5, 335, '25'); await dim(794.5, 380, 750, 296.4, '20'); await p.mouse.click(300, 750); await p.waitForTimeout(400); }
export async function flangeHole(p) { await flangeHoleSketch(p); await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(1500);
  const d = await find(p, /disk@e_044/, 680, 330, 860, 480, 4); if (!d) throw new Error('no flange disc');
  await p.mouse.click(d[0], d[1]); await p.waitForTimeout(700); return d; }
export async function withFlangeHole(p) { await flangeHole(p); await type(p, '-6'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500); }
export async function load(p, file = '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket.cad.json') {
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.keyboard.press('Control+o')]);
  await fc.setFiles(file); await p.waitForTimeout(5000); }
export async function fillets3(p) { await load(p);
  for (const [i, [x, y]] of [[438, 556], [586, 650], [850, 380]].entries()) { if (i) await p.keyboard.down('Control'); await p.mouse.click(x, y); if (i) await p.keyboard.up('Control'); await p.waitForTimeout(500); }
  await type(p, '3'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000); }
export const s2 = async (p, l) => { const m = await model(p); console.log(l, '| sel', JSON.stringify(m.selection).slice(0, 160), '| tool', m.tool?.kind, '| op', m.op?.kind, m.op?.typed, '| msg', JSON.stringify(m.message), '| steps', m.history.count, m.history.cursor, '| vol', m.kernel?.volume?.toFixed(2), 'bbox', JSON.stringify(m.kernel?.bbox?.max), 'f/e', m.kernel?.faces, m.kernel?.edges, JSON.stringify(m.kernel?.errors)); return m; };
export const b2 = async (p, l) => { const s = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')); console.log(l, 'BAR:', s.replace(/History \| Sketches \| Bodies.*Sketch 2 \| /, '[hist] ').slice(0, 400)); };
