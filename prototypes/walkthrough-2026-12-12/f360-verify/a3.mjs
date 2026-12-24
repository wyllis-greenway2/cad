import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p;
await load(p,'s6.cad.json'); await st(p,'loaded'); await shot(p,'a3_loaded.png');
await clickTitle(p,'History'); await w(p,700); let s=await see(p); console.log(s.text.slice(0,600)); console.log(s.titled.join(' | ').slice(0,1500)); await shot(p,'a3_hist.png');
// right click on a row, dblclick
await p.mouse.click(120,176,{button:'right'}); await w(p,600); s=await see(p); console.log('RCLICK', s.text.slice(0,400)); await shot(p,'a3_rc.png');
await p.keyboard.press('Escape'); await w(p,300);
s=await see(p); console.log('after esc', s.text.slice(0,200));
await o.browser.close();
