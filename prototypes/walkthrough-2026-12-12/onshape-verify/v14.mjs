import { open, see, model, shot, under, menu, st, last, K, w, openFile, THEIR, MY, drag } from './k.mjs';
const { browser, p, errors } = await open('');
await openFile(p, THEIR + 'named.cad.json'); await p.keyboard.press('Escape'); await w(p, 800);
await p.mouse.move(700, 250); await p.mouse.down(); await w(p, 50); await p.mouse.up(); await w(p, 130); await p.mouse.down({ clickCount: 2 }); await w(p, 50); await p.mouse.up({ clickCount: 2 }); await w(p, 700);
console.log('sel', JSON.stringify((await model(p)).selection));
await p.mouse.click(1368, 32); await w(p, 700); await p.getByText('Export…').click(); await w(p, 1000);
await p.locator('select').first().selectOption({ label: await p.evaluate(() => [...document.querySelector('select').options].find(o => /^STEP/.test(o.label)).label) }); await w(p, 800);
let s = await see(p); console.log('STEP DLG', s.text.slice(s.text.indexOf('File name') - 300, s.text.indexOf('File name') + 500), JSON.stringify(s.inputs)); await shot(p, 'v14-step.png');
const sels = await p.locator('select').count(); console.log('selects', sels);
if (sels > 1) { const labels = await p.locator('select').nth(1).evaluate(e => [...e.options].map(o => o.label)); console.log(labels); await p.locator('select').nth(1).selectOption({ label: labels.find(l => /selected/i.test(l)) }); await w(p, 600); console.log('inputs', JSON.stringify((await see(p)).inputs)); }
const dl = p.waitForEvent('download', { timeout: 20000 }); await p.getByRole('button', { name: 'Export', exact: true }).click(); const d = await dl; await d.saveAs(MY + 'sel.step'); console.log('file', d.suggestedFilename());
await w(p, 2500); console.log('status', (await see(p)).text.slice(0, 150));
await p.reload(); await p.waitForFunction(() => !!window.__cad, null, { timeout: 60000 }); await w(p, 3500);
console.log('RELOAD AFTER EXPORT', (await see(p)).text.slice(0, 400), (await model(p)).history.count); await shot(p, 'v14-reload.png');
console.log(errors); await browser.close();
