import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const bs = async () => { const j = JSON.parse(await B(p)); return j.bodies.map(b => b.replace(/b\/x_s_0?/, '#').replace('/o{}', '')).join(' ; ') + ' | msg=' + j.msg + ' hist=' + j.hist.commands + ' sel=' + j.sel; };
await load(p, 'asm3.cad.json');
let [bx, by] = await P(p, [50, -34, 8]); let [tx, ty] = await P(p, [20, 30, 48]);
// by selection this time (no tool): bar top face, shift post top face
await p.mouse.click(bx, by); await W(p, 600); await p.keyboard.down('Shift'); await p.mouse.click(tx, ty); await p.keyboard.up('Shift'); await W(p, 900);
await p.getByText('Touching').first().click(); await W(p, 2500); console.log('touching', await bs());
await p.getByText('Centred').first().click().catch(() => console.log('no Centred')); await W(p, 2500); console.log('centred', await bs()); await shot(p, 'd4a.png');
await type(p, '5'); await W(p, 500); console.log('typed 5 ui:', await barText(p), (await see(p)).inputs, (await titles(p)).match(/Push[^;]*|Gap[^;]*|Distance[^;]*/g)); await shot(p, 'd4b.png');
await p.keyboard.press('Enter'); await W(p, 2500); console.log('after 5 Enter', await bs(), '|', await barText(p));
console.log(errors);
await browser.close();
