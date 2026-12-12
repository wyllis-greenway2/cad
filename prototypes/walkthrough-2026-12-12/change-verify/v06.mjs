import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile } from './v.mjs';
const { browser, p, errors } = await open('');
await loadFile(p, 'E.cad.json'); await info(p, 'E loaded');
await p.keyboard.press('z'); await w(p, 1500); await info(p, 'after Z'); await txt(p, 'after Z'); await shot(p, 'v06a.png');
let t = await px(p, [-24, -16, 10]); console.log(await under(p, t[0], t[1]));
await rclick(p, t[0], t[1]); await w(p, 700); await info(p, 'ring'); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await w(p, 1500); await info(p, 'circle tool'); await txt(p, 'circle tool'); await shot(p, 'v06b.png');
await p.keyboard.press('Escape'); await w(p, 500); await p.keyboard.press('Escape'); await w(p, 500);
const s = await see(p); if (s.text.includes('Exit sketch')) await clickText(p, 'Exit sketch'); await w(p, 1000); await info(p, 'exited');
// control: no Z key, fresh load
await p.goto('http://localhost:5173/'); await p.waitForFunction(() => !!window.__cad); await w(p, 2500);
await loadFile(p, 'E.cad.json'); t = await px(p, [-24, -16, 10]); console.log(await under(p, t[0], t[1]));
await rclick(p, t[0], t[1]); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await w(p, 1500); await info(p, 'control circle tool');
// finding 8 snap
await p.goto('http://localhost:5173/'); await p.waitForFunction(() => !!window.__cad); await w(p, 2500);
await loadFile(p, 'D.cad.json'); t = await px(p, [24, 16, 10]);
await rclick(p, t[0], t[1]); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await w(p, 1500); await info(p, 'D circle tool');
t = await px(p, [22, 12, 10]); await p.mouse.move(t[0] - 30, t[1] - 30); await p.mouse.move(t[0], t[1], { steps: 6 }); await w(p, 800);
console.log('tool at hover', JSON.stringify((await info(p, 'hover')).tool)); await txt(p, 'hover');
await p.screenshot({ path: 'v06c.png', clip: { x: t[0] - 200, y: t[1] - 150, width: 400, height: 300 } });
await p.mouse.click(t[0], t[1]); await w(p, 500); console.log('after click', JSON.stringify((await info(p, 'clicked')).tool));
let e = await px(p, [24, 12, 10]); await p.mouse.move(e[0], e[1], { steps: 4 }); await typ(p, '4'); await p.keyboard.press('Enter'); await w(p, 1000);
await p.screenshot({ path: 'v06d.png', clip: { x: t[0] - 200, y: t[1] - 150, width: 400, height: 300 } });
console.log(await p.evaluate(() => { const c = window.__cad.snapshot().project.commands; return JSON.stringify(c[c.length - 2]).slice(0, 400) + ' /// ' + JSON.stringify(c[c.length - 1]).slice(0, 300); }));
console.log(errors); await browser.close();
