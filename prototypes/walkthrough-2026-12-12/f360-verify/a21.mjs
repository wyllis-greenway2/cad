import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
try{
await load(p,'s12.cad.json');
await clickTitle(p,'Settings and options'); await w(p,400); await clickText(p,'Export…'); await w(p,900); s=await see(p); console.log('EXPORT', s.text.slice(0,500), s.inputs); await shot(p,'a21_export.png');
await clickText(p,'STEP'); await w(p,500); s=await see(p); console.log('STEP', s.inputs, s.titled.filter(t=>/xport|ownload|Save/i.test(t)));
const dl=p.waitForEvent('download',{timeout:20000}); await p.keyboard.press('Enter'); const d=await dl; console.log('file', d.suggestedFilename()); await d.saveAs('out/'+d.suggestedFilename()); await w(p,800); console.log((await see(p)).text.slice(0,200));
}catch(e){console.log('ERR',e.message.slice(0,300))}
await o.browser.close();
// tied parameter row label
o=await open('?demo=box'); p=o.p;
try{
const add=async(n,v)=>{ const s=await see(p); const m=s.inputs.find(i=>i.includes('=""')).match(/@(\d+),(\d+)/); await p.mouse.click(+m[1],+m[2]); await w(p,300); await p.keyboard.type(n,{delay:60}); await p.keyboard.press('Tab'); await p.keyboard.type(v,{delay:60}); await p.keyboard.press('Enter'); await w(p,900); };
await clickTitle(p,'Settings and options'); await w(p,400); await clickText(p,'Settings'); await clickText(p,'Parameters'); await w(p,600); await add('wall','2'); await clickTitle(p,'Close'); await w(p,400);
await p.mouse.click(650,220); await w(p,500); await ring(p,1000,650,'Shape','Hollow'); await w(p,1000); await type(p,'2'); await p.keyboard.press('Enter'); await w(p,4000); await st(p,'hollowed');
await clickTitle(p,'History'); await w(p,600); s=await see(p); console.log(s.text.slice(0,300)); const row=s.titled.find(t=>t.startsWith('Choose this step')&&true); 
const rows=s.titled.filter(t=>t.startsWith('Choose this step')); const last=rows[rows.length-1].match(/@(\d+),(\d+)/); await p.mouse.click(120,+last[2]); await w(p,500);
await clickTitle(p,'Change the numbers'); await w(p,1500); await p.keyboard.type('wall',{delay:120}); await p.keyboard.press('Enter'); await w(p,4000); await st(p,'tied'); s=await see(p); console.log('TIED', s.text.slice(0,400)); await shot(p,'a21_tied.png');
}catch(e){console.log('ERR',e.message.slice(0,300))}
await o.browser.close();
