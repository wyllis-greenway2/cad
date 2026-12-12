import { open, shot, clickText, model } from './h.mjs';
const { browser, p, errors } = await open('?demo=box');
const c = async l => console.log(l, JSON.stringify((await model(p)).camera));
await c('start'); await p.mouse.move(900, 300);
await p.keyboard.down('Space'); await p.waitForTimeout(80); await p.keyboard.up('Space'); await p.waitForTimeout(1500); await c('space tap'); await shot(p, 'f42-space.png');
await p.mouse.click(753, 30); await p.waitForTimeout(1200); await c('reset click 1'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.mouse.move(760, 32, {steps:3}); await p.mouse.click(753, 30); await p.waitForTimeout(1500); await c('reset'); await shot(p, 'f42-reset.png');
console.log(errors); await browser.close();
