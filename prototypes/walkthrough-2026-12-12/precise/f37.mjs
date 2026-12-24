import { open, see, model, shot, rclick, clickTitle, clickExact, clickText, W, ringx, msg, load, titles, under, sx, sy, rels, partsOf, con, drag, setB, free, save } from './b.mjs';
const { browser, p, errors } = await open('?demo=box');
await shot(p, 'f37a.png'); const k0 = (await model(p)).kernel; console.log(JSON.stringify(k0), JSON.stringify((await model(p)).camera));
// find top face and an edge by scanning
let face = null, edge = null;
for (let y = 200; y < 700 && !(face && edge); y += 12) for (let x = 300; x < 1100; x += 12) { const u = JSON.parse(await under(p, x, y)); if (!u.length) continue; if (!face && u[0].ref === 'b/body/f@0,0,1,20') face = [x, y]; if (!edge && u[0].kind === 'line' && /,20~.*,20~/.test(u[0].ref) && u[0].score < 1.5) edge = [x, y, u[0].ref]; }
console.log('face', face, 'edge', edge);
const vals = process.argv[3].split(';');
const run = async (kind, at, v) => { await p.mouse.click(400, 800); await W(p, 300); await p.mouse.click(at[0], at[1]); await W(p, 500);
  if (kind === 'chamfer') { await clickTitle(p, 'A bevel'); await W(p, 300); }
  await p.keyboard.type(v); await W(p, 500); const inp = (await see(p)).inputs; await p.keyboard.press('Enter'); await W(p, 2200);
  const m = await model(p); const s = await see(p); console.log(kind, JSON.stringify(v), 'field', JSON.stringify(inp), '=> vol', m.kernel.volume && +m.kernel.volume.toFixed(4), 'bbox', JSON.stringify(m.kernel.bbox && [m.kernel.bbox.min.map(v => +v.toFixed(3)), m.kernel.bbox.max.map(v => +v.toFixed(3))]), '| msg', m.message, '| op', m.op && m.op.kind, '| inputs', JSON.stringify(s.inputs));
  if (v === '1e3' || v === '0.001' || v === '99999999') await shot(p, `f37_${kind}_${v.replace(/\W/g, '_')}.png`);
  if (m.op) { await p.keyboard.press('Escape'); await W(p, 400); }
  if (m.kernel.volume !== k0.volume) { await p.keyboard.press('Control+z'); await W(p, 1500); const k = (await model(p)).kernel; if (Math.abs(k.volume - k0.volume) > 1e-6) console.log('  UNDO did not restore', k.volume); } };
const which = process.argv[2];
for (const v of vals) await run(which, which === 'push' ? face : edge, v);
console.log(errors);
await browser.close();
