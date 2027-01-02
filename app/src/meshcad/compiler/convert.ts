// Mesh to CAD (`dec_mesh_to_cad`): the chooser. The mesh is made ready once, every builder is asked for its recipe (a turned part, a pulled one, exact surfaces, a smooth skin), each recipe is made
// perfect, made triangles again and measured against the mesh as it was given, and the plans are put in order: the simplest kind of part that explains the mesh comes first, the mesh itself
// (level 4) is always among them. No builder is trusted: one that throws counts as one that found nothing, and what a builder hands over is judged here by the same rule for all.
import type { Answer, Fit, Knobs, Level, Mesh, Plan, Recipe, Snap } from "./types.ts";
import { isRing } from "./types.ts";
import { prepared, nearestOn, samples, type Prepared } from "./prepare.ts";
import { resolved, edgeOf, SCAN, type Hint } from "./knobs.ts";
import { tessellate, covered } from "./tessellate.ts";
import { piecesOf } from "./pieces.ts";
import { turnedOf } from "./revolve.ts";
import { prismFit } from "./prism.ts";
import { loftFound } from "./loft.ts";
import { surfacesOf } from "./surfaces.ts";
import { perfect } from "./perfect.ts";

/** A plan may stand this many times `within` off the mesh at its p95 (a scan's lumps are not noise about the true part but a slow wave of it: the true part itself stands 1.9 times off there). */
const P95 = 2.5;
/** The least share of the mesh's area within twice `within` of an acceptable plan. */
const SHARE = 0.9;
/** The most of the mesh (and of the plan) that may lie far off the other: more is a piece left out altogether (a mug's handle is a twenty-fifth of the mug). */
const LEFT = 0.005;
/** A plan that leaves this share of the mesh far off (as `LEFT` has it) is not shown at all. */
const ABSURD = 0.5;
/** Points the mesh and a plan are each measured with. */
const POINTS = 4000;
/** Between two kinds of the same level: the later has to stand this many times nearer to go first (a turned part before a pulled one before loose exact faces: the nearer to how it would be drawn). */
const RANK: Record<Recipe["kind"], number> = { revolve: 1, prism: 2, surfaces: 4, loft: 1 };
/** Under this share of flat faces (`flatShare` at 0.01 radians, on a clean mesh) a part a skin explains is not read as loose exact faces. Measured: pebbles, rocks, figures, a bar of soap 0 to
 * 0.08; parts with flats 0.16 (a mug) and up. */
const FLAT = 0.15;
/** The exact surfaces Repair mesh's builder makes a solid of today (`surfaces.ts`'s report: a ball and a bent pipe are read right and then not sewn). A `surfaces` recipe with another kind in it is
 * listed, but after the plans that can be built. */
const SEWN = new Set(["plane", "cylinder", "cone"]);

/** What measuring a plan against the mesh gives: `fit` as `prepare.ts` `fitOf` gives it (the same points), the share of the mesh within twice the distance, and the shares of the mesh and of the
 * plan that lie far from the other. */
interface Judged { fit: Fit; twice: number; left: number; unseen: number }
/** One builder's recipe on its way to a plan. */
interface Tried { plan: Plan; judged: Judged; ok: boolean }

const NONE: Judged = { fit: { mean: Infinity, p95: Infinity, worst: Infinity, share: 0 }, twice: 0, left: 1, unseen: 1 };

