import { open, see, model, shot } from '../lib.mjs';
const ae = p => p.evaluate(()=>{const e=document.activeElement; return e.tagName+(e.title?'['+e.title.slice(0,30)+']':'')+(e.innerText?':'+e.innerText.slice(0,30):'')+(e.value!==undefined?'='+e.value:'');});
{ const { browser, p } = await open('');
  const seq=[]; for (let i=0;i<6;i++){ await p.keyboard.press('Tab'); seq.push(await ae(p)); } await p.keyboard.press('Shift+Tab'); seq.push(await ae(p)); console.log('tab:',seq.join(' > '));
  await p.mouse.move(700,450);
  await p.keyboard.press('o'); await p.waitForTimeout(600); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); await shot(p,'v6a.png');
  console.log('ring text:', JSON.stringify((await see(p)).text.slice(0,200)), 'focus', await ae(p));
  console.log(await p.evaluate(()=>[...document.querySelectorAll('[title]')].filter(e=>e.matches(':focus,:focus-visible,.focus,[data-focus],[aria-selected=true]')||/focus|kbd|key/i.test(e.className)).map(e=>e.title+'|'+e.className)));
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(300); await shot(p,'v6b.png');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.keyboard.press('o'); await p.waitForTimeout(500); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); console.log('sub:', (await see(p)).titled.slice(0,14).join(' ; '));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  let m = await model(p); console.log('tool', m.tool&&m.tool.kind, (await see(p)).text.slice(0,200));
  await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  m = await model(p); console.log('after typed', m.history.count, m.tool&&m.tool.kind, JSON.stringify(m.message), (await see(p)).text.slice(0,200), JSON.stringify((await see(p)).inputs)); await shot(p,'v6c.png');
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.mouse.click(1368,32); await p.waitForTimeout(500); const s2=[]; for (let i=0;i<5;i++){ await p.keyboard.press('Tab'); s2.push(await ae(p)); } console.log('menu tab:', s2.join(' > '));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); console.log('menu after down+enter:', (await see(p)).text.slice(0,200));
  await browser.close(); }
{ const { browser, p } = await open('?demo=box', {viewport:{width:1280,height:720}});
  await p.keyboard.press('Control+s'); await p.waitForTimeout(800); const s=[await ae(p)]; for (let i=0;i<7;i++){ await p.keyboard.press('Tab'); s.push(await ae(p)); } console.log('export tab:', s.join(' > ')); await shot(p,'v6d.png');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.keyboard.press('z'); await p.waitForTimeout(1200); await p.mouse.move(900,500);
  const T = async()=>JSON.parse(await model(p,true)).camera;
  for (const [d,n] of [[2,20],[10,20],[60,10]]) { const a=await T(); for(let i=0;i<n;i++){ await p.mouse.wheel(d,0); await p.waitForTimeout(16);} await p.waitForTimeout(600); const b=await T(); console.log('pan', d*n, 'target dx', (b.target[0]-a.target[0]).toFixed(3), 'dy',(b.target[1]-a.target[1]).toFixed(3), 'dist', b.distance, 'straight', b.straight); }
  await browser.close(); }
