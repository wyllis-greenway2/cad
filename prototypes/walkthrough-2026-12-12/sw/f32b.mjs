import './f32.mjs';
import { txt, shot } from './h.mjs';
const p = globalThis.P;
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.keyboard.press('Enter')]);
if (dl) { await dl.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket.cad.json'); console.log('saved', dl.suggestedFilename()); } else { console.log('Enter did not save'); const [d2] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.mouse.click(1334, 331)]); if (d2) { await d2.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket.cad.json'); console.log('saved by button', d2.suggestedFilename()); } }
await p.waitForTimeout(800); await shot(p, 'f32-after.png');
await globalThis.B.close();
