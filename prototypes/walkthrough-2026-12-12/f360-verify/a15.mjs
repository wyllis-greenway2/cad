import {open,see,model,shot,st,w,ring,type,under,drag,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
await load(p,'s6.cad.json');
await p.mouse.move(700,450); for(let i=0;i<4;i++){await p.mouse.wheel(0,200); await w(p,120);} await w(p,500);
await drag(p,1100,300,1000,150,{button:'right'}); await w(p,900);
console.log(await under(p,684,355));
await p.mouse.click(684,355); await w(p,600); console.log('sel',(await model(p)).selection);
await ring(p,400,600,'Repeat','Line repeat'); await w(p,1200); await st(p,'line repeat'); s=await see(p); console.log(s.text.slice(0,500)); await shot(p,'a15_rep.png');
await o.browser.close();
o=await open(''); p=o.p;
await load(p,'s5.cad.json'); await st(p,'s5'); await shot(p,'a15_s5.png'); console.log(await under(p,711,399));
await p.mouse.click(711,399); await w(p,600); console.log('sel',(await model(p)).selection);
for(const k of ['h','q','i','j']){ await p.keyboard.press(k); await w(p,600); const m=await model(p); console.log(k, JSON.stringify({tool:m.tool&&m.tool.kind, op:m.op&&m.op.kind, msg:m.message, panel:m.panel, sel:m.selection, cam:m.camera.target})); }
await p.mouse.click(711,399); await w(p,600); console.log('sel',(await model(p)).selection);
await p.mouse.click(900,300,{button:'right'}); await w(p,500); await clickTitle(p,'Shape'); await w(p,400); s=await see(p); console.log('SHAPE', s.titled.slice(0,14).join(' | '));
await clickTitle(p,'Fabricate'); await w(p,400); s=await see(p); console.log('FAB', s.titled.slice(0,14).join(' | '));
await clickTitle(p,'Fastener'); await w(p,1500); s=await see(p); console.log('FASTENER', s.text.slice(0,900), s.inputs); await shot(p,'a15_fast.png');
await o.browser.close();
