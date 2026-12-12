import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, 'part4.cad.json');
const found = {};
for (let y = 300; y < 840; y += 14) for (let x = 120; x < 1060; x += 14) { const u = JSON.parse(await under(p, x, y)); if (!u.length) continue; const r = u[0].ref; if (u[0].kind !== 'line' && !found[r]) found[r] = [x, y]; else if (u[0].kind !== 'line' && Math.random() < 0.3) found[r] = [x, y]; }
console.log(JSON.stringify(found));
await ringx(p, 1250, 300, 'View', 'Tape measure'); await W(p, 1500);
const panel = async (tag) => { const t = (await see(p)).text; console.log('## ' + tag + ': ' + t.replace(/^.*?Measure \| /, '').slice(0, 900)); };
const pick = async (tag, refs) => { await p.mouse.click(1250, 760); await W(p, 400); let first = true; for (const r of refs) { const k = Object.keys(found).find(k => k.startsWith(r)); if (!k) { console.log('no', r); return; } const [x, y] = found[k]; if (!first) await p.keyboard.down('Shift'); await p.mouse.click(x, y); if (!first) await p.keyboard.up('Shift'); first = false; await W(p, 600); } console.log(JSON.stringify((await model(p)).selection)); await W(p, 800); await panel(tag); await shot(p, 'f43_' + tag.replace(/\W/g, '_') + '.png'); };
await pick('floor+top', ['b/body/f@0,0,1,7', 'b/body/f@0,0,1,15']);
await pick('top+front', ['b/body/f@0,0,1,15', 'b/body/f@0,1,0']);
await pick('boss top', ['b/body/f@0,0,1,35']);
await pick('boss top + block top', ['b/body/f@0,0,1,35', 'b/body/f@0,0,1,15']);
// inches
await p.mouse.click(1368, 32); await W(p, 800); await clickText(p, 'Settings'); await W(p, 600); await clickText(p, 'Settings page'); await W(p, 1200); await clickText(p, 'Inches'); await W(p, 600); await shot(p, 'f43_set.png'); await clickText(p, 'Done'); await W(p, 1000);
await p.mouse.click(1250, 760); await W(p, 600); await panel('INCH nothing selected'); await shot(p, 'f43_inch.png');
await pick('INCH floor+top', ['b/body/f@0,0,1,7', 'b/body/f@0,0,1,15']);
console.log(errors);
await browser.close();