/** The recipe against the mesh, both ways (see `Judged`). `within`: the distance allowed; `far`: the distance beyond which a point belongs to nothing of the other. */
function judge(m: Prepared, recipe: Recipe, within: number, far: number): Judged {
  let model: Prepared, hidden: ReturnType<typeof covered>;
  // (no coarser than a quarter of `within`, and no finer than 0.02 mm unless the part is under 40 mm: a hole of 0.03 mm in a part of half a millimetre was measured as a square)
  try { const chord = Math.min(0.2, Math.max(Math.min(0.02, 5e-4 * m.size), within / 4)); model = prepared(tessellate(recipe, chord, true)); hidden = covered(recipe, chord); } catch { return NONE; }
  if (model.nt < 4 || !(model.area > 0)) return NONE;
  const a = samples(m, POINTS, 1).points, b = samples(model, POINTS, 2).points, toModel = nearestOn(model), toMesh = nearestOn(m), na = a.length / 3, nb = b.length / 3, d = new Float64Array(na + nb);
  if (!na || !nb) return NONE;
  let k = 0, sum = 0, inside = 0, twice = 0, left = 0, unseen = 0;
  for (let i = 0; i < a.length; i += 3) { const x = toModel(a[i]!, a[i + 1]!, a[i + 2]!).d; if (x <= within) inside++; if (x <= 2 * within) twice++; if (x > far) left++; sum += x; d[k++] = x; }
  for (let i = 0; i < b.length; i += 3) { const x = toMesh(b[i]!, b[i + 1]!, b[i + 2]!).d; if (x > within && hidden([b[i]!, b[i + 1]!, b[i + 2]!])) continue; if (x > far) unseen++; sum += x; d[k++] = x; }
  if (!Number.isFinite(sum)) return NONE;
  const used = d.subarray(0, k).sort();
  return { fit: { mean: sum / k, p95: used[Math.min(k - 1, Math.floor(0.95 * k))]!, worst: used[k - 1]!, share: inside / na }, twice: twice / na, left: left / na, unseen: unseen / nb };
}

/** The level a recipe is of: exact shapes (1) unless an outline has a free curve in it (2); a skin is 3. */
export function levelOf(r: Recipe): Level {
  if (r.kind === "loft") return 3;
  if (r.kind === "surfaces") return 1;
  const loops = r.kind === "revolve" ? [r.profile] : r.slabs.flatMap((s) => s.regions.flatMap((g) => [g.outer, ...g.holes]));
  for (const c of r.cuts ?? []) for (const g of c.regions) loops.push(g.outer, ...g.holes);
  return loops.some((o) => !isRing(o) && o.sides.some((s) => s.kind === "curve")) ? 2 : 1;
}

/** The mesh when every number of it can be worked with (triangles that name corners there are, and every corner a triangle names a number), else null. A corner no triangle names may be
 * anything: where one is no number, the mesh is handed on without the corners nobody names. */
function sound(mesh: Mesh): Mesh | null {
  const V = mesh?.vertices, T = mesh?.triangles;
  if (!V || !T || T.length < 12 || V.length < 12) return null;
  const nv = Math.floor(V.length / 3), named = new Uint8Array(nv);
  for (let i = 0; i < T.length; i++) { const v = T[i]!; if (!(v >= 0 && v < nv) || v !== Math.floor(v)) return null; named[v] = 1; }
  let stray = false;
  for (let v = 0; v < nv; v++) {
    if (Number.isFinite(V[3 * v]) && Number.isFinite(V[3 * v + 1]) && Number.isFinite(V[3 * v + 2])) continue;
    if (named[v]) return null;
    stray = true;
  }
  if (!stray) return mesh;
  const to = new Int32Array(nv).fill(-1), vertices: number[] = [], triangles: number[] = [];
  for (let i = 0; i < T.length; i++) {
    const v = T[i]!;
    if (to[v]! < 0) { to[v] = vertices.length / 3; vertices.push(V[3 * v]!, V[3 * v + 1]!, V[3 * v + 2]!); }
    triangles.push(to[v]!);
  }
  return vertices.length >= 12 ? { vertices, triangles } : null;
}

/** The share of the mesh's area that lies in flat faces: the twelve directions most of the surface faces (each with what faces within `spread` radians of it), over points spread evenly.
 * For a clean mesh only: roughness turns the triangles of a flat face every way. A block is all of it, a pebble next to none. */
