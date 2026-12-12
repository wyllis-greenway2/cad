import {open,see,model,shot,st,w,ring,type,under,drag} from './v.mjs';
let o=await open(''); let p=o.p;
await p.mouse.move(700,300); await p.keyboard.press('r'); await w(p,600);
await p.mouse.move(690,445); await p.mouse.move(700,450,{steps:4}); await w(p,400);
console.log('under origin', await under(p,700,450)); await st(p,'R hover origin'); await shot(p,'a2_hover.png');
await p.mouse.click(700,450); await w(p,700); await st(p,'R click origin'); await shot(p,'a2_click.png'); console.log((await see(p)).text.slice(0,300));
await type(p,'70'); await p.keyboard.press('Tab'); await type(p,'45'); await p.keyboard.press('Enter'); await w(p,800); await st(p,'typed after');
// click off origin a bit (10px)
await p.mouse.click(712,462); await w(p,600); await st(p,'click 12px off origin');
await o.browser.close();
// view after extrude inside sketch
o=await open(''); p=o.p;
await ring(p,1000,600,'Sketch','Rectangle'); await w(p,800);
await p.mouse.move(690,440); await p.mouse.move(700,450,{steps:3}); await p.mouse.click(700,450); await w(p,400);
await p.mouse.move(800,380,{steps:4}); await w(p,300);
await type(p,'70'); await p.keyboard.press('Tab'); await type(p,'45'); await p.keyboard.press('Enter'); await w(p,800);
await p.keyboard.press('e'); await w(p,700); await st(p,'E'); await shot(p,'a2_e.png');
await type(p,'25'); await p.keyboard.press('Enter'); await w(p,3500); await st(p,'25 enter'); await shot(p,'a2_ext.png'); console.log((await see(p)).text.slice(0,300));
// shift+middle drag
const c0=(await model(p)).camera; await p.keyboard.down('Shift'); await drag(p,700,450,800,400,{button:'middle'}); await p.keyboard.up('Shift'); await w(p,600); const c1=(await model(p)).camera; console.log('shift+mid', JSON.stringify(c0), JSON.stringify(c1));
await o.browser.close();
