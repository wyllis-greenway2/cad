import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile, hist, rowBtn, rowBox } from './v.mjs';
const { browser, p, errors } = await open('');
const cut = s => s; const T = async (tag) => { const s = await see(p); console.log('-- ' + tag + ' TEXT: ' + s.text.replace(/\| History \| Sketches.*Sketch \d+ \| as drawn/, '[list]') + ' INPUTS ' + s.inputs.join(';')); };
await loadFile(p, 'G.cad.json');
await cw(p, [0, -10, 24]); await info(p, 'rim'); await T('rim'); await typ(p, '-10'); await T('typed -10'); await shot(p, 'v10a.png'); await p.keyboard.press('Enter'); await w(p, 3000); await info(p, 'rim -10'); await T('rim -10');
await p.keyboard.press('Control+z'); await w(p, 3000); await info(p, 'undo rim');
await p.keyboard.press('Escape'); await w(p, 500);
await hist(p); await rowBtn(p, 'Fillet 3 mm', 'Change the numbers'); await info(p, 'pencil f3'); await typ(p, '50'); await T('typed 50'); await p.keyboard.press('Enter'); await w(p, 3500); await info(p, 'fillet 50'); await T('fillet 50'); await shot(p, 'v10b.png');
await p.keyboard.press('Escape'); await w(p, 1500); await info(p, 'esc'); await p.mouse.click(1250, 200); await w(p, 800); await hist(p); await T('list after'); await shot(p, 'v10c.png');
await p.keyboard.press('Control+z'); await w(p, 3500); await info(p, 'undo f50');
// boss 40
await rowBtn(p, 'Extrude 15 mm', 'Change the numbers'); await info(p, 'pencil boss'); await T('pencil boss'); await shot(p, 'v10d.png'); await typ(p, '40'); await p.keyboard.press('Enter'); await w(p, 4500); await info(p, 'boss 40'); await T('boss 40'); await shot(p, 'v10e.png');
await p.keyboard.press('Control+z'); await w(p, 3500); await info(p, 'undo boss');
// drag row, rclick row
let a = await rowBox(p, 'Chamfer 1 mm'), b = await rowBox(p, 'Fillet 5 mm', 0);
await p.mouse.move(a.x + 20, a.y + 8); await p.mouse.down(); await p.mouse.move(a.x + 20, b.y - 10, { steps: 12 }); await w(p, 500); await shot(p, 'v10f.png'); await p.mouse.up(); await w(p, 1500); await info(p, 'row drag'); await T('row drag');
a = await rowBox(p, 'Fillet 3 mm'); await rclick(p, a.x + 20, a.y + 8); await w(p, 900); await info(p, 'row rclick'); const s = await see(p); console.log(s.titled.join(' | ').slice(0, 600)); await shot(p, 'v10g.png');
console.log(errors); await browser.close();
