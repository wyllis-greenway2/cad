/**
 * A face a step was made on that an earlier step has since cut in pieces (`dec_split_face_both_pieces`, `in_3347`). The kernel writes on each face name of a piece which step divided which face (`split`:
 * `[the name of the face that was divided, the op that divided it]`, handed down to the pieces of a piece), and a step says which ops had already divided its face when it was picked (`cuts`). Pure, so the
 * kernel and the page read the record the same way.
 */
import { flatten, inside } from "./faceoutline.mjs";
import { bounds, handSaid, handsOf, sameHand, sameSide, samePiece, stepOfCut, unranked } from "../../shared/pieceside.mjs";

/** What is said of a sketch a step is made from when `unsure` (below): it goes with the piece that has the face's name, which may not be the one it was drawn on. */
export const UNSURE_SKETCH = "a cut added earlier in the history divided this face again: check which piece the sketch is on";

/** What is said of a sketch a step is made from when the cut was changed and what bounds the pieces cannot say for sure which one it was drawn on. */
export const MOVED_SKETCH = "the cut has changed: check which piece the sketch is on";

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

export { stepOfCut, sameSide };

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

/** The face a name's face was first cut from. */
const rootOf = (m) => m.split?.[0]?.[0] ?? m.name;

const BESIDES = new WeakMap(); // (one answer's names are asked about by every reference to a piece: its edges are gone through once)
/** For each face name, the faces that have an edge with it, each by the face it was first cut from: what bounds a piece, which stays when the cut that made the piece is moved or resized. */
function besides(names, edges) {
  const had = BESIDES.get(names);
  if (had?.edges === edges) return had.of;
  const byName = new Map(names.map((m) => [m.name, m]));
  const out = new Map();
  const add = (name, other) => { if (!out.has(name)) out.set(name, new Set()); out.get(name).add(byName.has(other) ? rootOf(byName.get(other)) : other); };
  for (const e of edges) {
    const [x, y] = (e.pairs?.[0] ?? e.name.replace(/#\d+$/, "")).split("|");
    if (y === undefined) continue;
    add(x, y);
    add(y, x);
  }
  const of = (name) => out.get(name) ?? new Set();
  BESIDES.set(names, { edges, of });
  return of;
}

/** The hand of the flat piece `m` (`handsOf`): the round walls that have an edge with it, each by the name without its rank. */
function handOfPiece(names, edges, byName, m) {
  const walls = new Map();
  for (const e of edges) {
    for (const pair of e.pairs ?? [e.name]) {
      // (a `#n` at the end is the rank of the second face, or of the edge among those of the two: the face that has the whole name is taken, else the one without)
      const [x, y] = pair.split("|").map((p) => (byName.has(p) ? p : p.replace(/#\d+$/, "")));
      const other = x === m.name ? y : y === m.name ? x : undefined, w = other === undefined ? undefined : byName.get(other);
      if (w?.kind === "cyl" && w.o) walls.set(unranked(rootOf(w)), { o: w.o, axis: w.n, p: w.c });
    }
  }
  return handsOf(m.n, walls);
}

/**
 * What a step keeps of the piece it is picked on (`fside`), as a function of the piece's name: `@<the face it was cut from>`, `+f` for a face beside it that is not beside every piece of that face, `-f` for one
 * beside another piece and not it. Undefined for a face that was never divided, or where the pieces have the same faces beside them.
 */
export function sidesSaid(names, edges) {
  let near = null, byName = null;
  const families = new Map();
  return (name) => {
    byName ??= new Map((names ?? []).map((m) => [m.name, m]));
    const own = byName.get(name);
    if (!own || own.kind || !own.split?.length) return undefined;
    near ??= besides(names, edges ?? []);
    const root = rootOf(own), key = `${root} ${own.n.map((v) => v.toFixed(6)).join()}`;
    let family = families.get(key);
    if (!family) {
      const kin = names.filter((m) => !m.kind && rootOf(m) === root && along(m.n, own.n) >= 1 - 1e-6);
      const told = (of) => {
        const count = new Map();
        for (const m of kin) for (const f of of(m)) count.set(f, (count.get(f) ?? 0) + 1);
        return [...count].filter(([, k]) => k < kin.length).map(([f]) => f).sort();
      };
      // (without the ranks, which go by place and pass from one piece to another: pieces with the same faces beside them so are look-alikes, told by where they lie among each other)
      const bare = (m) => new Set([...near(m.name)].map(unranked));
      const groups = new Map();
      for (const m of kin) { const k = [...bare(m)].sort().join(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
      // (only where the hand tells every one of them from every other: else they are kept by their ranked names, as any piece)
      const alike = new Map([...groups.values()].filter((g) => g.length > 1).flatMap((g) => {
        const hands = g.map((m) => handOfPiece(names, edges ?? [], byName, m));
        return hands.every((h, i) => h && hands.every((o, j) => i === j || sameHand(h, o) === false)) ? g.map((m, i) => [m.name, `?${hands[i]}`]) : [];
      }));
      families.set(key, (family = { size: kin.length, told: told((m) => near(m.name)), bare, bared: alike.size ? told(bare) : [], alike }));
    }
    if (family.size < 2) return undefined;
    const hand = family.alike.get(own.name);
    const list = hand ? family.bared : family.told, mine = hand ? family.bare(own) : near(own.name);
    if (!list.length && !hand) return undefined;
    return [`@${root}`, ...list.map((f) => (mine.has(f) ? "+" : "-") + f), ...(hand ? [hand] : [])].join(" ");
  };
}

/**
 * Which piece a step was picked on, told by what bounds each (`side`, `sidesSaid`), not by where the name's point fell. `own`: the face that has the step's name, when one does; `n`: the way the step saw its face
 * look; `cuts`: the ops that had divided it. The faces of the face's own step and of those cuts are asked first; all that was kept only when they do not single one piece out. A face a cut made moves with the
 * cut, so the faces of the body that were there before say more than the cut's own walls.
 * `{ pieces }`: told. With `unsure`: the best there is, to be said; with `whole`, there is only one. `{ gone }`: what is left is none of it. Null: nothing has the name and nothing tells.
 */
export function pieceBeside(names, edges, side, cuts, own, n) {
  const [root, ...tokens] = String(side).split(" ").filter(Boolean);
  const told = tokens.filter((t) => t[0] !== "?"), hand = handSaid(side);
  const fits = !!own && rootOf(own) === root.slice(1);
  const way = fits ? own.n : n; // (the body may have been turned since: the face's own way; a name that went to another face says nothing of it)
  const kin = names.filter((m) => !m.kind && rootOf(m) === root.slice(1) && along(m.n, way) >= 1 - 1e-6);
  const unsure = () => (!own ? null : !fits && along(own.n, n) < 1 - 1e-6 ? { gone: true } : { pieces: [own], unsure: true });
  if (!kin.length) return unsure();
  const near = besides(names, edges);
  if (hand) { // (look-alikes: by which hand each is on, which a later step that gave one of them a face the other has not leaves as it was)
    const said = sidesSaid(names, edges);
    const found = kin.map((m) => ({ m, same: sameHand(hand, handSaid(said(m.name))), against: sameSide(side, said(m.name), cuts) === "other" }));
    const same = found.filter((x) => x.same === true && !x.against);
    // (`alike`: that one and no other, so no half of it is looked for, as after a drag of the History rows that lists another of the two cuts as the later one)
    if (same.length === 1) return { pieces: [same[0].m], alike: true };
    // (none or several say so, a later cut among them: by the name, as any piece; said when all that can be told are of the other hand)
    return own ? { pieces: [own], ...(found.some((x) => x.same !== null) && !same.length ? { unsure: true } : {}) } : null;
  }
  const ops = cuts.map(stepOfCut);
  const made = (f) => ops.some((op) => f.startsWith(`${op}:`) || f.includes(`${op}:`));
  const first = bounds(root.slice(1), cuts);
  // (a pull made before a round is judged on the body without it: the round's face is not there, and every piece still reaches the face that the round took from the others, which tells nothing)
  const absent = told.some((t) => !names.some((m) => rootOf(m) === t.slice(1)));
  const telling = absent && kin.length > 1 ? told.filter((t) => !kin.every((m) => near(m.name).has(t.slice(1)))) : told;
  const marked = (list) => kin.map((m) => {
    const by = near(m.name);
    const count = (sign, f) => list.filter((t) => t[0] === sign && f(t.slice(1)) && by.has(t.slice(1))).length;
    const net = (f) => count("+", f) - count("-", f);
    return { m, outer: net((f) => first(f) && !made(f)), wall: net(made), rest: net((f) => !first(f)), yes: count("+", () => true), no: count("-", () => true), exact: list.every((t) => (t[0] === "+") === by.has(t.slice(1))) };
  });
  // One piece has beside it just what the picked one had; or some have nothing against them, and none is partly both.
  const singled = (marks) => {
    const exact = marks.filter((x) => x.yes && x.exact);
    if (exact.length === 1) return exact;
    const sure = marks.filter((x) => x.yes && !x.no);
    return sure.length && marks.every((x) => !x.yes || !x.no) ? sure : null;
  };
  const main = singled(marked(telling.filter((t) => first(t.slice(1)))));
  if (main?.length === 1) return { pieces: [main[0].m] };
  const marks = marked(telling);
  const sure = singled(marks);
  if (sure) return { pieces: sure.map((x) => x.m) };
  if (marks.every((x) => !x.yes)) return marks.every((x) => x.no) ? { gone: true } : unsure();
  const best = [...marks].sort((a, b) => b.outer - a.outer || b.wall - a.wall || b.rest - a.rest || (b.m === own) - (a.m === own))[0];
  const whole = marks.length === 1, had = telling.filter((t) => t[0] === "+" && !made(t.slice(1)));
  // (`joined`: the one face left still has all that bounded the picked piece, the cut's own walls aside, so what was drawn on that piece is on it)
  return { pieces: [best.m], unsure: true, whole, ...(whole && had.length && had.every((t) => near(best.m.name).has(t.slice(1))) ? { joined: true } : {}) };
}

/**
 * `pieces` and every other part that a cut made later (not in `cuts`, after all of them) has divided from the face each was divided from: a part with nothing beside it that tells is still of the picked piece,
 * and a part a later cut made of another piece is not. With `side` (a step's own pick): where one of `cuts` divides the face no more, the picked piece has run into its neighbour, and a cut whose faces the
 * picked piece was told not to have (`-`) parted that neighbour from the next piece then: it is not a later one. While all of `cuts` still divide, such a cut may be a notch moved across the picked piece,
 * whose halves are both of it.
 */
export function withHalves(names, pieces, cuts, order, side) {
  const roots = new Set(pieces.map(rootOf));
  const divides = (c) => names.some((m) => !m.kind && roots.has(rootOf(m)) && (m.split ?? []).some(([, op]) => stepOfCut(op) === stepOfCut(c)));
  const had = cuts.every(divides) ? [] : String(side ?? "").split(" ").filter((t) => t[0] === "-").map((t) => t.slice(1));
  const last = Math.max(-1, ...cuts.map((c) => order?.get(stepOfCut(c)) ?? -1));
  const later = ([, op]) => !cuts.includes(op) && (order?.get(stepOfCut(op)) ?? Infinity) > last && !had.some((f) => f.startsWith(`${stepOfCut(op)}:`));
  const key = ([face, op]) => `${face} ${op}`;
  const out = new Set(pieces);
  for (;;) {
    const divided = new Set([...out].flatMap((m) => (m.split ?? []).filter(later).map(key)));
    const more = names.filter((m) => !m.kind && !out.has(m) && (m.split ?? []).some((e) => divided.has(key(e))) && [...out].some((o) => rootOf(o) === rootOf(m) && along(o.n, m.n) >= 1 - 1e-6));
    if (!more.length) return [...out];
    for (const m of more) out.add(m);
  }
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

/**
 * What a reference to an edge or a corner keeps of one face beside it, as a function of the face's name: a flat piece as `sidesSaid` says it; a round wall that is one of several pieces
 * `%<the face it was cut from> <its place along the axis>/<how many>` (`wallPlace`). "" for a face that is whole.
 */
export function faceSideSaid(names, edges) {
  const flat = sidesSaid(names, edges), had = new Map();
  let byName = null;
  return (name) => {
    let said = had.get(name);
    if (said !== undefined) return said;
    byName ??= new Map((names ?? []).map((m) => [m.name, m]));
    const own = byName.get(name);
    if (own?.kind !== "cyl") said = flat(name) ?? "";
    else {
      const place = own.split?.length ? wallPlace(names, name) : null;
      said = place && place.list.length > 1 ? `%${rootOf(own)} ${place.at}/${place.list.length}` : "";
    }
    had.set(name, said);
    return said;
  };
}

/** What a reference to an edge keeps of the two faces beside it (`beside` of a line, `esides` of a step): in the order of the faces in its name, joined by `|`. Undefined where neither is a piece. */
export function edgeSidesSaid(names, edges) {
  const face = faceSideSaid(names, edges);
  return (name) => {
    const said = name.replace(/#\d+$/, "").split("|").map(face);
    return said.some(Boolean) ? said.join("|") : undefined;
  };
}

/**
 * The names the face of a reference has now, told by what bounds the piece that was picked (`side`, `faceSideSaid`), when that is not the face that has the name `face`: `{ names }`, `{ gone }` when the piece is
 * not there any more. `{ names: null }`: the name is to be taken as it stands. `unsure`: the best there is, to be said.
 */
export function faceNow(names, edges, face, side, cuts, order) {
  const same = { names: null };
  if (!side || !names) return same;
  const own = names.find((m) => m.name === face) ?? names.find((m) => m.also?.includes(face));
  if (own && !own.split?.length) return same; // (the face is whole)
  if (piecesOf(names, face, cuts, order).unsure) return same; // (a cut put earlier: told by where things were)
  if (side[0] === "%") {
    const [root, place] = side.slice(1).split(" "), [nth, of] = place.split("/").map(Number);
    const wall = own?.kind === "cyl" && rootOf(own) === root ? own : names.find((m) => m.kind === "cyl" && m.split?.length && rootOf(m) === root);
    const got = wall ? wallPlace(names, wall.name) : null;
    return got && got.list.length === of && got.list[nth] !== own ? { names: [got.list[nth].name] } : same;
  }
  const root = side.split(" ")[0].slice(1);
  const n = (own && rootOf(own) === root ? own : names.find((m) => !m.kind && rootOf(m) === root))?.n;
  if (!n) return same;
  const told = pieceBeside(names, edges, side, cuts, own, n);
  if (!told) return same;
  if (told.gone) return { gone: true };
  if (told.pieces.includes(own)) return { names: null, unsure: told.unsure };
  return { names: (told.alike ? told.pieces : withHalves(names, told.pieces, cuts, order)).map((m) => m.name), unsure: told.unsure };
}

/**
 * The edges a reference `r` (`name`, `beside`, `cuts`, `ranked`) means when a face in its name has handed the name to another piece (`dec_split_face_both_pieces`): `{ found }`, the edges between the pieces that
 * were picked; `{ gone }`. Null when the name is to be taken as it stands. `unsure`: to be said.
 */
export function edgeOnPieces(names, faces, r, order) {
  if (!r.beside || !r.name || !faces) return null;
  const rank = /#\d+$/.exec(r.name)?.[0] ?? "";
  const sides = r.name.slice(0, r.name.length - rank.length).split("|"), kept = r.beside.split("|");
  if (sides.length !== 2) return null;
  const got = sides.map((face, i) => faceNow(faces, names, face, kept[i], r.cuts ?? [], order));
  // (beside a piece told by its hand, a face named by rank may be any of the faces of that name: the ranks go round with the pieces)
  for (let i = 0; i < 2; i++) {
    if (!handSaid(kept[i]) || kept[1 - i] || got[1 - i].names) continue;
    const bare = unranked(sides[1 - i]), all = faces.filter((m) => unranked(m.name) === bare).map((m) => m.name);
    const mine = got[i].names ?? [sides[i]];
    const meets = (x) => names.some((e) => e.pairs?.some((p) => mine.some((u) => p === [u, x].sort().join("|"))));
    if (all.length > 1 && !meets(sides[1 - i])) got[1 - i] = { names: all.filter(meets), unsure: got[1 - i].unsure };
  }
  // (a round wall is kept by its place along the axis, which a groove moved past another changes: where the face on the other side meets only one of the wall's pieces, that is the edge, whichever place it has now)
  for (let i = 0; i < 2; i++) {
    if (kept[i]?.[0] !== "%" || kept[1 - i]?.[0] === "%" || got[1 - i].gone) continue;
    const root = kept[i].slice(1).split(" ")[0], other = new Set(got[1 - i].names ?? [sides[1 - i]]);
    const family = new Set(faces.filter((m) => m.kind === "cyl" && m.split?.length && rootOf(m) === root).map((m) => m.name));
    const met = new Set(), edges = names.filter((x) => x.pairs?.some((p) => {
      const [u, v] = p.split("|"), wall = other.has(u) && family.has(v) ? v : other.has(v) && family.has(u) ? u : null;
      if (wall) met.add(wall);
      return !!wall;
    }));
    if (met.size !== 1) continue;
    if (!rank || edges.length === 1) return { found: edges, unsure: got[1 - i].unsure };
  }
  if (got.some((g) => g.gone)) return { gone: true };
  let unsure = got.some((g) => g.unsure);
  if (!got.some((g) => g.names)) return unsure ? { found: null, unsure } : null;
  const [a, b] = sides.map((face, i) => got[i].names ?? [face]);
  const pairs = new Set(a.flatMap((x) => b.map((y) => [x, y].sort().join("|"))));
  let found = names.filter((x) => x.pairs?.some((p) => pairs.has(p)));
  if (rank && found.length > 1) {
    // (ranks go by place, so the same rank among as many pieces is the same piece of the line)
    const at = found.filter((x) => x.name.endsWith(rank));
    if (at.length !== 1 || (r.ranked && found.length !== r.ranked)) unsure = true;
    found = [at[0] ?? found[0]];
  }
  return found.length ? { found, unsure } : { gone: true };
}
