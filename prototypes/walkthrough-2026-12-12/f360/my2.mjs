import { clickTitle, model } from '../lib.mjs';
import fs from 'fs';
export async function boxO(p) { // 70x45x25 with a corner on the origin, built the app's way
  await p.mouse.click(1000,600,{button:'right'}); await p.waitForTimeout(500);
  await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(800);
  await p.mouse.move(690,440); await p.mouse.move(700,450,{steps:3}); await p.waitForTimeout(300);
  await p.mouse.click(700,450); await p.waitForTimeout(500);
  await p.mouse.move(800,380,{steps:4}); await p.waitForTimeout(300);
  await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('e'); await p.waitForTimeout(600); await p.keyboard.type('25'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
}
export async function zoomOut(p, n=6) { await p.mouse.move(700,450); for (let i=0;i<n;i++){ await p.mouse.wheel(0,200); await p.waitForTimeout(120);} await p.waitForTimeout(500); }
export async function save(p, file) { // Ctrl+S, then whatever the dialog offers; returns path
  const dl = p.waitForEvent('download', { timeout: 8000 }).catch(()=>null);
  await p.keyboard.press('Control+s'); await p.waitForTimeout(800);
  let d = await Promise.race([dl, p.waitForTimeout(1500).then(()=>'wait')]);
  return d;
}
export async function load(p, file) {
  const fc = p.waitForEvent('filechooser', { timeout: 8000 });
  await p.keyboard.press('Control+o');
  const c = await fc; await c.setFiles(file); await p.waitForTimeout(3500);
}
export async function saveAs(p, path, name='enc') {
  const dl = p.waitForEvent('download', { timeout: 15000 });
  await p.keyboard.press('Control+s'); await p.waitForTimeout(800);
  await p.keyboard.type(name); await p.keyboard.press('Enter');
  const d = await dl; await d.saveAs(path); await p.waitForTimeout(500); return d.suggestedFilename();
}
export async function iso(p) { // orbit from the top view to a 3D view with a right drag
  await p.mouse.move(1100,300); await p.mouse.down({button:'right'}); await p.mouse.move(1000,150,{steps:10}); await p.mouse.up({button:'right'}); await p.waitForTimeout(700);
}
