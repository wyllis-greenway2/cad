import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd } from './h.mjs';
const { browser, p, errors } = await open('');
const cur = async (t) => console.log(t, await p.evaluate(()=>JSON.stringify(window.__cad.snapshot().history)), 'bar', await barPos(p));
await load(p, G); await rollAbove(p, 'Extrude 4 mm', 0); await cur('rolled');
// no inserted step this time: just roll forward by dragging the bar down
await p.mouse.move(170,400); await p.mouse.wheel(0,1500); await p.waitForTimeout(500); await cur('scrolled'); await shot(p,'c35a.png');
let b = await barPos(p);
await p.mouse.move(b[0],b[1]); await p.mouse.down(); await p.mouse.move(b[0], 600, {steps:8}); await p.waitForTimeout(800); await shot(p,'c35b.png'); await cur('held 600');
await p.mouse.move(b[0], 632, {steps:3}); await p.waitForTimeout(2000); await shot(p,'c35c.png'); await cur('held 632');
await p.mouse.up(); await p.waitForTimeout(3000); await cur('dropped'); await shot(p,'c35d.png');
// second way: click a faded row at the end
await p.mouse.move(170,400); await p.mouse.wheel(0,1500); await p.waitForTimeout(500);
const last = await p.locator('.cad-window').getByText('Extrude 10 mm',{exact:true}).last().boundingBox(); console.log(last);
await p.mouse.click(last.x+10,last.y+last.height/2); await p.waitForTimeout(3000); await cur('clicked last row'); await st(p,'clicked last row'); await shot(p,'c35e.png');
console.log('errors', errors); await browser.close();
