import { open, see, model, under, shot, rclick, drag, clickTitle, clickText } from '../lib.mjs';
export { open, see, model, under, shot, rclick, drag, clickTitle, clickText };
export const w = (p, ms) => p.waitForTimeout(ms);
export const keys = async (p, s) => { for (const ch of s) { await p.keyboard.press(ch); await w(p, 70); } };
export const cam = async (p, l) => console.log(l, JSON.stringify((await model(p)).camera));
export const bar = async (p, l) => { const s = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')); console.log(l, 'BAR:', s.slice(0, 500)); return s; };
export const st = async (p, l) => { const m = await model(p); console.log(l, '| sel', JSON.stringify(m.selection)?.slice(0, 250), '| tool', JSON.stringify(m.tool)?.slice(0,80), '| op', JSON.stringify(m.op)?.slice(0, 160), '| msg', JSON.stringify(m.message), '| steps', m.history.count, m.history.cursor, '| vol', m.kernel?.volume?.toFixed?.(2), 'bbox', JSON.stringify(m.kernel?.bbox), 'f/e', m.kernel?.faces, m.kernel?.edges, JSON.stringify(m.kernel?.errors)); return m; };
export const ring = async (p, x, y, ...t) => { await rclick(p, x, y); await w(p, 700); for (const s of t) { await clickExact(p, s); await w(p, 400); } };
export async function clickExact(p, title) { const pos = await p.evaluate((t) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); if ((e.title === t || e.title.startsWith(t)) && r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, title);
  if (!pos) throw new Error('no title ' + title); await p.mouse.click(pos[0], pos[1]); await w(p, 500); return pos; }
export const titled = async p => (await see(p)).titled.join(' ; ');
export const cmds = p => p.evaluate(() => JSON.stringify(window.__cad.snapshot().project.commands));
export async function load(p, file) { const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.keyboard.press('Control+o')]); await fc.setFiles(file); await w(p, 5000); }
export const SW = '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/';
