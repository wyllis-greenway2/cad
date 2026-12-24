import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const bs = async (p) => { const j = JSON.parse(await B(p)); return j.n + ' ' + j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '').replace(/ v=.*/, '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + '/' + j.hist.cursor + ' sel=' + j.sel; };
const { browser, p, errors } = await open('');
await load(p, 'asm4.cad.json');
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Models'); await W(p, 500); await clickTitle(p, 'Bearings'); await W(p, 1500);
console.log('BEARINGS', await barText(p)); console.log((await titles(p)).slice(0, 700)); await shot(p, 'n1a.png');
const s = await see(p); console.log(s.inputs);
await p.keyboard.press('Escape'); await W(p, 400); await p.keyboard.press('Escape'); await W(p, 400);
// Fastener tool with the plate top face
let [qx, qy] = await P(p, [50, 50, 8]); await p.mouse.click(qx, qy); await W(p, 500);
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Shape'); await W(p, 400); await clickTitle(p, 'Fabricate'); await W(p, 400); await clickTitle(p, 'Fastener tool'); await W(p, 1800);
console.log('FASTENER', (await barText(p)).slice(0, 900)); await shot(p, 'n1b.png');
await p.keyboard.press('Escape'); await W(p, 400); await p.keyboard.press('Escape'); await W(p, 400); await p.mouse.click(1250, 200); await W(p, 300);
// joints: Move ring tooltips, Play
await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Move'); await W(p, 500);
for (const t of ['Play', 'Link joints', 'Pivot', 'Glue']) { try { await clickTitle(p, t); await W(p, 1500); console.log(t, '->', (await barText(p)).slice(0, 300)); await shot(p, 'n1_' + t.replace(' ', '') + '.png'); await p.keyboard.press('Escape'); await W(p, 500); await rclick(p, 1250, 250); await W(p, 700); await clickTitle(p, 'Move'); await W(p, 500); } catch (e) { console.log(t, 'ERR', e.message.slice(0, 80)); } }
console.log(await bs(p)); console.log(errors); await browser.close();
