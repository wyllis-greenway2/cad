import { chromium } from '../lib.mjs';
const b = await chromium.launch({ args: ['--remote-debugging-port=9377'] });
const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
await ctx.newPage();
console.log('up'); setInterval(() => {}, 1e6);
