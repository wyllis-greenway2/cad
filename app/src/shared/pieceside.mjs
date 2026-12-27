/**
 * Which piece of a divided face is meant, told by what bounds each piece (`sidesSaid` in `compiler/kernel/splitfaces.mjs`, which writes what is compared here). Kept apart so that every layer reads it the same way.
 */

/** The op of an entry of `cuts`: itself, or for a face the op made in pieces (`<op>/<count>`, `nameFaces`) the op. */
export const stepOfCut = (cut) => cut.split("/")[0];

/** Whether a face beside was made by the step that made the face the pieces were cut from (`root`), or by a cut that divided it: what says most of a piece. A hole or a boss that stands on one says less. */
export function bounds(root, cuts) {
  const marks = [`${root.split(":")[0]}:`, ...cuts.map((c) => `${stepOfCut(c)}:`)];
  return (f) => f.startsWith(marks[0]) || marks.slice(1).some((m) => f.startsWith(m) || f.includes(m));
}

/**
 * Pieces that have the same faces beside them (a ring cut through by two holes) are told by which hand each is on: `?a>b+,…` (no `;`, `=` or `|`: the lists these are kept in are split at those), that the piece's part of the round wall `a` lies to one side of the line from
 * the axis of `a` to the axis of `b`, seen along the piece's face. A turn, a move, another size of the body, or a hole moved along the ring leaves it, so nothing has to be guessed. Null where faces beside
 * tell the pieces apart.
 */
export const handSaid = (side) => /(?:^| )\?(\S+)/.exec(String(side))?.[1] ?? null;
/** Whether two such lists say the same hand, by the first pair of walls of `was` that `now` has too; null when they have none. */
export function sameHand(was, now) {
  if (!was || !now) return null;
  const read = (text) => String(text).split(",").map((e) => [e.slice(0, -1), e.slice(-1)]);
  const has = new Map(read(now));
  for (const [pair, sign] of read(was)) if (has.has(pair)) return has.get(pair) === sign;
  return null;
}
const stepNo = (name) => Number(/s_(\d+)/.exec(name)?.[1] ?? 0);
const PAIRS = 12, CLEAR = 0.05;
/**
 * The list `handSaid` reads, for one piece. `n`: the way its face looks; `walls`: the round walls beside it, by name, each `{ o, axis, p }` (a point of its axis, the axis, a point of the piece's own part
 * of the wall). The walls of later steps (the cuts that divided the face) are asked first. Empty when no two walls with their axes along `n` tell a side clearly.
 */
export function handsOf(n, walls) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const flat = (v) => { const d = dot(v, n); return [v[0] - d * n[0], v[1] - d * n[1], v[2] - d * n[2]]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const order = [...walls].filter(([, w]) => Math.abs(dot(w.axis, n)) > 0.999).sort(([a], [b]) => stepNo(b) - stepNo(a) || (a < b ? -1 : 1));
  const out = [];
  for (const [a, w] of order) {
    for (const [b, v] of order) {
      if (a === b || out.length >= PAIRS) continue;
      const line = flat(sub(v.o, w.o)), part = flat(sub(w.p, w.o)), by = dot(n, cross(line, part)), size = Math.hypot(...line) * Math.hypot(...part);
      if (size > 1e-6 && Math.abs(by) > CLEAR * size) out.push(`${a}>${b}${by > 0 ? "+" : "-"}`);
    }
  }
  return out.join(",");
}