export function flatShare(m: Prepared, spread: number): number {
  const tri = samples(m, 2000, 7).tri, n = tri.length, left = new Uint8Array(n).fill(1), least = Math.cos(spread), tn = m.tn;
  let got = 0;
  for (let round = 0; round < 12; round++) {
    let best = -1, most = 0;
    for (let i = round % 8; i < n; i += 8) { // (an eighth of the points stand for the directions to try)
      if (!left[i]) continue;
      const a = 3 * tri[i]!, x = tn[a]!, y = tn[a + 1]!, z = tn[a + 2]!;
      let c = 0;
      for (let j = 0; j < n; j++) if (left[j]) { const b = 3 * tri[j]!; if (x * tn[b]! + y * tn[b + 1]! + z * tn[b + 2]! >= least) c++; }
      if (c > most) { most = c; best = i; }
    }
    if (best < 0 || most < 0.01 * n) break;
    const a = 3 * tri[best]!, x = tn[a]!, y = tn[a + 1]!, z = tn[a + 2]!;
    for (let j = 0; j < n; j++) if (left[j]) { const b = 3 * tri[j]!; if (x * tn[b]! + y * tn[b + 1]! + z * tn[b + 2]! >= least) { left[j] = 0; got++; } }
  }
  return n ? got / n : 0;
}

/** The largest piece of a mesh of several (by area), as a mesh of its own. */
function largest(m: Prepared): Prepared {
  const area = new Float64Array(m.comps);
  for (let t = 0; t < m.nt; t++) area[m.comp[t]!]! += m.ta[t]!;
  let best = 0;
  for (let c = 1; c < m.comps; c++) if (area[c]! > area[best]!) best = c;
  const T: number[] = [];
  for (let t = 0; t < m.nt; t++) if (m.comp[t] === best) T.push(m.T[3 * t]!, m.T[3 * t + 1]!, m.T[3 * t + 2]!);
  return prepared({ vertices: m.P, triangles: T });
}

/** The ways the mesh can be built again as CAD, the best first, and what was measured on it.
 * - `hint.scan`: the mesh comes from the video scanner, whose skin is smooth and still stands a millimetre and more from the part. Where the person left `within` to the mesh, plans are then
 *   judged with `SCAN.within` of a triangle's side (about a millimetre) in place of what the roughness gives (a tenth of one), so that a turned or pulled part can be the answer at all; the
 *   builders are still asked as the mesh alone says (the pulled one a second time with the wider knobs when that gave nothing acceptable), and snaps get a third of that room (`SCAN.snap`):
 *   what is offered hugs the skin as closely as without the hint. Measured on twelve such scans: a recipe first on 8 (shaft and bottle turned, plate and nut pulled, four skins) for 4 (all
 *   skins) without it, each within a twentieth of the scan's own distance from the true part. With `within` set by the person the hint changes nothing.
 * - The knobs handed back are the ones used (`knobs.ts` `resolved`). Where the person left `within` to the mesh and the mesh is rough all over (a scan, a grainy export), `within` is at least three
 *   times its roughness, whatever its size: the distance plans are judged with and snaps may move the part by. (The builders get the knobs as `resolved` gives them: each widens its own.)
 * - A mesh of several pieces: the largest (by area) is converted and measured alone, and every plan says `many-pieces`.
 * - A plan is acceptable when 0.9 of the mesh's area lies within twice `within` of it, its p95 (both ways) is at most 2.5 `within`, and no more than a two-hundredth of the mesh (a hundredth of
 *   the plan) lies further from the other than max(6 `within`, a fiftieth of the size): something left out or made up. (For an open mesh what the plan adds is not held against it: it says
 *   `inside-guessed`.) Loose exact faces with a ball or a ring among them are not acceptable as long as Repair mesh's builder does not sew those (`SEWN`).
 * - The order: the acceptable plans by level, then the mesh as it is (level 4), then the plans that are not acceptable (still to be picked; those that leave half of the mesh far off are left
 *   out). So the level 4 plan is last only when every other plan is acceptable. Within a level a turned part comes before a pulled one before loose exact faces unless the later stands twice
 *   nearer. A plan of a lower level that stands more than three times further off than an acceptable one of a higher level (and further than 1.5 `within` on the mean) is not acceptable.
 * - `knobs.level` 1 to 4: the best plan of that level comes first, when there is one.
 * - Notes: `open-mesh`, `many-pieces`, `partly-free` (level 2), `ends-flat` (a skin whose flat end leaves more than `within` of the part off), `thin-part` (a rough mesh whose walls are under
 *   four triangle sides thick), `inside-guessed` (an open mesh, and the plan has surface where the mesh has none). `reduced` is the caller's: nothing is cut down here.
 * - A mesh that cannot be worked with (under 4 triangles, a corner of a triangle that is no number, a triangle naming a corner that is not there, no size): the level 4 plan alone. */
