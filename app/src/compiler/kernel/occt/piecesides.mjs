/** The sides of a flat face of a shape, flattened into its plane, for telling which pieces of a face lie inside the outline a step kept (`faceoutline.mjs`). */
import { facesOf, edgesOf } from "./topo.mjs";
import { flatten } from "../faceoutline.mjs";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The sides of the flat face named `m` (a face name: `n`, `c`, and its box `lo`, `hi`) as the shape has it, in the two numbers of the plane of normal `n`: the face of that plane whose box is the name's. Null
 * when it cannot be told.
 */
export function pieceSides(shape, m, n) {
  try {
    const d = dot(m.n, m.c);
    const on = [];
    for (const f of facesOf(shape)) {
      if (f.geomType !== "PLANE") continue;
      const c = f.center, v = f.normalAt();
      if (dot(m.n, [v.x, v.y, v.z]) < 1 - 1e-6 || Math.abs(dot(m.n, [c.x, c.y, c.z]) - d) > 1e-3) continue;
      const [lo, hi] = f.boundingBox.bounds;
      on.push({ f, off: m.lo && m.hi ? Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(lo[k] - m.lo[k]), Math.abs(hi[k] - m.hi[k])])) : 0 });
    }
    on.sort((a, b) => a.off - b.off);
    if (!on.length || (on.length > 1 && (!m.lo || on[1].off - on[0].off <= 1e-3))) return null;
    const flat = (p) => flatten(n, [p.x, p.y, p.z]);
    return edgesOf(on[0].f).flatMap((e) => {
      const steps = e.geomType === "LINE" ? 1 : 24;
      const pts = Array.from({ length: steps + 1 }, (_, i) => flat(e.pointAt(i / steps)));
      return pts.slice(1).map((p, i) => [pts[i], p]);
    });
  } catch { return null; }
}
