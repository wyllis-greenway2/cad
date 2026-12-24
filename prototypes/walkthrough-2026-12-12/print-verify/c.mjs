// connect to the one long-lived browser; run the flow file given as argv[2]
import { chromium, model, see, under, shot, rclick, drag, clickTitle, clickText, URL } from '../lib.mjs';
import * as H from './h.mjs';
const b = await chromium.connectOverCDP('http://localhost:9377');
const p = b.contexts().flatMap(c => c.pages())[0];
await p.setViewportSize({ width: 1400, height: 900 });
const W = (ms) => p.waitForTimeout(ms);
const type = (s) => H.type(p, s); const K = () => H.K(p); const ring = (...a) => H.ring(p, ...a);
const go = async (path = '') => { await p.goto(URL + path); await p.waitForFunction(() => !!window.__cad, null, { timeout: 60000 }); await W(2500);
  const t = await p.evaluate(() => document.body.innerText); if (t.includes('Restore your last')) { console.log('RESTORE:', t.slice(t.indexOf('Restore'), t.indexOf('Restore') + 230).replace(/\n+/g, ' | ')); await shot(p, 'restore_prompt.png'); await p.locator('button:visible', { hasText: /^Cancel$/ }).last().click(); await W(600); } };
const sel = async () => JSON.stringify((await model(p)).selection);
const txt = async () => (await see(p)).text;
const src = (await import('fs')).readFileSync(process.argv[2], 'utf8');
const AsyncFunction = (async () => {}).constructor;
try { await new AsyncFunction('p','W','type','K','ring','go','sel','txt','model','see','under','shot','rclick','drag','clickTitle','clickText','H', src)(p,W,type,K,ring,go,sel,txt,model,see,under,shot,rclick,drag,clickTitle,clickText,H); } catch (e) { console.log('ERR', e.message.slice(0, 400)); }
await b.close(); process.exit(0);
