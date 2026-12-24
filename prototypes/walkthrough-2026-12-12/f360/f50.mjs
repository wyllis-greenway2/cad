import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await clickTitle(p,'History'); await p.waitForTimeout(600); await p.getByText('Bodies',{exact:true}).click(); await p.waitForTimeout(600);
await p.mouse.move(120,127); await p.waitForTimeout(400); await clickTitle(p,'Shown: hide this body'); await clickTitle(p,'Close'); await p.mouse.click(300,700); await p.waitForTimeout(400);
await rclick(p,300,600); await p.waitForTimeout(500); await clickTitle(p,'View'); await clickTitle(p,'Tape measure'); await p.waitForTimeout(900);
// two inner walls: back inner wall (y=43) and front inner wall? front inner wall is hidden; use left inner (x=2) and right inner (x=68)
console.log(await under(p,790,290), await under(p,1120,360), await under(p,950,230));
await p.mouse.click(950,230); await p.waitForTimeout(500);
await p.keyboard.down('Shift'); await p.mouse.click(790,290); await p.keyboard.up('Shift'); await p.waitForTimeout(700);
await M(p,'2 faces'); let s = await see(p); console.log(s.text.slice(0,700)); await shot(p,'f50a.png');
// whole body
await p.mouse.click(300,700); await p.waitForTimeout(300); await p.mouse.dblclick(900,460); await p.waitForTimeout(800); s = await see(p); console.log(s.text.slice(0,1200)); await shot(p,'f50b.png');
await o.browser.close();
