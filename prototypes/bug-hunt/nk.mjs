// node-side: open a project text in a session over the real kernel, audit the body (no browser)
const APP = new URL("../../app/", import.meta.url).pathname;
export const { kernel } = await import(APP + "src/compiler/kernel/index.ts");
export const { kernelStats } = await import(APP + "src/compiler/kernel/occt/interpreter.mjs");
await kernel.init();
export const S = await import(APP + "src/interaction/session.ts");
export function auditScene(sc) {
  const faces = [], errs = sc.errors ?? null; let body = null;
  for (const p of Object.values(sc.parts)) {
    if (!String(p.ref).startsWith("b/")) continue;
    if (p.kind === "body") body = { ref: p.ref, volume: p.volume, bbox: p.bbox };
    if (p.kind === "plane" && p.mesh) {
      const m = p.mesh; let area = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i + 8 < m.length; i += 9) { const a = [m[i], m[i + 1], m[i + 2]], b = [m[i + 3], m[i + 4], m[i + 5]], c = [m[i + 6], m[i + 7], m[i + 8]]; const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); area += 0.5 * Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
      faces.push({ ref: p.ref, area: +area.toFixed(3), size: hi.map((x, k) => +(x - lo[k]).toFixed(3)) });
    }
  }
  faces.sort((a, b) => a.area - b.area);
  const bodies = Object.values(sc.parts).filter((p) => p.kind === "body" && String(p.ref).startsWith("b/")).map((p) => ({ ref: p.ref, volume: +(p.volume ?? 0).toFixed(3) }));
  const slivers = faces.filter((f) => f.area < 0.5 || (f.size.filter((x) => x > 1e-6).length >= 2 && Math.min(...f.size.filter((x) => x > 1e-6)) < 0.15));
  return { bodies, faces, slivers, nFaces: faces.length };
}
export function openText(text) { const o = S.openSession(kernel, text); if (!o.ok) return { error: o.error }; return { session: o.value, scene: S.scene(o.value) }; }
