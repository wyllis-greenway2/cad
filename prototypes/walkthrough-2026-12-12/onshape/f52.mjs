import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'asm.cad.json');
await p.keyboard.press('Escape');
// view iso-ish: orbit by right drag from the X view
await drag(p, 1000, 700, 900, 640, {button:'right'}); await p.waitForTimeout(1200);
await p.mouse.move(700, 400); await p.mouse.wheel(0, 400); await p.waitForTimeout(1000);
console.log(JSON.stringify((await model(p)).camera));
await shot(p, 'f52-a.png');
await ring(p, 150, 200, 'View', 'Cross section'); await p.waitForTimeout(1500);
let s = await see(p); console.log('section:', s.text, JSON.stringify(s.inputs), (await model(p)).message); console.log(s.titled.slice(0,8));
await shot(p, 'f52-b.png');
console.log('errors', errors);
await browser.close();
