import './f36.mjs';
import { st, shot, drag } from './h.mjs';
const p = globalThis.P;
await drag(p, 1100, 200, 1100 + 330, 200, { button: 'right', steps: 20 }); await p.waitForTimeout(1200); await shot(p, 'f36-iso.png'); await st(p, 'iso');
await p.keyboard.press('Control+s'); await p.waitForTimeout(1200);
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.keyboard.press('Enter')]);
if (dl) { await dl.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket3.cad.json'); console.log('saved'); }
await globalThis.B.close();
