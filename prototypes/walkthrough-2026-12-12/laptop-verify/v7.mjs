import { open, see, model, shot, rclick, clickTitle, under } from '../lib.mjs';
const { browser, p, errors } = await open('', {viewport:{width:390,height:844}});
const R = async sel => p.evaluate(()=>{ const out=[]; for (const e of document.querySelectorAll('button,input,[title]')) { const r=e.getBoundingClientRect(); if(r.width>0&&r.height>0) out.push((e.title||e.innerText||e.tagName).slice(0,24)+' '+[r.x,r.y,r.width,r.height].map(Math.round).join(',')); } const sv=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim()==='Saved').map(e=>{const r=e.getBoundingClientRect();return 'SAVED '+[r.x,r.y,r.width,r.height].map(Math.round).join(',');}); return out.concat(sv).join(' ; '); });
await rclick(p, 300, 560); await p.waitForTimeout(600);
await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(900);
await p.mouse.click(195,422); await p.mouse.move(250,380,{steps:5}); await p.waitForTimeout(300);
await p.keyboard.type('20'); await p.keyboard.press('Tab'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
await p.keyboard.press('c'); await p.waitForTimeout(500); await shot(p,'v7a.png'); console.log('TOOL ON:', await R());
await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await shot(p,'v7a2.png');
await clickTitle(p,'Exit sketch'); await p.waitForTimeout(1500); await shot(p,'v7b.png'); console.log('EXIT:', await R());
const m0 = await model(p); console.log(JSON.stringify(m0.selection));
// select the figure if nothing is selected: scan
if (!m0.selection.length) { for (let y=300;y<600;y+=20) for (let x=60;x<340;x+=20){ const u=await under(p,x,y); if(/loop/.test(u)){ await p.mouse.click(x,y); y=999; break; } } await p.waitForTimeout(500); await shot(p,'v7b2.png'); console.log('SEL:', (await see(p)).text, await R()); }
await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); console.log(JSON.stringify((await model(p)).kernel));
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
let pt=null; for (let y=250;y<600&&!pt;y+=15) for (let x=60;x<340;x+=15){ const u=await under(p,x,y); if(/^\[\{"ref":"b\//.test(u)){ pt=[x,y]; break; } }
console.log('body at', pt); await p.mouse.dblclick(pt[0],pt[1],{delay:60}); await p.waitForTimeout(600); await p.keyboard.press('m'); await p.waitForTimeout(600); await p.keyboard.type('15'); await p.waitForTimeout(600);
await shot(p,'v7c.png'); console.log('MOVE:', JSON.stringify((await model(p)).selection), await R());
console.log(errors); await browser.close();
