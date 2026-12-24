import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
await ringx(p, 1250, 300, 'View', 'Tape measure'); await W(p, 1500);
for (const pt of [[288, 356], [330, 340], [372, 636], [554, 552]]) { await p.mouse.click(1250, 760); await W(p, 500); await p.mouse.click(...pt); await W(p, 1000); console.log('SEL', pt, JSON.stringify((await model(p)).selection), '|', (await see(p)).text.replace(/^.*?Measure \| /, '').slice(0, 200)); }
await shot(p, 'f46a.png');
// without the deselect click
await p.keyboard.press('Escape'); await W(p, 500); await p.mouse.click(330, 340); await W(p, 1000); console.log('SEL2', JSON.stringify((await model(p)).selection), (await see(p)).text.slice(0, 200));
console.log(errors);
await browser.close();
