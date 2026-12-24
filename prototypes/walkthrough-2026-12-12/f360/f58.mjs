import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await rclick(p,300,600); await p.waitForTimeout(500); await clickTitle(p,'View'); await clickTitle(p,'Cross section'); await p.waitForTimeout(1200);
await p.mouse.move(400,650); await p.waitForTimeout(7000); let s=await see(p); console.log(s.text); console.log(s.titled.join(' | ')); await shot(p,'f58a.png');
await p.mouse.click(300,700); await p.waitForTimeout(1500); s=await see(p); console.log('after blank click:', s.text); console.log(s.titled.slice(0,6).join(' | ')); await shot(p,'f58b.png');
await o.browser.close();
