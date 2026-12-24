import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p;
await load(p,'s12.cad.json'); await st(p,'s12'); await shot(p,'a9_s12.png');
await clickTitle(p,'History'); await w(p,700); let s=await see(p); console.log('ROWS', s.text.slice(0,700));
// dblclick a row
await p.mouse.dblclick(70,320,{delay:60}); await w(p,600); s=await see(p); console.log('DBL', s.inputs, s.focus); await p.keyboard.press('Escape'); await w(p,400);
s=await see(p); if(!/Sketches/.test(s.text)) { await clickTitle(p,'History'); await w(p,500);} 
// drag a row
await drag(p,80,224,80,140); await w(p,800); s=await see(p); console.log('ROWDRAG', s.text.slice(0,300)); await st(p,'after rowdrag');
// delete hollow: one click
await p.mouse.click(120,176); await w(p,600); s=await see(p); console.log(s.titled.filter(t=>/Take|Change/.test(t)));
await clickTitle(p,'Take this step out'); await w(p,1200); let m=await st(p,'trash once (1.2s)'); s=await see(p); console.log('AFTER TRASH', s.text.slice(0,700)); await shot(p,'a9_trash.png');
await w(p,3000); await st(p,'4s later');
await clickTitle(p,'Close'); await w(p,600); await p.mouse.move(600,600); await p.mouse.move(650,620,{steps:5}); await w(p,800); s=await see(p); console.log('CLOSED', s.text, s.titled.slice(0,3)); await shot(p,'a9_closed.png');
await o.browser.close();
