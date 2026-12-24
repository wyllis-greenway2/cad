import { open, see, model, shot, rclick, clickTitle, M, drag, find } from './my.mjs';
const [w,h] = (process.argv[2]||'1280x720').split('x').map(Number);
const { browser, p, errors } = await open('', {viewport:{width:w,height:h}});
await p.mouse.click(w-32,32); await p.waitForTimeout(500); await p.getByText('Open tutorial').click(); await p.waitForTimeout(1000);
await shot(p,`f22-${w}-a.png`); let s=await see(p); console.log(s.text.slice(0,1500)); console.log(JSON.stringify(s.titled.slice(0,6)));
const btns = await p.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0).map(b=>{const r=b.getBoundingClientRect(); return [b.textContent.slice(0,30), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]})); console.log(JSON.stringify(btns));
console.log(errors); await browser.close();
