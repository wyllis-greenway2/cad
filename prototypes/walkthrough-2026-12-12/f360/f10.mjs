import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s2.cad.json'); await M(p,'loaded');
console.log(await under(p,671,370));
await p.mouse.click(671,370); await p.waitForTimeout(600); await M(p,'edge'); await shot(p,'f10a.png');
// F360: shift or ctrl click adds
await p.keyboard.down('Control'); await p.mouse.click(997,475); await p.keyboard.up('Control'); await p.waitForTimeout(500); await M(p,'ctrl edge2');
await p.keyboard.down('Shift'); await p.mouse.click(1034,362); await p.keyboard.up('Shift'); await p.waitForTimeout(500); await M(p,'shift edge3');
await rclick(p,1200,600); await p.waitForTimeout(500); await clickTitle(p,'Select'); await clickTitle(p,'Select similar'); await p.waitForTimeout(800);
await M(p,'similar'); await shot(p,'f10b.png'); console.log(JSON.stringify(await see(p)));
console.log(errors);
await browser.close();
