// Where two pieces of a split body join, and where their dowels go (`dec_split_screen`). Pure numbers and triangles: the exact splitter (`occt/interpreter.mjs`) and the mesh one (`mesh/split.ts`) both use it, so there is
// one set of rules (`dec_mesh_bodies`).

/** A flat joint through `o` with normal `n`, pointing from the first piece into the second; `within` keeps one part of the plane. A point of it is told by two numbers. */
export function flatJoint(o, n, within = () => true) {
  const k = [0, 1, 2].reduce((best, i) => (Math.abs(n[i]) < Math.abs(n[best]) ? i : best), 0);
  const e = [0, 1, 2].map((i) => (i === k ? 1 : 0) - n[k] * n[i]), len = Math.hypot(...e);
  const u = e.map((x) => x / len);
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], from = (p) => p.map((x, i) => x - o[i]);
  return {
    on: (p) => Math.abs(dot(from(p), n)) < 1e-3 && within(p),
    to2d: (p) => [dot(from(p), u), dot(from(p), v)],
    from2d: ([x, y]) => o.map((c, i) => c + u[i] * x + v[i] * y),
    way: () => n,
  };
}

/** The joint between a slice and the core: the part of the core's round face within `half` of the angle `mid`. It is told unrolled: round the face, and along the axis. */
export function roundJoint(a, centre, radius, mid, half) {
  const [u, v] = [(a + 1) % 3, (a + 2) % 3];
  const turned = (p) => { const d = Math.atan2(p[v] - centre[v], p[u] - centre[u]) - mid; return Math.atan2(Math.sin(d), Math.cos(d)); };
  return {
    on: (p) => Math.abs(Math.hypot(p[u] - centre[u], p[v] - centre[v]) - radius) < 1e-3 && Math.abs(turned(p)) <= half + 1e-4,
    to2d: (p) => [turned(p) * radius, p[a]],
    from2d: ([x, y]) => { const p = [0, 0, 0], q = mid + x / radius; p[a] = y; p[u] = centre[u] + radius * Math.cos(q); p[v] = centre[v] + radius * Math.sin(q); return p; },
    way: (p) => { const d = [0, 0, 0], r = Math.hypot(p[u] - centre[u], p[v] - centre[v]); d[u] = (p[u] - centre[u]) / r; d[v] = (p[v] - centre[v]) / r; return d; },
  };
}

/**
 * The area where two pieces touch, from the triangles of one of them that lie on the joint; null where none does. `spots(room)` are the places on it at least `room` in from its edge: a grid over it, and the middles
 * of the triangles and of the edges inside it, which find a wall too narrow for the grid.
 */
export function jointArea(mesh, joint, facing = 0) {
  const at = (i) => [mesh.vertices[3 * i], mesh.vertices[3 * i + 1], mesh.vertices[3 * i + 2]];
  const tris = [], edges = new Map();
  for (let i = 0; i < mesh.triangles.length; i += 3) {
    const p = [0, 1, 2].map((k) => at(mesh.triangles[i + k]));
    if (!p.every(joint.on)) continue;
    if (facing) { // (of the faces on this plane, those of a piece on one side of it: a triangle's corners run round its outward side)
      const e = [0, 1, 2].map((k) => p[1][k] - p[0][k]), f = [0, 1, 2].map((k) => p[2][k] - p[0][k]), n = joint.way(p[0]);
      const side = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
      if (side * facing <= 0) continue;
    }
    const q = p.map(joint.to2d);
    tris.push(q);
    for (let k = 0; k < 3; k++) {
      const [s, e] = [q[k], q[(k + 1) % 3]];
      const key = [s, e].map((c) => `${c[0].toFixed(3)},${c[1].toFixed(3)}`).sort().join("|"); // (two faces have their own points along a shared side)
      const had = edges.get(key);
      if (had) had.n++;
      else edges.set(key, { s, e, n: 1 });
    }
  }
  if (!tris.length) return null;
  const rim = [...edges.values()].filter((x) => x.n === 1);
  const inward = ([x, y]) => Math.min(...rim.map(({ s, e }) => {
    const dx = e[0] - s[0], dy = e[1] - s[1], f = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - s[0] - f * dx, y - s[1] - f * dy);
  }));
  const inside = ([x, y]) => tris.some(([a, b, c]) => {
    const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const s = [side(a, b), side(b, c), side(c, a)];
    return s.every((v) => v >= -1e-9) || s.every((v) => v <= 1e-9);
  });
  return {
    /** how far in from the edge a point is, or -1 off the area */
    clear: (p) => (inside(p) ? inward(p) : -1),
    spots(room, other = null) {
      const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
      for (const t of tris) for (const q of t) for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
      const out = [];
      const take = (p) => { const clear = Math.min(inward(p), other ? other.clear(p) : Infinity); if (clear >= room - 1e-6) out.push({ at: p, clear }); };
      const step = [0, 1].map((k) => (hi[k] - lo[k]) / 48);
      for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) { const p = [lo[0] + (i + 0.5) * step[0], lo[1] + (j + 0.5) * step[1]]; if (inside(p)) take(p); }
      for (const [a, b, c] of tris) take([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]);
      for (const { s, e, n } of edges.values()) if (n > 1) take([(s[0] + e[0]) / 2, (s[1] + e[1]) / 2]);
      // away from the very edge, where the joint is wide enough for that
      const most = out.reduce((m, q) => Math.max(m, q.clear), 0), keep = Math.max(room, Math.min(most * 0.6, 3 * room));
      return out.filter((q) => q.clear >= keep - 1e-6);
    },
  };
}

