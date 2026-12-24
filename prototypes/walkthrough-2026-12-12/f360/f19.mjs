import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s4.cad.json'); await M(p,'loaded'); console.log(await text(p)); await shot(p,'f19a.png');
// circle disk at centre (711,399)
await p.mouse.click(1000,700); await p.waitForTimeout(300);
await p.mouse.click(722,390); await p.waitForTimeout(400); await M(p,'disk');
await p.keyboard.press('e'); await p.waitForTimeout(700); await M(p,'E'); await shot(p,'f19b.png');
await p.keyboard.type('21'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
await M(p,'boss'); await shot(p,'f19c.png'); console.log(await text(p)); console.log(JSON.stringify((await model(p)).camera));
console.log(await saveAs(p, D+'s5.cad.json','enc5'));
console.log(errors);
await browser.close();
