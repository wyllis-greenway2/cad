/**
 * A face a step was made on that an earlier step has since cut in pieces (`dec_split_face_both_pieces`, `in_3347`). The kernel writes on each face name of a piece which step divided which face (`split`:
 * `[the name of the face that was divided, the op that divided it]`, handed down to the pieces of a piece), and a step says which ops had already divided its face when it was picked (`cuts`). Pure, so the
 * kernel and the page read the record the same way.
 */

/** What is said of a sketch a step is made from when `unsure` (below): it goes with the piece that has the face's name, which may not be the one it was drawn on. */
export const UNSURE_SKETCH = "a cut added earlier in the history divided this face again: check which piece the sketch is on";

/**
 * The faces a step on the face `name` acts on. `names`: the face names of the body; `cuts`: the ops that had divided the face when it was picked; `order`: op id -> its place in the graph. The face the body has
 * by that name, and every piece an op not in `cuts` has divided from it since. `unsure`: such an op runs before one of `cuts` (a cut put earlier in the history of an already divided face), so which picked
 * piece it divided cannot be told: only the named face is given. The same when the named face itself was divided by such an op: its name may now be on another part of the face than the one picked.
 */
export function piecesOf(names, name, cuts, order) {
  const all = names ?? [];
  const own = all.find((m) => m.name === name) ?? all.find((m) => m.also?.includes(name));
  const picked = new Set(cuts);
  const at = (op) => order?.get(op);
  const last = Math.max(-1, ...cuts.map((c) => at(c) ?? -1));
  const heads = new Set([name, ...(own ? [own.name] : [])]);
  let unsure = (own?.split ?? []).some(([, op]) => !picked.has(op) && (at(op) ?? Infinity) < last);
  const more = all.filter((m) => {
    if (m === own || m.kind === "surf" || (own && (m.kind ?? "plane") !== (own.kind ?? "plane"))) return false;
    const by = (m.split ?? []).filter(([face, op]) => heads.has(face) && !picked.has(op));
    if (by.some(([, op]) => (at(op) ?? Infinity) < last)) unsure = true;
    return by.length > 0;
  });
  const faces = own ? [own, ...(unsure ? [] : more)] : more;
  return { faces, unsure };
}