/** A flat outline with no holes, with normal `n`, as triangles: for a cut made of solid slivers, which take a shape that bulges out only. */
export function fanOf(rim, n) {
  const less = (p, q) => p.map((x, i) => x - q[i]);
  const turn = (a, b, c) => { const e = less(b, a), f = less(c, a); return (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; };
  const round = rim.reduce((s, p, i) => s + turn(rim[0], p, rim[(i + 1) % rim.length]), 0) < 0 ? -1 : 1;
  const left = [...rim], out = [];
  while (left.length > 3) {
    const at = left.findIndex((b, i) => {
      const a = left[(i + left.length - 1) % left.length], c = left[(i + 1) % left.length];
      return round * turn(a, b, c) > 0 && !left.some((p) => p !== a && p !== b && p !== c && [turn(a, b, p), turn(b, c, p), turn(c, a, p)].every((v) => round * v >= 0));
    });
    const i = at < 0 ? 0 : at; // (an outline that crosses itself has no ear: any corner is taken off, and the cut says if it failed)
    out.push([left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]]);
    left.splice(i, 1);
  }
  out.push(left);
  return out;
}

/**
 * The strokes of a drawn cut in the order they are made: first those that cut right through, all together; then, a seam at a time, those that end on an earlier cut (`on`: points along its lines; `g`: its turn),
 * each of which cuts only the pieces its lines are on.
 */
export function inStages(draw) {
  const later = new Map();
  for (const s of draw) if (s.on) { if (!later.has(s.g)) later.set(s.g, []); later.get(s.g).push(s); }
  return [draw.filter((s) => !s.on), [...later.values()]];
}

/** The pieces that a seam's points are on: a point where two pieces meet says nothing. `has(piece, p)`: the piece has material at `p`. */
export function heldPieces(seam, min, pieces, has) {
  const held = new Set();
  for (const p of seam[0].on) {
    const at = pieces.filter((piece) => has(piece, p.map((x, i) => min[i] + x)));
    if (at.length === 1) held.add(at[0]);
  }
  return held;
}

/**
 * The planes the lines drawn on the part cut along (`op.draw`; points are from the box's low corner `min`): `quads`, a long flat strip for each straight piece of a line (`long` each way along the way it was looked),
 * and `planes`, one joint for each plane, only as far along it as its lines go, with the numbers of those lines.
 */
export function strokeCuts(draw, min, long) {
  const quads = [], runsOf = [], planes = new Map(), filled = new Set();
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], less = (p, q) => p.map((x, i) => x - q[i]), on = (p, d, k) => p.map((x, i) => x + d[i] * k);
  const unit = (p) => { const l = Math.hypot(...p); return l ? p.map((x) => x / l) : p; };
  const square = (run, d) => less(run, d.map((x) => x * dot(run, d))); // (what of `run` is square to the way looked)
  draw.forEach((stroke, line) => {
    const d = unit(stroke.d), pts = stroke.p.map((p) => p.map((x, i) => min[i] + x));
    if (pts.length < 2) return;
    if (stroke.faces) { // (flat pieces worked out already, `interaction/cutsurface.ts`)
      for (const face of stroke.faces) {
        const f = face.map((p) => p.map((x, i) => min[i] + x)), a = less(f[1], f[0]), b = less(f[2], f[0]);
        quads.push(f);
        runsOf.push(unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]));
      }
      return;
    }
    if (stroke.loop) { // (drawn round the part: the cut is stretched across the line, flat where it lies flat, else from its middle to each side)
      const rim = stroke.loop.map((p) => p.map((x, i) => min[i] + x)), mid = [0, 1, 2].map((i) => rim.reduce((s, p) => s + p[i], 0) / rim.length);
      const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      if (stroke.n) {
        const n = unit(stroke.n);
        filled.add(quads.length);
        quads.push(rim);
        runsOf.push(n);
        planes.set(`loop${line}`, { o: mid, n, runs: null, lines: new Set([line]) });
      } else rim.forEach((p, i) => {
        const q = rim[(i + 1) % rim.length], n = cross(less(p, mid), less(q, mid));
        if (Math.hypot(...n) < 1e-4) return;
        quads.push([mid, p, q]);
        runsOf.push(unit(n));
      });
      return;
    }
    if (!stroke.c) {
      const [e0, e1] = stroke.e ?? [1, 1], n = pts.length;
      pts[0] = on(pts[0], unit(square(less(pts[0], pts[1]), d)), e0);
      pts[n - 1] = on(pts[n - 1], unit(square(less(pts[n - 1], pts[n - 2]), d)), e1);
    }
    for (let k = 0; k < (stroke.c ? pts.length : pts.length - 1); k++) {
      const p = pts[k], q = pts[(k + 1) % pts.length], flat = square(less(q, p), d), length = Math.hypot(...flat);
      if (length < 0.5) continue;
      const u = flat.map((x) => x / length);
      quads.push([on(p, d, -long), on(q, d, -long), on(q, d, long), on(p, d, long)]);
      let n = unit([u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]);
      const lead = n.find((x) => Math.abs(x) > 1e-6) ?? 1;
      if (lead < 0) n = n.map((x) => -x);
      runsOf.push(n);
      const key = [...n, dot(p, n)].map((x) => (Math.round(x * 1000) / 1000 + 0).toFixed(3)).join();
      let plane = planes.get(key);
      if (!plane) planes.set(key, (plane = { o: p, n, runs: [], lines: new Set() }));
      plane.runs.push({ p, u, length });
      plane.lines.add(line);
    }
  });
  const joints = [...planes.values()].map(({ o, n, runs, lines }) => {
    const within = (p) => !runs || runs.some((r) => { const s = dot(less(p, r.p), r.u); return s > -1 && s < r.length + 1; });
    return { joint: flatJoint(o, n, within), lines };
  });
  return { quads, normals: runsOf, filled, planes: joints, unit };
}

