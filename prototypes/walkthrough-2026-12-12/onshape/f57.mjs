import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'named.cad.json');
await p.keyboard.press('Escape');
await dbl(p, 700, 250);
const exp = async (what, zip, tag) => {
  await p.mouse.click(1368, 32); await p.waitForTimeout(800);
  await p.getByText('Export…').first().click(); await p.waitForTimeout(800);
  await p.locator('select').nth(0).selectOption('step'); await p.waitForTimeout(500);
  await p.locator('select').nth(1).selectOption(what); await p.waitForTimeout(500);
  const cb = p.locator('input[type=checkbox]').first();
  if (await cb.count()) { console.log('checkbox visible', await cb.isVisible(), 'checked', await cb.isChecked()); if (await cb.isVisible() && (await cb.isChecked()) !== zip) await cb.click(); }
  const s = await see(p); console.log(tag, JSON.stringify(s.inputs));
  await shot(p, 'f57-' + tag + '.png');
  const dl = p.waitForEvent('download', { timeout: 20000 });
  await p.getByRole('button', { name: 'Export', exact: true }).click();
  const d = await dl; await d.saveAs(DL + tag + '-' + d.suggestedFilename()); console.log('file', d.suggestedFilename());
  await p.waitForTimeout(1000); console.log((await see(p)).text.slice(0,200));
};
const opts = await p.evaluate(() => 1);
await exp('all', true, 'zip');
await dbl(p, 700, 250);
const vals = async () => { await p.mouse.click(1368, 32); await p.waitForTimeout(600); await p.getByText('Export…').first().click(); await p.waitForTimeout(600); await p.locator('select').nth(0).selectOption('step'); await p.waitForTimeout(400); const v = await p.locator('select').nth(1).locator('option').evaluateAll(os => os.map(o => o.value + '=' + o.text)); await p.keyboard.press('Escape'); await p.waitForTimeout(400); return v; };
const v = await vals(); console.log(v);
await exp(v.find(x => /selected/i.test(x)).split('=')[0], false, 'one');
console.log('errors', errors);
await browser.close();
