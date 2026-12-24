import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, pocketDimmed, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await pocketDimmed(p);
const tryLen = async (tag) => { await p.mouse.click(400, 700); await W(p, 400); await p.mouse.click(sx(20), sy(10)); await W(p, 700);
  const r = await setB(p, 'Length', '36').catch(e => 'ERR ' + e.message); await W(p, 2000); const m = await model(p); console.log(tag, r, '|', m.message, JSON.stringify(m.kernel), (await rels(p)).slice(-1)[0]); };
await tryLen('before cut');
await p.keyboard.press('Control+z'); await W(p, 1000); console.log('undo ->', (await rels(p)).slice(-1)[0]);
await p.mouse.click(400, 700); await W(p, 400);
await clickTitle(p, 'Exit sketch'); await W(p, 2000); await p.keyboard.press('e'); await W(p, 800); await p.mouse.click(650, 490); await W(p, 1000); await p.keyboard.type('-8'); await p.keyboard.press('Enter'); await W(p, 2500);
console.log('cut', JSON.stringify((await model(p)).kernel));
await p.mouse.click(32, 32); await W(p, 1000); await p.mouse.click(167, 175); await W(p, 800); await clickTitle(p, 'Edit this sketch'); await W(p, 2000); await p.mouse.click(32, 32); await W(p, 600);
await tryLen('after cut');
await shot(p, 'f32a.png');
// try the distance too
await p.keyboard.press('Escape'); await W(p, 400); await p.mouse.click(400, 700); await W(p, 400); await p.mouse.click(sx(10), sy(20)); await W(p, 700); console.log(await titles(p));
const r = await setB(p, 'Distance', '12').catch(e => 'ERR ' + e.message); await W(p, 2000); const m = await model(p); console.log('dist 12:', r, '|', m.message, JSON.stringify(m.kernel));
console.log(errors);
await browser.close();
