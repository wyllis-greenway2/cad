import {open,see,model,shot,st,w,ring,type,under} from './v.mjs';
// (a) S on empty
let o=await open(''); let p=o.p;
await p.mouse.move(700,450); await st(p,'start');
await p.keyboard.press('s'); await w(p,1000); await st(p,'after S'); await shot(p,'a1_s.png');
await p.keyboard.press('Escape'); await w(p,800); await st(p,'after Esc'); await shot(p,'a1_esc.png'); console.log((await see(p)).text.slice(0,300));
await o.browser.close();
// (b) sketch rect then D
o=await open(''); p=o.p;
await ring(p,1000,600,'Sketch','Rectangle'); await w(p,800);
await p.mouse.move(690,440); await p.mouse.move(700,450,{steps:3}); await p.mouse.click(700,450); await w(p,400);
await p.mouse.move(800,380,{steps:4}); await w(p,300);
await type(p,'70'); await p.keyboard.press('Tab'); await type(p,'45'); await p.keyboard.press('Enter'); await w(p,800);
await st(p,'rect'); await shot(p,'a1_rect.png');
for(const k of ['F6','Home']){ await p.keyboard.press(k); await w(p,500);} await p.mouse.dblclick(700,300,{button:'middle'}); await w(p,800); await st(p,'after fit habits');
await p.keyboard.press('d'); await w(p,800); await st(p,'after D'); await shot(p,'a1_d.png'); console.log((await see(p)).text.slice(0,300));
await p.keyboard.press('Escape'); await w(p,800); await st(p,'D then Esc'); await shot(p,'a1_d_esc.png');
await o.browser.close();
