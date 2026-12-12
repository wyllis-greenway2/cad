import { open, see, model, shot, rclick, clickTitle, M, drag } from './my.mjs';
const { browser, p, errors } = await open('?demo=box', { colorScheme: 'dark', reducedMotion: 'reduce', viewport:{width:1280,height:720} });
console.log(await p.evaluate(()=>({dark: matchMedia('(prefers-color-scheme: dark)').matches, rm: matchMedia('(prefers-reduced-motion: reduce)').matches, bg: getComputedStyle(document.body).backgroundColor, cs: getComputedStyle(document.documentElement).colorScheme, meta: document.querySelector('meta[name=color-scheme]')?.content, theme: document.querySelector('meta[name=theme-color]')?.content})));
await shot(p,'f10a.png');
// reduced motion: click Z view and sample camera right after
const t0=Date.now(); await clickTitle(p,'Look along X'); const cams=[]; for(let i=0;i<6;i++){ const m=await model(p); cams.push([Date.now()-t0, m.camera.az, m.camera.el, m.camera.straight]); await p.waitForTimeout(80);} console.log(JSON.stringify(cams));
await rclick(p, 900, 300); await p.waitForTimeout(500); await shot(p,'f10b.png'); await p.keyboard.press('Escape');
// resize while a sketch tool is on
await rclick(p, 640, 250); await p.waitForTimeout(400); await clickTitle(p,'Sketch'); await clickTitle(p,'Rectangle'); await p.waitForTimeout(900);
await p.mouse.click(500,300); await p.mouse.move(600,380,{steps:4}); await p.waitForTimeout(300); await shot(p,'f10c.png'); await M(p,'mid rect 1280');
await p.setViewportSize({width:800,height:500}); await p.waitForTimeout(800); await shot(p,'f10d.png'); await M(p,'resized 800x500 mid-rect'); console.log(JSON.stringify((await see(p)).inputs));
await p.mouse.move(420,300,{steps:3}); await p.keyboard.type('12'); await p.keyboard.press('Tab'); await p.keyboard.type('8'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'rect after resize'); await shot(p,'f10e.png');
await p.mouse.click(32,32); await p.waitForTimeout(600); await p.setViewportSize({width:420,height:500}); await p.waitForTimeout(800); await shot(p,'f10f.png'); console.log(JSON.stringify(await see(p)));
await p.setViewportSize({width:1280,height:720}); await p.waitForTimeout(800); await shot(p,'f10g.png');
console.log(errors); await browser.close();
