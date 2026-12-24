// The file doctor (`dec_mesh_restore`): find the surfaces a coarse mesh was cut from, and cut it again, finely. The corners of a tessellated mesh lie on the true surface, so the surface is fitted to them.
import { add, sub, mul, dot, cross, len, unit, plane, curved, facing, ringAbout, ringOnly, straight, type V, type Surface } from "./fit.ts";

export interface Mesh { vertices: ArrayLike<number>; triangles: ArrayLike<number> }
export interface Result { vertices: number[]; triangles: number[]; surfaces: { text: string; triangles: number }[]; moved: number; fitTol: number; /** triangles of a shape not recognised, left as they came */ left: number; /** for each triangle: the number of its curved surface, or FLAT, UNSURE (left as it came) or KEPT (turned off by the person) */ tags: number[]; /** how many curved surfaces were made finer */ curves: number; /** the faces of the part as recognised: each a connected piece of one surface, with the triangles of the mesh given that lie on it */ faces: { surface: Surface; triangles: number[] }[] }
const FLAT = -1, UNSURE = -2, KEPT = -3;

const SHARP = Math.cos((40 * Math.PI) / 180); // (two facets that meet at more than this are on different surfaces)
const ekey = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);

export function volume(m: Mesh): number {
  let s = 0;
  const p = (i: number): V => [m.vertices[3 * i]!, m.vertices[3 * i + 1]!, m.vertices[3 * i + 2]!];
  for (let t = 0; t < m.triangles.length; t += 3) s += dot(p(m.triangles[t]!), cross(p(m.triangles[t + 1]!), p(m.triangles[t + 2]!))) / 6;
  return s;
}

