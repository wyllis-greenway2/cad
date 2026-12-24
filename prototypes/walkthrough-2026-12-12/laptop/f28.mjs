import { open, see, model, shot, rclick, drag, clickTitle, extent } from './my.mjs';
const { browser, p, errors } = await open('?demo=box', {viewport:{width:1280,height:720}});
await p.keyboard.press('z'); await p.waitForTimeout(900);
const e = await extent(p, 640, 360, 2); const pxmm = (e.r-e.l)/40; console.log('px/mm', pxmm, JSON.stringify(e));
const tgt = async()=> (await model(p)).camera.target;
const run = async (label, deltas, dt=16) => { const a=await tgt(); for (const d of deltas){ await p.mouse.wheel(d,0); await p.waitForTimeout(dt);} await p.waitForTimeout(500); const b=await tgt(); const sum=deltas.reduce((s,x)=>s+x,0); const moved=Math.hypot(b[0]-a[0],b[1]-a[1])*pxmm; console.log(label, 'fingers', sum, 'px -> view', moved.toFixed(1), 'px  ratio', (moved/sum).toFixed(2)); };
await p.mouse.move(900,500);
await run('slow', Array(20).fill(2), 16);
await run('medium', Array(20).fill(10), 16);
await run('fast', Array(10).fill(60), 16);
// pinch about pointer?
const before = await extent(p, 640, 360, 2);
await p.keyboard.down('Control'); for (let i=0;i<8;i++){ await p.mouse.wheel(0,-3); await p.waitForTimeout(16);} await p.keyboard.up('Control'); await p.waitForTimeout(500);
console.log('pinch at (900,500): target', JSON.stringify((await model(p)).camera));
// keyboard in Settings & Export dialog
await p.keyboard.press('Control+s'); await p.waitForTimeout(600);
const foc = async()=> p.evaluate(()=>{const a=document.activeElement; return a.tagName+':'+(a.value||a.textContent||'').slice(0,20)});
const seq=[]; for (let i=0;i<7;i++){ seq.push(await foc()); await p.keyboard.press('Tab'); } console.log('export tab order', JSON.stringify(seq));
await p.keyboard.press('Escape'); await p.waitForTimeout(400); console.log('esc closes export:', !(await see(p)).text.includes('File name'));
await p.mouse.click(1248,32); await p.waitForTimeout(400); 
const seq2=[]; for (let i=0;i<5;i++){ await p.keyboard.press('Tab'); seq2.push(await foc()); } console.log('menu tab', JSON.stringify(seq2));
await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); console.log('menu arrows+enter:', (await see(p)).text.slice(0,200));
await p.getByText('Settings',{exact:true}).click().catch(()=>{}); await p.waitForTimeout(300); await p.getByText('Settings page').click().catch(e=>console.log('no settings page')); await p.waitForTimeout(600);
const seq3=[]; for (let i=0;i<6;i++){ await p.keyboard.press('Tab'); seq3.push(await foc()); } console.log('settings tab', JSON.stringify(seq3));
console.log('buttons are', await p.evaluate(()=>{ const e=[...document.querySelectorAll('*')].find(x=>x.textContent==='Inches'&&x.children.length===0); return e.tagName+' role='+e.getAttribute('role')+' tabindex='+e.tabIndex; }));
await p.keyboard.press('Escape'); await p.waitForTimeout(400); console.log('esc closes settings:', !(await see(p)).text.includes('Number system'));
console.log(errors); await browser.close();
