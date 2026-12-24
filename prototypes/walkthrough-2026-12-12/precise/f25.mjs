import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, slotCon, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await slotCon(p); const A = [50, 36];
await con(p, [[15, 35], [0, 20]], 'Dimension', A); console.log(await titles(p)); await shot(p, 'f25a.png');
const lab = await setB(p, 'Distance', '15').catch(e => 'ERR ' + e.message); console.log('label', lab); await free(p, 'arc to left edge 15');
await p.mouse.click(400, 700); await W(p, 500); await free(p, 'deselected'); console.log((await see(p)).text);
await shot(p, 'f25b.png');
// over-constrain
await con(p, [[30, 38]], 'Dimension', A); await free(p, '2nd line length (redundant)');
await con(p, [[40, 35]], 'Dimension', A); await free(p, 'arc radius (redundant)'); console.log(await titles(p));
await con(p, [[30, 38]], 'Vertical', A); await free(p, 'vertical on horizontal line (conflict)'); console.log((await see(p)).text);
await shot(p, 'f25c.png');
await p.keyboard.press('Escape'); await W(p, 500); console.log('after Esc:', (await see(p)).text);
console.log((await rels(p)).slice(-5));
console.log(errors);
await browser.close();
