import { open, see, model, under, shot, rclick } from '../lib.mjs';
export { open, see, model, under, shot, rclick };
export const W = (p, ms) => p.waitForTimeout(ms);
export async function tclick(p, title, exact = true) {
  const pos = await p.evaluate(([t, exact]) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if ((exact ? e.title === t : e.title.startsWith(t)) && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, [title, exact]);
  if (!pos) throw new Error('no title ' + title);
  await p.mouse.click(pos[0], pos[1]); await W(p, 500); return pos; }
export async function ring(p, x, y, ...ts) { await rclick(p, x, y); await W(p, 700); for (const t of ts) await tclick(p, t); await W(p, 900); }
export const type = async (p, s) => { for (const part of s.split(' ')) { if (part === 'Tab' || part === 'Enter') await p.keyboard.press(part); else await p.keyboard.type(part, { delay: 40 }); await W(p, 150); } };
export async function st(p, tag = '') { const m = await model(p); const s = await see(p);
  console.log(tag, JSON.stringify({ msg: m.message, sel: m.selection, tool: m.tool && (m.tool.kind || m.tool), op: m.op && (m.op.kind || m.op), vol: m.kernel?.volume, bbox: m.kernel?.bbox, n: m.history.count, cur: m.history.cursor, inputs: s.inputs }).slice(0, 900)); return { m, s }; }
export async function rels(p) { return p.evaluate(() => { const m = window.__cad.snapshot().project; const out = []; const walk = c => { if (c.type === 'batch') c.commands.forEach(walk); else if (c.type === 'addRelation') out.push(c.relation.kind + '(' + c.relation.parts.join(',') + ')' + (c.relation.value !== undefined ? '=' + c.relation.value : '')); else if (c.type === 'addPart') out.push('P:' + c.part.ref + ' ' + c.part.kind + ' ' + c.part.sketch + ' plane=' + c.part.plane + ' ' + (c.part.at ? c.part.at.map(v => +v.toFixed(2)).join(',') : '')); else out.push('CMD:' + JSON.stringify(c).slice(0, 160)); }; m.commands.slice(0, m.cursor).forEach(walk); return out; }); }
export const sx = X => 700 + 9.8 * X, sy = Y => 450 - 9.8 * Y;
export async function block(p) { await p.mouse.move(400, 600); await p.mouse.wheel(0, 300); await W(p, 800);
  await ring(p, 1000, 200, 'Sketch', 'Rectangle'); await p.mouse.click(700, 450); await W(p, 300); await p.mouse.move(850, 350, { steps: 5 }); await W(p, 300);
  await type(p, '60 Tab 40 Enter'); await W(p, 800); await tclick(p, 'Exit sketch', false); await W(p, 1800); await type(p, '15 Enter'); await W(p, 2500); }
export async function pocketSketch(p) { await block(p); await p.mouse.click(600, 500); await W(p, 800); await ring(p, 600, 500, 'Sketch', 'Rectangle'); await W(p, 1200);
  await p.mouse.click(800, 380); await W(p, 300); await p.mouse.move(1000, 250, { steps: 6 }); await W(p, 400); await type(p, '30 Tab 20 Enter'); await W(p, 1000);
  await rclick(p, 500, 600); await W(p, 600); await p.mouse.click(400, 700); await W(p, 500); }
export async function bubble(p, v, label) { const pos = await p.evaluate((label) => { const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const ns = [...document.querySelectorAll('[title="Type a new number"]')].filter(vis); if (!ns.length) return null; let n = ns[0];
  if (label) { const labs = [...document.querySelectorAll('[title]')].filter(e => vis(e) && e.title.startsWith(label)); if (!labs.length) return null; const q = labs[labs.length - 1].getBoundingClientRect(); n = ns.sort((a, b) => { const d = e => { const r = e.getBoundingClientRect(); return Math.hypot(r.x - q.x, r.y - q.y); }; return d(a) - d(b); })[0]; }
  const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, n.textContent]; }, label);
  if (!pos) return 'NO BUBBLE'; await p.mouse.click(pos[0], pos[1]); await W(p, 400); await p.keyboard.press('Control+a'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await W(p, 1200); return 'bubble was ' + pos[2]; }
export async function shiftClick(p, x, y) { await p.keyboard.down('Shift'); await p.mouse.click(x, y); await p.keyboard.up('Shift'); await W(p, 500); }
export async function pocket(p) { await pocketSketch(p);
  await p.mouse.click(800, 283); await W(p, 500); await shiftClick(p, 700, 254); await ring(p, 400, 650, 'Constraints', 'Dimension'); await bubble(p, '10'); await p.mouse.click(400, 700); await W(p, 500);
  await p.mouse.click(945, 380); await W(p, 500); await shiftClick(p, 1190, 450); await ring(p, 400, 650, 'Constraints', 'Dimension'); await bubble(p, '10'); await p.mouse.click(400, 700); await W(p, 500);
  await tclick(p, 'Exit sketch', false); await W(p, 2000); await p.keyboard.press('e'); await W(p, 800); await p.mouse.click(650, 490); await W(p, 1000); await type(p, '-8 Enter'); await W(p, 3000); }
export async function load(p, file) { const fc = p.waitForEvent('filechooser', { timeout: 8000 }); await p.keyboard.press('Control+o'); const c = await fc; await c.setFiles('/home/user/cad/prototypes/walkthrough-2026-12-12/precise-verify/' + file); await W(p, 4500); }
