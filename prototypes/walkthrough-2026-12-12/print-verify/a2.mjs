import { start, W, type, K, cmds, ring, shot, model, see, under, drag } from './h.mjs';
const { browser, p, errors } = await start('?demo=box');
const cam = async () => JSON.stringify((await model(p)).camera);
console.log('start', await K(p));
// redo with nothing
await p.keyboard.press('Control+y'); await W(p, 600); console.log('redo nothing:', (await model(p)).message, '|', (await see(p)).text.slice(0, 200));
await p.mouse.click(700, 230); await W(p, 700); console.log('top sel', await K(p)); await shot(p, 'a2_sel.png');
await type(p, '2'); await W(p, 400); await shot(p, 'a2_typing.png'); console.log('see typing', JSON.stringify(await see(p)).slice(0, 600));
await type(p, '5'); await p.keyboard.press('Enter'); await W(p, 2000); console.log('25', await K(p));
await p.mouse.click(500, 400); await W(p, 700); console.log('side sel', await K(p)); await type(p, '3'); await p.keyboard.press('Enter'); await W(p, 2000); console.log('3', await K(p)); await shot(p, 'a2_3.png');
await p.keyboard.press('Control+z'); await W(p, 1500); await p.keyboard.press('Control+z'); await W(p, 1500); console.log('undone', await K(p));
await p.keyboard.press('Control+y'); await W(p, 1500); await p.keyboard.press('Control+y'); await W(p, 1500); console.log('redone2', await K(p));
await p.keyboard.press('Control+y'); await W(p, 800); console.log('redo again:', await K(p), (await see(p)).text.slice(0, 200));
await p.keyboard.press('Control+z'); await W(p, 1500); await p.keyboard.press('Control+z'); await W(p, 1500);
// drag on body
console.log('cam0', await cam()); await drag(p, 700, 400, 900, 500); await W(p, 800); console.log('cam after body drag', await cam(), await K(p));
await p.mouse.click(700, 400); await W(p, 500); const c1 = await cam(); await p.keyboard.press('ArrowRight'); await W(p, 600); console.log('arrow', c1, await cam(), await K(p));
await p.keyboard.press('Control+d'); await W(p, 800); console.log('ctrl+d', await K(p));
await p.keyboard.press('Escape'); await p.mouse.dblclick(700, 400); await W(p, 800); console.log('dbl', await K(p));
await p.keyboard.press('Control+c'); await W(p, 600); console.log('copy', (await model(p)).message); await p.keyboard.press('Control+v'); await W(p, 2500); console.log('paste', await K(p)); await shot(p, 'a2_paste.png');
await p.keyboard.press('Control+s'); await W(p, 1000); await shot(p, 'a2_ctrls.png'); console.log('ctrl+s', JSON.stringify(await see(p)).slice(0, 1500));
console.log('title', await p.title(), errors.slice(0, 3));
await browser.close();