export function convert(mesh: Mesh, knobs: Knobs, hint?: Hint): Answer {
  const asIs = (notes: string[]): Plan => ({ level: 4, recipe: null, fit: { mean: 0, p95: 0, worst: 0, share: 1 }, snaps: [], notes });
  const bare = (): Answer => ({ size: 0, noise: 0, knobs: resolved({ nt: 0, area: 0, size: 0, noise: 0 } as Prepared, knobs, hint), plans: [asIs([])] });
  const given = sound(mesh);
  if (!given) return bare();
  let whole: Prepared;
  try { whole = prepared(given); } catch { return bare(); }
  if (whole.nt < 4 || !(whole.size > 0) || !(whole.area > 0)) return { ...bare(), size: Number.isFinite(whole.size) ? whole.size : 0 };
  let m = whole;
  if (whole.comps > 1) { try { const one = largest(whole); if (one.nt >= 4 && one.size > 0) m = one; } catch { m = whole; } }

  // ---- the knobs, and the distance everything is judged with
  // (`k`: as the mesh alone says, what every builder is asked with first. `loose`: with what the caller knows of where the mesh comes from; the same as `k` unless a scan was hinted and the
  // person left `within` alone)
  const set = Number.isFinite(knobs.within) && knobs.within >= 0; // (the person gave `within`: as `resolved` reads it)
  const k = resolved(m, knobs), edge = edgeOf(m), hinted = hint?.scan === true && !set, loose = hinted ? resolved(m, knobs, hint) : k;
  // (rough all over: `resolved` counts roughness only when it is large beside the part; a scan of a part of 100 mm is as rough as one of 40. A coarse clean export with small rounds also reads
  // rough at its few corners, so the mesh has to be fine as well)
  const rough = m.noise > 1e-4 * m.size && (m.noise > 0.002 * m.size || (m.nt >= 2000 && edge < 0.03 * m.size));
  const close = set ? k.within : Math.max(k.within, rough ? 3 * m.noise : 0), within = Math.max(close, loose.within), far = Math.max(6 * within, 0.02 * m.size);
  const used: Knobs = { ...loose, within };
  const common = [...(m.open > 0 ? ["open-mesh"] : []), ...(whole.comps > 1 ? ["many-pieces"] : [])];
  // (a wall a scan cannot show: under four of its triangles' sides thick; the thickness of a plate or a shell is twice what it holds over its area)
  const thick = m.volume > 0 ? (2 * m.volume) / m.area : Infinity, thin = rough && thick < 4 * edge && m.noise > 0.015 * thick;

  const acceptable = (j: Judged): boolean => j.fit.p95 <= P95 * within && j.twice >= SHARE && j.left <= LEFT && (m.open > 0 || j.unseen <= 2 * LEFT);
  /** A builder's recipe made perfect and measured. On a rough mesh, when the person left `within` alone, the snaps are tried a second time with more room (the p95 of the recipe as it came: lumps
   * move a whole face), and that is kept when the part then stands hardly further from the mesh (a twelfth on the mean; beside the first pass and the recipe as it came, or beside the first pass
   * alone when more of its snaps hold): round sizes and square corners that cost nothing are the true ones. */
  const tried = (raw: Recipe, notes: string[], by: Knobs): Tried | null => {
    const made = (room: number): { recipe: Recipe; snaps: Snap[]; judged: Judged } | null => {
      try { const p = perfect(raw, m, { ...by, within: room }), j = judge(m, p.recipe, within, far); return j === NONE ? null : { recipe: p.recipe, snaps: p.snaps, judged: j }; } catch { return null; }
    };
    const first = raw.kind === "surfaces" ? null : made(by.within), roomy = !!first && rough && !set && raw.kind !== "loft" && by !== slack;
    // (the recipe as it came is measured only where that is asked about: each measuring is a tenth of a second or two)
    const from = !first || roomy || raw.kind === "loft" ? judge(m, raw, within, far) : null;
    let recipe = raw, snaps: Snap[] = [], judged = from ?? NONE;
    // (a skin is moved by its snaps point by point: they are kept only when it then stands no further from the mesh)
    if (first && (!from || raw.kind !== "loft" || first.judged.fit.mean <= 1.05 * from.fit.mean + 1e-3 * within)) ({ recipe, snaps, judged } = first);
    if (first && from && roomy && from.fit.p95 > 1.3 * by.within) {
      const wide = made(from.fit.p95);
      // (the recipe as it came hugs the lumps, the more closely the better its builder: standing nearer than the snapped part it says nothing against the snaps. So beside the first pass alone
      // the roomy one is also kept when more of what it looked at holds: a larger share of its snaps on. Measured on three throws of the scans, 31 parts each: the sum of the means to the true
      // part fell by 0.21, rose by 0.01 and fell by 0.12 mm; the turned parts alone are a draw, the pulled ones gain)
      const held = (s: Snap[]): number => s.filter((x) => x.on).length / Math.max(1, s.filter((x) => x.off !== "person").length);
      if (wide && (wide.judged.fit.mean <= 1.12 * Math.min(first.judged.fit.mean, from.fit.mean) + 1e-9 || (wide.judged.fit.mean <= 1.12 * first.judged.fit.mean + 1e-9 && held(wide.snaps) > held(first.snaps) + 1e-9)))
        ({ recipe, snaps, judged } = wide);
    }
    if (judged === NONE) return null;
    const level = levelOf(recipe);
    const plan: Plan = { level, recipe, fit: judged.fit, snaps, notes: [...common, ...notes, ...(level === 2 ? ["partly-free"] : []), ...(thin ? ["thin-part"] : []), ...(m.open > 0 && judged.unseen > 4 * LEFT ? ["inside-guessed"] : [])] };
    return { plan, judged, ok: acceptable(judged) && !(recipe.kind === "surfaces" && recipe.shapes.some((s) => !SEWN.has(s.type))) };
  };
  // (the knobs snaps are made with. Their room is the distance the mesh alone gives; for a hinted scan at least `SCAN.snap` of a triangle's side, never all of `within`: the scanner's
  // swelling is no noise about the true part, and a snap that moves the skin's size by a millimetre is a bet)
  const room = hinted ? Math.max(close, SCAN.snap * edge) : close, tight: Knobs = { ...k, within: room }, slack: Knobs = { ...loose, within: room };
  const all: Tried[] = [];
  /** One builder asked; whether it made anything of the mesh. */
  const ask = (build: (k: Knobs) => { recipe: Recipe; notes?: string[] } | null, by: Knobs = tight): Tried | boolean => {
    let got: { recipe: Recipe; notes?: string[] } | null = null;
    try { got = build(by === slack ? loose : k); } catch { got = null; }
    if (!got) return false;
    let t: Tried | null = null;
    try { t = tried(got.recipe, got.notes ?? [], by); } catch { t = null; }
    return t && t.judged.left < ABSURD ? t : true;
  };
  const put = (t: Tried | boolean): boolean => { if (t !== true && t !== false) all.push(t); return t !== false; };
  /** The pulled builder asked. Where a scan was hinted it is asked up to twice: as the mesh alone says first (a recipe that hugs the skin is as near to the part as the skin is), and when that
   * gives nothing acceptable, with the room a scan is given (it refuses a swollen plate at less). Of the two the acceptable one is kept, else the nearer. The turned builder is asked once, as
   * the mesh alone says: with more room it draws fewer and longer sides and stands three times further from the skin (a scanned shaft: 0.18 mm on the mean, then 0.64), and what it refuses
   * it refuses at any room. */
  const twice = (build: (k: Knobs) => { recipe: Recipe; notes?: string[] } | null): boolean => {
    const a = ask(build);
    if (!hinted || (a !== true && a !== false && a.ok)) return put(a);
    const b = ask(build, slack), ta = a === true || a === false ? null : a, tb = b === true || b === false ? null : b;
    put(tb && (tb.ok || !ta || tb.judged.fit.mean < ta.judged.fit.mean) ? tb : ta ?? false);
    return a !== false || b !== false;
  };

  // ---- the builders. Reading the mesh as loose exact faces is what takes longest (up to seconds where the mesh is made of such faces; about one second to find that a scanned skin is not:
  // `primitives.ts` `FEW`), so it is asked only where it can be the answer. Not when
  // a turned or pulled part was found that is acceptable (were its outline lines and arcs, so would the faces be; were it partly free, the faces are no exact ones). And not when a skin is
  // acceptable and nothing speaks for exact faces: on a clean mesh, hardly any of the surface flat (a pebble); on a rough one or a hinted scan, where flat cannot be told from gently curved, neither a turned nor
  // a pulled part made out at all. What this gives up: a rough scan of a part of exact faces that is neither turned nor pulled and is one closed line in every cut (a wedge with a slanted top,
  // a pyramid) comes as a skin; the person asking for level 1 has the faces read always.
  const turned = put(ask((q) => { const t = turnedOf(m, q); return t && { recipe: t.recipe }; }));
  const pulled = twice((q) => { const p = prismFit(m, q); return p && { recipe: p.recipe }; });
  const drawn = all.some((t) => t.ok);
  put(ask((q) => { const l = loftFound(m, q); return l.recipe && { recipe: l.recipe, notes: Math.max(l.left[0], l.left[1]) > within ? ["ends-flat"] : [] }; }));
  const skinned = all.some((t) => t.ok && t.plan.level === 3);
  if (knobs.level === 1 || (!drawn && !(skinned && (rough || hinted ? !turned && !pulled : flatShare(m, 0.01) < FLAT)))) put(ask((q) => { const r = surfacesOf(m, q); return r && { recipe: r }; }));

  // ---- no one builder explains it: taken apart (`pieces.ts`), and kept as it is made, each piece read by itself
  if (!all.some((t) => t.ok && t.plan.level < 3)) {
    try {
      for (const recipe of piecesOf(m, k)) {
        const j = judge(m, recipe, within, far);
        if (j !== NONE) all.push({ plan: { level: levelOf(recipe), recipe, fit: j.fit, snaps: [], notes: [...common] }, judged: j, ok: acceptable(j) });
      }
    } catch { /* (no pieces made out) */ }
  }

  // ---- the order
  // (a simpler plan that stands far further off than a freer one that is acceptable explains the mesh worse by a wide margin: it is not the answer)
  for (const a of all) if (a.ok && all.some((b) => b.ok && b.plan.level > a.plan.level && a.judged.fit.mean > 3 * Math.max(b.judged.fit.mean, 0.5 * within))) a.ok = false;
  const score = (t: Tried): number => (t.judged.fit.mean + 0.1 * within) * RANK[t.plan.recipe!.kind];
  const order = (a: Tried, b: Tried): number => a.plan.level - b.plan.level || score(a) - score(b);
  const good = all.filter((t) => t.ok).sort(order), rest = all.filter((t) => !t.ok).sort(order);
  const plans = [...good.map((t) => t.plan), asIs(common), ...rest.map((t) => t.plan)];
  if (knobs.level !== 0) { const i = plans.findIndex((p) => p.level === knobs.level); if (i > 0) plans.unshift(...plans.splice(i, 1)); }
  return { size: m.size, noise: m.noise, knobs: used, plans };
}
