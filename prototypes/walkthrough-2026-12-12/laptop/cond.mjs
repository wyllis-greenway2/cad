import { open, see, model, shot, rclick, clickTitle, under, M, sketchAll, sketchPart, scan, mid, find, extrudePlate, drag, fillets } from './my.mjs';
const tag = process.argv[2]; const opts = JSON.parse(process.argv[3] || '{}');
const { browser, p, errors } = await open('', opts);
const vp = p.viewportSize();
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log('FAIL', name, e.message.slice(0,200)); } await shot(p, `${tag}-${name}.png`); };
await step('0start', async () => {});
await step('1rect', async () => { await sketchPart(p); await M(p,'rect'); console.log(JSON.stringify((await see(p)).text)); });
await step('2exit', async () => { 
  const { extent, pinch } = await import('./my.mjs');
  await p.mouse.move(vp.width/2, vp.height/2); await pinch(p, 60);
  const e = await extent(p, vp.width/2 + 20, vp.height/2 - 20); console.log('rect extent', JSON.stringify(e));
  await p.keyboard.press('c'); await p.waitForTimeout(400);
  await p.mouse.click(e.cx, e.cy); await p.mouse.move(e.cx+20, e.cy, {steps:3}); await p.keyboard.type('10'); await p.waitForTimeout(300); await shot(p, `${tag}-2circle.png`); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await clickTitle(p,'Exit sketch'); await p.waitForTimeout(1500); });
await step('3extrude', async () => { await extrudePlate(p); await M(p,'extrude'); });
await step('4fillets', async () => { await fillets(p); await M(p,'fillets'); });
await step('5move', async () => { const top = (await find(p, /f@0,0,1,10$/, 30))[0][1]; await p.mouse.dblclick(...top); await p.waitForTimeout(500); await p.keyboard.press('m'); await p.keyboard.type('15'); await p.waitForTimeout(300); await shot(p, `${tag}-5moving.png`); await p.keyboard.press('Enter'); await p.waitForTimeout(2000); await M(p,'move'); await p.keyboard.press('Escape'); });
await step('6save', async () => { await p.keyboard.press('Control+s'); await p.waitForTimeout(800); });
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
// ring at corners
for (const [n, x, y] of [['tl', 30, 90], ['br', vp.width-30, vp.height-120], ['bl', 30, vp.height-120], ['tr', vp.width-30, 90]]) {
  await rclick(p, x, y); await p.waitForTimeout(600); await shot(p, `${tag}-ring-${n}.png`);
  const t = (await see(p)).titled.filter(s=>/^(Sketch|Constraints|Shape|Models|Move|Repeat|Select|View|Delete) @/.test(s)); 
  const off = t.filter(s => { const [x,y] = s.split('@')[1].split(',').map(Number); return x < 18 || y < 18 || x > vp.width-18 || y > vp.height-18; });
  console.log('ring', n, t.length, 'bubbles; off-screen:', JSON.stringify(off), JSON.stringify(t));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
}
await step('7history', async () => { await p.mouse.click(32, 32); await p.waitForTimeout(800); console.log(JSON.stringify((await see(p)).text)); });
await step('8menu', async () => { await p.mouse.click(vp.width-32, 32); await p.waitForTimeout(600); });
await step('9settings', async () => { await p.getByText('Settings', {exact:true}).click(); await p.waitForTimeout(400); await p.getByText('Settings page').click(); await p.waitForTimeout(800); });
console.log('errors', errors); await browser.close();
