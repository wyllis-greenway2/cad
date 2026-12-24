import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile, hist, rowBtn } from './v.mjs';
const { browser, p, errors } = await open('');
await loadFile(p, 'F.cad.json'); await info(p, 'F'); await hist(p); await txt(p, 'list');
await rowBtn(p, 'Sketch 1', 'Edit this sketch'); await w(p, 1500); await info(p, 'sketch1 open'); await txt(p, 'sketch1 open'); await shot(p, 'v08a.png');
await cw(p, [5, -20, 0]); await info(p, 'line'); await txt(p, 'line'); await shot(p, 'v08b.png');
await clickTitle(p, 'Type a new number'); await p.keyboard.press('Control+a'); await typ(p, '20'); await p.keyboard.press('Enter'); await w(p, 2500); await info(p, '20'); await txt(p, '20');
await clickText(p, 'Exit sketch'); await w(p, 4000); await info(p, 'exit'); await txt(p, 'exit'); await shot(p, 'v08c.png');
await hist(p); await txt(p, 'list after'); await shot(p, 'v08d.png'); await p.mouse.move(170, 400); await p.mouse.wheel(0, 2000); await w(p, 600); await shot(p, 'v08e.png');
console.log(errors); await browser.close();
