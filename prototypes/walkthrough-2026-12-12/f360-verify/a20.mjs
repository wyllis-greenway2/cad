import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
try{
await load(p,'s3.cad.json');
await p.mouse.click(740,817); await w(p,1500); let m=await st(p,'Z view'); if(m.camera.el<0){ await p.mouse.click(740,817); await w(p,1500); await st(p,'Z again'); }
await shot(p,'a19_top.png');
const find=async(y,x0,x1,dx)=>{ for(let x=x0;dx>0?x<x1:x>x1;x+=dx){ const u=await under(p,x,y); if(u.startsWith('[{"ref":"b/body/f@0,0,1,25')) return x; } return null; };
let l=null, r=null; 
const fy=async(x,y0,y1,dy)=>{ for(let y=y0;dy>0?y<y1:y>y1;y+=dy){ const u=await under(p,x,y); if(u.startsWith('[{"ref":"b/body/f@0,0,1,25')) return y; } return null; };
const t=await fy(700,50,800,2), b=await fy(700,800,50,-2); console.log('rim t,b',t,b); l=await find(340,300,1100,2); r=await find(340,1100,300,-2); console.log('l,r',l,r);
await p.mouse.click(l,340); await w(p,500); console.log('sel',(await model(p)).selection);
await p.keyboard.press('r'); await w(p,1200); await st(p,'R');
await p.mouse.move(l+10,b-10); await p.mouse.move(l,b,{steps:3}); await w(p,300); await p.mouse.click(l,b); await w(p,500);
await p.mouse.move(r-10,t+10,{steps:4}); await p.mouse.move(r,t,{steps:3}); await w(p,300); await p.mouse.click(r,t); await w(p,800); await st(p,'rect drawn');
await p.keyboard.press('Escape'); await w(p,400);
await p.mouse.click(l+3,340); await w(p,500); console.log('rim region',(await model(p)).selection); await p.keyboard.down('Shift'); await p.mouse.click((l+r)/2,(t+b)/2); await p.keyboard.up('Shift'); await w(p,600); console.log('sel inside',(await model(p)).selection);
await p.keyboard.press('e'); await w(p,800); s=await see(p); console.log('E:', (await model(p)).op?.kind, (await model(p)).message, s.text.slice(0,200), s.titled.filter(t=>/body|join|cut|new/i.test(t)).slice(0,8));
await type(p,'2'); await p.keyboard.press('Enter'); await w(p,4000); await st(p,'extruded'); await shot(p,'a19_ext.png');
await clickTitle(p,'History'); await w(p,500); console.log((await see(p)).text.slice(0,400)); await clickText(p,'Bodies'); await w(p,500); console.log('BODIES',(await see(p)).text.slice(0,300));
}catch(e){console.log('ERR',e.message)}
await o.browser.close();
