import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, load, titles, under } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part1.cad.json');
console.log(await msg(p)); console.log((await see(p)).text); console.log(JSON.stringify((await model(p)).camera));
await shot(p, 'f21a.png');
console.log(errors);
await browser.close();
