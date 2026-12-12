import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open('?demo=box'); let p=o.p;
const add=async(n,v)=>{ const s=await see(p); const m=s.inputs.find(i=>i.includes('=""')).match(/@(\d+),(\d+)/); await p.mouse.click(+m[1],+m[2]); await w(p,300); await p.keyboard.type(n,{delay:60}); await p.keyboard.press('Tab'); await p.keyboard.type(v,{delay:60}); await p.keyboard.press('Enter'); await w(p,900); };
await clickTitle(p,'Settings and options'); await w(p,400); await clickText(p,'Settings'); await clickText(p,'Parameters'); await w(p,600);
await add('wall','2'); await clickTitle(p,'Close'); await w(p,400);
await p.mouse.click(650,220); await w(p,500); await st(p,'top face');
await ring(p,1000,650,'Shape','Hollow'); await w(p,1000); await st(p,'hollow op'); await shot(p,'a8_hollow.png');
await p.keyboard.type('wall',{delay:120}); await w(p,800); await st(p,'typed wall'); await shot(p,'a8_wall.png'); console.log((await see(p)).text.slice(0,300));
await p.keyboard.press('Enter'); await w(p,2000); await st(p,'enter'); console.log((await see(p)).text.slice(0,300));
await o.browser.close();
// oversize fillet
o=await open(''); p=o.p;
await load(p,'s3.cad.json');
await p.mouse.click(900,236); await w(p,600); await st(p,'edge'); 
await type(p,'30'); await w(p,500); await shot(p,'a8_30typed.png'); await p.keyboard.press('Enter'); await w(p,6000); await st(p,'30'); console.log((await see(p)).text.slice(0,400)); await shot(p,'a8_30.png');
await clickTitle(p,'History'); await w(p,600); console.log((await see(p)).text.slice(0,300)); await clickTitle(p,'Close');
await p.keyboard.press('Control+z'); await w(p,3000); await st(p,'undo');
await p.mouse.click(900,236); await w(p,600); await type(p,'5'); await p.keyboard.press('Enter'); await w(p,6000); await st(p,'5'); console.log((await see(p)).text.slice(0,400)); await shot(p,'a8_5.png');
await o.browser.close();
