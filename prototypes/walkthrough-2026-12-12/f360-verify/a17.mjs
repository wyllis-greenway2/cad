import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
await load(p,'s11.cad.json');
await p.mouse.dblclick(720,474,{delay:80}); await w(p,800); await p.keyboard.press('m'); await w(p,1200);
await p.mouse.move(860,545); await p.mouse.move(866,538,{steps:3}); await w(p,300); await p.mouse.click(866,538); await w(p,800); s=await see(p); console.log('ARROW', s.text.slice(0,200), s.inputs); const m0=await model(p); console.log(JSON.stringify({axis:m0.op&&m0.op.axis, typed:m0.op&&m0.op.typed}));
await type(p,'60'); await w(p,300); await p.keyboard.press('Tab'); await w(p,500); s=await see(p); console.log('TAB', s.inputs, JSON.stringify((await model(p)).op).slice(0,120)); await shot(p,'a17_tab.png');
await p.keyboard.press('Enter'); await w(p,2500); const m=await st(p,'enter'); s=await see(p); console.log(s.text.slice(0,200));
await clickTitle(p,'History'); await w(p,500); console.log((await see(p)).text.slice(-220)); 
await o.browser.close();
// s9 lid
o=await open(''); p=o.p;
await load(p,'s9.cad.json'); await st(p,'s9'); await shot(p,'a17_s9.png');
await o.browser.close();
