import { open, see, model, shot, rclick, clickTitle } from '../lib.mjs';
const { browser, p, errors } = await open('');
await shot(p, 'f01a.png');
console.log(JSON.stringify(await see(p)));
// Inventor muscle memory: press S for sketch? Actually "S" = marking; try typing L for line with nothing
await rclick(p, 700, 450); await p.waitForTimeout(800);
await shot(p, 'f01b.png');
console.log(JSON.stringify((await see(p)).titled));
await clickTitle(p, 'Sketch'); await p.waitForTimeout(600);
await shot(p, 'f01c.png');
console.log(JSON.stringify((await see(p)).titled));
console.log(JSON.stringify(await model(p)));
console.log(errors);
await browser.close();
