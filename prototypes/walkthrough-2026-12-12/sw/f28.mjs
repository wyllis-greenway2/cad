import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { plateHoles, ringX, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
await plateHoles(p); await st(p, 'holes cut'); await shot(p, 'f28-0.png');
console.log(await under(p, 760, 420));
await p.mouse.click(760, 420); await p.waitForTimeout(600); await st(p, 'flange face');
// SW habit: Ctrl+8 normal to, then Space
await p.keyboard.press('Control+8'); await p.waitForTimeout(800); await st(p, 'ctrl+8');
await ringX(p, 760, 420, 'Sketch'); await p.waitForTimeout(1800); await st(p, 'sketch on flange'); await bar(p, 'sk'); await shot(p, 'f28-sk.png');
console.log(errors); await browser.close();
