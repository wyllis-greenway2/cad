/**
 * A face a step was made on that an earlier step has since cut in pieces (`dec_split_face_both_pieces`, `in_3347`). The kernel writes on each face name of a piece which step divided which face (`split`:
 * `[the name of the face that was divided, the op that divided it]`, handed down to the pieces of a piece), and a step says which ops had already divided its face when it was picked (`cuts`). Pure, so the
 * kernel and the page read the record the same way.
 */
import { flatten, inside } from "./faceoutline.mjs";

/** What is said of a sketch a step is made from when `unsure` (below): it goes with the piece that has the face's name, which may not be the one it was drawn on. */
export const UNSURE_SKETCH = "a cut added earlier in the history divided this face again: check which piece the sketch is on";

/** What is said of a step or a sketch saved with the name a pocket's floor had when it took its kept cutter's face name (`turnedBack`). */
export const TURNED_BACK = "this face was saved under an older name: check it is the one you meant";

/**
 * A step or a sketch made while the floor of a pocket went by the name of its kept cutter's end face (before `in_3487`): the name is now on the cutter's own face, which looks the other way from the face the step was
 * made on (`n`), and the floor is `<step>:back:<name>`. That face's name, or null when the name still faces the step's way or there is not exactly one such face. The face must be on the body the step says (`of`),
 * or in the plane the step saw it (through `at`): a step really made on the cutter's face is not moved to a floor elsewhere. To be said as not sure (`TURNED_BACK`).
 */
export function turnedBack(names, name, n, at, of) {
  const all = names ?? [];
  const own = all.find((m) => m.name === name) ?? all.find((m) => m.also?.includes(name));
  if (!own || own.kind || !n || along(own.n, n) > -1 + 1e-6 || (of !== undefined && own.body === of)) return null;
  const seen = (m) => (of !== undefined ? m.body === of : !!at && Math.abs(along(n, [m.c[0] - at[0], m.c[1] - at[1], m.c[2] - at[2]])) <= 1e-4);
  const ends = [name, own.name].map((x) => `:back:${x.replaceAll("|", "+")}`);
  const back = all.filter((m) => !m.kind && along(m.n, n) > 1 - 1e-6 && seen(m) && [m.name, ...(m.also ?? [])].some((x) => ends.some((e) => x.endsWith(e))));
  return back.length === 1 ? back[0].name : null;
}

/** The op of an entry of `cuts`: itself, or for a face the op made in pieces (`<op>/<count>`, `nameFaces`) the op. */
export const stepOfCut = (cut) => cut.split("/")[0];

/** Whether `cut` marks a face made in pieces that was known, in `cuts`, with another number of them. */
export const isRecount = (cut, cuts) => cut.includes("/") && cuts.some((c) => c !== cut && stepOfCut(c) === stepOfCut(cut));

/**
 * The faces a step on the face `name` acts on. `names`: the face names of the body; `cuts`: the ops that had divided the face when it was picked; `order`: op id -> its place in the graph. The face the body has
 * by that name, and every piece an op not in `cuts` has divided from it since. `unsure`: such an op runs before one of `cuts` (a cut put earlier in the history of an already divided face), so which picked
 * piece it divided cannot be told: only the named face is given. The same when the named face itself was divided by such an op: its name may now be on another part of the face than the one picked.
 * `kin`: the named face and every face of its kind and facing that was cut from the same face, picked or not. When `unsure`, the caller looks among these for the one the step was made on, by where it was
 * (a stored point, a stored extent, the drawn figure), and never takes the name's word for it.
 */
export function piecesOf(names, name, cuts, order) {
  const all = names ?? [];
  const own = all.find((m) => m.name === name) ?? all.find((m) => m.also?.includes(name));
  const picked = new Set(cuts);
  const at = (op) => order?.get(stepOfCut(op));
  // (a face made in pieces, `<op>/<count>`: known with another count, which piece was picked cannot be told)
  const recount = (op) => isRecount(op, cuts);
  const last = Math.max(-1, ...cuts.map((c) => at(c) ?? -1));
  const heads = new Set([name, ...(own ? [own.name] : [])]);
  let unsure = (own?.split ?? []).some(([, op]) => !picked.has(op) && ((at(op) ?? Infinity) < last || recount(op)));
  const more = all.filter((m) => {
    if (m === own || m.kind === "surf" || (own && (m.kind ?? "plane") !== (own.kind ?? "plane"))) return false;
    const by = (m.split ?? []).filter(([face, op]) => heads.has(face) && !picked.has(op));
    if (by.some(([, op]) => (at(op) ?? Infinity) < last || recount(op))) unsure = true;
    return by.length > 0;
  });
  const faces = own ? [own, ...(unsure ? [] : more)] : more;
  const roots = new Set([...heads, ...(own?.split ?? []).map(([face]) => face)]);
  const kin = all.filter((m) => {
    if (m === own) return true;
    if (m.kind === "surf") return false;
    if (own && ((m.kind ?? "plane") !== (own.kind ?? "plane") || (!own.kind && along(m.n, own.n) < 1 - 1e-6))) return false;
    return (m.split ?? []).some(([face]) => roots.has(face));
  });
  return { faces, unsure, kin };
}

