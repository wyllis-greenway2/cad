import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s5.cad.json'); 
console.log(await under(p,711,399));
await p.mouse.click(711,399); await p.waitForTimeout(400); await M(p,'boss top');
for (const k of ['h','q','i','j']) { await p.keyboard.press(k); await p.waitForTimeout(500); const m=await model(p); console.log(k, m.message, m.op&&m.op.kind, m.tool&&m.tool.kind, JSON.stringify(m.camera.target)); await p.keyboard.press('Escape'); await p.waitForTimeout(200);}
await p.mouse.click(711,399); await p.waitForTimeout(400);
await rclick(p,900,300); await p.waitForTimeout(500); await clickTitle(p,'Shape'); await clickTitle(p,'Fabricate'); await p.waitForTimeout(800);
await M(p,'fabricate'); await shot(p,'f20a.png'); console.log(JSON.stringify(await see(p)));
await browser.close();
