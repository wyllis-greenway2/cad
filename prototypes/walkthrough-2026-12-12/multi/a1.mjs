import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, P } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, 'pp.cad.json'); console.log(JSON.stringify((await model(p)).camera));
let [px, py] = await P(p, [-30, -30, 20]); console.log('post', px, py, await under(p, px, py));
let [hx, hy] = await P(p, [20, 30, 8]); 
for (const dy of [-6, -3, 0, 3, 6]) console.log('hole', hx, hy + dy, (await under(p, hx, hy + dy)).slice(0, 200));
await p.mouse.click(px, py); await W(p); console.log(await B(p)); await shot(p, 'a1a.png');
// SW habit: Ctrl+click second
await p.keyboard.down('Control'); await p.mouse.click(hx, hy - 3); await p.keyboard.up('Control'); await W(p); console.log('ctrl', await B(p)); await shot(p, 'a1b.png');
console.log(errors);
await browser.close();
