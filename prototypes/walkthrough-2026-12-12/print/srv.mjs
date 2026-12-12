import { chromium } from '../lib.mjs';
const b = await chromium.launch({ args: ['--remote-debugging-port=9347'] });
console.log('up'); setInterval(()=>{}, 1e6);
