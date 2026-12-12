import { open, see, model, shot } from '../lib.mjs';
const { browser, p, errors } = await open('?demo=box');
const st = async t => { const m = await model(p); const s = await see(p); console.log(t, JSON.stringify({sel:m.selection,tool:m.tool&&m.tool.kind,cam:m.camera.target,inputs:s.inputs,focus:s.focus,lock:await p.evaluate(()=>!!document.pointerLockElement)})); };
await p.mouse.click(32,32); await p.waitForTimeout(700);
let s = await see(p); console.log(s.text.slice(0,400)); console.log(s.titled.join(' ; '));
await shot(p,'v2a.png');
const rows = await p.evaluate(()=>[...document.querySelectorAll('[title="Double click to rename"]')].map(e=>{const r=e.getBoundingClientRect();return [e.innerText.slice(0,40),r.x+20,r.y+r.height/2,e.tagName];}));
console.log(JSON.stringify(rows));
for (const r of rows) { await p.mouse.dblclick(r[1],r[2]); await p.waitForTimeout(600); await st('dbl '+r[0]); await p.keyboard.press('Escape'); await p.waitForTimeout(300); if(!(await see(p)).text.includes('Body 1')) {await p.mouse.click(32,32); await p.waitForTimeout(500);} }
const r = rows[rows.length-1]; await p.mouse.dblclick(r[1],r[2]); await p.waitForTimeout(600);
await p.keyboard.type('was', {delay:60}); await p.waitForTimeout(500); await st('typed was'); await shot(p,'v2b.png');
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.keyboard.type('l'); await p.waitForTimeout(400); await st('typed l');
console.log(errors); await browser.close();
