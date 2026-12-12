import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { ring, flange, sx, sy, rels, pts, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
await flange(p); await shot(p, 'f18-typed.png'); await bar(p, 'typed');
await p.keyboard.press('Enter'); await p.waitForTimeout(3000); await st(p, 'flange'); await bar(p, 'fl');
await p.mouse.move(765, 468); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(200); }
await p.waitForTimeout(500); await shot(p, 'f18-flange.png'); await st(p, 'zoomed back');
console.log((await cmds(p)).slice(-700));
console.log(errors); await browser.close();
