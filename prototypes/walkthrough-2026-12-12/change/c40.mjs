import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
const k = async () => p.evaluate(()=>{const s=window.__cad.snapshot(); return {v:s.kernel.volume&&+s.kernel.volume.toFixed(2), f:s.kernel.faces, e:s.kernel.edges, c:s.history.cursor, n:s.history.commands, m:s.message, err:JSON.stringify(s.kernel.errors)};});
await load(p, G); const before = await k(); console.log('before', JSON.stringify(before));
const seq = [];
for (let i=0;i<32;i++){ await p.keyboard.press('Control+z'); await p.waitForTimeout(1300); const s = await k(); seq.push(`${i+1}:${s.c}/${s.n} v=${s.v} ${s.m||''}`); if(i===14) await shot(p,'c40_u15.png'); }
console.log('UNDO\n'+seq.join('\n')); await shot(p,'c40_u32.png'); await T(p,'after 32 undo');
const seq2 = [];
for (let i=0;i<32;i++){ await p.keyboard.press('Control+y'); await p.waitForTimeout(1500); const s = await k(); seq2.push(`${i+1}:${s.c}/${s.n} v=${s.v} ${s.m||''} ${s.err}`); }
console.log('REDO\n'+seq2.join('\n'));
await p.waitForTimeout(3000); const after = await k(); console.log('after', JSON.stringify(after)); await shot(p,'c40_r32.png');
console.log('errors', errors); await browser.close();
