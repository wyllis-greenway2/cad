import './f37.mjs';
import { st, shot, drag, txt, type, clickTitle } from './h.mjs';
const p = globalThis.P;
try { await clickTitle(p, 'Edit this step'); } catch (e) { console.log('no Edit this step title'); const s = await txt(p, 'x'); }
await p.waitForTimeout(1000); await st(p, 'edit step'); await shot(p, 'f37-edit.png'); await txt(p, 'editing');
await type(p, '8'); await p.waitForTimeout(600); await shot(p, 'f37-typed.png'); await txt(p, 'typed 8');
await p.keyboard.press('Enter'); await p.waitForTimeout(5000); await st(p, 'after 8'); await shot(p, 'f37-8.png'); await txt(p, 'after');
await globalThis.B.close();
