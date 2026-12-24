import { open, see, model, shot, rclick, clickTitle, M, drag, find } from './my.mjs';
const { browser, p, errors } = await open('?demo=box');
await p.mouse.click(32,32); await p.waitForTimeout(600);
const rows = await p.evaluate(()=>[...document.querySelectorAll('[title="Double click to rename"]')].map(e=>{ const r=e.getBoundingClientRect(); return [e.textContent, r.x, r.y, r.width, r.height]; }));
console.log(JSON.stringify(rows));
for (const r of rows) { await p.mouse.dblclick(r[1]+r[3]/2, r[2]+r[4]/2); await p.waitForTimeout(600); const s=await see(p); console.log(r[0], '->', JSON.stringify(s.inputs), s.focus, JSON.stringify((await model(p)).selection)); await shot(p,'f15-'+rows.indexOf(r)+'.png');
  if (s.inputs.length) { await p.keyboard.type('base plate was 5 wide', {delay:30}); await p.waitForTimeout(300); const s2=await see(p); console.log(JSON.stringify(s2.inputs), JSON.stringify((await model(p)).camera), (await model(p)).tool); await p.keyboard.press('Enter'); await p.waitForTimeout(400); console.log((await see(p)).text.slice(0,200)); } }
// tabs: Bodies
await p.getByText('Bodies',{exact:true}).click(); await p.waitForTimeout(500); await shot(p,'f15-bodies.png');
const rows2 = await p.evaluate(()=>[...document.querySelectorAll('[title]')].filter(e=>/rename/i.test(e.title)).map(e=>{ const r=e.getBoundingClientRect(); return [e.textContent, e.title, r.x, r.y, r.width, r.height]; }));
console.log(JSON.stringify(rows2));
if (rows2[0]) { const r=rows2[0]; await p.mouse.dblclick(r[2]+r[4]/2, r[3]+r[5]/2); await p.waitForTimeout(600); const s=await see(p); console.log(JSON.stringify(s.inputs), s.focus); await p.keyboard.type('Wall bracket was', {delay:30}); await p.waitForTimeout(300); console.log(JSON.stringify((await see(p)).inputs), JSON.stringify((await model(p)).camera), await p.evaluate(()=>!!document.pointerLockElement)); await shot(p,'f15-bodyname.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); console.log((await see(p)).text.slice(0,200)); }
console.log(errors); await browser.close();
