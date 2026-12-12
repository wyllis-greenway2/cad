import { open, see, model, shot, rclick, clickTitle } from '../lib.mjs';
export * from '../lib.mjs';
export const W = (p, ms) => p.waitForTimeout(ms);
export async function ring(p, x, y, ...titles) { await rclick(p, x, y); await W(p, 600); for (const t of titles) { await clickTitle(p, t); await W(p, 300);} await W(p, 600); }
export async function msg(p) { const m = await model(p); return JSON.stringify({ msg: m.message, sel: m.selection, tool: m.tool && m.tool.kind, op: m.op, k: m.kernel, n: m.history.count, cur: m.history.cursor }); }
// world->screen read-only helper if available
export async function block(p) {
  await p.mouse.move(400, 600); await p.mouse.wheel(0, 300); await W(p, 800);
  await ringx(p, 1000, 200, 'Sketch', 'Rectangle'); await W(p, 800);
  await p.mouse.move(700, 450); await W(p, 200); await p.mouse.click(700, 450); await W(p, 300);
  await p.mouse.move(850, 350, { steps: 5 }); await W(p, 300);
  await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await W(p, 800);
}
export async function solid(p) { await block(p); await clickTitle(p, 'Exit sketch'); await W(p, 1800); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await W(p, 2500); }
export const titles = async p => JSON.stringify((await see(p)).titled.filter(t => !/^(Put this|Settings and|History:|Look along|The selected plane|Undo|Redo)/.test(t)));
export async function clickExact(p, title) {
  const pos = await p.evaluate((t) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      if (e.title === t && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, title);
  if (!pos) throw new Error('no exact title ' + title);
  await p.mouse.click(pos[0], pos[1]); await p.waitForTimeout(500); return pos; }
export async function ringx(p, x, y, ...titles) { await rclick(p, x, y); await W(p, 700); for (const t of titles) { await clickExact(p, t); await W(p, 400);} await W(p, 800); }
// after this: in sketch 2 on top face, rect (10.2,7.14)-(40.2,27.14); screen x=700+9.8X, y=450-9.8Y
export async function pocketSketch(p) { await solid(p); await p.mouse.click(600, 500); await W(p, 800); await ringx(p, 600, 500, 'Sketch', 'Rectangle'); await W(p, 1500);
  await p.mouse.move(800, 380); await W(p,300); await p.mouse.click(800, 380); await W(p, 300); await p.mouse.move(1000, 250, {steps:6}); await W(p, 400);
  await p.keyboard.type('30'); await p.keyboard.press('Tab'); await p.keyboard.type('20'); await p.keyboard.press('Enter'); await W(p, 1000); }
export const sx = X => 700 + 9.8 * X, sy = Y => 450 - 9.8 * Y;
export async function rels(p) { const m = JSON.parse(await p.evaluate(() => JSON.stringify(window.__cad.snapshot().project))); const out = []; const walk = c => { if (c.type === 'batch') c.commands.forEach(walk); else if (c.type === 'addRelation') out.push(c.relation.kind + '(' + c.relation.parts.join(',') + ')' + (c.relation.value !== undefined ? '=' + c.relation.value : '')); else if (c.type !== 'addPart') out.push('CMD:' + JSON.stringify(c).slice(0, 200)); }; m.commands.slice(0, m.cursor).forEach(walk); return out; }
// pocket left line dimensioned (10.2 locked) to block's left edge; selection = both
export async function dimLeft(p) { await pocketSketch(p); await rclick(p, 500, 600); await W(p, 600); await p.mouse.click(400, 700); await W(p, 500);
  await p.mouse.click(sx(10.2), sy(17)); await W(p, 500); await p.keyboard.down('Shift'); await p.mouse.click(sx(0), sy(20)); await p.keyboard.up('Shift'); await W(p, 600);
  await ringx(p, 400, 650, 'Constraints', 'Dimension'); await W(p, 800); }
export async function titlePos(p, starts) { return p.evaluate((starts) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      if (e.title.startsWith(starts) && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2, e.title]; } return null; }, starts); }
export async function setBubble(p, v) { const pos = await titlePos(p, 'Type a new number'); if (!pos) throw new Error('no bubble'); await p.mouse.click(pos[0], pos[1]); await W(p, 400); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await W(p, 900); }
// both pocket dims = 10: rect now (10,10)-(40,30)
export async function pocketDimmed(p) { await dimLeft(p); await setBubble(p, '10'); await p.mouse.click(400, 700); await W(p, 500);
  await p.mouse.click(sx(25), sy(7.14)); await W(p, 500); await p.keyboard.down('Shift'); await p.mouse.click(sx(50), sy(0)); await p.keyboard.up('Shift'); await W(p, 600);
  await ringx(p, 400, 650, 'Constraints', 'Dimension'); await W(p, 800); await setBubble(p, '10'); await p.mouse.click(400, 700); await W(p, 500); }
