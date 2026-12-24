import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, hole, titles } from './b.mjs';
const { browser, p, errors } = await open('');
await hole(p);
await p.keyboard.press('Control+s'); await W(p, 1500);
await shot(p, 'f20a.png');
const btns = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0).map(b => b.innerText.slice(0, 40) + '@' + Math.round(b.getBoundingClientRect().x) + ',' + Math.round(b.getBoundingClientRect().y)));
console.log(btns.join(' | ')); console.log(JSON.stringify((await see(p)).inputs));
const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
await p.keyboard.press('Enter'); await W(p, 1500);
let d = await dl;
if (!d) { console.log('no download on Enter'); await shot(p, 'f20b.png'); }
else { console.log('download', d.suggestedFilename()); await d.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/precise/part1.cad.json'); }
console.log(errors);
await browser.close();
