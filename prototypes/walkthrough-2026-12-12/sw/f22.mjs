import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, holeSketch, top, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
const T = await holeSketch(p);
await p.mouse.click(300, 750); await p.waitForTimeout(400);
const lastRel = async l => console.log(l, (await rels(p)).split('\n').slice(-3).join(' || '));
const dim = async (ex, ey, v, tag) => {
  await p.mouse.click(300, 750); await p.waitForTimeout(400);
  const c = JSON.parse(await cmds(p)); 
  await p.mouse.click(T.X(cx), T.Y(cy)); await p.waitForTimeout(500);
  await p.keyboard.down('Control'); await p.mouse.click(T.X(ex), T.Y(ey)); await p.keyboard.up('Control'); await p.waitForTimeout(600);
  await clickTitle(p, 'Type a new number'); await p.waitForTimeout(400); await txt(p, tag + ' field'); await shot(p, `f22-${tag}-field.png`);
  await p.keyboard.press('Control+a'); await type(p, v); await p.keyboard.press('Enter'); await p.waitForTimeout(1000); await lastRel(tag); await bar(p, tag); await shot(p, `f22-${tag}.png`); };
let cx = 66.03, cy = 14.01;
await dim(80, 30, '12', 'right'); cx = 68;
await dim(40, 0, '12', 'bottom');
await p.mouse.click(300, 750); await p.waitForTimeout(500); await bar(p, 'end'); await shot(p, 'f22-end.png');
console.log(errors); await browser.close();
