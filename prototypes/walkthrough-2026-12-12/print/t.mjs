import { attach, see, shot } from './c.mjs';
const { p, done } = await attach('');
console.log((await see(p)).text, p.viewportSize(), await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]));
await shot(p,'t.png');
await done();
