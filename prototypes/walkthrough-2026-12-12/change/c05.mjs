import { open, st, text, titles, scr, clickW, ring, type, save, shot, clickText, clickTitle, rclick, under } from './h.mjs';
import { base, boss } from './build.mjs';
const { browser, p, errors } = await open('');
await base(p); await boss(p);
const t = await scr(p,[3,3,25]);
await ring(p, t[0], t[1], 'Sketch', 'Circle'); await p.waitForTimeout(1200);
const c = await scr(p,[2,1,25]), e = await scr(p,[6,1,25]);
await p.mouse.click(c[0],c[1]); await p.waitForTimeout(300); await p.mouse.move(e[0],e[1],{steps:5}); await p.waitForTimeout(300);
await type(p,'8'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await rclick(p, 1150, 300); await p.waitForTimeout(600); await st(p,'after rclick1');
await rclick(p, 1150, 300); await p.waitForTimeout(600); await titles(p,'ring2'); await clickTitle(p,'Constraints'); await titles(p,'constraints'); await shot(p,'c05a.png');
await clickTitle(p,'Dimension'); await p.waitForTimeout(500); await st(p,'dim tool'); await text(p,'dim tool'); await titles(p,'dim tool');
// click circle centre then the base's left edge (x=-30)
const le = await scr(p,[-30,5,10]); console.log('centre',c,'left edge',le, await under(p,le[0],le[1]));
await p.mouse.click(c[0],c[1]); await p.waitForTimeout(500); await st(p,'picked centre');
await p.mouse.click(le[0],le[1]); await p.waitForTimeout(700); await st(p,'picked edge'); await text(p,'picked edge'); await shot(p,'c05b.png');
await type(p,'30'); await p.keyboard.press('Enter'); await p.waitForTimeout(900); await st(p,'typed 30'); await text(p,'typed 30'); await shot(p,'c05c.png');
console.log(await p.evaluate(()=>JSON.stringify(window.__cad.snapshot().project.commands.slice(-3)).slice(0,1500)));
console.log('errors', errors); await browser.close();
