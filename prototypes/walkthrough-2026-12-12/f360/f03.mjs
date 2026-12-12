import { open, see, model, shot, rclick, M, box, titles } from './my.mjs';
const { browser, p, errors } = await open('');
console.log(await p.evaluate(()=>Object.keys(window.__cad).join(',')));
await box(p);
await M(p,'box');
// F360 fit habits
for (const k of ['F6','Home']) { await p.keyboard.press(k); await p.waitForTimeout(700); console.log(k, JSON.stringify((await model(p)).camera)); }
await p.mouse.dblclick(700,300,{button:'middle'}); await p.waitForTimeout(700); console.log('mid dbl', JSON.stringify((await model(p)).camera));
// wheel out
await p.mouse.move(700,450); for (let i=0;i<6;i++){ await p.mouse.wheel(0,200); await p.waitForTimeout(150);} await p.waitForTimeout(600);
console.log('wheel', JSON.stringify((await model(p)).camera));
await shot(p,'f03a.png');
// middle drag = pan in F360
await p.mouse.move(700,450); await p.mouse.down({button:'middle'}); await p.mouse.move(600,400,{steps:8}); await p.mouse.up({button:'middle'}); await p.waitForTimeout(500);
console.log('mid drag', JSON.stringify((await model(p)).camera));
// shift+middle = orbit
await p.keyboard.down('Shift'); await p.mouse.down({button:'middle'}); await p.mouse.move(700,450,{steps:8}); await p.mouse.up({button:'middle'}); await p.keyboard.up('Shift'); await p.waitForTimeout(500);
console.log('shift mid drag', JSON.stringify((await model(p)).camera));
await shot(p,'f03b.png');
console.log(errors);
await browser.close();
