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
 * Whether the face that says `now` of itself (`sidesSaid`) is the piece a step kept as `kept`: "same", "other", or null when it cannot be told. `cuts`: the ops that had divided the face; the faces they and the
 * face's own step made are asked first (`bounds`).
 */
export function sameSide(kept, now, cuts = []) {
  if (!kept || !now) return null;
  const [a, ...was] = String(kept).split(" "), [b, ...is] = String(now).split(" ");
  if (a !== b) return "other";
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
  const fits = (i, j) => { const v = said(i, j); return v === "same" || (v === null && a[i] === b[j]); };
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
  const { fside: _f, oside: _o, esides: _e, dside: _d, pieces: _p, ...out } = params;
  for (const k of ["host", "hfar", "fset"]) if (typeof out[k] === "string") out[k] = out[k].replace(/"side":"[^"]*",?/g, "");
  return out;
}
