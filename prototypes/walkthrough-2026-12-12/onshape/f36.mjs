import { open, see, model, shot, flange, holes6, finish, brief, titles, drag, under, ring, S, clickExact } from './h.mjs';
const { browser, p, errors } = await open('');
await flange(p); await holes6(p); await finish(p);
console.log(await brief(p));
await shot(p, 'f36-a.png');
// Ctrl+S as a user
const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null);
await p.keyboard.press('Control+S'); await p.waitForTimeout(1500);
const s = await see(p); console.log(s.text); console.log(s.titled.join('\n')); console.log(s.inputs.join('\n'));
await shot(p, 'f36-b.png');
let d = await dl; console.log('download direct?', d && d.suggestedFilename());
if (d) await d.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/onshape/dl/' + d.suggestedFilename());
console.log('errors', errors);
await browser.close();
