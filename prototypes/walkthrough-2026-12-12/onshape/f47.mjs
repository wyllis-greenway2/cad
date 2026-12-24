import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'asm.cad.json');
await p.mouse.click(32, 32); await p.waitForTimeout(1000);
await p.getByText('Bodies', {exact:true}).click(); await p.waitForTimeout(800);
let s = await see(p); console.log(s.text); console.log(s.titled.slice(0,14).join('\n')); console.log(s.inputs.join('\n'));
await shot(p, 'f47-a.png');
// Onshape: right-click the part for rename/hide
const row1 = s.titled.find(t => /rename/i.test(t)); console.log('row1', row1);
await p.mouse.click(120, 80, {button:'right'}); await p.waitForTimeout(700);
console.log('right-click row:', (await see(p)).text.slice(0,300)); await shot(p, 'f47-b.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
console.log('after esc:', (await see(p)).text.slice(0,200));
console.log('errors', errors);
await browser.close();
