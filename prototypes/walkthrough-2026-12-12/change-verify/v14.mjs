import { open, info, txt, shot, w, see, cw, typ, clickText, clickTitle, rclick, px, under, loadFile } from './v.mjs';
const A = process.argv[2];
const { browser, p, errors } = await open('');
if (A === 'a') {
  await loadFile(p, 'E.cad.json'); let hit = null;
  for (const a of [0, 45, 90, 135, 180, 225, 270, 315]) for (const z of [8, 6]) { const pt = [21.4645 + 2 * Math.cos(a * Math.PI / 180), 11.4645 + 2 * Math.sin(a * Math.PI / 180), z]; const q = await px(p, pt); const u = await under(p, q[0], q[1]); console.log(a, z, u.slice(0,90)); if (!hit && u.includes('"ref":"b/body/') && !u.startsWith('[{"ref":"b/body/f@') && !u.startsWith('[{"ref":"b/body/e@')) hit = [q, u.slice(0, 120)]; }
  console.log('hit', hit); await p.mouse.click(hit[0][0], hit[0][1]); await w(p, 700); await info(p, 'wall'); await txt(p, 'wall');
  await rclick(p, hit[0][0], hit[0][1]); await w(p, 700); await clickTitle(p, 'Repeat'); const s = await see(p); console.log(s.titled.filter(t => /@1?\d\d\d?,/.test(t)).slice(0, 14).join(' | ')); await clickTitle(p, 'Line repeat'); await w(p, 1200); await info(p, 'line repeat'); await txt(p, 'line repeat'); await shot(p, 'v14a.png');
} else {
  await loadFile(p, 'D.cad.json'); let t = await px(p, [-20, 12, 10]);
  await rclick(p, t[0], t[1]); await w(p, 700); await clickTitle(p, 'Sketch'); await clickTitle(p, 'Circle'); await w(p, 1500);
  await cw(p, [-20, 12, 10]); t = await px(p, [-18, 12, 10]); await p.mouse.move(t[0], t[1], { steps: 4 }); await typ(p, '4'); await p.keyboard.press('Enter'); await w(p, 900); await p.keyboard.press('Escape'); await w(p, 400);
  await clickText(p, 'Exit sketch'); await w(p, 2500); await info(p, 'exited');
  const c = await p.evaluate(() => { const cs = window.__cad.snapshot().project.commands; return JSON.stringify(cs[cs.length - 2]).match(/"at":\[([^\]]+)\]/)[1].split(',').map(Number); }); console.log('centre', c);
  const D = async (x) => { const q = await px(p, [x + 1, c[1], 10]); return q; };
  let q = await D(c[0]); console.log(await under(p, q[0], q[1])); await rclick(p, q[0], q[1]); await w(p, 700); await clickTitle(p, 'Repeat'); await clickTitle(p, 'Line repeat'); await w(p, 1000); await txt(p, 'repeat open'); const s = await see(p); console.log(s.titled.filter(t => /opies|istance/.test(t)).join(' | '));
  await clickTitle(p, 'Copies along X: type'); await p.keyboard.press('Control+a'); await typ(p, '3'); await p.keyboard.press('Tab'); await w(p, 400);
  await clickTitle(p, 'Distance between copies along X (mm)'); await p.keyboard.press('Control+a'); await typ(p, '6'); await p.keyboard.press('Enter'); await w(p, 2000); await info(p, 'repeated'); await txt(p, 'repeated'); await shot(p, 'v14b.png');
  await p.keyboard.press('Escape'); await w(p, 400); await p.mouse.click(1250, 200); await w(p, 400);
  for (let i = 0; i < 3; i++) { q = await D(c[0] + 6 * i); if (i) await p.keyboard.down('Shift'); await p.mouse.click(q[0], q[1]); if (i) await p.keyboard.up('Shift'); await w(p, 500); }
  await info(p, '3 discs'); q = await D(c[0]); await rclick(p, q[0], q[1]); await w(p, 700); await clickTitle(p, 'Repeat'); await clickTitle(p, 'Mirror copy'); await w(p, 1000); await info(p, 'mirror open'); await txt(p, 'mirror open');
  const s2 = await see(p); console.log(s2.titled.filter(t => /irror/.test(t)).join(' | '));
  await clickTitle(p, 'Mirror plane along X'); await p.keyboard.press('Control+a'); await typ(p, '0'); await p.keyboard.press('Enter'); await w(p, 2000); await info(p, 'mirror'); await txt(p, 'mirror'); await shot(p, 'v14c.png');
  await p.keyboard.press('Escape'); await w(p, 500); await p.mouse.click(1250, 200); await w(p, 400); await p.mouse.click(32, 32); await w(p, 900); await txt(p, 'history');
}
console.log(errors); await browser.close();
