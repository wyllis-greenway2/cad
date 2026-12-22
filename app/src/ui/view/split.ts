// Which outline segments move with a dragged body when the mesh holds several (`in_273`, `in_275`). Pure: numbers in, numbers out.
// A segment is the dragged body's when both its ends are corners of the dragged body's triangles and not both are corners of the other bodies' triangles: two bodies that overlap draw their own outlines,
// and a body's edge that happens to lie inside the dragged body's box stays where it is.

const key = (a: ArrayLike<number>, i: number) => `${Math.round(a[i]! * 1e3)},${Math.round(a[i + 1]! * 1e3)},${Math.round(a[i + 2]! * 1e3)}`;

/** `segments`: x y z of both ends, one segment after another; `vertices`: the mesh's corners; `moving` and `rest`: index lists (corner numbers) of the dragged body's triangles and of the others'. */
export function ownSegments(segments: ArrayLike<number>, vertices: ArrayLike<number>, moving: ArrayLike<number>, rest: ArrayLike<number>): { go: number[]; stay: number[] } {
  const keys = (index: ArrayLike<number>): Set<string> => { const k = new Set<string>(); for (let i = 0; i < index.length; i++) k.add(key(vertices, 3 * index[i]!)); return k; };
  const mine = keys(moving);
  const others = keys(rest);
  const go: number[] = [];
  const stay: number[] = [];
  for (let i = 0; i + 1 < segments.length / 3; i += 2) {
    const [ka, kb] = [key(segments, 3 * i), key(segments, 3 * (i + 1))];
    const own = mine.has(ka) && mine.has(kb) && !(others.has(ka) && others.has(kb));
    const target = own ? go : stay;
    for (let k = 0; k < 6; k++) target.push(segments[3 * i + k]!);
  }
  return { go, stay };
}

/** `ownSegments` for every body at once, in one pass (`in_3100`: one call a body, each over all the other bodies, froze the exploded view of hundreds): `each` the segments of each body of `moving`, `stay` the others. */
export function splitSegments(segments: ArrayLike<number>, vertices: ArrayLike<number>, moving: readonly ArrayLike<number>[], rest: ArrayLike<number>): { each: number[][]; stay: number[] } {
  const SHARED = -2, REST = -1;
  const whose = new Map<string, number>(); // (the one body a corner belongs to, or `SHARED`)
  const owners = new Map<string, Set<number>>(); // (for a corner of several)
  [rest, ...moving].forEach((index, g) => {
    for (let i = 0; i < index.length; i++) {
      const k = key(vertices, 3 * index[i]!), was = whose.get(k);
      if (was === undefined) whose.set(k, g - 1);
      else if (was === SHARED) owners.get(k)!.add(g - 1);
      else if (was !== g - 1) { whose.set(k, SHARED); owners.set(k, new Set([was, g - 1])); }
    }
  });
  const each: number[][] = moving.map(() => []);
  const stay: number[] = [];
  for (let i = 0; i + 1 < segments.length / 3; i += 2) {
    const ka = key(segments, 3 * i), kb = key(segments, 3 * (i + 1));
    const a = whose.get(ka), b = whose.get(kb);
    // (a body's own segment: both ends are its corners, and not both are corners of another body as well)
    let own = REST;
    if (a !== undefined && b !== undefined) {
      if (a !== SHARED && (b === a || (b === SHARED && owners.get(kb)!.has(a)))) own = a;
      else if (b !== SHARED && a === SHARED && owners.get(ka)!.has(b)) own = b;
    }
    const target = own >= 0 ? each[own]! : stay;
    for (let k = 0; k < 6; k++) target.push(segments[3 * i + k]!);
  }
  return { each, stay };
}
