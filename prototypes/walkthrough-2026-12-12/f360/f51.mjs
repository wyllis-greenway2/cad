import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
// lid visible: body-to-body measure
await rclick(p,300,600); await p.waitForTimeout(500); await clickTitle(p,'View'); await clickTitle(p,'Tape measure'); await p.waitForTimeout(900);
await p.mouse.dblclick(900,300); await p.waitForTimeout(900); let s = await see(p); console.log('LID:', s.text.slice(0,900)); await M(p,'lid sel');
await clickTitle(p,'Close').catch(()=>{}); await p.mouse.click(300,700); await p.waitForTimeout(300);
// section
await rclick(p,300,600); await p.waitForTimeout(500); await clickTitle(p,'View'); await clickTitle(p,'Cross section'); await p.waitForTimeout(1200);
await M(p,'section'); await shot(p,'f51a.png'); s = await see(p); console.log(s.text.slice(0,600)); console.log(s.titled.slice(0,10).join(' | '));
await o.browser.close();
