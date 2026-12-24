import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
await load(p, 'asm2.cad.json'); console.log(await bs());   // plate + post + pasted post (both coaxial-locked), no bar
let [px, py] = await P(p, [80, 30, 48]); await p.mouse.click(px, py); await W(p, 700); console.log('sel', JSON.parse(await B(p)).sel);
await type(p, '30'); await W(p, 500); await shot(p, 'g1a.png'); console.log(await barText(p), (await see(p)).inputs);
await p.keyboard.press('Enter'); await W(p, 3000); console.log('pasted copy top typed 30:', await bs()); await shot(p, 'g1b.png');
console.log(errors);
await browser.close();
