import { open, see, model, shot, rclick, clickTitle, M, drag, find } from './my.mjs';
const { browser, p, errors } = await open('?demo=box');
const st = async (t) => { const m = await model(p); const full = JSON.parse(await model(p,true)); console.log(t, JSON.stringify({cam:m.camera, sel:m.selection, tool:m.tool&&m.tool.kind, op:m.op&&m.op.kind, msg:m.message, lock: await p.evaluate(()=>!!document.pointerLockElement), game: full.game ?? full.mode ?? full.fly, text: (await see(p)).text.slice(0,160)})); };
await p.mouse.move(700,450);
// rename a step: letters must go in the box
await p.mouse.click(32,32); await p.waitForTimeout(600);
const row = await p.evaluate(()=>{ const e=[...document.querySelectorAll('[title="Double click to rename"]')].pop(); const r=e.getBoundingClientRect(); return [r.x+20, r.y+r.height/2]; });
await p.mouse.dblclick(...row); await p.waitForTimeout(500); console.log(JSON.stringify((await see(p)).inputs), (await see(p)).focus);
await p.keyboard.type('was dream xyz corel 5', {delay: 30}); await p.waitForTimeout(400); await shot(p,'f14a.png'); await st('typed in rename');
console.log(JSON.stringify((await see(p)).inputs));
await p.keyboard.press('Enter'); await p.waitForTimeout(400); console.log((await see(p)).text.slice(0,200));
await p.keyboard.press('Escape'); await p.waitForTimeout(300); await st('after esc (panel?)');
await p.mouse.click(32,32).catch(()=>{}); await p.waitForTimeout(300);
await p.mouse.move(700,450);
// Fusion muscle memory
for (const k of ['s','Escape','d','Escape','q','Escape','Space','Escape']) { await p.keyboard.press(k, {delay: 90}); await p.waitForTimeout(500); await st('key '+k); if (k==='s') await shot(p,'f14b.png'); }
await shot(p,'f14c.png');
console.log(JSON.stringify((await see(p)).titled));
console.log(errors); await browser.close();
