import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, pocketDimmed, titles, under, sx, sy, rels, titlePos, drag } from './b.mjs';
const { browser, p, errors } = await open('');
await pocketDimmed(p);
console.log((await rels(p)).slice(-6));
await shot(p, 'f09a.png');
console.log((await see(p)).text);
// is it fully constrained? try to drag a corner of the pocket
await drag(p, sx(40), sy(30), sx(48), sy(36)); await W(p, 800);
console.log('after drag', await msg(p)); console.log((await see(p)).text);
await shot(p, 'f09b.png');
const m = JSON.parse(await model(p, true));
const parts = []; const walk = c => { if (c.type === 'batch') c.commands.forEach(walk); else if (c.type === 'addPart' && c.part.sketch==='k_002' && c.part.kind==='corner') parts.push(c.part.ref); }; m.project.commands.forEach(walk);
console.log(parts, (await rels(p)).slice(-3));
console.log(JSON.stringify(m.kernel).slice(0,600));
console.log(errors);
await browser.close();