/**
 * Where the round wall `name` stands among the pieces cuts have made of its surface (the same axis and radius, on the same body), counted along the axis: `{ list, at }`. The longer piece takes the wall's
 * own name (`nameFaces`), so a groove moved to make the other piece longer moves the name; the place along the axis stays. Null when it cannot be counted: not a round wall, or two pieces at one height.
 */
export function wallPlace(names, name) {
  const all = names ?? [];
  const own = all.find((m) => m.name === name) ?? all.find((m) => m.also?.includes(name));
  if (own?.kind !== "cyl" || !own.o || !own.split?.length) return null;
  const sign = (own.n.find((v) => Math.abs(v) > 1e-6) ?? 1) < 0 ? -1 : 1, a = own.n.map((v) => (sign * v) / Math.hypot(...own.n));
  const off = (p) => { const d = [p[0] - own.o[0], p[1] - own.o[1], p[2] - own.o[2]], t = along(d, a); return Math.hypot(d[0] - a[0] * t, d[1] - a[1] * t, d[2] - a[2] * t); };
  const list = all.filter((m) => m.kind === "cyl" && m.split?.length && m.body === own.body && Math.abs(m.r - own.r) < 1e-6 && Math.abs(Math.abs(along(m.n, a)) - 1) < 1e-6 && off(m.o) < 1e-6).sort((x, y) => along(a, x.c) - along(a, y.c));
  if (list.some((m, i) => i && along(a, m.c) - along(a, list[i - 1].c) < 1e-3)) return null;
  return { list, at: list.indexOf(own) };
}

const along = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** mm a point must lie inside a face's box to be over it, and a box side shorter than twice this is the flat side of the box. */
const OVER = 1e-3;
/** Whether `p`, carried onto the plane of the flat face `m`, lies on the face, told by its `sides` where they are known, else by its box: inside and not on the rim, or with `rim`, on the rim too. */
function holds(m, sides, p, rim = false) {
  if (sides) return inside(sides, flatten(m.n, p), rim);
  const h = along(m.n, m.c) - along(m.n, p);
  return [0, 1, 2].every((k) => {
    const q = p[k] + m.n[k] * h, t = !rim && m.hi[k] - m.lo[k] > 2 * OVER ? OVER : -OVER;
    return q >= m.lo[k] + t && q <= m.hi[k] - t;
  });
}

/**
 * Which piece a sketch drawn on a face goes with, told by where the figure was drawn (`dec_split_face_both_pieces`): a sketch needs one plane, and the name may have gone to a piece the figure is nowhere near.
 * `got`: what `piecesOf` said; `n`: the way the sketch's face looks; `points`: points of everything drawn on the sketch's plane, in the model (one answer for the plane: its figures and holes move together);
 * `level`: how near two heights must be to be one plane. Looked among the pieces the face is known to be in (`faces`), or, when not sure, all that were cut from the same face (`kin`). A figure with no point
 * inside any piece (drawn exactly to a piece's rim) is over the piece that holds all of it. Null: the pieces are read as before (nothing has divided the face since, the pieces are level and nothing is in
 * doubt, or there is nothing to tell by). `{ follow }`: that piece, to be said as not sure. `{ apart }`: the figure is over pieces at different heights. `{ stay }`: not sure, and the figure is over none of
 * them, so it stays as drawn. `sidesIn`: given for a sketch that kept its face's outline: the sides of a piece as it is now (`faceoutline.mjs`), so an L-shaped or tilted piece is judged by its own shape.
 */
export function pieceUnder(got, n, points, level, sidesIn) {
  if (!got.unsure && got.faces.length < 2) return null;
  const same = (a, b) => Math.abs(along(a.n, a.c) - along(b.n, b.c)) <= level;
  if (!got.unsure && got.faces.every((q) => same(q, got.faces[0]))) return null; // (level: one plane, as ever)
  const family = (got.unsure ? got.kin : got.faces).filter((m) => !m.kind && m.lo && m.hi && along(m.n, n) > 1 - 1e-6);
  if (!family.length || !points.length) return null;
  const sides = new Map(family.map((m) => [m, sidesIn?.(m) ?? null]));
  const over = (of) => {
    const some = family.filter((m) => points.some((p) => holds(m, of(m), p)));
    return some.length ? some : family.filter((m) => points.every((p) => holds(m, of(m), p, true)));
  };
  let under = over((m) => sides.get(m));
  if (!under.length && sidesIn) under = over(() => null); // (a figure in a hole of a piece is on no piece's own shape: by the boxes, as without an outline)
  if (!under.length) return got.unsure ? { stay: true } : null;
  return under.every((q) => same(q, under[0])) ? { follow: under[0] } : { apart: true };
}
