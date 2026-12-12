import { open, see, model, shot, rclick, clickTitle, under } from '../lib.mjs';
const { browser, p, errors } = await open('', {viewport:{width:390,height:844}});
const R = async sel => p.evaluate(()=>{ const out=[]; for (const e of document.querySelectorAll('button,input')) { const r=e.getBoundingClientRect(); if(r.width>0&&r.height>0) out.push((e.title||e.innerText||e.tagName+'='+e.value).slice(0,24)+' '+[r.x,r.y,r.width,r.height].map(Math.round).join(',')); } const sv=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/^(Saved|Sketch 1, on)/.test(e.textContent.trim())).map(e=>{const r=e.getBoundingClientRect();return 'TEXT '+e.textContent.slice(0,12)+' '+[r.x,r.y,r.width,r.height].map(Math.round).join(',');}); return out.concat(sv).join(' ; '); });
await rclick(p, 300, 560); await p.waitForTimeout(600);
await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(900);
await p.mouse.click(195,422); await p.mouse.move(250,380,{steps:5}); await p.waitForTimeout(300);
await p.keyboard.type('20'); await p.keyboard.press('Tab'); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await clickTitle(p,'Exit sketch'); await p.waitForTimeout(1500); await shot(p,'v7d.png'); console.log('EXIT:', JSON.stringify((await model(p)).selection), await R());
await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); console.log(JSON.stringify((await model(p)).kernel));
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
let pt=null; for (let y=250;y<600&&!pt;y+=12) for (let x=40;x<350;x+=12){ const u=await under(p,x,y); if(/"ref":"b\//.test(u.slice(0,30))){ pt=[x,y]; break; } }
console.log('body at', pt); await p.mouse.move(pt[0],pt[1]+8); await p.mouse.dblclick(pt[0],pt[1]+8,{delay:60}); await p.waitForTimeout(600); await p.keyboard.press('m'); await p.waitForTimeout(600); await p.keyboard.type('15'); await p.waitForTimeout(600);
await shot(p,'v7e.png'); console.log('MOVE:', JSON.stringify((await model(p)).selection), await R());
console.log(errors); await browser.close();
