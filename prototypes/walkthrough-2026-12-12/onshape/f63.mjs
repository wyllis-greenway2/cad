import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag, px } from './h.mjs';
const { browser, ctx, p, errors } = await open('');
await load(p, DL + 'flange.cad.json');
await p.keyboard.press('Escape');
await p.mouse.click(32, 32); await p.waitForTimeout(800);
await p.mouse.click(60, 79); await p.waitForTimeout(1000);
console.log('click Sketch 1 row:', JSON.stringify((await model(p)).selection).slice(0,200), (await see(p)).text.slice(0,300), JSON.stringify((await model(p)).camera));
await shot(p, 'f63-a.png');
await p.mouse.click(32, 32); await p.waitForTimeout(600);
console.log('closed panel:', (await see(p)).text.slice(0,300));
const es = p.getByText('Edit sketch'); console.log('edit sketch offered', await es.count());
if (await es.count()) { await es.click(); await p.waitForTimeout(1500); }
console.log('editing:', (await see(p)).text.slice(0,300), JSON.stringify((await model(p)).camera));
await shot(p, 'f63-b.png');
console.log('errors', errors);
await browser.close();
