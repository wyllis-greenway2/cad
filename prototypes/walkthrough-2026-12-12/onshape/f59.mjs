import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, ctx, p, errors } = await open('?demo=box');
const k = async (pg) => { const m = await model(pg); return JSON.stringify({vol: m.kernel && m.kernel.volume, h: m.history.count + '/' + m.history.cursor, cam: m.camera, msg: m.message}); };
console.log('box', await k(p), p.url(), await p.title());
console.log(await save(p, 'box.cad.json'));
await p.waitForTimeout(2500);
await p.reload(); await p.waitForFunction(() => !!window.__cad); await p.waitForTimeout(4000);
console.log('reload after save (demo url):', (await see(p)).text, await k(p));
await p.goto('http://localhost:5173/'); await p.waitForFunction(() => !!window.__cad); await p.waitForTimeout(4000);
console.log('goto / after save:', (await see(p)).text, await k(p));
// resize
await p.goto('http://localhost:5173/?demo=box'); await p.waitForFunction(() => !!window.__cad); await p.waitForTimeout(4000);
if (await p.getByRole('button', { name: 'Cancel' }).count()) { await p.getByRole('button', { name: 'Cancel' }).click(); await p.waitForTimeout(500); }
await shot(p, 'f59-a.png');
await p.setViewportSize({ width: 700, height: 420 }); await p.waitForTimeout(1500);
await shot(p, 'f59-small.png'); console.log('small', await k(p), JSON.stringify((await see(p)).titled.slice(-6)));
await p.setViewportSize({ width: 1800, height: 1000 }); await p.waitForTimeout(1500);
await shot(p, 'f59-big.png'); console.log('big', await k(p));
await p.setViewportSize({ width: 1400, height: 900 }); await p.waitForTimeout(800);
await p.keyboard.press('Control+Equal'); await p.waitForTimeout(600); await p.keyboard.press('Control+Minus'); await p.waitForTimeout(600);
console.log('after ctrl +/-', await k(p), (await see(p)).text);
console.log('errors', errors);
await browser.close();
// zoomed browser 150%
const z = await open('?demo=box', { viewport: { width: 933, height: 600 }, deviceScaleFactor: 1.5 });
await rz(z.p);
async function rz(q) { await q.mouse.click(700, 150, {button:'right'}); await q.waitForTimeout(800); await q.screenshot({ path: 'f59-zoom150.png' }); console.log('zoom150 titled', (await see(q)).titled.slice(0,12)); }
await z.browser.close();