/** `off`: curved surfaces (their numbers in `tags`) the person wants left as they came. The numbers are the same from one run to the next on the same mesh. */
export function restore(mesh: Mesh, off: ReadonlySet<number> = new Set(), chord = 0.01): Result {
  const P: V[] = [];
  for (let i = 0; i < mesh.vertices.length; i += 3) P.push([mesh.vertices[i]!, mesh.vertices[i + 1]!, mesh.vertices[i + 2]!]);
  let T: [number, number, number][] = [];
  for (let i = 0; i < mesh.triangles.length; i += 3) T.push([mesh.triangles[i]!, mesh.triangles[i + 1]!, mesh.triangles[i + 2]!]);
  const lo = [0, 1, 2].map((k) => P.reduce((m, p) => Math.min(m, p[k]!), Infinity)), hi = [0, 1, 2].map((k) => P.reduce((m, p) => Math.max(m, p[k]!), -Infinity));
  const tol = Math.max(0.002, Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) * 1e-5); // (an STL's numbers are single precision; a looser fit loses the smallest rounds of a big part)
  const facets = T.map((t) => ({ n: unit(cross(sub(P[t[1]]!, P[t[0]]!), sub(P[t[2]]!, P[t[0]]!))), c: mul(add(add(P[t[0]]!, P[t[1]]!), P[t[2]]!), 1 / 3), at: t.map((v) => P[v]!) }));

  const byEdge = new Map<string, number[]>();
  T.forEach((t, i) => { for (let k = 0; k < 3; k++) { const e = ekey(t[k]!, t[(k + 1) % 3]!); (byEdge.get(e) ?? byEdge.set(e, []).get(e)!).push(i); } });
  const near: number[][] = T.map(() => []);
  for (const l of byEdge.values()) if (l.length === 2) { near[l[0]!]!.push(l[1]!); near[l[1]!]!.push(l[0]!); }

  // flat groups: connected triangles in one plane
  const group = new Array<number>(T.length).fill(-1), groups: number[][] = [];
  for (let i = 0; i < T.length; i++) {
    if (group[i] !== -1) continue;
    const g = [i]; group[i] = groups.length;
    for (let h = 0; h < g.length; h++) for (const j of near[g[h]!]!) if (group[j] === -1 && dot(facets[i]!.n, facets[j]!.n) > 0.999999 && Math.abs(dot(sub(facets[j]!.c, facets[i]!.c), facets[i]!.n)) < tol) { group[j] = groups.length; g.push(j); }
    groups.push(g);
  }
  const next: Set<number>[] = groups.map(() => new Set());
  T.forEach((_, i) => { for (const j of near[i]!) if (group[i] !== group[j] && dot(facets[i]!.n, facets[j]!.n) > SHARP) next[group[i]!]!.add(group[j]!); });

  const points = (gs: Iterable<number>): V[] => { const s = new Set<number>(); for (const g of gs) for (const t of groups[g]!) for (const v of T[t]!) s.add(v); return [...s].map((v) => P[v]!); };
  const fit = (gs: Set<number>, makers?: Parameters<typeof curved>[3]) => curved(points(gs), [...gs].flatMap((g) => groups[g]!.map((t) => facets[t]!)), tol, makers);

  // curved surfaces, the one that explains most triangles first. Three facets in a row at least: two always lie on some circle
  const owner = new Array<Surface | null>(groups.length).fill(null);
  type Found = { gs: Set<number>; s: Surface };
  const size = (gs: Set<number>) => [...gs].reduce((n, x) => n + groups[x]!.length, 0);
  // the facets next to it that lie on the surface and face along it (the corners are exact, so no new fit is needed to take one in)
  const grow = (from: Set<number>, s: Surface): Found => {
    const gs = new Set(from), queue = [...gs];
    for (let h = 0; h < queue.length; h++) for (const x of next[queue[h]!]!) {
      if (owner[x] || gs.has(x) || !points([x]).every((p) => s.dist(p) <= tol) || !groups[x]!.every((t) => facing(s, facets[t]!))) continue;
      gs.add(x); queue.push(x);
    }
    return { gs, s };
  };
  // the biggest surface that can be started from this facet: three facets in a row at least (two always lie on some circle), or for a ring-shaped round a patch two steps round it
  const from = (g: number): Found | null => {
    let best: Found | null = null;
    const taken = new Set<number>(); // (a neighbour already inside what was found from here need not start it again)
    const offer = (gs: Set<number>, s: Surface) => { const f = grow(gs, s); if (!best || size(f.gs) > size(best.gs)) best = f; for (const x of f.gs) taken.add(x); };
    const around = [...next[g]!].filter((x) => !owner[x]);
    for (let a = 0; a < around.length; a++) for (let b = a + 1; b < around.length; b++) {
      if (taken.has(around[a]!) && taken.has(around[b]!)) continue;
      const gs = new Set([around[a]!, g, around[b]!]), s = fit(gs, straight); // (a ring is looked for on the wider patch below: on three facets it is slow and seldom right)
      if (s) offer(gs, s);
    }
    // (a ring is cut into small pieces: a wide flat next to it, the end it runs into, is not part of it and spoils the fit)
    const patch = new Set([g, ...around.filter((x) => groups[x]!.length <= 4)]);
    for (const x of around) if (groups[x]!.length <= 4) for (const y of next[x]!) if (!owner[y] && groups[y]!.length <= 4) patch.add(y);
    if (patch.size >= 6 && (best as Found | null)?.s.type !== "torus") { const s = fit(patch, ringOnly); if (s) offer(patch, s); }
    return best;
  };
  // a small round running off a cylinder or cone shares its axis, so it is looked for the moment that is found, before its pieces are taken for scraps of something else
  const rim = (s: Surface): number[] => {
    if (s.type !== "cylinder" && s.type !== "cone") return [];
    const gs = new Set<number>(), queue: number[] = [];
    const take = (x: number) => { if (!owner[x] && !gs.has(x) && groups[x]!.length <= 4 && (s.type === "cone" || points([x]).every((p) => s.dist(p) <= 0.05 * s.r!))) { gs.add(x); queue.push(x); } };
    owner.forEach((o, g) => { if (o === s) next[g]!.forEach(take); });
    for (let h = 0; h < queue.length; h++) next[queue[h]!]!.forEach(take);
    const ring = gs.size < 3 ? null : ringAbout(points(gs), [...gs].flatMap((g) => groups[g]!.map((t) => facets[t]!)), tol, s.o, s.a!);
    if (!ring) return [];
    for (const g of gs) owner[g] = ring;
    return [...gs];
  };
  // first, a whole smooth stretch between sharp edges that is one surface is taken as it: a finely cut cone's thin slivers, a few at a time, pass for tilted cylinders, which then claim it piecemeal
  const seen = new Set<number>();
  for (let g = 0; g < groups.length; g++) {
    if (seen.has(g)) continue;
    const all = [g]; seen.add(g);
    for (let h = 0; h < all.length; h++) for (const x of next[all[h]!]!) if (!seen.has(x)) { seen.add(x); all.push(x); }
    const s = all.length >= 8 ? fit(new Set(all), straight) : null; // (fewer lie on some round whatever they are)
    if (s) for (const x of all) owner[x] = s;
  }
  // the one that explains most triangles first. What was found is kept; it is looked for again only when some of it has been taken by another, and then it can only be smaller
  // and again over what is left once the big ones have their facets: a small round beside them was not to be seen while they were in its patch
  // (after the first, only the pieces within two steps of a surface just found are asked again: the others have the patch they had)
  for (let again: Set<number> | null = null; again === null || again.size;) {
    const taken: number[] = [];
    const open: { seed: number; f: Found }[] = [], covered = new Set<number>();
    for (let g = 0; g < groups.length; g++) {
      if (owner[g] || covered.has(g) || (again && !again.has(g))) continue;
      const f = from(g);
      if (!f) continue;
      open.push({ seed: g, f });
      for (const x of f.gs) covered.add(x);
    }
    while (open.length) {
      open.sort((a, b) => size(a.f.gs) - size(b.f.gs));
      const top = open.pop()!;
      if (![...top.f.gs].some((x) => owner[x])) {
        // fitted again on all it has and grown again, until it takes no more: a surface found on a short arc is a little out further on
        let gs = top.f.gs, s = top.f.s;
        for (;;) {
          s = fit(gs, s.type === "torus" ? ringOnly : undefined) ?? s;
          const more = grow(gs, s).gs;
          if (more.size === gs.size || !fit(more, s.type === "torus" ? ringOnly : undefined)) break;
          gs = more;
        }
        for (const g of gs) { owner[g] = s; taken.push(g); }
        taken.push(...rim(s)); continue;
      }
      for (const g of top.f.gs) { if (owner[g]) continue; const f = from(g); if (f) { open.push({ seed: g, f }); break; } }
    }
    again = new Set(taken.flatMap((g) => [...next[g]!].flatMap((x) => [x, ...next[x]!])).filter((g) => !owner[g]));
  }
  // what lies on a surface as it ended up fitted, and runs off it, is of it too
  for (const s of new Set(owner)) {
    if (!s) continue;
    for (const g of grow(new Set(owner.flatMap((o, g) => (o === s ? [g] : []))), s).gs) owner[g] = s;
  }

  // a doubt: two curved surfaces that run into each other at a slant. A CAD part's blends are tangent and its corners sharp, so a slant says a surface was taken for another (a ring-shaped fillet read as a stack
  // of cones). The less simple of the two is not believed, both when they are of one kind, and its triangles stay as they came
  const rank = { plane: 0, cylinder: 1, cone: 2, sphere: 2, torus: 2 } as const;
  const doubted = new Set<Surface>(), explains = new Map<Surface, number>();
  owner.forEach((s, i) => { if (s) explains.set(s, (explains.get(s) ?? 0) + groups[i]!.length); });
  for (const [e, l] of byEdge) {
    if (l.length !== 2 || dot(facets[l[0]!]!.n, facets[l[1]!]!.n) <= SHARP) continue;
    const a = owner[group[l[0]!]!], b = owner[group[l[1]!]!];
    if (!a || !b || a === b) continue;
    const [i, j] = e.split(",").map(Number) as [number, number];
    if ([i, j].every((v) => Math.abs(dot(a.normal(P[v]!), b.normal(P[v]!))) > 0.995)) continue;
    const [m, n] = [explains.get(a)!, explains.get(b)!];
    // two holes that run into each other (axes that are not parallel, each with facets enough of its own) meet at a slant and are both real
    if (a.a && b.a && Math.abs(dot(a.a, b.a)) < 0.9 && Math.min(m, n) >= 12) continue;
    if (m > 4 * n) doubted.add(b);
    else if (n > 4 * m) doubted.add(a);
    else {
      if (rank[a.type] >= rank[b.type]) doubted.add(a);
      if (rank[b.type] >= rank[a.type]) doubted.add(b);
    }
  }
  const kept = new Set<number>(); // (triangles left as they came: none of their edges is split)
  owner.forEach((s, i) => { if (s && doubted.has(s)) { owner[i] = null; for (const t of groups[i]!) kept.add(t); } });
  const curvedNow = [...new Set(owner.filter((s): s is Surface => !!s && s.type !== "plane"))];
  const turnedOff = new Set<number>();
  owner.forEach((s, i) => { if (s && off.has(curvedNow.indexOf(s))) { owner[i] = null; for (const t of groups[i]!) turnedOff.add(t); } });
  const surface: Surface[] = new Array(T.length), loose = new Set<number>();
  groups.forEach((g, i) => { const s = owner[i] ?? plane(points([i])); for (const t of g) { surface[t] = s; if (!owner[i] && g.length <= 8 && !kept.has(t) && !turnedOff.has(t)) loose.add(t); } });
  // on a finely cut mesh a triangle of one round can lie in the very plane of the strip of the next, and the two made one flat that is on neither: the triangles of a small flat left over join the round they run off one at a time
  for (let more = true; more;) {
    more = false;
    for (const t of loose) {
      const s = near[t]!.map((j) => surface[j]!).find((s) => s.type !== "plane" && facets[t]!.at.every((p) => s.dist(p) <= tol) && facing(s, facets[t]!));
      if (s) { surface[t] = s; loose.delete(t); more = true; }
    }
  }
  const tag = T.map((_, i) => (turnedOff.has(i) ? KEPT : kept.has(i) ? UNSURE : surface[i]!.type === "plane" ? FLAT : curvedNow.indexOf(surface[i]!)));
  const faces: Result["faces"] = [];
  const placed = new Array<boolean>(T.length).fill(false);
  for (let i = 0; i < T.length; i++) {
    if (placed[i]) continue;
    const of = [i]; placed[i] = true;
    for (let h = 0; h < of.length; h++) for (const j of near[of[h]!]!) if (!placed[j] && surface[j] === surface[i]) { placed[j] = true; of.push(j); }
    faces.push({ surface: surface[i]!, triangles: of });
  }
  const counts = new Map<Surface, number>();
  for (const s of surface) counts.set(s, (counts.get(s) ?? 0) + 1);

  // no new point is put within a hair of another: a file read back joins such points, and the mesh is then torn there
  const HAIR = 2e-3, cells = new Map<string, V[]>();
  const cell = (p: V, d: V = [0, 0, 0]) => p.map((v, k) => Math.floor(v / HAIR) + d[k]!).join();
  const keep = (p: V) => { const k = cell(p); (cells.get(k) ?? cells.set(k, []).get(k)!).push(p); };
  const crowded = (q: V) => { for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (cells.get(cell(q, [x, y, z]))?.some((p) => len(sub(p, q)) < HAIR)) return true; return false; };
  P.forEach(keep);

  // cut finer: an edge whose middle is off its surfaces by more than `chord` is split there, and both its triangles with it, so the mesh stays closed
  let moved = 0;
  let S = surface, K = T.map((_, i) => kept.has(i) || turnedOff.has(i)), G = tag;
  const finer = new Set<Surface>();
  for (let pass = 0; pass < 12 && T.length < 400000; pass++) {
    const on = new Map<string, Set<Surface>>();
    T.forEach((t, i) => { for (let k = 0; k < 3; k++) { const e = ekey(t[k]!, t[(k + 1) % 3]!); (on.get(e) ?? on.set(e, new Set()).get(e)!).add(S[i]!); } });
    const held = new Set<string>();
    T.forEach((t, i) => { if (K[i]) for (let k = 0; k < 3; k++) held.add(ekey(t[k]!, t[(k + 1) % 3]!)); });
    const mid = new Map<string, number>();
    for (const [e, set] of on) {
      if (held.has(e)) continue;
      const [a, b] = e.split(",").map(Number) as [number, number];
      const m = mul(add(P[a]!, P[b]!), 0.5);
      let q = m;
      for (let k = 0; k < (set.size > 1 ? 40 : 1); k++) for (const s of set) q = s.project(q); // (on two surfaces at once: onto one, then the other, until it settles)
      const dist = len(sub(q, m)), long = len(sub(P[a]!, P[b]!));
      if (dist > chord && dist < long / 2 && !crowded(q)) { keep(q); mid.set(e, P.length); P.push(q); moved = Math.max(moved, dist); for (const s of set) if (s.type !== "plane") finer.add(s); }
    }
    if (!mid.size) break;
    const nt: typeof T = [], ns: Surface[] = [], nk: boolean[] = [], ng: number[] = [];
    T.forEach(([a, b, c], i) => {
      let v = [a, b, c], m = [mid.get(ekey(a, b)), mid.get(ekey(b, c)), mid.get(ekey(c, a))];
      const n = m.filter((x) => x !== undefined).length;
      const put = (...t: number[]) => { nt.push(t as [number, number, number]); ns.push(S[i]!); nk.push(K[i]!); ng.push(G[i]!); };
      if (n === 0) return put(a, b, c);
      // turned round so that the split edges come first
      while ((n === 1 && m[0] === undefined) || (n === 2 && m[2] !== undefined)) { v = [v[1]!, v[2]!, v[0]!]; m = [m[1], m[2], m[0]]; }
      const [p, q, r] = v as [number, number, number], [x, y, z] = m;
      if (n === 1) { put(p, x!, r); put(x!, q, r); }
      else if (n === 2) { put(x!, q, y!); put(p, x!, y!); put(p, y!, r); }
      else { put(p, x!, z!); put(x!, q, y!); put(z!, y!, r); put(x!, y!, z!); }
    });
    T = nt; S = ns; K = nk; G = ng;
  }
  return { faces, left: kept.size, tags: G, curves: finer.size, vertices: P.flat(), triangles: T.flat(), surfaces: [...counts].map(([s, n]) => ({ text: s.text, triangles: n })), moved, fitTol: tol };
}
