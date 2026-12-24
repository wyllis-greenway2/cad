import { open, see, model, shot, profile, brief, titles, drag, under, ring, px, rclick, clickTitle } from './h.mjs';
const { browser, p, errors } = await open('');
await profile(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await p.mouse.click(300,600); await p.waitForTimeout(400);
await p.mouse.click(...px(27.5,0)); await p.waitForTimeout(500);
const rel = async () => { const s = JSON.parse(await model(p, true)); const flat = s.project.commands.flatMap(c => c.commands || [c]); return JSON.stringify(flat.filter(c=>c.relation).map(c=>c.relation.kind)) + ' sel=' + JSON.stringify(s.selection) + ' msg=' + s.message; };
console.log(await titles(p));
await p.mouse.move(1026, 385); await p.waitForTimeout(600); await shot(p, 'f21-hover.png');
await p.mouse.click(1026, 385); await p.waitForTimeout(700);
console.log('bubble click', await rel());
await shot(p, 'f21-a.png');
// now the ring Horizontal on a different line: top of disc
await p.mouse.click(300,600); await p.waitForTimeout(400);
await p.mouse.click(...px(32.5,10)); await p.waitForTimeout(500);
await ring(p, 300, 250, 'Constraints', 'Horizontal'); await p.waitForTimeout(700);
console.log('ring H on line 2', await rel());
// Edit sketch first then ring
await p.keyboard.press('Escape'); await p.mouse.click(300,600); await p.waitForTimeout(400);
await p.mouse.click(...px(32.5,10)); await p.waitForTimeout(500);
await p.getByText('Edit sketch').click(); await p.waitForTimeout(700);
console.log('edit', await rel());
await ring(p, 300, 250, 'Constraints', 'Horizontal'); await p.waitForTimeout(700);
console.log('ring H in edit', await rel());
await shot(p, 'f21-b.png');
console.log('errors', errors);
await browser.close();
