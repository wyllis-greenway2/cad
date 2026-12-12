import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, ctx, p, errors } = await open('');
await load(p, DL + 'named.cad.json');
await p.keyboard.press('Escape');
const k = async (pg) => { const m = await model(pg); return JSON.stringify({vol: m.kernel && m.kernel.volume, h: m.history.count + '/' + m.history.cursor, cam: m.camera, msg: m.message}); };
await p.reload(); await p.waitForFunction(() => !!window.__cad); await p.waitForTimeout(4000);
await p.getByRole('button', { name: 'Restore' }).click(); await p.waitForTimeout(5000);
console.log('restored', await k(p), (await see(p)).text);
await shot(p, 'f58-a2.png');
await p.mouse.click(32, 32); await p.waitForTimeout(800); await p.getByText('Bodies', {exact:true}).click(); await p.waitForTimeout(600);
console.log('bodies:', (await see(p)).text); await shot(p, 'f58-b.png');
await p.mouse.click(32, 32); await p.waitForTimeout(500);
for (let i = 0; i < 3; i++) { await p.keyboard.press('Control+z'); await p.waitForTimeout(1500); console.log('undo', i, (await model(p)).message); }
console.log('after 3 undo post-reload', await k(p));
for (let i = 0; i < 3; i++) { await p.keyboard.press('Control+y'); await p.waitForTimeout(1500); }
console.log('after 3 redo', await k(p));
// Projects list
await p.mouse.click(1368, 32); await p.waitForTimeout(600); await p.getByText('Projects…').click(); await p.waitForTimeout(1000);
console.log('projects:', (await see(p)).text.slice(0,900)); await shot(p, 'f58-d.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
// second tab
const p2 = await ctx.newPage(); await p2.goto('http://localhost:5173/'); await p2.waitForFunction(() => !!window.__cad); await p2.waitForTimeout(5000);
console.log('tab2', await k(p2), (await see(p2)).text);
await shot(p2, 'f58-c.png');
// back button in tab 1
await p.bringToFront(); await p.goBack().catch(e => console.log('goBack', e.message)); await p.waitForTimeout(1500);
console.log('after back', p.url());
console.log('errors', errors);
await browser.close();
