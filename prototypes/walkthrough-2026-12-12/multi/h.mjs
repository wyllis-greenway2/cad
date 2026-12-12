export * from '../lib.mjs';
import { model } from '../lib.mjs';
export const W = (p, ms = 600) => p.waitForTimeout(ms);
export async function bodies(p) {
  return p.evaluate(() => { const s = window.__cad.snapshot(); const k = s.kernel || {}; return JSON.stringify({ msg: s.message, sel: s.selection, op: s.op, tool: s.tool, vol: k.volume, bbox: k.bbox, bodies: k.bodies || k.parts || undefined, keys: Object.keys(k) }); });
}
export async function titles(p) { return p.evaluate(() => [...document.querySelectorAll('[title]')].filter(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; }).map(e => { const r = e.getBoundingClientRect(); return `${e.title.slice(0, 60)}@${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)}`; }).join(' ; ')); }
export async function type(p, s) { for (const ch of s) { await p.keyboard.press(ch === ' ' ? 'Space' : ch); await p.waitForTimeout(60); } }
export async function B(p) {
  return p.evaluate(() => { const c = window.__cad; const s = c.state.session; const sc = s.outcome.scene; const parts = sc.parts instanceof Map ? [...sc.parts.values()] : Array.isArray(sc.parts) ? sc.parts : Object.values(sc.parts || {});
    const r = v => v.map(x => +x.toFixed(2));
    const bs = parts.filter(x => x.kind === 'body').map(x => `${x.ref}{${x.name || ''}} [${r(x.bbox.min)}..${r(x.bbox.max)}] v=${x.volume.toFixed(1)}`);
    const snap = c.snapshot();
    return JSON.stringify({ n: bs.length, bodies: bs, sel: s.click.selection, msg: snap.message, tool: snap.tool && (snap.tool.kind || snap.tool), op: snap.op && (snap.op.kind || snap.op.type || Object.keys(snap.op)), errs: snap.kernel.errors, hist: snap.history }); });
}
export async function barText(p) { return p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 600)); }
