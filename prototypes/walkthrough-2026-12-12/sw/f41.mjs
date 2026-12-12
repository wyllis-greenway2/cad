import { open, shot, rclick, drag, clickTitle, type, see, under } from './h.mjs';
import { load, s2, b2, top } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket3.cad.json');
await clickTitle(p, 'History'); await p.waitForTimeout(800);
const rows = async l => console.log(l, (await see(p)).titled.filter(t => /Edit this sketch|Select what is drawn/.test(t)).map(t => t.split('@')[1]).join(' '));
await p.mouse.move(167, 400); await p.mouse.wheel(0, 300); await p.waitForTimeout(600); await rows('scrolled');
await p.mouse.click(120, 602); await p.waitForTimeout(800); await rows('after click on Sketch 2 row'); await shot(p, 'f41-row.png');
await p.mouse.move(167, 400); await p.mouse.wheel(0, 300); await p.waitForTimeout(600); await rows('scrolled again');
await p.mouse.click(258, 602); await p.waitForTimeout(2200); await b2(p, 'edit sk2'); await shot(p, 'f41-edit.png');
const T = await top(p);
console.log(await under(p, T.X(4.8), T.Y(0))); await p.mouse.click(T.X(4.8), T.Y(0)); await p.waitForTimeout(700); await s2(p, 'short line'); console.log((await see(p)).titled.filter(t => /Length|number|Lock/.test(t)).join(' ; '));
try { await clickTitle(p, 'Type a new number'); await p.keyboard.press('Control+a'); await type(p, '8'); await p.keyboard.press('Enter'); await p.waitForTimeout(5000); } catch (e) { console.log('no number field'); }
await s2(p, 'after 8'); await b2(p, '8'); await shot(p, 'f41-8.png');
await p.mouse.click(600, 780); await p.waitForTimeout(300); await clickTitle(p, 'Exit sketch'); await p.waitForTimeout(4000); await s2(p, 'exit'); await shot(p, 'f41-exit.png');
console.log(errors); await browser.close();
