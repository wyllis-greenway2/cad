import { open, see, model, shot, rclick, clickTitle, M, drag } from './my.mjs';
const { browser, p, errors } = await open('');
await p.mouse.move(650, 420);
const ringState = async (t) => console.log(t, await p.evaluate(()=>{ const out=[]; for (const e of document.querySelectorAll('[title]')) { const s=getComputedStyle(e); const r=e.getBoundingClientRect(); if(r.width>0 && (s.boxShadow.includes('rgb(') && /Sketch|Back|Rectangle|Circle|Constraints|Delete|Shape/.test(e.title))) out.push(e.title.slice(0,20)+' '+s.boxShadow.slice(0,40)+' '+s.outlineStyle);} return out.join(' | ')+' // text: '+document.body.innerText.replace(/\n+/g,' | ').slice(0,200); }));
await p.keyboard.press('o'); await p.waitForTimeout(400);
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await shot(p,'f13a.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(500); await shot(p,'f13b.png');
console.log(JSON.stringify((await see(p)).titled.slice(0,12)));
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await shot(p,'f13c.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(900); await M(p,'enter on 2nd'); await shot(p,'f13d.png');
await p.keyboard.type('60'); await p.waitForTimeout(300); await shot(p,'f13e.png'); console.log(JSON.stringify((await see(p)).inputs));
await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'typed without first click'); await shot(p,'f13f.png');
// space / enter to place a point at the pointer?
await p.keyboard.press('Enter'); await p.waitForTimeout(400); await M(p,'Enter'); 
console.log(JSON.stringify(await see(p)));
console.log(errors); await browser.close();
