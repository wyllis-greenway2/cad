import * as H from './c.mjs';
import fs from 'fs';
const code = process.argv[2].endsWith('.js') ? fs.readFileSync(process.argv[2],'utf8') : process.argv[2];
const { p, done, errors, ctx } = await H.attach(null);
const { see, model, shot, rclick, drag, clickTitle, clickText, under, brief } = H;
const W = ms => p.waitForTimeout(ms);
const T = async () => (await see(p)).text;
const tut = async () => (await see(p)).text.split(' | ').filter(t=>!/^[+-]?[XYZ]$/.test(t)).slice(0,2).join(' :: ');
const titles = async () => (await see(p)).titled.join(' ; ');
const go = async (path) => { await p.goto(H.URL + path); await p.waitForFunction(() => !!window.__cad, null, { timeout: 60000 }); await W(2500); };
const type = async (s) => { for (const ch of s) { await p.keyboard.press(ch); await W(60); } };
try { await (new Function('p','see','model','shot','rclick','drag','clickTitle','clickText','under','brief','W','T','tut','titles','go','type','ctx','fs', `return (async()=>{${code}})()`))(p,see,model,shot,rclick,drag,clickTitle,clickText,under,brief,W,T,tut,titles,go,type,ctx,fs); } catch (e) { console.log('EXC', e.message.slice(0,400)); }
await done();
