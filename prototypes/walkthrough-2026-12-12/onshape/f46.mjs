import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'asm.cad.json');
await p.mouse.click(32, 32); await p.waitForTimeout(1000);
let s = await see(p); console.log(s.text); console.log(s.titled.join('\n')); console.log(s.inputs.join('\n'));
await shot(p, 'f46-a.png');
console.log('errors', errors);
await browser.close();
