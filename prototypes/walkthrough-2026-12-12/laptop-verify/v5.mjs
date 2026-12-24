import { open, see, shot, clickText } from '../lib.mjs';
for (const choice of ['Trackpad','Mouse']) {
  const { browser, p, errors } = await open('', {viewport:{width:1280,height:720}});
  await p.mouse.click(1248,32); await p.waitForTimeout(500); await clickText(p,'Open tutorial'); await p.waitForTimeout(800);
  console.log(choice,'chooser:', (await see(p)).text.slice(0,300));
  await p.getByText(choice,{exact:true}).first().click(); await p.waitForTimeout(1200);
  console.log(' after choice:', (await see(p)).text.slice(0,400)); await shot(p,`v5-${choice}-a.png`);
  await p.waitForTimeout(3000);
  await p.mouse.move(200,500); await p.mouse.down(); await p.mouse.move(420,380,{steps:15}); await p.waitForTimeout(300);
  const mid = await p.evaluate(()=>document.elementFromPoint(560,240)?.innerText?.slice(0,60));
  await p.mouse.up(); await p.waitForTimeout(1200);
  console.log(' mid-drag el@560,240:', mid); console.log(' after drag:', (await see(p)).text.slice(0,400)); await shot(p,`v5-${choice}-b.png`);
  console.log(errors); await browser.close();
}
