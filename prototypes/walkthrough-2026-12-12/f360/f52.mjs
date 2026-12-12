import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
for (const fmt of ['stl','step']) {
  await clickTitle(p,'Settings and options'); await p.waitForTimeout(400); await p.getByText('Export…',{exact:true}).click(); await p.waitForTimeout(700);
  const sel = p.locator('select').first(); const opts = await sel.locator('option').allTextContents(); if (fmt==='stl') console.log(opts.map(x=>x.slice(0,30)));
  const box = await sel.boundingBox(); await p.mouse.click(box.x+box.width/2, box.y+box.height/2); await p.waitForTimeout(300);
  await sel.selectOption({ index: opts.findIndex(x=>x.toLowerCase().startsWith(fmt)) }); await p.waitForTimeout(600);
  let s = await see(p); console.log(fmt, s.text.slice(s.text.indexOf('Export |'), s.text.indexOf('Export |')+900)); console.log(s.inputs.join(' ; ')); await shot(p,'f52_'+fmt+'.png');
  const dl = p.waitForEvent('download',{timeout:20000});
  await p.getByText('Export',{exact:true}).last().click();
  const d = await dl; await d.saveAs(D+'out/'+d.suggestedFilename()); console.log('saved', d.suggestedFilename()); await p.waitForTimeout(1500);
  console.log('msg', (await model(p)).message);
}
console.log(o.errors);
await o.browser.close();
