import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const sel = async () => JSON.parse(await B(p)).sel;
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor; };
await load(p, 'asm4.cad.json');
// Collide with the whole assembly: is interference reported? first make an interference: move bar down 5 (into posts)
let [rx, ry] = await P(p, [50, 30, 56]); await p.mouse.dblclick(rx, ry, { delay: 90 }); await W(p, 600); console.log(await sel());
await p.keyboard.press('m'); await W(p, 700); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await type(p, '-5'); await W(p, 400); console.log((await see(p)).inputs); await p.keyboard.press('Enter'); await W(p, 3000);
console.log('bar down 5:', await bs()); console.log('clash:', await p.evaluate(() => JSON.stringify(window.__cad.frame().clash)?.slice(0, 300))); await shot(p, 'j1a.png');
// tape measure between bar and post (interfering): what does it say
let [ax, ay] = await P(p, [20, 30, 20]); await p.keyboard.down('Shift'); await p.mouse.click(ax, ay); await p.keyboard.up('Shift'); await W(p, 600); console.log(await sel());
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'View'); await W(p, 400); await clickTitle(p, 'Tape measure'); await W(p, 1800);
console.log('tape:', (await barText(p)).slice(0, 400)); await shot(p, 'j1b.png');
await p.keyboard.press('Escape'); await W(p, 400);
// Collide
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Constraints'); await W(p, 400);
console.log(await p.evaluate(() => [...document.querySelectorAll('[title]')].filter(e => /^(Collide|Fix|Coincident|Concentric)/.test(e.title)).map(e => e.title).join('\n')));
await clickTitle(p, 'Collide'); await W(p, 2000); console.log('collide:', await bs(), '|', await barText(p)); await shot(p, 'j1c.png');
console.log(errors);
await browser.close();