/** A face's name without the rank `#k` that goes by place. */
export const unranked = (name) => name.replace(/#\d+$/, "");

/**
 * Whether the face that says `now` of itself (`sidesSaid`) is the piece a step kept as `kept`: "same", "other", or null when it cannot be told. `cuts`: the ops that had divided the face; the faces they and the
 * face's own step made are asked first (`bounds`).
 */
export function sameSide(kept, now, cuts = []) {
  if (!kept || !now) return null;
  const [a, ...was0] = String(kept).split(" "), [b, ...is0] = String(now).split(" ");
  if (a !== b) return "other";
  const was = was0.filter((t) => t[0] !== "?"), is = is0.filter((t) => t[0] !== "?");
  const at = handSaid(kept), here = handSaid(now);
  if (at && here) {
    if (was.some((t) => is.includes((t[0] === "+" ? "-" : "+") + t.slice(1)))) return "other";
    const hand = sameHand(at, here);
    return hand === null ? null : hand ? "same" : "other";
  }
  const has = new Set(is), first = bounds(a.slice(1), cuts);
  const said = (list) => ({ agree: list.some((t) => t[0] === "+" && has.has(t)), against: list.some((t) => has.has((t[0] === "+" ? "-" : "+") + t.slice(1))) });
  const main = said(was.filter((t) => first(t.slice(1))));
  if (main.against) return "other";
  if (main.agree) return "same";
  const all = said(was);
  return all.agree === all.against ? null : all.agree ? "same" : "other";
}

/** `sameSide`, also for a round wall kept by its place among the pieces (`%<root> <nth>/<of>`, `faceSideSaid`). */
export function samePiece(kept, now, cuts = []) {
  if (!kept || !now) return null;
  if (kept[0] !== "%" && now[0] !== "%") return sameSide(kept, now, cuts);
  if (kept[0] !== now[0]) return null;
  const [a, x] = kept.split(" "), [b, y] = now.split(" ");
  if (a !== b) return "other";
  return x.split("/")[1] !== y.split("/")[1] ? null : x === y ? "same" : "other";
}

/**
 * Whether the edge that now is `now` (`name`, `beside`) is the one kept as `kept`: "same" when each face beside it is the same piece (or, where nothing tells pieces apart, has the same name); "other" when it has
 * the kept name and a face of it is another piece; else null.
 */
export function edgeFits(kept, now, cuts = []) {
  const base = (name) => name.replace(/#\d+$/, "");
  const a = base(kept.name).split("|"), b = base(now.name).split("|");
  if (a.length !== 2 || b.length !== 2) return null;
  const was = String(kept.beside ?? "").split("|"), is = String(now.beside ?? "").split("|");
  const said = (i, j) => samePiece(was[i], is[j], cuts);
  // (beside a piece told by its hand, the other face's rank goes round with the pieces: it is compared without it)
  const fits = (i, j) => {
    const v = said(i, j);
    return v === "same" || (v === null && (a[i] === b[j] || (!!handSaid(was[1 - i]) && said(1 - i, 1 - j) === "same" && unranked(a[i]) === unranked(b[j]))));
  };
  if ((fits(0, 0) && fits(1, 1)) || (fits(0, 1) && fits(1, 0))) return "same";
  return base(kept.name) === base(now.name) && (said(0, 0) === "other" || said(1, 1) === "other") ? "other" : null;
}

/**
 * The `esides` of a step: for each line what bounds the pieces of its two faces, joined by `;`. A face is beside many lines, and what bounds it grows with the cuts, so each is written once and `=<n>` after that
 * (a file of a filleted part with twenty slots was twice the size).
 */
export function packSides(list) {
  const seen = new Map();
  return list.map((line) => line.split("|").map((f) => {
    if (f.length < 8) return f;
    const had = seen.get(f);
    if (had !== undefined) return `=${had}`;
    seen.set(f, seen.size);
    return f;
  }).join("|")).join(";");
}
export function unpackSides(text) {
  const seen = [];
  return String(text ?? "").split(";").map((line) => line.split("|").map((f) => {
    if (f[0] === "=") return seen[Number(f.slice(1))] ?? "";
    if (f.length >= 8) seen.push(f);
    return f;
  }).join("|"));
}

/**
 * A step's numbers without what bounds the pieces it was picked on (`fside`, `oside`, `esides`, `dside`, `side` in a hole's record): the faces named there (and in `pieces`) only tell pieces apart, so a step does not need the steps that made them.
 */
export function withoutSides(params) {
  const { fside: _f, oside: _o, esides: _e, dside: _d, pieces: _p, footing: _g, ...out } = params;
  for (const k of ["host", "hfar", "fset"]) if (typeof out[k] === "string") out[k] = out[k].replace(/"side":"[^"]*",?/g, "");
  return out;
}
