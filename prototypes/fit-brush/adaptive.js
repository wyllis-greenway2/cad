// Smooth form with a range that suits each place. Every point tries a wide patch first and narrows it until the patch lies close to what is
// round it, so big gentle areas lose their lumps and handles, joins and small things keep their shape. Nothing moves further than `keep`
// from where the scan had it, however many passes are made. No page, no library.
import { add, cross, dot, sub, unit } from "./fit.js";
import { around, faces, edge, middle } from "./form.js";

const RANGES = [3, 4.5, 6.5, 9, 13], OWN = Math.cos((30 * Math.PI) / 180), MOST = 130;

/** The points joined to `v` within the widest range, each with its distance. */
function patchOf(mesh, own, v) {
  const at = mesh.points[v], out = [v], far = [0], seen = new Set(out);
  for (let k = 0; k < out.length; k++) for (const u of mesh.next[out[k]]) {
    if (seen.has(u)) continue;
    const d = Math.hypot(...sub(mesh.points[u], at));
    if (d > RANGES[RANGES.length - 1]) continue;
    seen.add(u);
    if (dot(own[u], own[v]) > 0.2) { out.push(u); far.push(d); }
  }
  return { out, far };
}

/** The cubic patch of one range at `v`: how far it would move the point, and how far the surface round it is from the patch. */
function patchFit(mesh, ctx, v, patch, reach) {
  const inside = patch.out.filter((_, i) => patch.far[i] <= reach), step = Math.max(1, Math.floor(inside.length / MOST)), some = inside.filter((_, i) => i % step === 0);
  const sides = edge([...new Set(some.flatMap((u) => ctx.corner[u]))], ctx.facing, ctx.area);
  let mine = some, way = null;
  if (sides) {
    const onSide = (u, s) => ctx.corner[u].every((t) => dot(ctx.facing[t], s) > OWN);
    way = sides.find((s) => onSide(v, s));
    if (!way) return { onEdge: true };
    mine = some.filter((u) => onSide(u, way));
  }
  if (mine.length < 14) return null;
  const at = mesh.points[v], n = way ?? unit(mine.reduce((s, u) => add(s, ctx.own[u]), [0, 0, 0]));
  const a = unit(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, a);
  const x = [], y = [], h = [], w = [];
  for (const u of mine) {
    const d = sub(mesh.points[u], at), r = Math.min(1, Math.hypot(...d) / reach);
    x.push(dot(d, a) / reach); y.push(dot(d, b) / reach); h.push(dot(d, n)); w.push((1 - r * r) ** 2 + 0.02);
  }
  const s = middle(x, y, h, w, true);
  if (!s || !Number.isFinite(s[0])) return null;
  const miss = h.map((z, i) => { const p = x[i], q = y[i]; return Math.abs(z - [1, p, q, p * p, p * q, q * q, p * p * p, p * p * q, p * q * q, q * q * q].reduce((sum, t, j) => sum + t * s[j], 0)); });
  miss.sort((i, j) => i - j);
  return { n, to: s[0], off: miss[Math.floor(miss.length * 0.9)] };
}

/** `passes` of it over the whole model. `keep`: the furthest a point may end up from the scan, mm. Returns what moved and the ranges used. */
export function adaptive(mesh, { keep = 0.8, passes = 3, strength = 0.8 } = {}) {
  const corner = (mesh.around ??= around(mesh)), scan = [...mesh.points];
  let range = null;
  for (let pass = 0; pass < passes; pass++) {
    const { facing, area } = faces(mesh);
    const own = mesh.points.map((_, v) => unit(corner[v].reduce((s, t) => add(s, facing[t], area[t]), [0, 0, 0])));
    const ctx = { corner, facing, area, own }, patches = mesh.points.map((_, v) => patchOf(mesh, own, v));
    // the range of each place is chosen once, on the scan as it is, then evened so that neighbours do not differ sharply
    if (!range) {
      range = mesh.points.map((_, v) => {
        for (let k = RANGES.length - 1; k > 0; k--) {
          const f = patchFit(mesh, ctx, v, patches[v], RANGES[k]);
          if (f && !f.onEdge && f.off <= keep * 0.75 && Math.abs(f.to) <= keep) return k;
        }
        return 0;
      });
      for (let r = 0; r < 3; r++) range = range.map((k, v) => Math.min(k + 0.5, mesh.next[v].reduce((s, u) => s + range[u], k) / (mesh.next[v].length + 1)));
    }
    const next = mesh.points.map((at, v) => {
      const k = Math.floor(range[v]), reach = RANGES[k] + (range[v] - k) * ((RANGES[k + 1] ?? RANGES[k]) - RANGES[k]);
      const f = patchFit(mesh, ctx, v, patches[v], reach);
      if (!f || f.onEdge) return at;
      const to = add(at, f.n, f.to * strength), gone = sub(to, scan[v]), far = Math.hypot(...gone);
      return far > keep ? add(scan[v], gone, keep / far) : to;
    });
    mesh.points = next;
  }
  return { moved: scan.map((p, v) => [v, p]), ranges: range.map((r) => RANGES[Math.floor(r)]) };
}