export async function pocket(p) { await pocketDimmed(p); await clickTitle(p, 'Exit sketch'); await W(p, 2000); await p.keyboard.press('e'); await W(p, 800); await p.mouse.click(650, 490); await W(p, 1000); await p.keyboard.type('-8'); await p.keyboard.press('Enter'); await W(p, 2500); }
// circle sketch (k_003) on pocket floor, d=12 at about (22,18); tool put away, nothing selected
export async function holeSketch(p) { await pocket(p); await p.mouse.click(650, 520); await W(p, 800); await ringx(p, 650, 520, 'Sketch', 'Circle'); await W(p, 1800);
  await p.mouse.move(sx(22), sy(18), {steps:4}); await W(p, 300); await p.mouse.click(sx(22), sy(18)); await W(p, 400); await p.mouse.move(sx(27), sy(20), {steps:4}); await W(p, 400);
  await p.keyboard.type('12'); await p.keyboard.press('Enter'); await W(p, 900); await rclick(p, 400, 650); await W(p, 600); await p.mouse.click(400, 700); await W(p, 500); }
export async function sel(p, pts) { let first = true; for (const [X, Y] of pts) { if (!first) await p.keyboard.down('Shift'); await p.mouse.click(sx(X), sy(Y)); if (!first) await p.keyboard.up('Shift'); first = false; await W(p, 450); } }
export async function centre(p, sk = 'k_003') { return p.evaluate((sk) => { const s = window.__cad.snapshot(); return JSON.stringify(s.world ? Object.keys(s.world) : null).slice(0, 300); }, sk); }
export async function partsOf(p, sk) { return p.evaluate((sk) => { const s = window.__cad.snapshot(); const out = []; const walk = c => { if (c.type === 'batch') c.commands.forEach(walk); else if (c.type === 'addPart' && (!sk || c.part.sketch === sk)) out.push(`${c.part.ref} ${c.part.kind} ${c.part.sketch} plane=${c.part.plane} ${c.part.at ? c.part.at.map(v => +v.toFixed(3)).join(',') : ''}`); }; s.project.commands.slice(0, s.project.cursor).forEach(walk); return out; }, sk); }
export async function con(p, pts, name, at = [36, 13]) { await p.mouse.click(400, 700); await W(p, 400); await sel(p, pts); const s = JSON.stringify((await model(p)).selection); await ringx(p, sx(at[0]), sy(at[1]), 'Constraints', name); await W(p, 800); const m = await model(p); console.log('CON', name, s, '=>', m.message, '|', (await rels(p)).slice(-1)[0]); if (m.message && /Click it/.test(m.message)) { await p.keyboard.press('Escape'); await W(p, 300); } }
// solved positions of drawn corners, by projecting nothing: read scene parts if exposed
export async function solved(p, re) { return p.evaluate((re) => { const c = window.__cad; const s = c.snapshot(); const w = s.world; const out = []; const parts = (w && (w.parts || w[0])) || []; const arr = Array.isArray(parts) ? parts : Object.values(parts); for (const q of arr) { if (q && q.ref && new RegExp(re).test(q.ref) && q.at) out.push(q.ref + ' ' + q.at.map(v => +v.toFixed(3)).join(',')); } return out.length ? out : JSON.stringify(w).slice(0, 400); }, re); }
export async function holeCentred(p) { await holeSketch(p); await ringx(p, sx(36), sy(13), 'Sketch', 'Line'); await W(p, 600);
  await p.mouse.move(sx(13), sy(12), {steps:5}); await W(p, 300); await p.mouse.click(sx(13), sy(12)); await W(p, 400);
  await p.mouse.move(sx(37), sy(27), {steps:8}); await W(p, 400); await p.mouse.click(sx(37), sy(27)); await W(p, 800); await rclick(p, sx(36), sy(13)); await W(p, 500);
  await con(p, [[13, 12], [10, 10]], 'Coincident'); await con(p, [[37, 27], [40, 30]], 'Coincident'); await con(p, [[22, 18], [20, 16]], 'Midpoint'); await p.mouse.click(400, 700); await W(p, 400); }
