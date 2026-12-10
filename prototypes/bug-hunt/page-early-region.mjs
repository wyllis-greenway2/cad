// The region is asked when the arrow shows, before it is pressed (`in_2532`): the console says "[tool region] asked" and "ready" after the click on the face and before the press,
// and every frame of the drag has the region's tool (`clip` true). Not run yet when written: it needs the human's go-ahead (a page check).
import { open } from "./page-lib.mjs";
const h = await open();
await h.load(new URL("./model_97.json", import.meta.url).pathname);
await h.orbit(-271, 0);
const P = async (p) => { const r = await h.proj(p); return [r.x ?? r[0], r.y ?? r[1]]; };
const w = await P([18.25, 20.62, 19]);
await h.click(w[0], w[1]);
await h.wait(1500);
console.log("before the press:\n" + h.log.filter((l) => /tool region/.test(l)).join("\n"));
const before = h.log.length;
const a = await P([12, 20.62, 19]), b = await P([12 - 1.6, 20.62, 19]);
await h.page.mouse.move(a[0], a[1]); await h.wait(200); await h.page.mouse.down();
for (let i = 1; i <= 8; i++) {
  await h.page.mouse.move(a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await h.wait(120);
  const s = await h.ev(() => { const t = window.__cad.lastFrame.pending; return { v: window.__cad.snapshot().op?.value, clip: !!t?.clip, positions: t?.positions.length ?? null, moving: t?.moving.length ?? null }; });
  console.log(i, JSON.stringify(s));
  if (i === 1 || i === 8) await h.shot(`early_${i}`);
}
await h.page.mouse.up(); await h.settle(600); await h.shot("early_after");
console.log("after the press:\n" + h.log.slice(before).filter((l) => /tool region/.test(l)).join("\n"));
await h.close();
