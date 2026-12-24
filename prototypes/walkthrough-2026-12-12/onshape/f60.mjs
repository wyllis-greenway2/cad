import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, ctx, p, errors } = await open('');
const k = async (pg) => { const m = await model(pg); return JSON.stringify({vol: m.kernel && m.kernel.volume, bbox: m.kernel && m.kernel.bbox, err: m.kernel && m.kernel.errors, h: m.history.count + '/' + m.history.cursor, msg: m.message}); };
await load(p, DL + 'box.cad.json');
console.log(await save(p, 'box2.cad.json')); await p.waitForTimeout(2500);
console.log('saved state:', (await see(p)).text);
await p.reload(); await p.waitForFunction(() => !!window.__cad); await p.waitForTimeout(4000);
console.log('A) open file, Ctrl+S, reload:', (await see(p)).text, await k(p));
if (await p.getByRole('button', { name: 'Cancel' }).count()) { await p.getByRole('button', { name: 'Cancel' }).click(); await p.waitForTimeout(500); }
// undo depth on the assembly
await load(p, DL + 'asm.cad.json');
console.log('asm', await k(p));
let n = 0; for (let i = 0; i < 50; i++) { await p.keyboard.press('Control+z'); await p.waitForTimeout(350); n++; }
await p.waitForTimeout(3000);
console.log('after 50 undo', await k(p), (await see(p)).text);
await shot(p, 'f60-a.png');
for (let i = 0; i < 50; i++) { await p.keyboard.press('Control+y'); await p.waitForTimeout(350); }
await p.waitForTimeout(5000);
console.log('after 50 redo', await k(p), (await see(p)).text);
await shot(p, 'f60-b.png');
console.log('errors', errors);
await browser.close();
