import { start, W, type, K, cmds, ring, plate, importFile, doImport, shot, model, see, under } from './h.mjs';
const { browser, p, errors } = await start('');
await plate(p);
console.log('after exit', await K(p), (await see(p)).text.slice(0, 300)); await shot(p, 'a1_exit.png');
await p.keyboard.press('Escape'); await W(p, 400); await p.mouse.click(450, 650); await W(p, 800);
console.log('sel region', await K(p));
await type(p, '3'); await p.keyboard.press('Enter'); await W(p, 2500); console.log('plate', await K(p)); await shot(p, 'a1_plate.png');
await p.mouse.click(366, 770); await W(p, 700); console.log('edge sel', await K(p)); await type(p, '5'); await p.keyboard.press('Enter'); await W(p, 2500); console.log('fillet', await K(p));
await importFile(p, 'cube20_ascii.stl'); await shot(p, 'a1_impdlg.png'); await doImport(p); console.log('import', await K(p)); await shot(p, 'a1_imported.png');
await p.mouse.click(760, 340); await W(p, 800); console.log('cube top', await K(p));
await ring(p, 1100, 650, 'Sketch', 'Circle'); await W(p, 1200);
await p.mouse.click(819, 331); await W(p, 300); await p.mouse.move(850, 331, { steps: 4 }); await W(p, 300); await type(p, '8'); await p.keyboard.press('Enter'); await W(p, 1200);
await p.mouse.click(1100, 650, { button: 'right' }); await W(p, 600); await p.getByText('Exit sketch').click(); await W(p, 1500);
await type(p, '-10'); await p.keyboard.press('Enter'); await W(p, 2500); console.log('cut', await K(p)); await shot(p, 'a1_cut.png');
for (const v of ['5', '2']) { await p.mouse.click(500, 650); await W(p, 900); console.log('sel', await K(p)); await type(p, v); await W(p, 300); await shot(p, 'a1_typing' + v + '.png'); await p.keyboard.press('Enter'); await W(p, 3000); console.log('typed', v, await K(p)); console.log(await cmds(p, 1)); await shot(p, 'a1_after' + v + '.png'); }
console.log('errors', errors.slice(0, 5));
await browser.close();
