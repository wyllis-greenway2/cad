import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
await load(p,'s11.cad.json');
await p.mouse.dblclick(720,474,{delay:80}); await w(p,800); await p.keyboard.press('m'); await w(p,1200);
await p.mouse.move(860,545); await p.mouse.move(866,538,{steps:3}); await w(p,300); await p.mouse.click(866,538); await w(p,800);
await p.keyboard.type('60',{delay:100}); await w(p,400); s=await see(p); console.log('typed', s.inputs, s.titled.filter(t=>/mm/.test(t)));
await p.keyboard.press('Enter'); await w(p,2500); await st(p,'enter'); 
await clickTitle(p,'History'); await w(p,500); console.log((await see(p)).text.slice(-120)); 
await o.browser.close();
o=await open(''); p=o.p;
await load(p,'s3.cad.json');
await clickTitle(p,'Look along Z'); await w(p,1500); await st(p,'Z view'); await shot(p,'a18_top.png');
let rim=null; for(let x=500;x<900&&!rim;x+=2){ const u=await under(p,x,450); if(u.startsWith('[{"ref":"b/body/f@0,0,1,25')) rim=x; }
console.log('rim x', rim, await under(p,rim,450));
await o.browser.close();
