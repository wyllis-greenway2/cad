import './f34.mjs';
const p = globalThis.P;
await p.keyboard.press('Control+s'); await p.waitForTimeout(1200);
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.keyboard.press('Enter')]);
if (dl) { await dl.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/sw/bracket2.cad.json'); console.log('saved'); }
await globalThis.B.close();
