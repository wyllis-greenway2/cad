// Where the real parts the guide points at are on the screen (`dec_learn_guide`): a `Target` of a lesson (`learn/lessons.ts`) in, the shapes to pulse out. A part of the page is found by what it is (a data attribute of the ring's button, the more button's selector),
// a part of the model by what is in the scene (the face that is the body's side, the edge round its top, the closed part of a drawing, the arrow that stands). A target that is not there gives nothing, and the guide pulses nothing.
import type { BodyMesh } from "./studio.ts";
import type { Handle } from "../controllers/orb.ts";
import type { Shape } from "../ui/guidedraw.ts";
import type { Target } from "../learn/lessons.ts";
import { project, type Viewport } from "../view/camera.ts";
import { settings } from "../settings.ts";
import { add, scale, sub, type V3 } from "../geometry/vec.ts";

export interface TargetParts {
  viewport(): Viewport;
  /** the size the world's panes are drawn at, and whether they can be seen */
  panes(): { scale: number; shown: boolean };
  /** the closed parts of the drawings (the last is the newest plane's) */
  fills(): { frame: { origin: V3; u: V3; v: V3 }; loops: [number, number][][] }[];
  /** a closed part of a drawing is picked already */
  regionPicked(): boolean;
  /** the pull arrow that stands, as the points of its line (null: none) */
  arrow(): readonly V3[] | null;
  meshes(): readonly BodyMesh[];
  /** the mover orb's handles (null: none) */
  mover(): readonly Handle[] | null;
  /** what is picked on a body: faces and edges */
  picked(): { faces: number; edges: number };
  /** the id of the first sketch step */
  sketchStep(): string | null;
}

