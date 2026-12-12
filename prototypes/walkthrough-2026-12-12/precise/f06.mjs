import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, pocketSketch, titles, under, sx, sy, rels } from './b.mjs';
const { browser, p, errors } = await open('');
await pocketSketch(p);
await rclick(p, 500, 600); await W(p, 600); console.log('after 1 rclick', await msg(p)); 
await rclick(p, 500, 600); await W(p, 600); console.log(await titles(p));
await clickExact(p, 'Constraints'); await W(p, 600); console.log(await titles(p)); await shot(p, 'f06a.png');
await clickExact(p, 'Dimension'); await W(p, 800); console.log(await msg(p)); console.log((await see(p)).text); await shot(p, 'f06b.png');
// click pocket left line then block left edge
console.log('under left line', await under(p, sx(10.2), sy(17)));
console.log('under block edge', await under(p, sx(0), sy(17)));
await p.mouse.click(sx(10.2), sy(17)); await W(p, 600); console.log(await msg(p)); console.log((await see(p)).text);
await p.mouse.click(sx(0), sy(20)); await W(p, 800); console.log(await msg(p)); console.log(JSON.stringify(await see(p)));
await shot(p, 'f06c.png');
console.log((await rels(p)).slice(-4));
console.log(errors);
await browser.close();
