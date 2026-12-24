import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
await load(p,'s2.cad.json');
for (const [x,y] of [[870,370],[850,450],[900,205]]) { await p.mouse.click(300,750); await w(p,300); console.log(x,y,await under(p,x,y)); await p.mouse.click(x,y); await w(p,900); s=await see(p); console.log('  sel', (await model(p)).selection, 'BADGES', s.titled.filter(t=>/Horizontal|Vertical|Parallel|Equal|Square/.test(t))); await shot(p,`a14_f${x}.png`); }
await o.browser.close();
o=await open(''); p=o.p;
await load(p,'s6.cad.json');
await p.mouse.move(700,450); for(let i=0;i<4;i++){await p.mouse.wheel(0,200); await w(p,120);} await w(p,500);
await drag(p,1100,300,1000,150,{button:'right'}); await w(p,900); await shot(p,'a14_s6.png');
console.log('boss?', await under(p,683,328));
await p.mouse.click(683,328); await w(p,600); await st(p,'boss wall'); s=await see(p); console.log('BADGES', s.titled.filter(t=>/Horizontal|Vertical/.test(t)));
await p.mouse.click(400,600,{button:'right'}); await w(p,500); await clickTitle(p,'Repeat'); await w(p,400); s=await see(p); console.log('REPEAT RING', s.titled.slice(0,10).join(' | '));
await clickTitle(p,'Line repeat'); await w(p,1200); await st(p,'line repeat'); s=await see(p); console.log(s.text.slice(0,500));
await p.keyboard.press('Escape'); await w(p,400); await p.mouse.click(683,328); await w(p,600);
await ring(p,400,600,'Repeat','Mirror copy'); await w(p,2500); await st(p,'mirror'); s=await see(p); console.log(s.text.slice(0,500)); await shot(p,'a14_mirror.png');
await o.browser.close();
