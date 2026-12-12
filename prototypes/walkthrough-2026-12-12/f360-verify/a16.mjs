import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
await load(p,'s6.cad.json');
await p.mouse.move(700,450); for(let i=0;i<4;i++){await p.mouse.wheel(0,200); await w(p,120);} await w(p,500);
await drag(p,1100,300,1000,150,{button:'right'}); await w(p,900);
let hit=null; for(let y=320;y<400&&!hit;y+=4) for(let x=670;x<700;x+=3){ const u=await under(p,x,y); if(u.startsWith('[{"ref":"b/body/c@2,8,8,2,2.5')) { hit=[x,y]; break; } }
console.log('hit',hit, await under(p,hit[0],hit[1]));
await p.mouse.click(hit[0],hit[1]); await w(p,600); console.log('sel',(await model(p)).selection);
await ring(p,400,600,'Repeat','Line repeat'); await w(p,1200); await st(p,'line repeat'); s=await see(p); console.log(s.text.slice(0,500)); await shot(p,'a16_rep.png');
await o.browser.close();
o=await open(''); p=o.p;
await load(p,'s11.cad.json'); await st(p,'s11'); await shot(p,'a16_s11.png');
await clickTitle(p,'History'); await w(p,500); await clickText(p,'Bodies'); await w(p,500); console.log('BODIES',(await see(p)).text.slice(0,300)); await clickTitle(p,'Close'); await w(p,300);
console.log(await under(p,720,474));
await p.mouse.dblclick(720,474,{delay:80}); await w(p,800); console.log('sel',(await model(p)).selection);
await p.keyboard.press('m'); await w(p,1200); await st(p,'M'); s=await see(p); console.log(s.text.slice(0,300), s.inputs, s.titled.slice(0,10).join(' | ')); await shot(p,'a16_move.png');
await o.browser.close();
