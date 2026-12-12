import {open,see,model,shot,st,w,load,clickTitle,clickText} from './v.mjs';
let o=await open(''); let p=o.p; let s;
try{
await load(p,'s12.cad.json');
await clickTitle(p,'Settings and options'); await w(p,400); await clickText(p,'Export…'); await w(p,900);
await p.locator('select').first().selectOption('step'); await w(p,600); s=await see(p); console.log('STEP', s.inputs, s.text.slice(-300));
const dl=p.waitForEvent('download',{timeout:30000}); await p.getByRole('button',{name:/^Export/}).last().click(); const d=await dl; console.log('file', d.suggestedFilename()); await d.saveAs('out/'+d.suggestedFilename()); await w(p,800); console.log((await see(p)).text.slice(0,200));
}catch(e){console.log('ERR',e.message.slice(0,300))}
await o.browser.close();
