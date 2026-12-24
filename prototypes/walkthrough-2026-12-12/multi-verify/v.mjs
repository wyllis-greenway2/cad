export * from '../lib.mjs';
import { open as _open } from '../lib.mjs';
export const F = '/home/user/cad/prototypes/walkthrough-2026-12-12/multi/';
export const W = (p, ms = 600) => p.waitForTimeout(ms);
export const P = async (p, v) => { const o = await p.evaluate((v) => window.__cad.project(v), v); return [o.x ?? o[0], o.y ?? o[1]]; };
export async function load(p, name) {
  const fc = p.waitForEvent('filechooser', { timeout: 8000 });
  await p.keyboard.press('Control+o'); const c = await fc;
  await c.setFiles(F + name); await W(p, 3500);
}
export async function st(p) {
  return p.evaluate(() => { const c = window.__cad; const s = c.state.session; const sc = s.outcome.scene; const parts = sc.parts instanceof Map ? [...sc.parts.values()] : Array.isArray(sc.parts) ? sc.parts : Object.values(sc.parts || {});
    const r = v => v.map(x => +x.toFixed(2));
    const bs = parts.filter(x => x.kind === 'body').map(x => `${x.ref} [${r(x.bbox.min)}..${r(x.bbox.max)}] v=${x.volume.toFixed(1)}`);
    const snap = c.snapshot();
    return `n=${bs.length} :: ${bs.join(' ; ')} :: sel=${JSON.stringify(s.click.selection)} msg=${snap.message} tool=${JSON.stringify(snap.tool)} hist=${JSON.stringify(snap.history)}`; });
}
export const text = (p) => p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 900));
export async function type(p, s) { for (const ch of s) { await p.keyboard.press(ch); await p.waitForTimeout(70); } }
export async function hist(p) { await p.mouse.click(32, 32); await W(p, 900); const t = await text(p); await p.mouse.click(32, 32); await W(p, 500); return t; }
export async function ring(p, x, y, ...names) { const { rclick, clickTitle } = await import('../lib.mjs'); await rclick(p, x, y); await W(p, 800); for (const n of names) { await clickTitle(p, n); await W(p, 500); } }
