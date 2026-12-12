import { open, st, text, titles, scr, type, save, shot, clickText } from './h.mjs';
import { base, boss, holeSketch, centre } from './build.mjs';
const { browser, p, errors } = await open('');
await base(p); await boss(p); await holeSketch(p, true);
console.log('centre', await centre(p));
console.log('errors', errors); await browser.close();
