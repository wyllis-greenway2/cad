import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await clickTitle(p,'History'); await p.waitForTimeout(600); await p.getByText('Bodies',{exact:true}).click(); await p.waitForTimeout(600);
await p.mouse.move(120,127); await p.waitForTimeout(500); let s = await see(p); console.log('hover:', s.titled.slice(0,8).join(' | '));
await p.mouse.click(120,127); await p.waitForTimeout(600); s = await see(p); console.log('click:', s.titled.slice(0,10).join(' | ')); await shot(p,'f49b.png'); await M(p,'body2 row');
const eye = s.titled.find(t=>/hide|show|eye/i.test(t)); console.log('eye', eye);
if (eye) { const m = eye.match(/@(\d+),(\d+)/); await p.mouse.click(+m[1],+m[2]); await p.waitForTimeout(800); }
await clickTitle(p,'Close'); await p.waitForTimeout(400); await p.mouse.click(300,700); await p.waitForTimeout(400); await shot(p,'f49c.png');
console.log((await see(p)).text);
// measure: click an inner wall face, shift click the opposite inner wall
await p.mouse.click(900,290); await p.waitForTimeout(500); await M(p,'face1'); s = await see(p); console.log(s.text); console.log(s.titled.slice(0,6).join(' | '));
await rclick(p,300,600); await p.waitForTimeout(500); await clickTitle(p,'View'); await clickTitle(p,'Tape measure'); await p.waitForTimeout(900);
await M(p,'tape'); await shot(p,'f49d.png'); s = await see(p); console.log(s.text.slice(0,1500)); console.log(s.titled.slice(0,8).join(' | '));
await o.browser.close();
