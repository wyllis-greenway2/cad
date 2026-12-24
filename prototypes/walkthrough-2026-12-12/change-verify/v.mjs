import { open, see, model, shot, rclick, clickTitle, clickText, under } from '../lib.mjs';
export { open, see, model, shot, rclick, clickTitle, clickText, under };
export const DIR = '/home/user/cad/prototypes/walkthrough-2026-12-12/change/';
export const px = (p, w) => p.evaluate((w) => { const r = window.__cad.project(w); return Array.isArray(r) ? r : [r.x, r.y]; }, w);
export const w = (p, ms) => p.waitForTimeout(ms);
export async function info(p, tag) {
  const m = await model(p); const k = m.kernel || {}; const b = k.bbox;
  console.log(`## ${tag}: vol=${k.volume && k.volume.toFixed(2)} bbox=${b ? JSON.stringify([b.min.map(n=>+n.toFixed(2)), b.max.map(n=>+n.toFixed(2))]) : null} faces=${k.faces} cur=${m.history.cursor}/${m.history.count} sel=${JSON.stringify(m.selection)} tool=${JSON.stringify(m.tool)} op=${JSON.stringify(m.op)?.slice(0,200)} panel=${JSON.stringify(m.panel)} msg=${JSON.stringify(m.message)} err=${JSON.stringify(k.errors)}`);
  return m;
}
export async function txt(p, tag) { const s = await see(p); console.log(`-- ${tag} TEXT: ${s.text}` + (s.inputs.length ? ' INPUTS ' + s.inputs.join(';') : '')); return s; }
export async function loadFile(p, name) { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.keyboard.press('Control+o')]); await fc.setFiles(DIR + name); await w(p, 4500); }
export async function typ(p, s) { await p.keyboard.type(s, { delay: 50 }); await w(p, 400); }
export async function cw(p, pt, o) { const [x, y] = await px(p, pt); await p.mouse.click(x, y, o); await w(p, 600); return [x, y]; }
export async function hist(p) { await p.mouse.click(32, 32); await w(p, 1000); }
export async function rowBox(p, label, nth = 0) { const l = p.locator('.cad-window').getByText(label, { exact: true }).nth(nth); await l.scrollIntoViewIfNeeded(); await w(p, 300); return l.boundingBox(); }
export async function rowBtn(p, label, title, nth = 0) {
  const b = await rowBox(p, label, nth); const y = b.y + b.height / 2; await p.mouse.move(b.x + 5, y); await w(p, 500);
  const pos = await p.evaluate(([y, t]) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); if (e.title.startsWith(t) && r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && Math.abs(r.y + r.height / 2 - y) < 14) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, [y, title]);
  if (!pos) { const s = await see(p); throw new Error('no btn ' + title + ' titles near: ' + s.titled.filter(t => Math.abs(+t.split(',').pop() - y) < 14).join(' | ')); }
  await p.mouse.click(pos[0], pos[1]); await w(p, 1200); return pos;
}
export async function rows(p, tag) {
  const r = await p.evaluate(() => { const pan = document.querySelector('.cad-window'); if (!pan) return ['(none)']; const out = [];
    for (const e of pan.querySelectorAll('*')) if (e.children.length === 0 && (e.textContent || '').trim() && e.getBoundingClientRect().width > 0) { const r = e.getBoundingClientRect(); let op = 1; for (let a = e; a && a !== pan; a = a.parentElement) op *= +getComputedStyle(a).opacity; out.push(`${e.textContent.trim()}@${Math.round(r.y + r.height / 2)}${op < 0.9 ? ' faded' : ''} ${getComputedStyle(e).color.replace(/\s/g, '')}`); } return out; });
  console.log(`-- ${tag} ROWS: ` + r.join(' | ')); return r;
}
