import { open, see, model, shot, rclick, clickTitle, M, drag, find, pinch, scroll } from './my.mjs';
const [w,h] = (process.argv[2]||'1280x720').split('x').map(Number); const mode = process.argv[3]||'Trackpad';
const { browser, p, errors } = await open('', {viewport:{width:w,height:h}});
await p.mouse.click(w-32,32); await p.waitForTimeout(500); await p.getByText('Open tutorial').click(); await p.waitForTimeout(1000);
await p.getByText(mode,{exact:true}).click(); await p.waitForTimeout(1200);
const card = async () => (await see(p)).text.replace(/^X \| Y( \| Z)? \| /,'').replace(/ \| Close Tutorial.*$/,'');
const acts = { orbit: ()=>drag(p,200,500,320,440), scroll: ()=>scroll(p,60,60), pinch: ()=>pinch(p,-30), ring: async()=>{ await rclick(p,300,400); await p.waitForTimeout(500); }, esc: ()=>p.keyboard.press('Escape'), click: ()=>p.mouse.click(300,420), o: ()=>p.keyboard.press('o') };
let last = await card(); console.log('CARD:', last); let n=0;
for (let i=0;i<14;i++) { let moved=false; for (const [k,f] of Object.entries(acts)) { await f(); await p.waitForTimeout(1300); const c = await card(); if (c!==last) { console.log(`  [${k}] ->`); console.log('CARD:', c.slice(0,500)); last=c; moved=true; await shot(p,`f24-${n++}.png`); break; } } if(!moved){ console.log('stuck'); break; } }
await shot(p,'f24-end.png'); console.log(JSON.stringify((await see(p)).titled.slice(0,14)));
console.log(errors); await browser.close();
