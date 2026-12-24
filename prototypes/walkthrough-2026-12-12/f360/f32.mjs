import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
const openParams = async () => { await clickTitle(p,'Settings and options'); await p.waitForTimeout(400); await clickText(p,'Settings'); await p.waitForTimeout(400); await clickText(p,'Parameters'); await p.waitForTimeout(700); };
const addP = async (n,v) => { const s = await see(p); const e = s.inputs.filter(i=>i.includes('=""')); const m = e[0].match(/@(\d+),(\d+)/); await p.mouse.click(+m[1],+m[2]); await p.keyboard.type(n); await p.keyboard.press('Tab'); await p.keyboard.type(v); await p.keyboard.press('Enter'); await p.waitForTimeout(700); };
await openParams(); await addP('wall','2'); await addP('height','25'); await clickTitle(p,'Close'); await p.waitForTimeout(400);
// box with typed parameter name for the extrude
await rclick(p,1000,600); await p.waitForTimeout(500); await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(800);
await p.mouse.move(690,440); await p.mouse.move(700,450,{steps:3}); await p.waitForTimeout(300); await p.mouse.click(700,450); await p.waitForTimeout(500);
await p.mouse.move(800,380,{steps:4}); await p.waitForTimeout(300);
await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
await p.keyboard.press('e'); await p.waitForTimeout(600); await p.keyboard.type('height'); await p.waitForTimeout(500); await shot(p,'f32a.png');
console.log('cam while typing', JSON.stringify((await model(p)).camera));
await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await M(p,'extrude=height');
await zoomOut(p,5); await iso(p);
await p.mouse.click(870,300); await p.waitForTimeout(500); await M(p,'top');
await rclick(p,870,300); await p.waitForTimeout(500); await clickTitle(p,'Shape'); await clickTitle(p,'Hollow'); await p.waitForTimeout(700);
await p.keyboard.type('wall'); await p.waitForTimeout(400); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); await M(p,'hollow=wall');
// change wall to 3 and height to 30
await openParams(); let s = await see(p); console.log(s.text.slice(0,300)); console.log(s.inputs.join('\n')); await shot(p,'f32b.png');
const w = s.inputs.find(i=>i.includes('="2"')).match(/@(\d+),(\d+)/); await p.mouse.click(+w[1],+w[2]); await p.keyboard.press('Control+a'); await p.keyboard.type('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
await M(p,'wall=3'); s = await see(p); console.log(s.text.slice(0,300)); await shot(p,'f32c.png');
await clickTitle(p,'Close'); await p.waitForTimeout(300); await clickTitle(p,'History'); await p.waitForTimeout(600); console.log((await see(p)).text.slice(0,300));
console.log(errors);
await browser.close();
