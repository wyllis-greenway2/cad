import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, ctx, p, errors } = await open('?demo=box');
const cam = async () => { const c = (await model(p)).camera; return JSON.stringify([c.az, c.el, c.dist, c.target.map(v => +v.toFixed(1))]); };
console.log('cam0', await cam());
await drag(p, 300, 700, 400, 750, {button:'left'}); await p.waitForTimeout(600); console.log('plain left on empty', await cam(), JSON.stringify((await model(p)).selection));
await p.keyboard.down('Alt'); await p.waitForTimeout(200); await drag(p, 300, 700, 400, 750, {button:'left'}); await p.keyboard.up('Alt'); await p.waitForTimeout(600); console.log('alt+left', await cam());
await p.keyboard.down('Alt'); await p.waitForTimeout(200); await drag(p, 300, 700, 400, 750, {button:'right'}); await p.keyboard.up('Alt'); await p.waitForTimeout(600); console.log('alt+right', await cam());
await p.keyboard.down('Shift'); await drag(p, 300, 700, 400, 750, {button:'right'}); await p.keyboard.up('Shift'); await p.waitForTimeout(600); console.log('shift+right', await cam());
await p.keyboard.down('Control'); await drag(p, 300, 700, 400, 750, {button:'right'}); await p.keyboard.up('Control'); await p.waitForTimeout(600); console.log('ctrl+right', await cam());
await p.mouse.move(700,450); await p.mouse.wheel(0, -300); await p.waitForTimeout(700); console.log('wheel up', await cam());
// hover a ring bubble: any visible label?
await p.mouse.click(1000, 250, {button:'right'}); await p.waitForTimeout(700);
await p.mouse.move(1110, 231); await p.waitForTimeout(1800); await shot(p, 'f62-hover.png');
console.log('text while hovering ring bubble:', (await see(p)).text);
console.log('errors', errors);
await browser.close();
