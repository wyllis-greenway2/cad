import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
await load(p,'s2.cad.json'); await st(p,'s2'); 
console.log(await under(p,870,300), await under(p,671,370));
await p.mouse.click(870,300); await w(p,800); s=await see(p); console.log('FACE SEL', s.titled.join(' | ').slice(0,500)); await shot(p,'a13_face.png');
await p.mouse.click(300,750); await w(p,400);
await p.mouse.click(671,370); await w(p,500); await st(p,'edge');
await ring(p,1200,600,'Select','Select similar'); await w(p,800); await st(p,'similar'); s=await see(p); console.log(s.text.slice(0,300));
await p.keyboard.press('Enter'); await w(p,500); await p.keyboard.press('f'); await w(p,600); await type(p,'3'); await p.keyboard.press('Enter'); await w(p,6000); await st(p,'fillet 3'); s=await see(p); console.log(s.text.slice(0,400)); await shot(p,'a13_fillet.png');
await o.browser.close();
// line dimension control
o=await open(''); p=o.p;
await ring(p,1000,600,'Sketch','Rectangle'); await w(p,800);
await p.mouse.click(700,450); await w(p,400); await p.mouse.move(900,330,{steps:4}); await w(p,300); await p.mouse.click(900,330); await w(p,600); await p.keyboard.press('Escape'); await w(p,300);
await p.mouse.click(300,700); await w(p,300);
console.log(await under(p,800,450)); await p.mouse.click(800,450); await w(p,400); await st(p,'line');
await ring(p,1000,650,'Constraints','Dimension'); await w(p,800); s=await see(p); console.log(s.text.slice(0,200), s.titled.filter(t=>/mm/.test(t)));
await type(p,'50'); await p.keyboard.press('Enter'); await w(p,1000); s=await see(p); console.log('after 50', s.text.slice(0,200), s.titled.filter(t=>/mm/.test(t))); await st(p,'50');
await o.browser.close();
