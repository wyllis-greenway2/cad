import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type } from './h.mjs';
import { plate, holes, P } from './build.mjs';
const { browser, p, errors } = await open('');
await plate(p); await holes(p);
let [x, y] = await P(p, [22, 31, 8]); await p.mouse.click(x, y); await W(p);
[x, y] = await P(p, [82, 31, 8]); await p.keyboard.down('Shift'); await p.mouse.click(x, y); await p.keyboard.up('Shift'); await W(p);
console.log(await B(p)); await shot(p, 'b3b.png'); console.log(await barText(p));
await type(p, '-8'); await W(p, 400); await shot(p, 'b3c.png'); await p.keyboard.press('Enter'); await W(p, 2500);
console.log(await B(p)); await shot(p, 'b3d.png');
await p.keyboard.press('Control+s'); await W(p, 1200); await shot(p, 'b3e.png');
const dl = p.waitForEvent('download', { timeout: 8000 }).catch(e => null);
await p.getByText('Export', { exact: true }).last().click(); const d = await dl; if (d) { await d.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/multi/plate.cad.json'); console.log('saved', d.suggestedFilename()); }
await W(p, 500); console.log(await barText(p));
console.log(errors);
await browser.close();
