import { open, see, model, shot, flange, hole, brief, titles, drag, under, ring, S } from './h.mjs';
const { browser, p, errors } = await open('');
await flange(p); await hole(p);
const hx = 700 + 34*S;
console.log('under hole', await under(p, hx, 450), await under(p, hx+3.5*S, 450));
// tilt the view a bit with right-drag to see the wall
await drag(p, 300, 700, 300, 600, {button:'right'}); await p.waitForTimeout(1200);
await p.mouse.wheel(0, 300); await p.waitForTimeout(800);
await shot(p, 'f24-a.png');
console.log(await brief(p));
console.log('errors', errors);
await browser.close();
