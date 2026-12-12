import { open, info, txt, loadFile, hist, rowBtn, rowBox, shot, w, see } from './v.mjs';
const { browser, p, errors } = await open('');
await loadFile(p, 'G.cad.json'); await hist(p);
await rowBtn(p, 'Body 1 · Extrude 10 mm', 'Take this step out'); await info(p, 'b trash base'); await txt(p, 'b'); await shot(p, 'v02b.png');
await p.keyboard.press('Control+z'); await w(p, 3500); await info(p, 'undo');
await rowBtn(p, 'Sketch 1', 'Delete this sketch'); await info(p, 'd trash sketch1'); await txt(p, 'd'); await shot(p, 'v02d.png');
const reds = await p.evaluate(() => [...document.querySelectorAll('.cad-window *')].filter(e => e.children.length === 0 && /✕/.test(e.textContent)).map(e => e.parentElement.textContent + ' title=' + (e.closest('[title]')?.title||'')));
console.log(reds);
console.log(errors); await browser.close();
