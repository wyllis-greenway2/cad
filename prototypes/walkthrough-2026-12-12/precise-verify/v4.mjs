import { open, see, model, under, shot, ring, type, st, rels, tclick, bubble, shiftClick, pocketSketch, W } from './h.mjs';
const { browser, p, errors } = await open('');
await pocketSketch(p);
await ring(p, 400, 650, 'Constraints', 'Dimension'); await st(p, 'Dimension, nothing selected'); console.log((await see(p)).text.slice(0, 300)); await shot(p, 'v4a.png');
await p.mouse.click(800, 283); await W(p, 900); await st(p, 'first click'); await shot(p, 'v4b.png');
await p.mouse.click(700, 254); await W(p, 900); await st(p, 'second click'); console.log((await see(p)).text.slice(0, 300)); await shot(p, 'v4c.png');
console.log((await rels(p)).filter(r => /=/.test(r)));
await p.keyboard.press('Escape'); await W(p, 400); await p.mouse.click(400, 700); await W(p, 500);
// control: dims to edges, then edit before the cut
await p.mouse.click(800, 283); await W(p, 500); await shiftClick(p, 700, 254); await ring(p, 400, 650, 'Constraints', 'Dimension'); console.log(await bubble(p, '10'));
await p.mouse.click(400, 700); await W(p, 500);
await p.mouse.click(945, 380); await W(p, 500); await shiftClick(p, 1190, 450); await ring(p, 400, 650, 'Constraints', 'Dimension'); console.log(await bubble(p, '10'));
await p.mouse.click(400, 700); await W(p, 500);
await p.mouse.click(896, 352); await W(p, 700); console.log(await bubble(p, '36', 'Length')); await st(p, 'len 36 before cut');
console.log((await rels(p)).slice(-4)); console.log((await see(p)).text.slice(0, 200));
await browser.close();
