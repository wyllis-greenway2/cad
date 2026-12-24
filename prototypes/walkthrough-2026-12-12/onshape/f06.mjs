import { open, see, model, shot, rclick, clickTitle, under, profile, brief, titles, ring, px } from './h.mjs';
const { browser, p, errors } = await open('');
await profile(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await p.mouse.click(...px(30,5)); await p.waitForTimeout(600);
await ring(p, 300, 250, 'Shape', 'Revolve');
await p.waitForTimeout(800);
const opb = async () => { const m = await model(p); const f = m.op && m.op.full; return JSON.stringify(f && {axis:f.axis, pivot:f.pivot, frame:f.frame, value:f.value, typed:f.typed}) + ' msg=' + m.message; };
console.log('under Z axis', await under(p, 700, 250));
await p.mouse.click(700, 250); await p.waitForTimeout(800);
console.log('after click Z axis', await opb());
await shot(p, 'f06-a.png');
// click origin
await p.mouse.click(700, 450); await p.waitForTimeout(800);
console.log('after click origin', await opb());
await shot(p, 'f06-b.png');
console.log(await titles(p));
console.log('errors', errors);
await browser.close();
