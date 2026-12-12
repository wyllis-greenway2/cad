import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s3.cad.json');
await p.mouse.click(870,370); await p.waitForTimeout(500);
await p.keyboard.press('c'); await p.waitForTimeout(1500);
await p.mouse.move(690,420); await p.mouse.move(700,410,{steps:3}); await p.waitForTimeout(400);
await p.mouse.click(700,410); await p.waitForTimeout(400);
await p.mouse.move(720,400,{steps:3}); await p.waitForTimeout(300);
await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await M(p,'esc'); console.log((await titles(p)).slice(0,6));
// zoom in on the corner
await p.mouse.move(700,410); for (let i=0;i<5;i++){ await p.mouse.wheel(0,-200); await p.waitForTimeout(150);} await p.waitForTimeout(600);
await shot(p,'f15a.png'); console.log(JSON.stringify((await model(p)).camera));
await browser.close();
