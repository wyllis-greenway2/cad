import { open, see, model, shot, profile, brief, titles, drag, under, ring, px, rclick, clickTitle } from './h.mjs';
const { browser, p, errors } = await open('');
await profile(p);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await p.mouse.click(300,600); await p.waitForTimeout(400);
const rel = async () => { const s = JSON.parse(await model(p, true)); const flat = s.project.commands.flatMap(c => c.commands || [c]); return JSON.stringify(flat.filter(c=>c.relation).map(c=>c.relation.kind)) + ' sel=' + JSON.stringify(s.selection) + ' msg=' + s.message; };
// A: right-click ON the selected line
let m = px(32.5,10);
await p.mouse.click(...m); await p.waitForTimeout(500);
await ring(p, m[0]-60, m[1], 'Constraints', 'Horizontal'); await p.waitForTimeout(700);
console.log('A ring on line', await rel());
await shot(p, 'f22-a.png');
await p.keyboard.press('Escape'); await p.mouse.click(300,600); await p.waitForTimeout(400);
// B: vertical line, ring far away at 300,650
m = px(45,5);
await p.mouse.click(...m); await p.waitForTimeout(500);
await ring(p, 300, 650, 'Constraints', 'Vertical'); await p.waitForTimeout(700);
console.log('B ring away', await rel());
await p.keyboard.press('Escape'); await p.mouse.click(300,600); await p.waitForTimeout(400);
// C: O key
m = px(20,17.5);
await p.mouse.click(...m); await p.waitForTimeout(500);
await p.mouse.move(400, 300); await p.keyboard.press('o'); await p.waitForTimeout(700);
await clickTitle(p, 'Constraints'); await clickTitle(p, 'Vertical'); await p.waitForTimeout(700);
console.log('C O key', await rel());
console.log('errors', errors);
await browser.close();
