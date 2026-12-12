// persistent-session helper: connect over CDP, reuse page
import { chromium, URL } from '../lib.mjs';
export * from '../lib.mjs';
export async function attach(path, fresh=false) {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9347');
  let ctx = browser.contexts()[0];
  if (!ctx || fresh) { for (const c of browser.contexts()) for (const pg of c.pages()) await pg.close(); ctx = browser.contexts()[0] || await browser.newContext(); }
  let p = ctx.pages()[0];
  const errors = [];
  if (p) { await p.setViewportSize({ width: 1400, height: 900 }); await p.waitForTimeout(400); }
  if (!p) { p = await ctx.newPage(); await p.setViewportSize({ width: 1400, height: 900 }); }
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => errors.push('PAGEERROR ' + String(e.message).slice(0, 300)));
  if (path !== undefined && path !== null) { await p.goto(URL + path); await p.waitForFunction(() => !!window.__cad, null, { timeout: 60000 }); await p.waitForTimeout(2500); }
  return { browser, ctx, p, errors, done: async () => { await p.waitForTimeout(300); if (errors.length) console.log('ERRORS', errors); await browser.close(); } };
}
export const brief = async (p) => { const m = await (await import('../lib.mjs')).model(p); return JSON.stringify({ sel: m.selection, tool: m.tool, op: m.op, msg: m.message, k: m.kernel, hist: m.history.steps, cur: m.history.cursor }).slice(0, 900); };
