import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p;
await load(p,'s12.cad.json');
await rclick0(); async function rclick0(){ await p.mouse.click(300,600,{button:'right'}); await w(p,500); }
let s=await see(p); console.log('RING', s.titled.slice(0,12).join(' | '));
await clickTitle(p,'View'); await w(p,400); s=await see(p); console.log('VIEW', s.titled.slice(0,14).join(' | '));
await clickTitle(p,'Tape measure'); await w(p,800); await st(p,'tape'); 
await p.mouse.dblclick(900,300,{delay:80}); await w(p,3000); s=await see(p); console.log('MEASURE', s.text.slice(0,1500)); await shot(p,'a11_measure.png'); await st(p,'measured');
await o.browser.close();
o=await open(''); p=o.p;
await load(p,'s12.cad.json');
await ring(p,300,600,'View','Cross section'); await w(p,1500); s=await see(p); console.log('SEC', s.text); console.log(s.titled.join(' | ')); await shot(p,'a11_sec.png');
await p.mouse.move(400,650); await w(p,7000); s=await see(p); console.log('SEC 7s', s.text); 
await p.mouse.click(300,700); await w(p,1500); s=await see(p); console.log('BLANK', s.text); console.log(s.titled.join(' | ')); await shot(p,'a11_sec2.png');
await p.mouse.click(300,600,{button:'right'}); await w(p,500); await clickTitle(p,'View'); await w(p,400); s=await see(p); console.log('VIEW RING AGAIN', s.titled.slice(0,14).join(' | ')); await shot(p,'a11_sec3.png');
await o.browser.close();