/**
 * The dowels of the joints. A join names two pieces (`from`, `to`: each with `holes`, `boxes`, `move`) and the joint they share; with `pair` it is a joint of a drawn cut, whose face may be only partly shared.
 * `meshOf` gives a piece's triangles as they were before any hole; `solidRound(p, d, room, depth)` says whether the body has material all round a hole. A hole or a pin is `{ r, from, d, len }`: a cylinder. The holes
 * are added to the pieces; the pins are given back, where the pieces will stand. `trials` is how many places are tried at most for the first dowel of a joint and for both.
 */
export function placeDowels(joins, dowel, { meshOf, solidRound, trials: [most1, most2] = [10, 20] }) {
  const placed = [], used = new Set();
  let unkeyed = 0;
  // the holes are chosen first and cut all at once, one boolean a piece: a trial costs one boolean, and holes are kept apart by their boxes
  const overlaps = (p, q) => [0, 1, 2].every((k) => p[0][k] < q[1][k] && q[0][k] < p[1][k]);
  for (const { from, to, joint, face, pair, lines } of joins) {
    if (!dowel && !pair) break;
    const area = jointArea(meshOf(face === "to" ? to : from), joint, pair ? 1 : 0);
    if (!area) continue; // (the two do not touch)
    const other = pair ? jointArea(meshOf(to), joint, -1) : null;
    if (pair && (!other || !area.spots(0.01, other).length)) continue;
    for (const line of lines ?? []) used.add(line);
    if (!dowel) continue;
    let done = 0;
    // two sizes are tried, the second for a thin part
    for (const [dia, depth] of [[dowel.dia, dowel.depth], [dowel.dia * 0.6, dowel.depth * 0.67]]) {
      const wall = Math.min(dowel.wall, Math.max(0.6, dia * 0.3)), room = dia / 2 + wall;
      const spots = [];
      let trials = 0; // (of material checks alone: a place another hole has taken costs next to nothing to pass over)
      // the hole for a dowel at `p`, when it has material all round it on both sides and no other hole is there
      const fits = (p) => {
        const d = joint.way(p);
        const half = d.map((x) => Math.abs(x) * depth + room * Math.sqrt(Math.max(0, 1 - x * x)));
        const box = [p.map((x, k) => x - half[k]), p.map((x, k) => x + half[k])];
        if ([...from.boxes, ...to.boxes].some((q) => overlaps(box, q))) return false;
        trials++;
        if (!solidRound(p, d, room, depth)) return false;
        spots.push({ p, d });
        from.boxes.push(box); to.boxes.push(box);
        return true;
      };
      const open = area.spots(room, other);
      if (open.length) {
        // the first well out from the middle of the joint, the second as far from the first as there is room for
        const centre = [0, 1].map((k) => open.reduce((s, q) => s + q.at[k], 0) / open.length);
        const farthest = (from2) => open.map((q) => ({ q, far: Math.hypot(q.at[0] - from2[0], q.at[1] - from2[1]) })).sort((x, y) => y.far - x.far).map((x) => x.q);
        let first = null;
        for (const q of farthest(centre)) { if (trials >= most1) break; if (fits(joint.from2d(q.at))) { first = q; break; } }
        if (first) for (const q of farthest(first.at)) { if (trials >= most2) break; if (fits(joint.from2d(q.at))) break; }
      }
      for (const { p, d } of spots) {
        const reach = depth + dowel.clearance;
        const hole = { r: (dia + dowel.clearance) / 2, len: 2 * reach, from: p.map((x, k) => x - d[k] * reach), d };
        from.holes.push(hole);
        to.holes.push(hole);
        placed.push({ r: dia / 2, len: 2 * depth, from: p.map((x, k) => x - d[k] * depth + (from.move[k] + to.move[k]) / 2), d });
      }
      done = spots.length;
      if (done) break;
    }
    if (!done) unkeyed++;
  }
  return { placed, used, unkeyed };
}
