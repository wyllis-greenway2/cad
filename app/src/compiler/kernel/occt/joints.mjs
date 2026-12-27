// The joints of the Connect tool that shape two bodies from the plane of one face (`dec_connect_tool`): the sliding dovetail, the snap hook, and the board joints. Each is built of straight prisms and plain booleans.
import { Vector, makePolygon, basicFaceExtrusion } from "replicad";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const xyz = (p) => [p.x, p.y, p.z];
const BOARD = "this joint needs the two boards touching, with a straight-sided board end";
const FIT = "these sizes do not fit the faces: try smaller ones or fewer";

/** The frame of a face: `u` along its longest side, `v` across it, `n` out of it; its extents in `u` and `v`; `at(a, b, c)` a point of it, `c` above the face. */
export function frameOf(face, n) {
  const edges = face.clone().outerWire().edges.map((e) => [xyz(e.startPoint), xyz(e.endPoint)]);
  const length = ([a, b]) => Math.hypot(...b.map((x, i) => x - a[i]));
  const longest = [...edges].sort((a, b) => length(b) - length(a))[0];
  if (!longest || length(longest) < 1e-6) throw new Error(BOARD);
  const o = longest[0];
  const u = unit(longest[1].map((x, i) => x - o[i])), v = unit(cross(n, u));
  const on = edges.flat().map((p) => p.map((x, i) => x - o[i]));
  const span = (way) => { const at = on.map((p) => dot(p, way)); return [Math.min(...at), Math.max(...at)]; };
  const [u0, u1] = span(u), [v0, v1] = span(v);
  const at = (a, b, c) => o.map((x, i) => x + u[i] * a + v[i] * b + n[i] * c);
  return { o, u, v, n, u0, u1, v0, v1, at };
}
const prism = (points, way) => basicFaceExtrusion(makePolygon(points), new Vector(way));
/** A box of the frame: from `a0` to `a1` along `u`, `b0` to `b1` along `v`, `c0` to `c1` along `n`. */
const block = (f, a0, a1, b0, b1, c0, c1) => prism([f.at(a0, b0, c0), f.at(a1, b0, c0), f.at(a1, b1, c0), f.at(a0, b1, c0)], f.n.map((x) => x * (c1 - c0)));
/** A figure of (`n`, `v`) points `[c, b]`, drawn through the whole of `u`. */
const alongU = (f, figure, a0, a1) => prism(figure.map(([c, b]) => f.at(a0, b, c)), f.u.map((x) => x * (a1 - a0)));
/** A figure of (`u`, `n`) points `[a, c]`, drawn through `v`. */
const alongV = (f, figure, b0, b1) => prism(figure.map(([a, c]) => f.at(a, b0, c)), f.v.map((x) => x * (b1 - b0)));

/**
 * A joint between two boards. `A` is the body whose end face `f` frames, `B` the body it meets. Returns the two new shapes and the loose parts. `tools.lumps` lists a shape's solids.
 * finger, dovetail: the end lies on the side of `B` (a corner). mitre: the same, cut on the slant. halflap, scarf, fingerscarf: end to end.
 */
