import { open, see, model, shot, rclick, titles, W, B, barText, clickTitle, clickText, type, under } from './h.mjs';
import { load, save, P } from './build.mjs';
const { browser, p, errors } = await open('');
const giz = () => p.evaluate(() => { const f = window.__cad.frame(); const s = window.__cad.state; return JSON.stringify({ gizmo: f.gizmo && (f.gizmo.at || f.gizmo.origin || Object.keys(f.gizmo)), moverPose: s.moverPose, lockAxes: s.lockAxes, selM: f.selectionMoves }).slice(0, 600); });
await load(p, 'ax.cad.json');
let [px, py] = await P(p, [20, 30, 30]);
await p.mouse.click(px, py); await W(p, 400); await p.mouse.click(px, py); await W(p, 800); console.log('2 clicks', (await B(p)));
await p.keyboard.press('m'); await W(p, 800); console.log(await giz());
console.log('old pos projects to', await P(p, [-30, -30, 20]), 'new', await P(p, [20, 30, 20]), await titles(p));
// try X: click the X arrow? press Tab to step to X
await p.keyboard.press('Tab'); await W(p, 300); await type(p, '10'); await W(p, 300); await shot(p, 'm2a.png'); console.log(JSON.stringify((await see(p)).inputs));
await p.keyboard.press('Enter'); await W(p, 2500); console.log('after Tab 10', await B(p)); console.log(await barText(p)); await shot(p, 'm2b.png');
console.log(errors);
await browser.close();
