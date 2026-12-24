import { open, see, model, shot, rclick, clickTitle, M, drag, find } from './my.mjs';
const [w,h] = (process.argv[2]||'1280x720').split('x').map(Number);
const { browser, p, errors } = await open('', {viewport:{width:w,height:h}});
await p.mouse.click(w-32,32); await p.waitForTimeout(500); await p.getByText('Open tutorial').click(); await p.waitForTimeout(1000);
await p.getByText('Trackpad',{exact:true}).click(); await p.waitForTimeout(1200); await shot(p,`f23-${w}-a.png`);
let s=await see(p); console.log(s.text.slice(0,1800)); console.log(JSON.stringify(s.titled));
// click first few items
const more = await p.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0 && e.getBoundingClientRect().width>0 && e.textContent.trim().length>2 && e.getBoundingClientRect().y<140).map(e=>{const r=e.getBoundingClientRect(); return [e.textContent.trim().slice(0,40), Math.round(r.x), Math.round(r.y), Math.round(r.width)]})); console.log(JSON.stringify(more));
console.log(errors); await browser.close();
