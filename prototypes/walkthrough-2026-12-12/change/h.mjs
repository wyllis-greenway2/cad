import { open as open0, see, model, shot, rclick, clickTitle, clickText, drag, under } from '../lib.mjs';
export { see, model, shot, rclick, clickTitle, clickText, drag, under };
export const open = open0;
export const W = (ms) => new Promise(r => setTimeout(r, ms));
/** world point -> screen px (read-only projector) */
export const scr = (p, w) => p.evaluate((w) => { const r = window.__cad.project(w); return r && (Array.isArray(r) ? r : [r.x, r.y, r.z ?? r.depth]); }, w);
export const r1 = (n) => n == null ? n : Math.round(n * 100) / 100;
export async function st(p, tag = '') {
  const s = await p.evaluate(() => { const s = window.__cad.snapshot(); const k = s.kernel || {};
    return { sel: s.selection, tool: s.tool && s.tool.kind, op: s.op && (s.op.kind || s.op.type || JSON.stringify(s.op).slice(0, 120)), panel: s.panel, msg: s.message, conflict: s.conflict,
      err: k.errors, vol: k.volume, bbox: k.bbox, faces: k.faces, edges: k.edges, steps: s.scene && s.scene.steps, hist: s.history, bodies: s.scene && s.scene.partsByKind && s.scene.partsByKind['body/body'] }; });
  const b = s.bbox; const bb = b ? `[${b.min.map(r1)}]..[${b.max.map(r1)}]` : null;
  const line = `${tag}: vol=${r1(s.vol)} bbox=${bb} faces=${s.faces} edges=${s.edges} bodies=${s.bodies} hist=${JSON.stringify(s.hist)} steps=${JSON.stringify(s.steps)} sel=${JSON.stringify(s.sel)} tool=${s.tool} op=${s.op} panel=${JSON.stringify(s.panel)} msg=${JSON.stringify(s.msg)} conflict=${JSON.stringify(s.conflict)} err=${JSON.stringify(s.err)}`;
  console.log(line); return s;
}
export async function text(p, tag = '') { const s = await see(p); console.log(tag + ' TEXT: ' + s.text + (s.inputs.length ? ' INPUTS: ' + s.inputs.join(' ; ') : '')); return s; }
export async function titles(p, tag = '') { const s = await see(p); console.log(tag + ' TITLES: ' + s.titled.join(' | ')); return s; }
export async function clickW(p, w, opts) { const [x, y] = await scr(p, w); await p.mouse.click(x, y, opts); await p.waitForTimeout(500); return [x, y]; }
export async function ring(p, x, y, ...path) { await rclick(p, x, y); await p.waitForTimeout(600); for (const t of path) { await clickTitle(p, t); await p.waitForTimeout(300); } }
export async function type(p, s) { await p.keyboard.type(s, { delay: 40 }); await p.waitForTimeout(300); }
export async function save(p, to) { await p.keyboard.press('Control+s'); await p.waitForTimeout(700);
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.getByRole('button', { name: 'Export' }).last().click()]); await d.saveAs(to); console.log('saved', to, d.suggestedFilename()); await p.waitForTimeout(500); }
export async function load(p, file) { const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), p.keyboard.press('Control+o')]); await fc.setFiles(file); await p.waitForTimeout(4000); }
export const F = '/home/user/cad/prototypes/walkthrough-2026-12-12/change/F.cad.json'; export const G = '/home/user/cad/prototypes/walkthrough-2026-12-12/change/G.cad.json';
export async function T(p, tag) { const s = await see(p); console.log(tag+' TEXT: '+s.text.replace(/ \| History \| Sketches \| Bodies/,' || ')); }
/** History rows as a person reads them: text, y, whether faded/red, marks */
export async function rows(p, tag='') {
  const r = await p.evaluate(() => { const out = []; const pan = document.querySelector('.cad-window'); if (!pan) return ['(no panel)'];
    for (const e of pan.querySelectorAll('*')) { if (e.children.length === 0 && (e.textContent||'').trim() && e.getBoundingClientRect().width > 0) { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); let op = 1; for (let a = e; a && a !== pan; a = a.parentElement) op *= +getComputedStyle(a).opacity; out.push(`${e.textContent.trim()}@${Math.round(r.x)},${Math.round(r.y + r.height/2)} c=${cs.color.replace(/\s/g,'')} o=${op.toFixed(2)}`); } } return out; });
  console.log(tag + ' ROWS:\n  ' + r.join('\n  ')); return r;
}
export async function histOpen(p) { const s = await p.evaluate(() => window.__cad.snapshot().panel); if (s !== 'history') { await p.mouse.click(32, 32); await p.waitForTimeout(900); } }
/** hover the row showing this text (nth) and click the icon with the title starting so */
export async function rowIcon(p, label, titleStarts, nth = 0) {
  const loc = p.locator('.cad-window').getByText(label, { exact: true }).nth(nth); await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox();
  await p.mouse.move(b.x + 5, b.y + b.height / 2); await p.waitForTimeout(400);
  const pos = await p.evaluate(([y, t]) => { let best = null; for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); if (e.title.startsWith(t) && r.width > 0 && s.visibility !== 'hidden' && Math.abs(r.y + r.height/2 - y) < 14) best = [r.x + r.width/2, r.y + r.height/2]; } return best; }, [b.y + b.height / 2, titleStarts]);
  if (!pos) throw new Error('no icon ' + titleStarts + ' on row ' + label);
  await p.mouse.click(pos[0], pos[1]); await p.waitForTimeout(900); return pos;
}
/** Sketch 1 is open: click the line at world point pt, set its length by the bubble */
export async function setLen(p, pt, val, log = false) {
  const o = await scr(p, pt); await p.mouse.click(o[0], o[1]); await p.waitForTimeout(700);
  if (log) { await st(p, 'line picked'); }
  await clickTitle(p, 'Type a new number'); await p.keyboard.press('Control+a'); await type(p, val); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
}
export async function barPos(p) { return p.evaluate(() => { for (const e of document.querySelectorAll('[title]')) if (e.title.startsWith('Drag up or down')) { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.height]; } return null; }); }
export async function rowY(p, label, nth = 0) { const b = await p.locator('.cad-window').getByText(label, { exact: true }).nth(nth).boundingBox(); return b && [b.x, b.y + b.height / 2]; }
/** drag the rollback bar so it lands just above the row with this label */
export async function rollAbove(p, label, nth = 0) {
  await histOpen(p); await p.mouse.move(170, 400); await p.mouse.wheel(0, 1500); await p.waitForTimeout(500);
  const b = await barPos(p); await p.mouse.move(b[0], b[1]); await p.mouse.down(); await p.mouse.move(b[0], b[1] - 30, { steps: 4 });
  for (let i = 0; i < 40; i++) { const r = await rowY(p, label, nth); const target = r[1] - 24; const cur = await barPos(p);
    if (target < 75) { await p.mouse.move(b[0], 70, { steps: 3 }); await p.waitForTimeout(300); continue; }
    if (target > 610) { await p.mouse.move(b[0], 615, { steps: 3 }); await p.waitForTimeout(300); continue; }
    await p.mouse.move(b[0], target, { steps: 4 }); await p.waitForTimeout(300); const r2 = await rowY(p, label, nth); if (Math.abs(r2[1] - 24 - target) < 6) break; }
  await p.mouse.up(); await p.waitForTimeout(2500);
}
export async function rollEnd(p) { await histOpen(p); await p.mouse.move(170, 400); await p.mouse.wheel(0, 1500); await p.waitForTimeout(400); const last = await p.locator('.cad-window').getByText(/^(Extrude|Fillet|Chamfer|Push)/).last().boundingBox(); await p.mouse.click(last.x + 10, last.y + last.height / 2); await p.waitForTimeout(3500); }
