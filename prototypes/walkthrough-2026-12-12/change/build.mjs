import { open, st, text, titles, scr, clickW, ring, type, save, shot, clickText, clickTitle, rclick } from './h.mjs';
export async function base(p) {
  await ring(p, 1000, 650, 'Sketch', 'Rectangle'); await p.waitForTimeout(800);
  const a = await scr(p, [-30,-20,0]), b = await scr(p, [30,20,0]);
  await p.mouse.click(a[0], a[1]); await p.waitForTimeout(300);
  await p.mouse.move(b[0]-40, b[1]+30, {steps:5}); await type(p,'60'); await p.keyboard.press('Tab'); await type(p,'40'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await clickText(p, 'Exit sketch'); await p.waitForTimeout(1200);
  await type(p,'10'); await p.keyboard.press('Enter'); await p.waitForTimeout(2000);
}
export async function boss(p) {
  const t = await scr(p,[10,5,10]);
  await ring(p, t[0], t[1], 'Sketch', 'Circle'); await p.waitForTimeout(1200);
  const c = await scr(p,[0,0,10]), e = await scr(p,[10,0,10]);
  await p.mouse.click(c[0],c[1]); await p.waitForTimeout(300); await p.mouse.move(e[0]+15,e[1]+3,{steps:5}); await p.waitForTimeout(300);
  await type(p,'20'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await clickText(p, 'Exit sketch'); await p.waitForTimeout(1200);
  await type(p,'15'); await p.keyboard.press('Enter'); await p.waitForTimeout(2000);
}
export async function holeSketch(p, log = false) {
  const t = await scr(p,[3,3,25]);
  await ring(p, t[0], t[1], 'Sketch', 'Circle'); await p.waitForTimeout(1200);
  const c = await scr(p,[2,1,25]), e = await scr(p,[6,1,25]);
  await p.mouse.click(c[0],c[1]); await p.waitForTimeout(300); await p.mouse.move(e[0],e[1],{steps:5}); await p.waitForTimeout(300);
  await type(p,'8'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.mouse.click(1200, 150); await p.waitForTimeout(400); // blank
  for (const [edge, val, pos] of [[[-30,12,10],'33',[2,1,25]], [[12,-20,10],'22',[3,1,25]]]) {
    const cc = await scr(p,[2,1,25]); // centre may have moved
    const cur = await p.evaluate(()=>{ const s=window.__cad.snapshot(); return JSON.stringify(s.selection); });
    const cen = await p.evaluate(()=>{ const c = window.__cad.snapshot().project.commands; return null; });
    const cs = await scr(p, pos);
    await p.mouse.click(cs[0],cs[1]); await p.waitForTimeout(500);
    const le = await scr(p, edge);
    await p.keyboard.down('Shift'); await p.mouse.click(le[0],le[1]); await p.keyboard.up('Shift'); await p.waitForTimeout(800);
    if (log) { await st(p,'centre+edge'); await text(p,'centre+edge'); await titles(p,'centre+edge'); await shot(p,'hs_'+val+'a.png'); }
    await clickTitle(p,'Type a new number'); await p.waitForTimeout(300); if (log) { await text(p,'bubble open'); await shot(p,'hs_'+val+'c.png'); } await p.keyboard.press('Control+a'); await type(p, val); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    if (log) { await st(p,'dim '+val); await text(p,'dim '+val); await shot(p,'hs_'+val+'b.png'); console.log('centre now', await centre(p)); }
    await p.mouse.click(1200, 150); await p.waitForTimeout(400);
  }
}
/** read-only: where the last drawn circle's centre is now (from the frame the page draws) */
export async function centre(p) {
  return p.evaluate(() => { const s = window.__cad.state.session; const find = (o, d=0) => { if (!o || d>6) return null; if (Array.isArray(o)) { for (const x of o) { const r = find(x,d+1); if (r) return r; } return null; } if (typeof o==='object') { if (o.ref && /\.c$/.test(o.ref) && o.kind==='corner' && o.at && o.sketch==='k_003') return o.at; for (const k of Object.keys(o)) { const r = find(o[k],d+1); if (r) return r; } } return null; }; return find(s); });
}
export async function holeCut(p) {
  await clickText(p, 'Exit sketch'); await p.waitForTimeout(1500);
  await clickW(p, [4.5,0.5,25]); await type(p,'-25'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  await p.mouse.click(1250,200); await p.waitForTimeout(300);
}
export async function pocket(p) {
  const t = await scr(p,[20,-15,10]);
  await ring(p, t[0], t[1], 'Sketch', 'Rectangle'); await p.waitForTimeout(1200);
  const a = await scr(p, [14,-16,10]), b = await scr(p, [26,-8,10]);
  await p.mouse.click(a[0], a[1]); await p.waitForTimeout(300);
  await p.mouse.move(b[0], b[1], {steps:5}); await type(p,'12'); await p.keyboard.press('Tab'); await type(p,'8'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await clickText(p, 'Exit sketch'); await p.waitForTimeout(1500);
}
export async function fillets(p, log=false) {
  for (const [e, r] of [[[30,-20,5],'5'],[[30,20,5],'5'],[[-30,20,5],'3']]) {
    await clickW(p, e); if (log) { await st(p,'edge'); await text(p,'edge'); }
    await type(p, r); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); if (log) await st(p,'fillet '+r);
    await p.mouse.click(1250,200); await p.waitForTimeout(300);
  }
}
export async function chamfer(p, log=false) {
  // boss top outer rim: a point on the circle r=10 at z=25, toward the camera
  await clickW(p, [7.07,7.07,25]); if (log) { await st(p,'rim'); await text(p,'rim'); }
  await clickText(p, 'Chamfer'); if (log) { await text(p,'chamfer mode'); }
  await type(p, '1'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  await p.mouse.click(1250,200); await p.waitForTimeout(300);
}
export async function smallHole(p) {
  const t = await scr(p,[24,16,10]);
  await ring(p, t[0], t[1], 'Sketch', 'Circle'); await p.waitForTimeout(1200);
  const c = await scr(p,[22,12,10]), e = await scr(p,[24,12,10]);
  await p.mouse.click(c[0],c[1]); await p.waitForTimeout(300); await p.mouse.move(e[0],e[1],{steps:5}); await p.waitForTimeout(300);
  await type(p,'4'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await clickText(p, 'Exit sketch'); await p.waitForTimeout(1500);
}
export async function repeatHoles(p) {
  const c = await scr(p,[22,12,10]);
  await rclick(p, c[0]+13, c[1]); await p.waitForTimeout(600); await clickTitle(p,'Repeat'); await clickTitle(p,'Line repeat'); await p.waitForTimeout(800);
  await clickTitle(p,'Copies along X: type'); await p.keyboard.press('Control+a'); await type(p,'3'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
  await clickTitle(p,'Distance between copies along X (mm)'); await p.keyboard.press('Control+a'); await type(p,'-6'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
}
export const HP = [[21.46,11.46,10],[15.46,11.46,10],[9.46,11.46,10]];
export async function pickDisks(p, pts) {
  for (let i=0;i<pts.length;i++){ const s = await scr(p,pts[i]); if(i) await p.keyboard.down('Shift'); await p.mouse.click(s[0]+13,s[1]); if(i) await p.keyboard.up('Shift'); await p.waitForTimeout(400); }
}
export async function mirrorHoles(p) {
  await pickDisks(p, HP); const s0 = await scr(p,HP[0]);
  await rclick(p, s0[0]+13, s0[1]); await p.waitForTimeout(600); await clickTitle(p,'Repeat'); await clickTitle(p,'Mirror copy'); await p.waitForTimeout(800);
  await clickTitle(p,'Mirror plane along X (mm)'); await p.keyboard.press('Control+a'); await type(p,'0'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
}
export async function cutHoles(p) {
  await pickDisks(p, HP); await type(p,'-10'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); await p.mouse.click(1250,200); await p.waitForTimeout(300);
}
