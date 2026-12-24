import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { cutHoles, bar, cmds } from './build.mjs';
const { browser, p, errors } = await open('');
console.log(await cutHoles(p)); await st(p, 'both discs'); await bar(p, 'both'); await shot(p, 'f27-both.png');
await type(p, '-6'); await p.waitForTimeout(700); await shot(p, 'f27-typed.png'); await txt(p, 'typed -6');
await p.keyboard.press('Enter'); await p.waitForTimeout(3500); await st(p, 'cut'); await bar(p, 'cut'); await shot(p, 'f27-cut.png');
console.log((await cmds(p)).slice(-400));
console.log(errors); await browser.close();