export function boardJoint(kind, f, A, B, { width, height, gap, count }, tools) {
  const long = f.u1 - f.u0, thick = f.v1 - f.v0, pad = 0.5;
  const some = (s) => tools.lumps(s).length > 0;
  if (kind === "halflap" || kind === "scarf" || kind === "fingerscarf") {
    const h = height / 2, far = h + pad, mid = (f.v0 + f.v1) / 2;
    if (!(height > 0) || !some(block(f, f.u0, f.u1, f.v0, f.v1, -far, -h).intersect(A)) || !some(block(f, f.u0, f.u1, f.v0, f.v1, h, far).intersect(B))) throw new Error(FIT);
    const window = () => block(f, f.u0, f.u1, f.v0, f.v1, -far, far);
    let ta, tb;
    if (kind === "halflap") {
      ta = alongU(f, [[-far, f.v0], [-h, f.v0], [h - gap, f.v0], [h - gap, mid - gap / 2], [-h, mid - gap / 2], [-h, f.v1], [-far, f.v1]], f.u0, f.u1);
      tb = alongU(f, [[far, f.v1], [h, f.v1], [-h + gap, f.v1], [-h + gap, mid + gap / 2], [h, mid + gap / 2], [h, f.v0], [far, f.v0]], f.u0, f.u1);
    } else if (kind === "scarf") {
      const lean = (gap * height) / thick; // (how far along the gap across the slant reaches)
      ta = alongU(f, [[-far, f.v0], [h, f.v0], [-h, f.v1], [-far, f.v1]], f.u0, f.u1);
      tb = alongU(f, [[far, f.v0 + gap], [far, f.v1], [-h + lean, f.v1], [h, f.v0 + gap]], f.u0, f.u1);
    } else {
      const p = long / count, zig = [];
      for (let i = 0; i < count; i++) { const a = f.u0 + i * p; zig.push([a + 0.1 * p, -h], [a + 0.4 * p, h], [a + 0.6 * p, h], [a + 0.9 * p, -h]); }
      const line = [[f.u0, -h], ...zig, [f.u1, -h]];
      ta = alongV(f, [[f.u0, -far], ...line, [f.u1, -far]], f.v0, f.v1);
      tb = alongV(f, [[f.u0, far], ...line.map(([a, c]) => [a, c + gap]), [f.u1, far]], f.v0, f.v1);
    }
    const whole = A.fuse(B);
    return { a: A.cut(window()).fuse(whole.intersect(ta)), b: B.cut(window()).fuse(whole.intersect(tb)), loose: [] };
  }
  // a corner: the board end against the other board's side; how thick that board is, is read where the end lies on it
  const behind = block(f, f.u0, f.u1, f.v0, f.v1, 0, 1000).intersect(B);
  if (!some(behind)) throw new Error(BOARD);
  const t = Math.max(...tools.lumps(behind).flatMap((l) => l.edges.map((e) => dot(xyz(e.startPoint).map((x, i) => x - f.o[i]), f.n))));
  if (!(t > 1e-3) || t > 999) throw new Error(BOARD);
  let a = A, b = B;
  const loose = [];
  if (kind === "mitre") {
    const beyond = (b0, b1) => some(block(f, f.u0, f.u1, b0, b1, 1e-3, t).intersect(B));
    const past1 = beyond(f.v1 + 1e-3, f.v1 + 1000), past0 = beyond(f.v0 - 1000, f.v0 - 1e-3);
    if (past0 === past1) throw new Error("a mitre needs the two boards to end at the same corner");
    const vout = past1 ? f.v0 : f.v1, vin = past1 ? f.v1 : f.v0, s = Math.sign(vout - vin);
    a = A.fuse(alongU(f, [[0, vin], [0, vout], [t, vout]], f.u0, f.u1).intersect(B));
    b = B.cut(alongU(f, [[0, vin - s * gap], [0, vout + s * gap], [t, vout + s * gap], [t, vout - s * gap]], f.u0, f.u1));
    if (width > 0) { // (a spline: a loose strip across the middle of the slant)
      const d = unit([t, vout - vin]), q = [-d[1], d[0]], m = [t / 2, (vin + vout) / 2], reach = Math.min(thick, t) * 0.35;
      const strip = (half, wide) => alongU(f, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [m[0] + q[0] * i * half + d[0] * j * wide, m[1] + q[1] * i * half + d[1] * j * wide]), f.u0, f.u1);
      a = a.cut(strip(reach + gap, width / 2 + gap));
      b = b.cut(strip(reach + gap, width / 2 + gap));
      loose.push(strip(reach, width / 2));
    }
    return { a, b, loose };
  }
  const dove = kind === "dovetail";
  const slots = dove ? 2 * count + 1 : count, p = long / slots;
  const flare = dove ? Math.min(t / 6, p / 4) : 0;
  if (!(p > gap + 2 * flare)) throw new Error(FIT);
  for (let i = dove ? 1 : 0; i < slots; i += 2) { // (dovetail: the board's ends are the other board's; fingers: the first is this one's)
    const a0 = f.u0 + i * p, a1 = a0 + p;
    const figure = (grow) => [[a0 + flare - grow, 0], [a1 - flare + grow, 0], [a1 + flare + grow, t], [a0 - flare - grow, t]];
    a = a.fuse(alongV(f, figure(0), f.v0, f.v1).intersect(B));
    b = b.cut(alongV(f, figure(gap), f.v0 - gap, f.v1 + gap));
  }
  return { a, b, loose };
}

/** A sliding dovetail along the face's longest side: the rail to add to the first body, and the groove to cut from the second. */
export function rail(f, width, height, gap) {
  const mid = (f.v0 + f.v1) / 2, flare = height / 3;
  if (width + 2 * (flare + gap) >= f.v1 - f.v0) throw new Error(FIT);
  const figure = (g, top) => [[0, mid - width / 2 - g], [0, mid + width / 2 + g], [top, mid + width / 2 + (flare * top) / height + g], [top, mid - width / 2 - (flare * top) / height - g]];
  return { add: alongU(f, figure(0, height), f.u0, f.u1), cut: alongU(f, figure(gap, height + gap), f.u0, f.u1) };
}

/**
 * A snap hook standing at `at` (a point of the face, on the arm's inner side), its hook turned to `out`, `wide` along `along`: the arm with its hook (`catches` behind the wall, a flat catch and a sloped
 * lead), and the pocket with room for the arm to bend inwards on the way in.
 */
export function hook(at, along, out, n, { wide, thick, long, catches, gap }) {
  if (!(long > 2.5 * catches)) throw new Error(FIT);
  const draw = (figure, w) => prism(figure.map(([o, c]) => at.map((x, i) => x - along[i] * (w / 2) + out[i] * o + n[i] * c)), along.map((x) => x * w));
  const head = long - 2 * catches, back = -catches - gap;
  return {
    arm: draw([[0, 0], [thick, 0], [thick, head], [thick + catches, head], [thick, long], [0, long]], wide),
    pocket: draw([[back, 0], [thick + gap, 0], [thick + gap, head - gap], [thick + catches + gap, head - gap], [thick + catches + gap, long + gap], [back, long + gap]], wide + 2 * gap),
  };
}
