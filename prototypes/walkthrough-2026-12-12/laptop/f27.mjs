import { open, see, model, shot, rclick, drag } from './my.mjs';
const mode = process.argv[2];
const { browser, p, errors } = await open('', {viewport:{width:1280,height:720}});
await p.mouse.click(1248,32); await p.waitForTimeout(500); await p.getByText('Open tutorial').click(); await p.waitForTimeout(1000);
await p.getByText(mode,{exact:true}).click(); await p.waitForTimeout(1500);
const chooser = async () => p.evaluate(()=>{ const e=[...document.querySelectorAll('div')].find(d=>d.textContent.startsWith('How will you use the app?')&&d.children.length<6); if(!e) return 'none'; const r=e.getBoundingClientRect(); return r.width>0 && getComputedStyle(e).display!=='none' ? 'SHOWN' : 'hidden'; });
console.log(mode, 'after choice:', await chooser());
await p.waitForTimeout(5000); console.log('5s idle:', await chooser());
await drag(p, 200,500,420,380,{steps:20}); await p.waitForTimeout(600); console.log('after orbit drag:', await chooser());
if (await chooser()==='SHOWN') { await p.getByText(mode,{exact:true}).last().click().catch(async()=>{}); await p.waitForTimeout(1500); console.log('chose again:', await chooser()); await drag(p, 200,500,420,380,{steps:20}); await p.waitForTimeout(800); console.log('after 2nd drag:', await chooser(), (await see(p)).text.slice(0,300)); await shot(p,'f27-'+mode+'.png'); }
console.log(errors); await browser.close();