type P2 = readonly [number, number];
interface Found {
  side: { start: number; count: number } | null;
  top: { start: number; count: number } | null;
  rim: { start: number; count: number } | null;
  mesh: BodyMesh;
}
const cache = new WeakMap<BodyMesh, Found>();
/** the side, the top and the rim of a body of one round column, found from its triangles (the guide's own reading of the mesh, once for each answer of the engine) */
export function readBody(m: BodyMesh): Found {
  const hit = cache.get(m);
  if (hit) return hit;
  let side: Found["side"] = null,
    top: Found["top"] = null,
    sideArea = 0,
    topZ = -Infinity;
  for (const f of m.faces) {
    let nz = 0,
      area = 0,
      zMax = -Infinity,
      curved = false,
      n0: [number, number, number] | null = null;
    for (let k = f.start; k < f.start + f.count; k++) {
      const i = m.indices[k]!,
        n: [number, number, number] = [m.normals[3 * i]!, m.normals[3 * i + 1]!, m.normals[3 * i + 2]!];
      n0 ??= n;
      if (Math.hypot(n[0] - n0[0], n[1] - n0[1], n[2] - n0[2]) > 0.2) curved = true;
      nz += n[2];
      area++;
      zMax = Math.max(zMax, m.positions[3 * i + 2]!);
    }
    nz /= Math.max(1, area);
    if (curved && Math.abs(nz) < 0.3 && area > sideArea) {
      side = { start: f.start, count: f.count };
      sideArea = area;
    }
    if (!curved && nz > 0.9 && zMax > topZ) {
      top = { start: f.start, count: f.count };
      topZ = zMax;
    }
  }
  let rim: Found["rim"] = null,
    reach = 0;
  for (const e of m.edgeInfo) {
    let flat = true,
      lo = Infinity,
      hi = -Infinity;
    for (let i = e.start; i < e.start + e.count; i++) {
      const z = m.lines[3 * i + 2]!,
        x = m.lines[3 * i]!;
      if (Math.abs(z - topZ) > 1e-3) flat = false;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    if (flat && e.count > 8 && hi - lo > reach) {
      rim = { start: e.start, count: e.count };
      reach = hi - lo;
    }
  }
  const out = { side, top, rim, mesh: m };
  cache.set(m, out);
  return out;
}

export function createTargets(p: TargetParts): (t: Target) => Shape[] {
  const toScreen = (q: V3): P2 | null => {
      const { cam, w, h } = p.viewport(),
        s = project(cam, q, w, h);
      return s.depth > 0 || cam.ortho !== null ? [s.x, s.y] : null;
    },
    line = (pts: readonly V3[]): Shape[] => {
      const l = pts.map(toScreen);
      return l.every((x) => x) ? [{ kind: "line", pts: [l as P2[]] }] : [];
    };
  const rectOf = (el: Element): Shape | null => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { kind: "rect", x: r.left, y: r.top, w: r.width, h: r.height } : null;
  };
  const dom = (sels: readonly string[]): Shape[] => {
    for (const s of sels) {
      const found = [...document.querySelectorAll(s)].map(rectOf).filter((x): x is Shape => x !== null);
      if (found.length) return found;
    }
    return [];
  };
  const body = (): BodyMesh | null => p.meshes()[p.meshes().length - 1] ?? null;
  /** a face as the screen sees it: the triangles that face the eye, each wound the same way so that together they are one patch */
  const faceShape = (m: BodyMesh, f: { start: number; count: number }): Shape[] => {
    const { cam } = p.viewport(),
      polys: P2[][] = [],
      stride = Math.max(1, Math.ceil(f.count / 3 / 1500));
    for (let k = f.start; k + 2 < f.start + f.count; k += 3 * stride) {
      const idx = [0, 1, 2].map((j) => m.indices[k + j]!),
        pts = idx.map((i) => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!] as V3),
        c = scale(add(add(pts[0]!, pts[1]!), pts[2]!), 1 / 3),
        n = idx.reduce((a, i) => add(a, [m.normals[3 * i]!, m.normals[3 * i + 1]!, m.normals[3 * i + 2]!] as V3), [0, 0, 0] as V3),
        to = sub(cam.eye, c);
      if (cam.ortho === null && n[0] * to[0] + n[1] * to[1] + n[2] * to[2] <= 0) continue; // (turned away from the eye)
      const q = pts.map(toScreen);
      if (!q.every((x) => x)) continue;
      const [a, b, d] = q as [P2, P2, P2],
        area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      polys.push(area < 0 ? [a, d, b] : [a, b, d]);
    }
    return polys.length ? [{ kind: "poly", pts: polys }] : [];
  };
  return (t) => {
    if ("dom" in t) return dom(t.dom);
    if ("ringItem" in t) return dom([`[data-menu-item="${t.ringItem}"]`]);
    if ("stepNumber" in t) {
      const id = p.sketchStep();
      return id ? dom([`[data-step="${id}"] [data-number]`]) : [];
    }
    if ("pane" in t) {
      const { scale: gs, shown } = p.panes();
      if (!shown) return dom([".cadbtn"]); // (the panes are gone in a straight view: the X, Y and Z buttons do the same)
      const lo = settings.world.paneGapMm * gs,
        hi = lo + settings.world.paneMm * gs,
        k = t.pane,
        corner = (a: number, b: number): V3 => {
          const o: V3 = [0, 0, 0],
            ax = [0, 1, 2].filter((i) => i !== k);
          o[ax[0]!] = a;
          o[ax[1]!] = b;
          return o;
        },
        q = [corner(lo, lo), corner(hi, lo), corner(hi, hi), corner(lo, hi)].map(toScreen);
      return q.every((x) => x) ? [{ kind: "poly", pts: [q as P2[]] }] : [];
    }
    if ("region" in t) {
      if (p.regionPicked()) return [];
      const fills = p.fills(),
        r = fills[fills.length - 1];
      if (!r || !r.loops[0]) return [];
      const l = r.loops[0].map(([x, y]) => toScreen(add(add(r.frame.origin, scale(r.frame.u, x)), scale(r.frame.v, y))));
      return l.every((x) => x) ? [{ kind: "poly", pts: [l as P2[]] }] : [];
    }
    if ("arrow" in t) {
      const a = p.arrow();
      if (!a) return [];
      const tip = a[a.length - 1] ? toScreen(a[a.length - 1]!) : null;
      return [...line(a), ...(tip ? ([{ kind: "dot", x: tip[0], y: tip[1], r: 9 }] as Shape[]) : [])];
    }
    if ("face" in t) {
      const m = body();
      if (!m || p.picked().faces > 0) return [];
      const f = readBody(m)[t.face];
      return f ? faceShape(m, f) : [];
    }
    if ("rim" in t) {
      const m = body();
      if (!m || p.picked().edges > 0) return [];
      const r = readBody(m).rim;
      if (!r) return [];
      const pts: V3[] = [];
      for (let i = r.start; i < r.start + r.count; i++) pts.push([m.lines[3 * i]!, m.lines[3 * i + 1]!, m.lines[3 * i + 2]!]);
      const l = pts.map(toScreen);
      return l.every((x) => x) ? [{ kind: "line", pts: [l as P2[]] }] : [];
    }
    if ("mover" in t) {
      const hs = p.mover();
      if (!hs) return [];
      return hs
        .filter((h) => h.kind === (t.mover === "arrows" ? "arrow" : "turn"))
        .flatMap((h) => line(h.points))
        .slice(0, 6);
    }
    return [];
  };
}
