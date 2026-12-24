import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); 
await zoomOut(p,4); await iso(p);
await clickTitle(p,'Settings and options'); await p.waitForTimeout(500);
await clickText(p,'Settings'); await p.waitForTimeout(500);
await clickText(p,'Parameters'); await p.waitForTimeout(800);
const add = async (n,v) => { await p.mouse.click(67,144+ (add.n||0)); await p.keyboard.type(n); await p.keyboard.press('Tab'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(700); };
await add('wall','2'); let s = await see(p); console.log(s.text.slice(0,500)); console.log(s.inputs.join('\n'));
await shot(p,'f31a.png');
// second: find the empty row
const empt = s.inputs.filter(i=>i.includes('=""')); console.log(empt);
const m = empt[0].match(/@(\d+),(\d+)/); await p.mouse.click(+m[1],+m[2]); await p.keyboard.type('length'); await p.keyboard.press('Tab'); await p.keyboard.type('70'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
s = await see(p); console.log(s.text.slice(0,500)); await shot(p,'f31b.png');
await M(p,'params');
// tie the hollow: history, hollow row, pencil, type wall
await clickTitle(p,'Close'); await p.waitForTimeout(400);
await clickTitle(p,'History'); await p.waitForTimeout(700);
await p.mouse.click(120,176); await p.waitForTimeout(600);
await clickTitle(p,'Change the numbers'); await p.waitForTimeout(1200);
await p.keyboard.type('wall'); await p.waitForTimeout(500); await shot(p,'f31c.png'); console.log('typing:', JSON.stringify((await model(p)).op), (await model(p)).camera.target);
await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
await M(p,'tied'); console.log((await see(p)).text.slice(0,400)); await shot(p,'f31d.png');
console.log(await saveAs(p, D+'s8.cad.json','enc8'));
console.log(errors);
await browser.close();
