import { open, W } from './h.mjs';
const { browser, p } = await open('?demo=box');
console.log(await p.evaluate(() => { const c = window.__cad; const o = c.state.session.outcome; const sc = o.scene;
  const out = { kernelKeys: Object.keys(o.kernel || {}), sceneKeys: Object.keys(sc) };
  const parts = sc.parts instanceof Map ? [...sc.parts.values()] : Array.isArray(sc.parts) ? sc.parts : Object.values(sc.parts || {});
  out.bodyParts = parts.filter(x => x.kind === 'body').map(x => JSON.stringify(x).slice(0, 400));
  out.corner = parts.filter(x => x.kind === 'corner' && String(x.id).startsWith('b')).slice(0, 2).map(x => JSON.stringify(x).slice(0, 300));
  out.partIds = parts.map(x => x.id + ':' + x.kind).join(' ').slice(0, 800);
  for (const k of Object.keys(o.kernel || {})) { const v = o.kernel[k]; out['k.' + k] = (typeof v === 'object' && v) ? (Array.isArray(v) ? 'arr' + v.length : Object.keys(v).slice(0, 12)) : v; }
  return JSON.stringify(out, null, 1); }));
await browser.close();
