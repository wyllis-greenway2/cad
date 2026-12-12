import { open, see, model, shot, rclick, clickTitle, under, profile, brief, titles, ring, px } from './h.mjs';
const { browser, p, errors } = await open('');
await profile(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
console.log(await brief(p)); console.log((await see(p)).text);
await shot(p, 'f05-a.png');
// Onshape: Shift+E / revolve: select face then find Revolve
await p.mouse.click(...px(30,5)); await p.waitForTimeout(600);
console.log('click face', await brief(p)); console.log(await titles(p));
await shot(p, 'f05-b.png');
await ring(p, 300, 250, 'Shape', 'Revolve');
await p.waitForTimeout(1000);
console.log('revolve', await brief(p)); console.log(JSON.stringify(await see(p)));
await shot(p, 'f05-c.png');
console.log('errors', errors);
await browser.close();
