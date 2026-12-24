import { open, see, model, shot, rclick, clickTitle } from '../lib.mjs';
for (const [w,h] of [[1280,720],[2560,1080]]) {
  const { browser, p } = await open('', {viewport:{width:w,height:h}});
  await rclick(p, w/2+150, h/2+150); await p.waitForTimeout(600);
  await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(900);
  await p.mouse.click(w/2,h/2); await p.mouse.move(w/2+100,h/2-60,{steps:5}); await p.waitForTimeout(300);
  await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  await shot(p,`v4-${w}.png`);
  const full = JSON.parse(await model(p,true)); console.log(w, JSON.stringify(full.camera));
  // fit keys?
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  for (const k of ['f','Home']) { await p.keyboard.press(k); await p.waitForTimeout(700); const m = await model(p); console.log(k, JSON.stringify({cam:m.camera,tool:m.tool&&m.tool.kind}), (await see(p)).text.slice(0,150)); await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
  await browser.close();
}
const { browser, p } = await open('?demo=box', {viewport:{width:1280,height:720}, colorScheme:'dark'});
console.log(await p.evaluate(()=>({dark:matchMedia('(prefers-color-scheme: dark)').matches,bg:getComputedStyle(document.body).backgroundColor,meta:document.querySelector('meta[name=color-scheme]')?.content})));
await shot(p,'v4-dark.png');
await p.mouse.click(1248,32); await p.waitForTimeout(600); console.log((await see(p)).text.slice(0,600));
await browser.close();
