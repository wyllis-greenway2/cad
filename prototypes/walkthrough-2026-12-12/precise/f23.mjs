import { open, see, model, shot, rclick, clickTitle, clickExact, W, ringx, msg, slotDrawn, titles, under, sx, sy, rels, partsOf, con, drag } from './b.mjs';
const { browser, p, errors } = await open('');
await slotDrawn(p);
await shot(p, 'f23a.png'); console.log((await see(p)).text); console.log((await rels(p)).slice(-3));
const A = [50, 36];
await con(p, [[40, 35], [30, 32]], 'Tangent', A);
await con(p, [[40, 35], [30, 38]], 'Tangent', A);
await con(p, [[15, 35], [30, 32]], 'Tangent', A);
await con(p, [[15, 35], [30, 38]], 'Tangent', A);
await con(p, [[30, 32]], 'Horizontal', A);
await con(p, [[30, 38]], 'Horizontal', A);   // should be redundant? (tangent arcs do not force it) 
await con(p, [[30, 32], [30, 38]], 'Parallel', A); // redundant now
await con(p, [[30, 32], [30, 38]], 'Equal', A);
await con(p, [[40, 35], [15, 35]], 'Equal', A);
await shot(p, 'f23b.png');
await con(p, [[30, 32], [30, 38]], 'Dimension', A);
console.log(await titles(p));
await shot(p, 'f23c.png');
console.log(errors);
await browser.close();
