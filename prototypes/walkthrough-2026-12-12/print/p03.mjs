import { open, see, model, shot, rclick, drag, clickText } from '../lib.mjs';
const { browser, p, errors } = await open('');
await p.mouse.click(1368, 32); await p.waitForTimeout(500);
await clickText(p, 'Open tutorial'); await p.waitForTimeout(1500);
await shot(p, 'p03a.png'); let s = await see(p); console.log(s.text); console.log(s.titled.join('\n')); console.log(s.inputs);
console.log(await p.evaluate(()=>[...document.querySelectorAll('button,a,[role=button]')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||e.title||e.ariaLabel||'?').slice(0,40)+'@'+Math.round(e.getBoundingClientRect().x)+','+Math.round(e.getBoundingClientRect().y)).join(' | ')));
console.log(errors);
await browser.close();
