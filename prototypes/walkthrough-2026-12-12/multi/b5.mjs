import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type } from './h.mjs';
import { plate, holes, cut, save, load, post, P } from './build.mjs';
const { browser, p, errors } = await open('');
await load(p, 'plate.cad.json');
await shot(p, 'b5a.png'); console.log(JSON.stringify((await model(p)).camera));
await post(p);
console.log(await B(p)); await shot(p, 'b5b.png'); console.log(await barText(p));
await p.mouse.move(700, 450); await p.mouse.wheel(0, 500); await W(p, 900);
await shot(p, 'b5c.png');
console.log('saved', await save(p, 'pp.cad.json'));
// history panel
await p.mouse.click(32, 32); await W(p, 900); await shot(p, 'b5d.png'); console.log(await barText(p));
console.log(errors);
await browser.close();