export async function hole(p) { await holeCentred(p); await clickTitle(p, 'Exit sketch'); await W(p, 2000); await p.mouse.click(740, 817); await W(p, 2000);
  await p.mouse.click(sx(23), sy(21)); await W(p, 600); await p.keyboard.down('Shift'); await p.mouse.click(sx(27), sy(19)); await p.keyboard.up('Shift'); await W(p, 600);
  await p.keyboard.type('-7'); await p.keyboard.press('Enter'); await W(p, 2500); }
export async function load(p, file) { const fc = p.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null); await p.keyboard.press('Control+o'); let c = await fc;
  if (!c) throw new Error('no file chooser on Ctrl+O'); await c.setFiles('/home/user/cad/prototypes/walkthrough-2026-12-12/precise/' + file); await W(p, 4000); }
export async function lineAt(p, a, b) { await p.mouse.move(sx(a[0]), sy(a[1]), {steps:4}); await W(p, 250); await p.mouse.click(sx(a[0]), sy(a[1])); await W(p, 300); await p.mouse.move(sx(b[0]), sy(b[1]), {steps:6}); await W(p, 300); await p.mouse.click(sx(b[0]), sy(b[1])); await W(p, 600); }
export async function arcAt(p, a, b, m) { await p.mouse.move(sx(a[0]), sy(a[1]), {steps:4}); await W(p, 250); await p.mouse.click(sx(a[0]), sy(a[1])); await W(p, 300); await p.mouse.move(sx(b[0]), sy(b[1]), {steps:4}); await W(p, 250); await p.mouse.click(sx(b[0]), sy(b[1])); await W(p, 300); await p.mouse.move(sx(m[0]), sy(m[1]), {steps:4}); await W(p, 300); await p.mouse.click(sx(m[0]), sy(m[1])); await W(p, 600); }
export async function slotDrawn(p) { await load(p, 'part1.cad.json'); await p.mouse.click(sx(50), sy(35)); await W(p, 600); await ringx(p, sx(50), sy(36), 'Sketch', 'Line'); await W(p, 1200);
  await lineAt(p, [18, 32], [37, 32]); await lineAt(p, [18, 38], [37, 38]); await rclick(p, sx(50), sy(36)); await W(p, 500);
  await ringx(p, sx(50), sy(36), 'Sketch', 'Curve'); await W(p, 800); await arcAt(p, [37, 32], [37, 38], [40, 35]); await arcAt(p, [18, 38], [18, 32], [15, 35]); await rclick(p, sx(50), sy(36)); await W(p, 500); await p.mouse.click(400, 700); await W(p, 400); }
export async function setB(p, label, v) { const pos = await p.evaluate((label) => { const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
    const all = [...document.querySelectorAll('[title]')].filter(vis); const labs = all.filter(e => e.title.startsWith(label)); if (!labs.length) return null; const lab = labs[labs.length - 1]; const n = lab.querySelector('[title="Type a new number"]') || all.filter(e => e.title === 'Type a new number').sort((a, b) => { const d = e => { const r = e.getBoundingClientRect(), q = lab.getBoundingClientRect(); return Math.hypot(r.x - q.x, r.y - q.y); }; return d(a) - d(b); })[0]; if (!n) return null; const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, lab.title]; }, label);
  if (!pos) throw new Error('no bubble ' + label); await p.mouse.click(pos[0], pos[1]); await W(p, 400); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await W(p, 900); return pos[2]; }
export async function slotCon(p) { await slotDrawn(p); const A = [50, 36];
  await con(p, [[40, 35], [30, 32]], 'Tangent', A); await con(p, [[40, 35], [30, 38]], 'Tangent', A); await con(p, [[15, 35], [30, 32]], 'Tangent', A); await con(p, [[15, 35], [30, 38]], 'Tangent', A);
  await con(p, [[30, 32]], 'Horizontal', A); await con(p, [[30, 32], [30, 38]], 'Dimension', A); await setB(p, 'Distance', '6'); await con(p, [[30, 32]], 'Dimension', A); await setB(p, 'Length', '25-6');
  await con(p, [[30, 38], [50, 40]], 'Dimension', A); await setB(p, 'Distance', '2'); }
export async function save(p, file) { await p.keyboard.press('Control+s'); await W(p, 1200); const dl = p.waitForEvent('download', { timeout: 8000 }); await p.keyboard.press('Enter'); const d = await dl; await d.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/precise/' + file); await W(p, 800); }
export const free = async (p, l) => console.log('  DOF', l, '|', (await see(p)).text.match(/(Free[^|]*|Fully[^|]*|[^|]*ways[^|]*|[^|]*constrained[^|]*|[^|]*held[^|]*)/i)?.[0], '| msg', (await model(p)).message);
