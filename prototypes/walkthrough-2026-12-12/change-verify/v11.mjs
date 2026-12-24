import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile, hist, rowBtn, rowBox, model } from './v.mjs';
const { browser, p, errors } = await open('');
await loadFile(p, 'G.cad.json');
const msgs = []; for (let i = 1; i <= 32; i++) { await p.keyboard.press('Control+z'); await w(p, 900); const m = await model(p); msgs.push(`${i}:${m.message}[${m.history.cursor}]`); }
console.log('UNDO', msgs.join(' | '));
const r = []; for (let i = 1; i <= 32; i++) { await p.keyboard.press('Control+y'); await w(p, 900); const m = await model(p); r.push(`${i}:${m.message}[${m.history.cursor}]`); }
console.log('REDO', r.join(' | ')); await w(p, 3000); await info(p, 'after redo');
// exit sketch view
let m = await model(p); console.log('cam before', JSON.stringify(m.camera));
let t = await px(p, [-20, 10, 10]); await rclick(p, t[0], t[1]); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Rectangle'); await w(p, 1500);
m = await model(p); console.log('cam in', JSON.stringify(m.camera));
await cw(p, [-25, 5, 10]); await cw(p, [-18, 12, 10]); await p.keyboard.press('Escape'); await w(p, 500); await clickText(p, 'Exit sketch'); await w(p, 2500);
m = await model(p); console.log('cam after', JSON.stringify(m.camera)); await shot(p, 'v11a.png');
console.log(errors); await browser.close();
