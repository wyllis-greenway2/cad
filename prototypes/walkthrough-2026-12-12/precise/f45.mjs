import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save, dimLeft, titlePos } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
await ringx(p, 1250, 300, 'View', 'Tape measure'); await W(p, 1500);
for (const pt of [[288, 356], [330, 340], [372, 636]]) { await p.mouse.click(1250, 760); await W(p, 400); console.log('under', pt, (await under(p, ...pt)).slice(0, 90)); await p.mouse.click(...pt); await W(p, 900); console.log(' sel', JSON.stringify((await model(p)).selection), '|', (await see(p)).text.replace(/^.*?Measure \| /, '').slice(0, 200)); }
await shot(p, 'f45a.png');
// two edges: hole rim and slot end arc -> distance?
await p.mouse.click(1250, 760); await W(p, 400);
console.log(errors);
await browser.close();
const o = await open('');
const q = o.p; await dimLeft(q);
const pos = await titlePos(q, 'Type a new number'); await q.mouse.click(pos[0], pos[1]); await W(q, 400); await q.keyboard.press('Control+a'); await q.keyboard.type('0.001'); await q.keyboard.press('Enter'); await W(q, 800);
console.log('input title:', await q.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value + ' :: ' + i.title).join(' | ')), '| bar:', (await see(q)).text.slice(0, 200));
await q.keyboard.press('Control+a'); await q.keyboard.type('-5'); await q.keyboard.press('Enter'); await W(q, 800);
console.log('input title:', await q.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value + ' :: ' + i.title).join(' | ')));
await q.keyboard.press('Control+a'); await q.keyboard.type('99999'); await q.keyboard.press('Enter'); await W(q, 800);
console.log('input title:', await q.evaluate(() => [...document.querySelectorAll('input')].map(i => i.value + ' :: ' + i.title).join(' | ')), (await rels(q)).slice(-1));
console.log(o.errors);
await o.browser.close();
