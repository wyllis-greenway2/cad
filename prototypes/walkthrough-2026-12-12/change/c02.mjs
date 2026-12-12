import { open, see, model, shot, rclick, clickTitle, clickText } from '../lib.mjs';
const { browser, p, errors } = await open('?demo=box');
console.log(await p.evaluate(()=>Object.keys(window.__cad).join(',')));
console.log(await p.evaluate(()=>Object.entries(window.__cad).map(([k,v])=>k+':'+String(v).slice(0,90).replace(/\s+/g,' ')).join('\n')));
console.log(await model(p,true));
await browser.close();
