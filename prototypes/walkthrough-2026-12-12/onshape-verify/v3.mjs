import { open, see, model, shot, under, lines, menu, at, st, last, K, w } from './k.mjs';
const { browser, p, errors } = await open('');
await p.mouse.click(640, 400); await w(p, 1500);
console.log('cam after pane', JSON.stringify((await model(p)).camera), (await see(p)).text.slice(0,200));
await p.keyboard.press('l'); await w(p, 500); await p.mouse.click(760, 450); await w(p, 400); await p.mouse.move(900, 450, {steps:5}); await w(p, 500);
console.log('line fields', JSON.stringify((await see(p)).inputs)); await shot(p, 'v3-front.png');
await p.keyboard.press('Escape'); await w(p, 300); await p.keyboard.press('Escape'); await w(p,300);
console.log('after esc', await st(p));
await browser.close();
// fresh page for the profile
const o = await open(''); const q = o.p;
await lines(q);
const rels = async () => { const s = JSON.parse(await model(q, true)); return s.project.commands.filter(c => c.type==='addRelation'||c.type==='setRelationValue').map(c => JSON.stringify(c).slice(20, 150)).slice(5).join(' ## '); };
// (a) preselect
await q.mouse.click(...at(10,0)); await w(q, 400); await q.keyboard.down('Shift'); await q.mouse.click(700, 450); await q.keyboard.up('Shift'); await w(q, 600);
console.log('(a) sel', await st(q), 'domsel', await q.evaluate(() => String(getSelection()))); await shot(q, 'v3-a.png');
await q.keyboard.press('Escape'); await q.mouse.click(300, 600); await w(q, 400);
// (b)
await menu(q, 300, 250, 'Constraints', 'Dimension'); await w(q, 500);
console.log('(b) prompt', (await see(q)).text.slice(0, 300));
await q.mouse.click(...at(10,0)); await w(q, 500); console.log('(b) 1', (await model(q)).selection, (await see(q)).text.slice(0, 200));
await q.mouse.click(700, 450); await w(q, 600); console.log('(b) 2', await st(q), (await see(q)).text.slice(0, 200), await rels());
await q.keyboard.press('Escape'); await q.mouse.click(300, 600); await w(q, 400);
// (c)
await menu(q, 300, 250, 'Constraints', 'Dimension'); await w(q, 500);
await q.mouse.click(...at(10,0)); await w(q, 500);
await q.keyboard.down('Shift'); await q.mouse.click(700, 450); await q.keyboard.up('Shift'); await w(q, 700);
console.log('(c) made', await st(q), (await see(q)).text.slice(0, 200), await rels());
await q.mouse.move(500, 650); await w(q, 300); await q.keyboard.type('10'); await w(q, 400);
console.log('(c) typed inputs', JSON.stringify((await see(q)).inputs)); await shot(q, 'v3-c.png');
await q.keyboard.press('Enter'); await w(q, 1000);
console.log('(c) after', await st(q), (await see(q)).text.slice(0, 200), await rels()); await shot(q, 'v3-c2.png');
console.log(o.errors); await o.browser.close();
