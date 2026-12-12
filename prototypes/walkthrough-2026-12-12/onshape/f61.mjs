import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag, flange } from './h.mjs';
const { browser, ctx, p, errors } = await open('');
await flange(p);
console.log('after revolve', await brief(p), (await see(p)).text);
await p.keyboard.type('5'); await p.waitForTimeout(400);
console.log('typing 5:', JSON.stringify((await see(p)).inputs), JSON.stringify((await model(p)).op).slice(0,200));
await shot(p, 'f61-a.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
console.log('after 5 Enter', await brief(p), (await see(p)).text);
const sn = JSON.parse(await model(p, true)); console.log(JSON.stringify(sn.project.commands.slice(-1)).slice(0,300), JSON.stringify(sn.scene.partsByKind));
await p.keyboard.press('Escape'); await p.mouse.click(150,750);
await drag(p, 1000, 640, 900, 720, {button:'right'}); await p.waitForTimeout(1200);
await p.mouse.move(700, 400); await p.mouse.wheel(0, 500); await p.waitForTimeout(1000);
await shot(p, 'f61-b.png');
// pan: middle drag, ctrl+right drag
const cam = async () => JSON.stringify((await model(p)).camera);
console.log('cam0', await cam());
await drag(p, 600, 600, 700, 650, {button:'middle'}); await p.waitForTimeout(600); console.log('middle drag', await cam());
await p.keyboard.down('Control'); await drag(p, 600, 600, 700, 650, {button:'right'}); await p.keyboard.up('Control'); await p.waitForTimeout(600); console.log('ctrl+right', await cam());
await p.keyboard.down('Alt'); await drag(p, 600, 600, 700, 650, {button:'left'}); await p.keyboard.up('Alt'); await p.waitForTimeout(600); console.log('alt+left', await cam());
for (const key of ['n', 'p', 'Shift+E', 'g', 'Shift+7', 'Shift+S']) { await p.keyboard.press(key); await p.waitForTimeout(900); const m = await model(p); console.log('key', key, '=>', JSON.stringify({tool: m.tool && m.tool.kind, op: m.op && m.op.kind, msg: m.message, sel: m.selection, straight: m.camera.straight})); await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
console.log('errors', errors);
await browser.close();
